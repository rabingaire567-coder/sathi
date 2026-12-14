import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { requireAuth, type AuthRequest } from '../auth';
import {
  asyncHandler,
  containsText,
  getLikedPostIds,
  HttpError,
  notify,
  publicUser,
  serializePost,
  validate,
} from '../utils';

export const usersRouter = Router();

usersRouter.post(
  '/verification/request',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user) throw new HttpError(404, 'Account not found.');
    if (user.verified) throw new HttpError(400, 'Your profile is already verified.');

    const recent = await prisma.notification.findFirst({
      where: {
        actorId: user.id,
        type: 'verification_request',
        createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      },
    });
    if (recent) throw new HttpError(429, 'You already requested verification today. Please wait for review.');

    const staff = await prisma.user.findMany({
      where: { role: { in: ['admin', 'moderator'] } },
      select: { id: true },
    });
    await Promise.all(
      staff.map((member) =>
        notify({
          userId: member.id,
          actorId: user.id,
          type: 'verification_request',
          text: `${user.name} (@${user.handle}) requested profile verification.`,
          link: '/admin',
        }),
      ),
    );

    res.status(201).json({ ok: true, message: 'Request sent to the Sathi team.' });
  }),
);

usersRouter.get(
  '/users/suggestions',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const following = await prisma.follow.findMany({
      where: { followerId: req.userId! },
      select: { followingId: true },
    });
    const excluded = new Set([req.userId!, ...following.map((f) => f.followingId)]);
    const users = await prisma.user.findMany({
      where: { id: { notIn: [...excluded] }, role: { not: 'admin' } },
      orderBy: { followersCount: 'desc' },
      take: 8,
    });
    res.json({ users: users.map((user) => publicUser(user, req.userId)) });
  }),
);

usersRouter.get(
  '/users/search',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) return res.json({ users: [] });
    const users = await prisma.user.findMany({
      where: {
        OR: [{ name: containsText(q) }, { handle: containsText(q) }],
        id: { not: req.userId! },
      },
      orderBy: [{ verified: 'desc' }, { followersCount: 'desc' }],
      take: 20,
    });
    const following = await prisma.follow.findMany({
      where: { followerId: req.userId!, followingId: { in: users.map((u) => u.id) } },
      select: { followingId: true },
    });
    const followingIds = new Set(following.map((f) => f.followingId));
    res.json({
      users: users.map((user) => ({
        ...publicUser(user, req.userId),
        isFollowing: followingIds.has(user.id),
      })),
    });
  }),
);

usersRouter.get(
  '/friends',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const requests = await prisma.friendRequest.findMany({
      where: {
        status: 'accepted',
        OR: [{ fromId: req.userId! }, { toId: req.userId! }],
      },
      include: { from: true, to: true },
      orderBy: { createdAt: 'desc' },
    });
    const users = requests.map((request) =>
      publicUser(request.fromId === req.userId ? request.to : request.from, req.userId),
    );
    res.json({ friends: users });
  }),
);

usersRouter.get(
  '/friends/requests',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const [incoming, outgoing] = await Promise.all([
      prisma.friendRequest.findMany({
        where: { toId: req.userId!, status: 'pending' },
        include: { from: true },
        orderBy: { createdAt: 'desc' },
      }),
      prisma.friendRequest.findMany({
        where: { fromId: req.userId!, status: 'pending' },
        include: { to: true },
        orderBy: { createdAt: 'desc' },
      }),
    ]);
    res.json({
      incoming: incoming.map((request) => ({
        id: request.id,
        createdAt: request.createdAt,
        user: publicUser(request.from, req.userId),
      })),
      outgoing: outgoing.map((request) => ({
        id: request.id,
        createdAt: request.createdAt,
        user: publicUser(request.to, req.userId),
      })),
    });
  }),
);

usersRouter.post(
  '/friends/requests',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const toId = String(req.body?.userId || '');
    if (!toId || toId === req.userId) throw new HttpError(400, 'Choose someone to add as a friend.');
    const target = await prisma.user.findUnique({ where: { id: toId } });
    if (!target) throw new HttpError(404, 'User not found.');

    const existing = await prisma.friendRequest.findFirst({
      where: {
        OR: [
          { fromId: req.userId!, toId },
          { fromId: toId, toId: req.userId! },
        ],
      },
    });
    if (existing?.status === 'accepted') throw new HttpError(409, 'You are already friends.');
    if (existing?.status === 'pending') throw new HttpError(409, 'A friend request is already pending.');

    const request = existing
      ? await prisma.friendRequest.update({
          where: { id: existing.id },
          data: { fromId: req.userId!, toId, status: 'pending', createdAt: new Date() },
        })
      : await prisma.friendRequest.create({ data: { fromId: req.userId!, toId } });

    await notify({
      userId: toId,
      actorId: req.userId,
      type: 'friend_request',
      text: 'sent you a friend request',
      link: '/friends',
    });
    res.status(201).json({ request });
  }),
);

usersRouter.post(
  '/friends/requests/:id/accept',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const request = await prisma.friendRequest.findUnique({ where: { id: req.params.id } });
    if (!request || request.toId !== req.userId) throw new HttpError(404, 'Request not found.');
    if (request.status !== 'pending') throw new HttpError(409, 'Request already handled.');

    await prisma.$transaction([
      prisma.friendRequest.update({ where: { id: request.id }, data: { status: 'accepted' } }),
      prisma.follow.upsert({
        where: { followerId_followingId: { followerId: request.fromId, followingId: request.toId } },
        create: { followerId: request.fromId, followingId: request.toId },
        update: {},
      }),
      prisma.follow.upsert({
        where: { followerId_followingId: { followerId: request.toId, followingId: request.fromId } },
        create: { followerId: request.toId, followingId: request.fromId },
        update: {},
      }),
    ]);
    await prisma.user.update({ where: { id: request.toId }, data: { followingCount: { increment: 1 } } });
    await prisma.user.update({ where: { id: request.fromId }, data: { followingCount: { increment: 1 } } });
    await prisma.user.update({ where: { id: request.toId }, data: { followersCount: { increment: 1 } } });
    await prisma.user.update({ where: { id: request.fromId }, data: { followersCount: { increment: 1 } } });

    await notify({
      userId: request.fromId,
      actorId: req.userId,
      type: 'friend_accept',
      text: 'accepted your friend request',
      link: '/friends',
    });
    res.json({ ok: true });
  }),
);

usersRouter.post(
  '/friends/requests/:id/decline',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const request = await prisma.friendRequest.findUnique({ where: { id: req.params.id } });
    if (!request || request.toId !== req.userId) throw new HttpError(404, 'Request not found.');
    await prisma.friendRequest.update({ where: { id: request.id }, data: { status: 'declined' } });
    res.json({ ok: true });
  }),
);

usersRouter.delete(
  '/friends/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    await prisma.friendRequest.updateMany({
      where: {
        status: 'accepted',
        OR: [
          { fromId: req.userId!, toId: req.params.id },
          { fromId: req.params.id, toId: req.userId! },
        ],
      },
      data: { status: 'removed' },
    });
    await prisma.follow.deleteMany({
      where: {
        OR: [
          { followerId: req.userId!, followingId: req.params.id },
          { followerId: req.params.id, followingId: req.userId! },
        ],
      },
    });
    res.json({ ok: true });
  }),
);

usersRouter.get(
  '/blocks',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const blocks = await prisma.block.findMany({
      where: { blockerId: req.userId! },
      include: { blocked: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json({
      blocks: blocks.map((block) => ({
        id: block.id,
        kind: block.kind,
        user: publicUser(block.blocked, req.userId),
      })),
    });
  }),
);

usersRouter.post(
  '/users/:id/:action(block|mute|unblock|unmute)',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const action = req.params.action;
    const targetId = req.params.id;
    if (targetId === req.userId) throw new HttpError(400, 'You cannot do that to yourself.');
    const kind = action.includes('block') ? 'block' : 'mute';
    const removing = action.startsWith('un');
    if (removing) {
      await prisma.block.deleteMany({
        where: { blockerId: req.userId!, blockedId: targetId, kind },
      });
    } else {
      await prisma.block.upsert({
        where: { blockerId_blockedId_kind: { blockerId: req.userId!, blockedId: targetId, kind } },
        create: { blockerId: req.userId!, blockedId: targetId, kind },
        update: {},
      });
      if (kind === 'block') {
        await prisma.follow.deleteMany({
          where: {
            OR: [
              { followerId: req.userId!, followingId: targetId },
              { followerId: targetId, followingId: req.userId! },
            ],
          },
        });
      }
    }
    res.json({ ok: true, kind, removed: removing });
  }),
);

usersRouter.get(
  '/users/:handle',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const handle = req.params.handle.toLowerCase().replace(/^@/, '');
    const user = await prisma.user.findUnique({ where: { handle } });
    if (!user) throw new HttpError(404, 'Profile not found.');

    const isSelf = user.id === req.userId;
    const follow = await prisma.follow.findUnique({
      where: { followerId_followingId: { followerId: req.userId!, followingId: user.id } },
    });
    const friend = await prisma.friendRequest.findFirst({
      where: {
        status: 'accepted',
        OR: [
          { fromId: req.userId!, toId: user.id },
          { fromId: user.id, toId: req.userId! },
        ],
      },
    });
    const pending = await prisma.friendRequest.findFirst({
      where: {
        status: 'pending',
        OR: [
          { fromId: req.userId!, toId: user.id },
          { fromId: user.id, toId: req.userId! },
        ],
      },
    });
    const blocked = await prisma.block.findFirst({
      where: { blockerId: req.userId!, blockedId: user.id, kind: 'block' },
    });

    const canViewPosts = isSelf || user.privacy === 'public' || Boolean(follow) || Boolean(friend);
    const posts = canViewPosts
      ? await prisma.post.findMany({
          where: { authorId: user.id, visibility: 'public' },
          orderBy: { createdAt: 'desc' },
          include: { author: true },
          take: 30,
        })
      : [];
    const liked = await getLikedPostIds(req.userId, posts.map((post) => post.id));

    res.json({
      user: publicUser(user, req.userId),
      posts: posts.map((post) => serializePost(post, req.userId, liked)),
      isFollowing: Boolean(follow),
      isFriend: Boolean(friend),
      requestPending: Boolean(pending),
      requestDirection: pending ? (pending.fromId === req.userId ? 'outgoing' : 'incoming') : null,
      blocked: Boolean(blocked),
      isSelf,
      canViewPosts,
    });
  }),
);

usersRouter.post(
  '/users/:id/follow',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const targetId = req.params.id;
    if (targetId === req.userId) throw new HttpError(400, 'You cannot follow yourself.');
    const target = await prisma.user.findUnique({ where: { id: targetId } });
    if (!target) throw new HttpError(404, 'User not found.');

    const existing = await prisma.follow.findUnique({
      where: { followerId_followingId: { followerId: req.userId!, followingId: targetId } },
    });
    if (existing) {
      await prisma.$transaction([
        prisma.follow.delete({ where: { id: existing.id } }),
        prisma.user.update({ where: { id: targetId }, data: { followersCount: { decrement: 1 } } }),
        prisma.user.update({ where: { id: req.userId! }, data: { followingCount: { decrement: 1 } } }),
      ]);
      return res.json({ following: false });
    }
    await prisma.$transaction([
      prisma.follow.create({ data: { followerId: req.userId!, followingId: targetId } }),
      prisma.user.update({ where: { id: targetId }, data: { followersCount: { increment: 1 } } }),
      prisma.user.update({ where: { id: req.userId! }, data: { followingCount: { increment: 1 } } }),
    ]);
    await notify({
      userId: targetId,
      actorId: req.userId,
      type: 'follow',
      text: 'started following you',
      link: `/u/${target.handle}`,
    });
    res.json({ following: true });
  }),
);

async function listFollows(
  req: AuthRequest,
  res: import('express').Response,
  kind: 'followers' | 'following',
) {
  const targetId = req.params.id;
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
  const target = await prisma.user.findUnique({
    where: { id: targetId },
    select: { id: true },
  });
  if (!target) throw new HttpError(404, 'Profile not found.');

  const where = kind === 'followers' ? { followingId: targetId } : { followerId: targetId };
  const [follows, total] = await Promise.all([
    prisma.follow.findMany({
      where,
      include: { follower: true, following: true },
      orderBy: { createdAt: 'desc' },
      take: limit,
    }),
    prisma.follow.count({ where }),
  ]);
  const users = follows.map((follow) => (kind === 'followers' ? follow.follower : follow.following));

  const viewerFollowing = req.userId
    ? await prisma.follow.findMany({
        where: {
          followerId: req.userId,
          followingId: { in: users.map((user) => user.id) },
        },
        select: { followingId: true },
      })
    : [];
  const followingIds = new Set(viewerFollowing.map((follow) => follow.followingId));

  res.json({
    users: users.map((user) => ({
      ...publicUser(user, req.userId),
      isFollowing: followingIds.has(user.id),
      isSelf: user.id === req.userId,
    })),
    total,
  });
}

usersRouter.get(
  '/users/:id/followers',
  asyncHandler(async (req: AuthRequest, res) => listFollows(req, res, 'followers')),
);

usersRouter.get(
  '/users/:id/following',
  asyncHandler(async (req: AuthRequest, res) => listFollows(req, res, 'following')),
);

usersRouter.get(
  '/search',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const q = String(req.query.q || '').trim();
    if (!q) return res.json({ users: [], posts: [], groups: [], jobs: [] });
    const [users, posts, groups, jobs] = await Promise.all([
      prisma.user.findMany({
        where: { OR: [{ name: containsText(q) }, { handle: containsText(q) }] },
        orderBy: { followersCount: 'desc' },
        take: 6,
      }),
      prisma.post.findMany({
        where: { OR: [{ content: containsText(q) }, { hashtags: containsText(q) }] },
        include: { author: true },
        orderBy: { createdAt: 'desc' },
        take: 6,
      }),
      prisma.group.findMany({
        where: { OR: [{ name: containsText(q) }, { description: containsText(q) }] },
        take: 6,
      }),
      prisma.job.findMany({
        where: { OR: [{ title: containsText(q) }, { company: containsText(q) }] },
        take: 6,
      }),
    ]);
    res.json({
      users: users.map((user) => publicUser(user, req.userId)),
      posts: posts.map((post) => serializePost(post, req.userId)),
      groups,
      jobs,
    });
  }),
);
