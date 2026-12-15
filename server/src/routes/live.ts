import { Router } from 'express';
import { AccessToken, RoomServiceClient } from 'livekit-server-sdk';
import { z } from 'zod';
import { env } from '../env';
import { prisma } from '../prisma';
import { requireAuth, type AuthRequest } from '../auth';
import { asyncHandler, HttpError, validate } from '../utils';

export const liveRouter = Router();

const livekitReady = Boolean(
  env.livekit.url && env.livekit.apiKey && env.livekit.apiSecret,
);
const livekitHost = env.livekit.url.replace(/^ws/, 'http');
const roomService = livekitReady
  ? new RoomServiceClient(livekitHost, env.livekit.apiKey, env.livekit.apiSecret)
  : null;

const hostSelect = {
  id: true,
  name: true,
  handle: true,
  avatar: true,
  verified: true,
} as const;

const roomName = (id: string) => `sathi-live-${id}`;

function requireLivekit() {
  if (!livekitReady) {
    throw new HttpError(503, 'Live video is not switched on for this server yet.');
  }
}

async function viewerCount(id: string) {
  if (!roomService) return 0;
  try {
    const participants = await roomService.listParticipants(roomName(id));
    return participants.length;
  } catch {
    return 0;
  }
}

function serializeRoom(room: {
  id: string;
  title: string;
  status: string;
  startedAt: Date;
  endedAt: Date | null;
  host: { id: string; name: string; handle: string; avatar: string | null; verified: boolean };
}, viewers: number, isHost: boolean) {
  return {
    id: room.id,
    title: room.title,
    status: room.status,
    startedAt: room.startedAt,
    endedAt: room.endedAt,
    viewerCount: viewers,
    isHost,
    host: room.host,
  };
}

async function joinInfo(
  room: { id: string },
  userId: string,
  isHost: boolean,
) {
  requireLivekit();
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, name: true, handle: true, avatar: true },
  });
  if (!user) throw new HttpError(401, 'Please sign in again.');

  const token = new AccessToken(env.livekit.apiKey, env.livekit.apiSecret, {
    identity: user.id,
    name: user.name,
    ttl: '2h',
    metadata: JSON.stringify({
      handle: user.handle,
      avatar: user.avatar || '',
      host: isHost,
    }),
  });
  token.addGrant({
    roomJoin: true,
    room: roomName(room.id),
    canPublish: isHost,
    canSubscribe: true,
    canPublishData: true,
  });

  return {
    token: await token.toJwt(),
    url: env.livekit.url,
    isHost,
  };
}

export type LiveEligibility = {
  allowed: boolean;
  tier: string;
  tierName: string;
  liveUnlocked: boolean;
  reason: string;
};

const LIVE_TIERS = ['rising', 'active', 'professional'] as const;

/** Live is for approved Rising Creator tier and above, or anyone an admin unlocks. */
export function liveEligibility(user: {
  role?: string | null;
  monetizationStatus?: string | null;
  monetizationTier?: string | null;
  liveUnlocked?: boolean | null;
}): LiveEligibility {
  const tier = user.monetizationTier || 'none';
  const liveUnlocked = Boolean(user.liveUnlocked);
  if (user.role === 'admin') {
    return { allowed: true, tier, tierName: tier === 'none' ? 'Admin' : tier, liveUnlocked, reason: '' };
  }
  if (liveUnlocked) {
    return {
      allowed: true,
      tier,
      tierName: tier === 'none' ? 'Unlocked by Sathi' : tier,
      liveUnlocked,
      reason: '',
    };
  }
  if (user.monetizationStatus === 'active' && (LIVE_TIERS as readonly string[]).includes(tier)) {
    return { allowed: true, tier, tierName: tier, liveUnlocked, reason: '' };
  }
  return {
    allowed: false,
    tier,
    tierName: tier,
    liveUnlocked,
    reason:
      user.monetizationStatus === 'active'
        ? 'Live is available for the Rising Creator tier and above.'
        : 'Go Live opens for approved Rising Creator members. Apply for creator monetization, or ask Sathi support to unlock your Live.',
  };
}

liveRouter.get(
  '/live/eligibility',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.userId! },
      select: {
        role: true,
        monetizationStatus: true,
        monetizationTier: true,
        liveUnlocked: true,
      },
    });
    if (!user) throw new HttpError(404, 'Account not found.');
    res.json({ ...liveEligibility(user), livekitConfigured: livekitReady });
  }),
);

liveRouter.get(
  '/live/rooms',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const now = new Date();
    // Abandoned broadcasts (app killed, network gone) must not sit in the
    // "live now" list forever.
    await prisma.liveRoom.updateMany({
      where: { status: 'live', startedAt: { lt: new Date(now.getTime() - 6 * 60 * 60 * 1000) } },
      data: { status: 'ended', endedAt: now },
    });

    const stored = await prisma.liveRoom.findMany({
      where: { status: 'live' },
      orderBy: { startedAt: 'desc' },
      take: 30,
      include: { host: { select: hostSelect } },
    });

    let listed = false;
    const counts = new Map<string, number>();
    if (roomService) {
      try {
        const active = await roomService.listRooms();
        for (const room of active) counts.set(room.name, room.numParticipants);
        listed = true;
      } catch {
        listed = false;
      }
    }

    const rooms = stored
      .filter((room) => !listed || counts.has(roomName(room.id)))
      .map((room) => serializeRoom(room, counts.get(roomName(room.id)) || 0, room.hostId === req.userId));

    res.json({ rooms, livekitConfigured: livekitReady });
  }),
);

liveRouter.get(
  '/live/rooms/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const room = await prisma.liveRoom.findUnique({
      where: { id: req.params.id },
      include: { host: { select: hostSelect } },
    });
    if (!room) throw new HttpError(404, 'This live does not exist.');
    if (room.status !== 'live') throw new HttpError(410, 'This live has ended.');

    res.json({
      room: serializeRoom(room, await viewerCount(room.id), room.hostId === req.userId),
      livekitConfigured: livekitReady,
    });
  }),
);

liveRouter.post(
  '/live/rooms',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    requireLivekit();
    const body = validate(
      z.object({ title: z.string().trim().min(3, 'Give your live a short title.').max(80) }),
      req.body,
    );

    const host = await prisma.user.findUnique({
      where: { id: req.userId! },
      select: {
        role: true,
        monetizationStatus: true,
        monetizationTier: true,
        liveUnlocked: true,
      },
    });
    if (!host) throw new HttpError(404, 'Account not found.');
    const eligibility = liveEligibility(host);
    if (!eligibility.allowed) {
      throw new HttpError(403, eligibility.reason);
    }

    // One live per host. Close anything left over before starting the new one.
    const previous = await prisma.liveRoom.findMany({
      where: { hostId: req.userId!, status: 'live' },
      select: { id: true },
    });
    if (previous.length) {
      await prisma.liveRoom.updateMany({
        where: { id: { in: previous.map((room) => room.id) } },
        data: { status: 'ended', endedAt: new Date() },
      });
      await Promise.all(
        previous.map((room) => roomService!.deleteRoom(roomName(room.id)).catch(() => undefined)),
      );
    }

    const room = await prisma.liveRoom.create({
      data: { hostId: req.userId!, title: body.title },
      include: { host: { select: hostSelect } },
    });

    try {
      await roomService!.createRoom({
        name: roomName(room.id),
        emptyTimeout: 300,
        maxParticipants: 100,
        metadata: JSON.stringify({ title: room.title, hostId: room.hostId }),
      });
    } catch {
      await prisma.liveRoom.delete({ where: { id: room.id } }).catch(() => undefined);
      throw new HttpError(502, 'Could not start the live room. Please try again.');
    }

    res.status(201).json({
      room: serializeRoom(room, 1, true),
      ...(await joinInfo(room, req.userId!, true)),
    });
  }),
);

liveRouter.post(
  '/live/rooms/:id/join',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const room = await prisma.liveRoom.findUnique({
      where: { id: req.params.id },
      select: { id: true, hostId: true, status: true },
    });
    if (!room) throw new HttpError(404, 'This live does not exist.');
    if (room.status !== 'live') throw new HttpError(410, 'This live has ended.');

    res.json(await joinInfo(room, req.userId!, room.hostId === req.userId));
  }),
);

liveRouter.post(
  '/live/rooms/:id/end',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const room = await prisma.liveRoom.findUnique({
      where: { id: req.params.id },
      select: { id: true, hostId: true, status: true, peakViewers: true },
    });
    if (!room) throw new HttpError(404, 'This live does not exist.');

    const staff = req.userRole === 'admin' || req.userRole === 'moderator';
    if (room.hostId !== req.userId && !staff) {
      throw new HttpError(403, 'Only the host can end this live.');
    }

    const viewers = await viewerCount(room.id);
    if (roomService) {
      await roomService.deleteRoom(roomName(room.id)).catch(() => undefined);
    }
    await prisma.liveRoom.update({
      where: { id: room.id },
      data: {
        status: 'ended',
        endedAt: new Date(),
        peakViewers: Math.max(room.peakViewers, viewers),
      },
    });

    res.json({ ok: true });
  }),
);

/* ── Admin live controls (mounted inside adminRouter) ──────────────────── */

export async function adminListLiveRooms() {
  const now = new Date();
  await prisma.liveRoom.updateMany({
    where: { status: 'live', startedAt: { lt: new Date(now.getTime() - 6 * 60 * 60 * 1000) } },
    data: { status: 'ended', endedAt: now },
  });
  const rooms = await prisma.liveRoom.findMany({
    orderBy: [{ status: 'asc' }, { startedAt: 'desc' }],
    take: 100,
    include: { host: { select: { ...hostSelect, email: true } } },
  });
  let counts: Map<string, number> | null = null;
  if (roomService) {
    try {
      const active = await roomService.listRooms();
      counts = new Map(active.map((room) => [room.name, room.numParticipants]));
    } catch {
      counts = null;
    }
  }
  return rooms.map((room) => ({
    id: room.id,
    title: room.title,
    status: room.status,
    startedAt: room.startedAt,
    endedAt: room.endedAt,
    peakViewers: room.peakViewers,
    viewerCount: counts?.get(roomName(room.id)) ?? 0,
    host: room.host,
  }));
}

export async function adminEndLiveRoom(id: string) {
  const room = await prisma.liveRoom.findUnique({ where: { id } });
  if (!room) throw new HttpError(404, 'Live room not found.');
  const viewers = await viewerCount(room.id);
  if (roomService) await roomService.deleteRoom(roomName(room.id)).catch(() => undefined);
  return prisma.liveRoom.update({
    where: { id: room.id },
    data: {
      status: 'ended',
      endedAt: room.endedAt || new Date(),
      peakViewers: Math.max(room.peakViewers, viewers),
    },
  });
}

export async function adminRemoveLiveParticipant(id: string, identity: string) {
  requireLivekit();
  await roomService!.removeParticipant(roomName(id), identity);
  return { ok: true };
}
