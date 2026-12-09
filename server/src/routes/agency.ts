import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { requireAuth, type AuthRequest } from '../auth';
import { asyncHandler, containsText, HttpError, notify, validate, weekStart } from '../utils';

export const agencyRouter = Router();

const TASKS = [
  { key: 'posts10', label: 'Upload 10 posts', description: 'Share 10 posts with your community this week.', target: 10, metric: 'posts' },
  { key: 'shorts2', label: 'Upload 2 shorts', description: 'Post two short videos this week.', target: 2, metric: 'reels' },
  { key: 'video1', label: 'Upload a video', description: 'Publish a long-form video this week.', target: 1, metric: 'videos' },
  { key: 'gifted100', label: 'Gifted 100 coins by someone', description: 'Receive at least 100 coins in gifts.', target: 100, metric: 'giftsReceived' },
  { key: 'gifting100', label: 'Gifting 100 coins to someone', description: 'Send at least 100 coins in gifts.', target: 100, metric: 'giftsSent' },
] as const;

const AGENCY_TARGET = 3500;
const MIN_CLAIM_POINTS = 2800;
const TASK_POINTS = 2;
const MAX_MEMBERS = 50;

async function taskState(userId: string) {
  const week = weekStart();
  const since = new Date(`${week}T00:00:00`);
  const [posts, reels, videos, giftsSent, giftsReceived, claims] = await Promise.all([
    prisma.post.count({ where: { authorId: userId, createdAt: { gte: since } } }),
    prisma.post.count({ where: { authorId: userId, type: 'reel', createdAt: { gte: since } } }),
    prisma.post.count({ where: { authorId: userId, type: 'video', createdAt: { gte: since } } }),
    prisma.giftTransaction.aggregate({
      where: { senderId: userId, createdAt: { gte: since } },
      _sum: { coins: true },
    }),
    prisma.giftTransaction.aggregate({
      where: { receiverId: userId, createdAt: { gte: since } },
      _sum: { coins: true },
    }),
    prisma.agencyTaskClaim.findMany({ where: { userId, weekStart: week } }),
  ]);
  const metrics: Record<string, number> = {
    posts,
    reels,
    videos,
    giftsSent: giftsSent._sum.coins || 0,
    giftsReceived: giftsReceived._sum.coins || 0,
  };
  const claimed = new Set(claims.map((claim) => claim.taskKey));
  return {
    week,
    tasks: TASKS.map((task) => {
      const progress = Math.min(metrics[task.metric], task.target);
      return {
        key: task.key,
        label: task.label,
        description: task.description,
        target: task.target,
        progress,
        claimed: claimed.has(task.key),
        claimable: !claimed.has(task.key) && metrics[task.metric] >= task.target,
        points: TASK_POINTS,
      };
    }),
    claimedCount: claims.length,
    pointsClaimed: claims.reduce((sum, claim) => sum + claim.points, 0),
  };
}

type MemberWithUser = {
  id: string;
  status: string;
  role: string;
  createdAt: Date;
  user: { id: string; name: string; handle: string; avatar: string | null; verified: boolean };
};

function serializeMember(member: MemberWithUser) {
  return {
    id: member.id,
    status: member.status,
    role: member.role,
    joinedAt: member.createdAt,
    user: {
      id: member.user.id,
      name: member.user.name,
      handle: member.user.handle,
      avatar: member.user.avatar,
      verified: member.user.verified,
    },
  };
}

async function membershipOf(agencyId: string, userId: string) {
  return prisma.agencyMember.findUnique({
    where: { agencyId_userId: { agencyId, userId } },
  });
}

async function canManage(agencyId: string, userId: string, ownerId: string) {
  if (ownerId === userId) return true;
  const member = await membershipOf(agencyId, userId);
  return Boolean(member && member.status === 'completed' && member.role === 'manager');
}

agencyRouter.get(
  '/agencies',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const q = String(req.query.q || '').trim();
    const agencies = await prisma.agency.findMany({
      where: q ? { OR: [{ name: containsText(q) }, { description: containsText(q) }] } : {},
      include: { owner: true, members: { where: { status: 'completed' } } },
      orderBy: [{ verified: 'desc' }, { points: 'desc' }],
      take: 40,
    });
    const memberships = await prisma.agencyMember.findMany({
      where: { userId: req.userId!, status: { in: ['pending', 'completed'] } },
    });
    const byAgency = new Map(memberships.map((member) => [member.agencyId, member]));
    res.json({
      agencies: agencies.map((agency) => ({
        id: agency.id,
        name: agency.name,
        description: agency.description,
        logo: agency.logo,
        verified: agency.verified,
        points: agency.points,
        membersCount: agency.members.length,
        membership: byAgency.has(agency.id)
          ? {
              status: byAgency.get(agency.id)!.status,
              role: byAgency.get(agency.id)!.role,
            }
          : null,
        owner: {
          id: agency.owner.id,
          name: agency.owner.name,
          handle: agency.owner.handle,
          avatar: agency.owner.avatar,
          verified: agency.owner.verified,
        },
      })),
      maxMembers: MAX_MEMBERS,
    });
  }),
);

agencyRouter.get(
  '/agencies/mine',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user) throw new HttpError(404, 'Account not found.');
    const agency = user.agencyId
      ? await prisma.agency.findUnique({
          where: { id: user.agencyId },
          include: {
            owner: true,
            members: { include: { user: true }, orderBy: { createdAt: 'asc' } },
          },
        })
      : null;
    if (!agency) {
      return res.json({
        agency: null,
        tasks: [],
        target: AGENCY_TARGET,
        minimumClaim: MIN_CLAIM_POINTS,
      });
    }
    const state = await taskState(user.id);
    const isOwner = agency.ownerId === user.id;
    const completed = agency.members.filter((member) => member.status === 'completed');
    const pending = agency.members.filter((member) => member.status === 'pending');
    const myMembership = agency.members.find((member) => member.userId === user.id);
    const canManageMembers = isOwner || myMembership?.role === 'manager';
    const canClaimWallet = isOwner && agency.points >= MIN_CLAIM_POINTS;
    const recentClaims = isOwner
      ? await prisma.agencyWalletClaim.findMany({
          where: { agencyId: agency.id },
          orderBy: { createdAt: 'desc' },
          take: 10,
        })
      : [];

    res.json({
      agency: {
        id: agency.id,
        name: agency.name,
        description: agency.description,
        logo: agency.logo,
        verified: agency.verified,
        points: agency.points,
        membersCount: completed.length,
        ownerId: agency.ownerId,
        isOwner,
        myRole: myMembership?.role || null,
        myStatus: myMembership?.status || null,
        canManageMembers,
        canClaimWallet,
        claimedAt: recentClaims[0]?.createdAt || null,
        wallet: { points: agency.points, npr: agency.points },
        members: completed.map((member) => serializeMember(member)),
        pendingMembers: canManageMembers
          ? pending.map((member) => serializeMember(member))
          : [],
        recentClaims,
      },
      tasks: state.tasks,
      week: state.week,
      target: AGENCY_TARGET,
      minimumClaim: MIN_CLAIM_POINTS,
      collectedPoints: isOwner ? agency.points : 0,
      pointsClaimedThisWeek: state.pointsClaimed,
    });
  }),
);

agencyRouter.get(
  '/agencies/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const agency = await prisma.agency.findUnique({
      where: { id: req.params.id },
      include: {
        owner: true,
        members: { include: { user: true }, orderBy: { createdAt: 'asc' } },
      },
    });
    if (!agency) throw new HttpError(404, 'Agency not found.');
    const myMembership = agency.members.find((member) => member.userId === req.userId);
    const isOwner = agency.ownerId === req.userId;
    const canManageMembers = isOwner || myMembership?.role === 'manager';
    const completed = agency.members.filter((member) => member.status === 'completed');
    const pending = agency.members.filter((member) => member.status === 'pending');
    res.json({
      agency: {
        id: agency.id,
        name: agency.name,
        description: agency.description,
        logo: agency.logo,
        verified: agency.verified,
        points: agency.points,
        membersCount: completed.length,
        isOwner,
        myRole: myMembership?.role || null,
        myStatus: myMembership?.status || null,
        canManageMembers,
        owner: {
          id: agency.owner.id,
          name: agency.owner.name,
          handle: agency.owner.handle,
          avatar: agency.owner.avatar,
          verified: agency.owner.verified,
        },
        members: completed.map((member) => serializeMember(member)),
        pendingMembers: canManageMembers ? pending.map((member) => serializeMember(member)) : [],
      },
    });
  }),
);

const agencyApplySchema = z.object({
  name: z.string().trim().min(3, 'Agency name must be at least 3 characters.').max(80),
  description: z.string().trim().min(10, 'Tell us a little about your agency.').max(600),
  logo: z.string().trim().max(500).optional(),
});

agencyRouter.post(
  '/agencies/apply',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(agencyApplySchema, req.body);
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user) throw new HttpError(404, 'Account not found.');
    if (user.agencyId) throw new HttpError(409, 'You are already part of an agency.');
    const existing = await prisma.agency.findUnique({ where: { ownerId: user.id } });
    if (existing) throw new HttpError(409, 'You already own an agency.');

    const agency = await prisma.$transaction(async (tx) => {
      const created = await tx.agency.create({
        data: {
          name: body.name,
          description: body.description,
          logo: body.logo,
          ownerId: user.id,
          membersCount: 1,
          members: { create: { userId: user.id, role: 'owner', status: 'completed' } },
        },
      });
      await tx.user.update({
        where: { id: user.id },
        data: { agencyId: created.id, agencyRole: 'owner' },
      });
      return created;
    });
    res.status(201).json({ agency });
  }),
);

agencyRouter.post(
  '/agencies/:id/join',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const agency = await prisma.agency.findUnique({
      where: { id: req.params.id },
      include: { members: { where: { status: 'completed' } } },
    });
    if (!agency) throw new HttpError(404, 'Agency not found.');
    if (agency.ownerId === req.userId) throw new HttpError(400, 'You already own this agency.');
    if (agency.members.length >= MAX_MEMBERS) throw new HttpError(409, 'This agency is full.');
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (user?.agencyId) throw new HttpError(409, 'Leave your current agency before joining another.');
    const existing = await prisma.agencyMember.findUnique({
      where: { agencyId_userId: { agencyId: agency.id, userId: req.userId! } },
    });
    if (existing) {
      if (existing.status === 'completed') throw new HttpError(409, 'You are already a member.');
      await prisma.agencyMember.delete({ where: { id: existing.id } });
      return res.json({ joined: false, pending: false });
    }
    await prisma.agencyMember.create({
      data: { agencyId: agency.id, userId: req.userId!, status: 'pending' },
    });
    await notify({
      userId: agency.ownerId,
      actorId: req.userId,
      type: 'agency_join',
      text: `requested to join ${agency.name}`,
      link: '/agency/mine',
    });
    res.status(201).json({ joined: true, pending: true });
  }),
);

agencyRouter.post(
  '/agencies/:id/members/:memberId/approve',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const agency = await prisma.agency.findUnique({ where: { id: req.params.id } });
    if (!agency) throw new HttpError(404, 'Agency not found.');
    if (!(await canManage(agency.id, req.userId!, agency.ownerId))) {
      throw new HttpError(403, 'Only the agency owner or a manager can approve members.');
    }
    const member = await prisma.agencyMember.findUnique({ where: { id: req.params.memberId } });
    if (!member || member.agencyId !== agency.id) throw new HttpError(404, 'Member not found.');
    if (member.status !== 'pending') throw new HttpError(409, 'This request has already been reviewed.');
    if (member.userId === agency.ownerId) throw new HttpError(400, 'The owner is already a member.');
    const user = await prisma.user.findUnique({ where: { id: member.userId } });
    if (user?.agencyId && user.agencyId !== agency.id) {
      throw new HttpError(409, 'This member already belongs to another agency.');
    }

    const completed = await prisma.agencyMember.count({
      where: { agencyId: agency.id, status: 'completed' },
    });
    if (completed >= MAX_MEMBERS) throw new HttpError(409, 'This agency is full.');

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.agencyMember.updateMany({
        where: { id: member.id, status: 'pending' },
        data: { status: 'completed' },
      });
      if (result.count === 0) throw new HttpError(409, 'This request has already been reviewed.');
      await tx.agency.update({
        where: { id: agency.id },
        data: { membersCount: { increment: 1 } },
      });
      await tx.user.update({
        where: { id: member.userId },
        data: { agencyId: agency.id, agencyRole: member.role === 'manager' ? 'manager' : 'member' },
      });
      return result;
    });
    if (updated.count === 0) throw new HttpError(409, 'This request has already been reviewed.');

    await notify({
      userId: member.userId,
      actorId: req.userId,
      type: 'agency_approved',
      text: `approved your membership in ${agency.name}`,
      link: '/agency/mine',
    });
    res.json({ ok: true });
  }),
);

agencyRouter.post(
  '/agencies/:id/members/:memberId/reject',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const agency = await prisma.agency.findUnique({ where: { id: req.params.id } });
    if (!agency) throw new HttpError(404, 'Agency not found.');
    if (!(await canManage(agency.id, req.userId!, agency.ownerId))) {
      throw new HttpError(403, 'Only the agency owner or a manager can review requests.');
    }
    const member = await prisma.agencyMember.findUnique({ where: { id: req.params.memberId } });
    if (!member || member.agencyId !== agency.id) throw new HttpError(404, 'Member not found.');
    if (member.status !== 'pending') throw new HttpError(409, 'This request has already been reviewed.');
    const removed = await prisma.agencyMember.deleteMany({ where: { id: member.id, status: 'pending' } });
    if (removed.count === 0) throw new HttpError(409, 'This request has already been reviewed.');
    await notify({
      userId: member.userId,
      actorId: req.userId,
      type: 'agency_rejected',
      text: `declined your request to join ${agency.name}`,
      link: `/agencies/${agency.id}`,
    });
    res.json({ ok: true });
  }),
);

const roleSchema = z.object({ role: z.enum(['member', 'manager']) });

agencyRouter.patch(
  '/agencies/:id/members/:memberId/role',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(roleSchema, req.body);
    const agency = await prisma.agency.findUnique({ where: { id: req.params.id } });
    if (!agency) throw new HttpError(404, 'Agency not found.');
    if (agency.ownerId !== req.userId) throw new HttpError(403, 'Only the owner can change roles.');
    const member = await prisma.agencyMember.findUnique({ where: { id: req.params.memberId } });
    if (!member || member.agencyId !== agency.id) throw new HttpError(404, 'Member not found.');
    if (member.status !== 'completed') throw new HttpError(400, 'Approve this member first.');
    if (member.userId === agency.ownerId) throw new HttpError(400, 'The owner role cannot be changed.');
    await prisma.$transaction([
      prisma.agencyMember.update({ where: { id: member.id }, data: { role: body.role } }),
      prisma.user.update({ where: { id: member.userId }, data: { agencyRole: body.role } }),
    ]);
    await notify({
      userId: member.userId,
      actorId: req.userId,
      type: 'agency_role',
      text: body.role === 'manager' ? `made you a manager of ${agency.name}` : `changed your role in ${agency.name}`,
      link: '/agency/mine',
    });
    res.json({ ok: true, role: body.role });
  }),
);

agencyRouter.delete(
  '/agencies/:id/members/:memberId',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const agency = await prisma.agency.findUnique({ where: { id: req.params.id } });
    if (!agency) throw new HttpError(404, 'Agency not found.');
    if (!(await canManage(agency.id, req.userId!, agency.ownerId))) {
      throw new HttpError(403, 'Only the agency owner or a manager can remove members.');
    }
    const member = await prisma.agencyMember.findUnique({ where: { id: req.params.memberId } });
    if (!member || member.agencyId !== agency.id) throw new HttpError(404, 'Member not found.');
    if (member.userId === agency.ownerId) throw new HttpError(400, 'The owner cannot be removed.');
    await prisma.$transaction(async (tx) => {
      await tx.agencyMember.delete({ where: { id: member.id } });
      if (member.status === 'completed') {
        await tx.agency.update({
          where: { id: agency.id },
          data: { membersCount: { decrement: 1 } },
        });
      }
      await tx.user.updateMany({
        where: { id: member.userId, agencyId: agency.id },
        data: { agencyId: null, agencyRole: null },
      });
    });
    await notify({
      userId: member.userId,
      actorId: req.userId,
      type: 'agency_removed',
      text: `removed you from ${agency.name}`,
      link: '/agency',
    });
    res.json({ ok: true });
  }),
);

agencyRouter.post(
  '/agencies/mine/leave',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user?.agencyId) throw new HttpError(400, 'You are not in an agency.');
    const agency = await prisma.agency.findUnique({ where: { id: user.agencyId } });
    if (!agency) throw new HttpError(404, 'Agency not found.');
    if (agency.ownerId === user.id) {
      throw new HttpError(400, 'The owner cannot leave. Disband the agency instead.');
    }
    await prisma.$transaction(async (tx) => {
      await tx.agencyMember.deleteMany({ where: { agencyId: agency.id, userId: user.id } });
      await tx.agency.update({
        where: { id: agency.id },
        data: { membersCount: { decrement: 1 } },
      });
      await tx.user.update({
        where: { id: user.id },
        data: { agencyId: null, agencyRole: null },
      });
    });
    await notify({
      userId: agency.ownerId,
      actorId: user.id,
      type: 'agency_left',
      text: `left ${agency.name}`,
      link: '/agency/mine',
    });
    res.json({ ok: true });
  }),
);

agencyRouter.delete(
  '/agencies/mine',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const agency = await prisma.agency.findFirst({ where: { ownerId: req.userId! } });
    if (!agency) throw new HttpError(404, 'You do not own an agency.');
    const memberIds = await prisma.agencyMember.findMany({
      where: { agencyId: agency.id, userId: { not: req.userId! } },
      select: { userId: true },
    });
    await prisma.$transaction(async (tx) => {
      await tx.user.updateMany({
        where: { agencyId: agency.id },
        data: { agencyId: null, agencyRole: null },
      });
      await tx.agencyMember.deleteMany({ where: { agencyId: agency.id } });
      await tx.agency.delete({ where: { id: agency.id } });
    });
    await Promise.all(
      memberIds.map((member) =>
        notify({
          userId: member.userId,
          actorId: req.userId,
          type: 'agency_disbanded',
          text: `${agency.name} was disbanded by the owner`,
          link: '/agency',
        }),
      ),
    );
    res.json({ ok: true });
  }),
);

agencyRouter.post(
  '/agencies/mine/tasks/:taskKey/claim',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user?.agencyId) throw new HttpError(400, 'Join an agency to claim daily task points.');
    const agency = await prisma.agency.findUnique({ where: { id: user.agencyId } });
    if (!agency) throw new HttpError(404, 'Agency not found.');
    const membership = await membershipOf(agency.id, user.id);
    if (membership?.status !== 'completed') {
      throw new HttpError(403, 'Your agency membership is still pending approval.');
    }
    const state = await taskState(user.id);
    const task = state.tasks.find((item) => item.key === req.params.taskKey);
    if (!task) throw new HttpError(404, 'Task not found.');
    if (task.claimed) throw new HttpError(409, 'You already claimed this task this week.');
    if (!task.claimable) throw new HttpError(400, 'Complete the task before claiming your points.');

    try {
      const [claim, updatedAgency] = await prisma.$transaction([
        prisma.agencyTaskClaim.create({
          data: { userId: user.id, taskKey: task.key, weekStart: state.week, points: TASK_POINTS },
        }),
        prisma.agency.update({
          where: { id: agency.id },
          data: { points: { increment: TASK_POINTS } },
        }),
      ]);
      res.json({ claim, points: updatedAgency.points, awarded: TASK_POINTS });
    } catch (error: any) {
      if (error?.code === 'P2002') {
        throw new HttpError(409, 'You already claimed this task this week.');
      }
      throw error;
    }
  }),
);

const walletClaimSchema = z.object({
  idempotencyKey: z.string().trim().min(6).max(100).optional(),
});

agencyRouter.post(
  '/agencies/mine/wallet/claim',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(walletClaimSchema, req.body ?? {});
    const agency = await prisma.agency.findFirst({ where: { ownerId: req.userId! } });
    if (!agency) throw new HttpError(404, 'Only agency owners can claim the agency wallet.');

    if (body.idempotencyKey) {
      const previous = await prisma.agencyWalletClaim.findFirst({
        where: { agencyId: agency.id, idempotencyKey: body.idempotencyKey },
      });
      if (previous) {
        return res.json({
          claimed: previous.points,
          amount: previous.amount,
          points: agency.points,
          claim: previous,
          replayed: true,
        });
      }
    }

    if (agency.points < MIN_CLAIM_POINTS) {
      throw new HttpError(
        400,
        `You need at least ${MIN_CLAIM_POINTS} points to claim. Your agency has ${agency.points}.`,
      );
    }
    const points = agency.points;
    const amount = points;

    try {
      const claim = await prisma.$transaction(async (tx) => {
        const reserved = await tx.agency.updateMany({
          where: { id: agency.id, points: { gte: points } },
          data: { points: { decrement: points } },
        });
        if (reserved.count === 0) {
          throw new HttpError(409, 'The agency wallet changed. Try the claim again.');
        }
        const created = await tx.agencyWalletClaim.create({
          data: {
            agencyId: agency.id,
            ownerId: req.userId!,
            points,
            amount,
            idempotencyKey: body.idempotencyKey,
          },
        });
        await tx.user.update({
          where: { id: req.userId! },
          data: { balance: { increment: amount } },
        });
        await tx.walletTransaction.create({
          data: {
            userId: req.userId!,
            type: 'agency',
            title: `Agency wallet claim — ${agency.name}`,
            amount,
            status: 'completed',
            refId: created.id,
          },
        });
        return created;
      });
      res.json({ claimed: points, amount, points: 0, claim });
    } catch (error: any) {
      if (error?.code === 'P2002' && body.idempotencyKey) {
        const previous = await prisma.agencyWalletClaim.findFirst({
          where: { agencyId: agency.id, idempotencyKey: body.idempotencyKey },
        });
        if (previous) {
          return res.json({
            claimed: previous.points,
            amount: previous.amount,
            points: (await prisma.agency.findUnique({ where: { id: agency.id } }))?.points ?? 0,
            claim: previous,
            replayed: true,
          });
        }
      }
      throw error;
    }
  }),
);

agencyRouter.get(
  '/agencies/mine/wallet/claims',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const agency = await prisma.agency.findFirst({ where: { ownerId: req.userId! } });
    if (!agency) return res.json({ claims: [] });
    const claims = await prisma.agencyWalletClaim.findMany({
      where: { agencyId: agency.id },
      orderBy: { createdAt: 'desc' },
      take: 20,
    });
    res.json({ claims });
  }),
);
