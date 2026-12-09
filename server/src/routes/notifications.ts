import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { requireAuth, type AuthRequest } from '../auth';
import { emitToUser } from '../realtime';
import { asyncHandler, containsText, HttpError, notify, validate } from '../utils';

export const notificationsRouter = Router();

notificationsRouter.get(
  '/notifications',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.userId! },
      include: { actor: true },
      orderBy: { createdAt: 'desc' },
      take: 80,
    });
    res.json({
      notifications: notifications.map((notification) => ({
        id: notification.id,
        type: notification.type,
        text: notification.text,
        link: notification.link,
        read: notification.read,
        createdAt: notification.createdAt,
        actor: notification.actor
          ? {
              id: notification.actor.id,
              name: notification.actor.name,
              handle: notification.actor.handle,
              avatar: notification.actor.avatar,
              verified: notification.actor.verified,
            }
          : null,
      })),
      unread: notifications.filter((notification) => !notification.read).length,
    });
  }),
);

notificationsRouter.get(
  '/notifications/unread-count',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const unread = await prisma.notification.count({
      where: { userId: req.userId!, read: false },
    });
    res.json({ unread });
  }),
);

notificationsRouter.post(
  '/notifications/read-all',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    await prisma.notification.updateMany({
      where: { userId: req.userId!, read: false },
      data: { read: true },
    });
    emitToUser(req.userId!, 'notification:read', { unread: 0 });
    res.json({ ok: true, unread: 0 });
  }),
);

notificationsRouter.post(
  '/notifications/:id/read',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    await prisma.notification.updateMany({
      where: { id: req.params.id, userId: req.userId! },
      data: { read: true },
    });
    const unread = await prisma.notification.count({
      where: { userId: req.userId!, read: false },
    });
    emitToUser(req.userId!, 'notification:read', { unread });
    res.json({ ok: true, unread });
  }),
);

notificationsRouter.delete(
  '/notifications/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    await prisma.notification.deleteMany({
      where: { id: req.params.id, userId: req.userId! },
    });
    const unread = await prisma.notification.count({
      where: { userId: req.userId!, read: false },
    });
    emitToUser(req.userId!, 'notification:read', { unread });
    res.json({ ok: true, unread });
  }),
);

// ─── Groups ────────────────────────────────────────────────────────────────
export const groupsRouter = Router();

groupsRouter.get(
  '/groups',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const q = String(req.query.q || '').trim();
    const mine = req.query.mine === 'true';
    const groups = await prisma.group.findMany({
      where: {
        ...(q ? { OR: [{ name: containsText(q) }, { description: containsText(q) }] } : {}),
        ...(mine ? { members: { some: { userId: req.userId! } } } : {}),
      },
      include: {
        owner: true,
        members: { where: { userId: req.userId! }, select: { id: true } },
      },
      orderBy: { membersCount: 'desc' },
      take: 40,
    });
    res.json({
      groups: groups.map((group) => ({
        id: group.id,
        name: group.name,
        description: group.description,
        cover: group.cover,
        privacy: group.privacy,
        membersCount: group.membersCount,
        joined: group.members.length > 0,
        owner: {
          id: group.owner.id,
          name: group.owner.name,
          handle: group.owner.handle,
          avatar: group.owner.avatar,
          verified: group.owner.verified,
        },
      })),
    });
  }),
);

const groupCreateSchema = z.object({
  name: z.string().trim().min(3, 'Group name must be at least 3 characters.').max(80),
  description: z.string().trim().max(500).default(''),
  cover: z.string().trim().max(500).optional(),
  privacy: z.enum(['public', 'private']).default('public'),
});

groupsRouter.post(
  '/groups',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(groupCreateSchema, req.body);
    const group = await prisma.group.create({
      data: {
        ...body,
        ownerId: req.userId!,
        membersCount: 1,
        members: { create: { userId: req.userId!, role: 'owner' } },
      },
    });
    res.status(201).json({ group });
  }),
);

groupsRouter.get(
  '/groups/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const group = await prisma.group.findUnique({
      where: { id: req.params.id },
      include: {
        owner: true,
        members: { include: { user: true }, orderBy: { createdAt: 'asc' }, take: 50 },
      },
    });
    if (!group) throw new HttpError(404, 'Group not found.');
    res.json({
      group: {
        id: group.id,
        name: group.name,
        description: group.description,
        cover: group.cover,
        privacy: group.privacy,
        membersCount: group.membersCount,
        joined: group.members.some((member) => member.userId === req.userId),
        isOwner: group.ownerId === req.userId,
        owner: {
          id: group.owner.id,
          name: group.owner.name,
          handle: group.owner.handle,
          avatar: group.owner.avatar,
          verified: group.owner.verified,
        },
        members: group.members.map((member) => ({
          id: member.user.id,
          name: member.user.name,
          handle: member.user.handle,
          avatar: member.user.avatar,
          verified: member.user.verified,
          role: member.role,
        })),
      },
    });
  }),
);

groupsRouter.post(
  '/groups/:id/join',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const group = await prisma.group.findUnique({ where: { id: req.params.id } });
    if (!group) throw new HttpError(404, 'Group not found.');
    const existing = await prisma.groupMember.findUnique({
      where: { groupId_userId: { groupId: group.id, userId: req.userId! } },
    });
    if (existing) {
      await prisma.$transaction([
        prisma.groupMember.delete({ where: { id: existing.id } }),
        prisma.group.update({ where: { id: group.id }, data: { membersCount: { decrement: 1 } } }),
      ]);
      return res.json({ joined: false });
    }
    await prisma.$transaction([
      prisma.groupMember.create({ data: { groupId: group.id, userId: req.userId! } }),
      prisma.group.update({ where: { id: group.id }, data: { membersCount: { increment: 1 } } }),
    ]);
    await notify({
      userId: group.ownerId,
      actorId: req.userId,
      type: 'group_join',
      text: `joined ${group.name}`,
      link: `/groups/${group.id}`,
    });
    res.json({ joined: true });
  }),
);
