import type { NextFunction, Request, Response } from 'express';
import { ZodError, type ZodSchema } from 'zod';
import { prisma } from './prisma';
import { emitToUser } from './realtime';

export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
) {
  return (req: Request, res: Response, next: NextFunction) => {
    fn(req, res, next).catch(next);
  };
}

export function validate<T>(schema: ZodSchema<T>, data: unknown): T {
  try {
    return schema.parse(data);
  } catch (error) {
    if (error instanceof ZodError) {
      throw new HttpError(400, error.issues[0]?.message || 'Invalid input.');
    }
    throw error;
  }
}

export function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

/**
 * Case-insensitive `contains` on Postgres, plain `contains` on SQLite.
 * Prisma's SQLite connector does not support the `mode` option.
 */
export function containsText(value: string): any {
  const postgres = (process.env.DATABASE_URL || '').startsWith('postgres');
  return postgres ? { contains: value, mode: 'insensitive' } : { contains: value };
}

export function weekStart(date = new Date()): string {
  const d = new Date(date);
  const day = d.getDay();
  const diff = (day + 6) % 7; // Monday as start
  d.setDate(d.getDate() - diff);
  d.setHours(0, 0, 0, 0);
  return d.toISOString().slice(0, 10);
}

export const AVATARS = [
  '/media/avatars/a1.svg',
  '/media/avatars/a2.svg',
  '/media/avatars/a3.svg',
  '/media/avatars/a4.svg',
  '/media/avatars/a5.svg',
  '/media/avatars/a6.svg',
  '/media/avatars/a7.svg',
  '/media/avatars/a8.svg',
];

export function avatarFor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return AVATARS[hash % AVATARS.length];
}

/** A blue check is only active until its paid subscription expiry. */
export function isVerifiedNow(user: { verified?: boolean | null; verifiedUntil?: Date | string | null } | null | undefined): boolean {
  if (!user?.verified) return false;
  if (!user.verifiedUntil) return true;
  return new Date(user.verifiedUntil).getTime() > Date.now();
}

export function publicUser(user: any, viewerId?: string) {
  const self = viewerId === user.id;
  const verified = isVerifiedNow(user);
  return {
    id: user.id,
    name: user.name,
    handle: user.handle,
    bio: user.bio,
    links: user.links,
    avatar: user.avatar,
    cover: user.cover ?? null,
    verified,
    verifiedUntil: verified ? user.verifiedUntil : null,
    role: user.role,
    district: user.district,
    followersCount: user.followersCount,
    followingCount: user.followingCount,
    postsCount: user.postsCount,
    isFreelancer: user.isFreelancer,
    freelancerProfile: parseJson(user.freelancerProfile, null),
    loaderStatus: user.loaderStatus,
    loaderCode: user.loaderCode,
    isMoneyLoader: user.loaderStatus === 'approved',
    monetizationStatus: user.monetizationStatus,
    monetizationTier: user.monetizationTier,
    liveUnlocked: Boolean(user.liveUnlocked),
    agencyId: user.agencyId,
    agencyRole: user.agencyRole,
    createdAt: user.createdAt,
    ...(self
      ? {
          email: user.email,
          phone: user.phone ?? '',
          coins: user.coins,
          balance: user.balance,
          deactivatedAt: user.deactivatedAt ?? null,
          deletionScheduledAt: user.deletionScheduledAt ?? null,
          privacy: user.privacy,
          whoCanFollow: user.whoCanFollow,
          whoCanMessage: user.whoCanMessage,
          whoCanComment: user.whoCanComment,
          activityStatus: user.activityStatus,
          notificationPrefs: parseJson(user.notificationPrefs, {}),
          restricted: Boolean(user.restricted),
          restrictedReason: user.restrictedReason ?? null,
          restrictedAt: user.restrictedAt ?? null,
        }
      : {}),
  };
}

export function authorOf(user: any) {
  return {
    id: user.id,
    name: user.name,
    handle: user.handle,
    avatar: user.avatar,
    verified: isVerifiedNow(user),
  };
}

export function serializePost(
  post: any,
  viewerId?: string,
  likedPostIds?: Set<string>,
  savedPostIds?: Set<string>,
) {
  return {
    id: post.id,
    type: post.type,
    content: post.content,
    image: post.image,
    visibility: post.visibility,
    hashtags: post.hashtags ? post.hashtags.split(',').filter(Boolean) : [],
    likesCount: post.likesCount,
    commentsCount: post.commentsCount,
    sharesCount: post.sharesCount,
    viewsCount: post.viewsCount,
    savesCount: post.savesCount ?? 0,
    createdAt: post.createdAt,
    author: post.author ? authorOf(post.author) : undefined,
    liked: likedPostIds ? likedPostIds.has(post.id) : false,
    saved: savedPostIds ? savedPostIds.has(post.id) : false,
    comments: post.comments
      ? post.comments.map((comment: any) => ({
          id: comment.id,
          content: comment.content,
          createdAt: comment.createdAt,
          user: authorOf(comment.user),
        }))
      : undefined,
  };
}

/** Maps a notification type to the preference toggle shown in the app. */
const NOTIFICATION_PREF: Record<string, string> = {
  like: 'likes',
  comment: 'comments',
  follow: 'follows',
  friend_request: 'friendRequests',
  friend_accept: 'friendRequests',
  group_join: 'groupMessages',
  gift: 'gifts',
  gift_sent: 'gifts',
  withdrawal: 'withdrawals',
  monetization: 'monetization',
  agency: 'agency',
  agency_join: 'agency',
  agency_approved: 'agency',
  job_application: 'jobs',
  job_status: 'jobs',
  gig_inquiry: 'jobs',
  order: 'payments',
};

export async function notify(params: {
  userId: string;
  actorId?: string;
  type: string;
  text: string;
  link?: string;
}) {
  if (params.actorId && params.actorId === params.userId) return;
  const [recipient, actor] = await Promise.all([
    prisma.user.findUnique({
      where: { id: params.userId },
      select: { notificationPrefs: true },
    }),
    params.actorId
      ? prisma.user.findUnique({
          where: { id: params.actorId },
          select: { id: true, name: true, handle: true, avatar: true, verified: true },
        })
      : Promise.resolve(null),
  ]);
  if (!recipient) return;

  const prefKey = NOTIFICATION_PREF[params.type];
  if (prefKey) {
    const prefs = parseJson<Record<string, boolean>>(recipient.notificationPrefs, {});
    if (prefs[prefKey] === false) return;
  }

  const notification = await prisma.notification.create({
    data: {
      userId: params.userId,
      actorId: params.actorId,
      type: params.type,
      text: params.text,
      link: params.link,
    },
  });

  const unread = await prisma.notification.count({
    where: { userId: params.userId, read: false },
  });
  emitToUser(params.userId, 'notification:new', {
    id: notification.id,
    type: notification.type,
    text: notification.text,
    link: notification.link,
    createdAt: notification.createdAt,
    unread,
    actor: actor
      ? {
          id: actor.id,
          name: actor.name,
          handle: actor.handle,
          avatar: actor.avatar,
          verified: actor.verified,
        }
      : null,
  });
}

export async function getLikedPostIds(viewerId: string | undefined, postIds: string[]) {
  if (!viewerId || postIds.length === 0) return new Set<string>();
  const likes = await prisma.like.findMany({
    where: { userId: viewerId, postId: { in: postIds } },
    select: { postId: true },
  });
  return new Set(likes.map((like) => like.postId));
}

export async function getSavedPostIds(viewerId: string | undefined, postIds: string[]) {
  if (!viewerId || postIds.length === 0) return new Set<string>();
  const saves = await prisma.savedPost.findMany({
    where: { userId: viewerId, postId: { in: postIds } },
    select: { postId: true },
  });
  return new Set(saves.map((save) => save.postId));
}

export function safeHandle(handle: string) {
  return handle.toLowerCase().replace(/^@/, '').replace(/[^a-z0-9._]/g, '');
}
