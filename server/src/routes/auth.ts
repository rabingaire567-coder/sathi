import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import rateLimit from 'express-rate-limit';
import { prisma } from '../prisma';
import { env } from '../env';
import { verifyGoogleAccessToken, verifyGoogleIdToken } from '../google';
import { requireAuth, signToken, type AuthRequest } from '../auth';
import {
  asyncHandler,
  avatarFor,
  HttpError,
  parseJson,
  publicUser,
  safeHandle,
  validate,
} from '../utils';

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 40,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again in a few minutes.' },
});

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Please enter your full name.').max(60),
  email: z.string().trim().email('Please enter a valid email.'),
  handle: z
    .string()
    .trim()
    .min(3, 'Handle must be at least 3 characters.')
    .max(20)
    .regex(/^[a-zA-Z0-9._]+$/, 'Handle can only contain letters, numbers, dots and underscores.'),
  password: z.string().min(8, 'Password must be at least 8 characters.'),
});

authRouter.post(
  '/register',
  authLimiter,
  asyncHandler(async (req, res) => {
    const body = validate(registerSchema, req.body);
    const email = body.email.toLowerCase();
    const handle = safeHandle(body.handle);
    const existing = await prisma.user.findFirst({
      where: { OR: [{ email }, { handle }] },
      select: { email: true, handle: true },
    });
    if (existing?.email === email) throw new HttpError(409, 'An account with this email already exists.');
    if (existing?.handle === handle) throw new HttpError(409, 'That handle is already taken.');

    const user = await prisma.user.create({
      data: {
        name: body.name,
        email,
        handle,
        passwordHash: await bcrypt.hash(body.password, 10),
        avatar: avatarFor(handle),
        bio: 'New on Sathi',
        notificationPrefs: JSON.stringify({
          likes: true,
          comments: true,
          follows: true,
          gifts: true,
          messages: true,
          jobs: true,
          product: false,
        }),
      },
    });
    const token = signToken(user.id);
    res.status(201).json({ token, user: publicUser(user, user.id) });
  }),
);

const loginSchema = z.object({
  email: z.string().trim().min(1, 'Enter your email or handle.'),
  password: z.string().min(1, 'Enter your password.'),
});

authRouter.post(
  '/login',
  authLimiter,
  asyncHandler(async (req, res) => {
    const body = validate(loginSchema, req.body);
    const identifier = body.email.trim().toLowerCase().replace(/^@/, '');
    const user = await prisma.user.findFirst({
      where: { OR: [{ email: identifier }, { handle: identifier }] },
    });
    if (!user || !(await bcrypt.compare(body.password, user.passwordHash))) {
      throw new HttpError(401, 'Incorrect email or password.');
    }
    const token = signToken(user.id);
    res.json({ token, user: publicUser(user, user.id) });
  }),
);

async function uniqueHandle(seed: string) {
  let base = safeHandle(seed).slice(0, 20);
  if (base.length < 3) base = `sathi${Math.floor(100 + Math.random() * 900)}`;
  let candidate = base;
  let suffix = 1;
  while (
    await prisma.user.findUnique({ where: { handle: candidate }, select: { id: true } })
  ) {
    const tail = String(suffix++);
    candidate = `${base.slice(0, 20 - tail.length)}${tail}`;
  }
  return candidate;
}

interface GoogleProfileInput {
  email: string;
  name?: string;
  picture?: string;
  googleId: string;
}

/**
 * Creates or links an account for a verified Google identity. Email is the
 * merge key, so someone who registered with a password can later use Google
 * and keep the same Sathi account.
 */
async function upsertGoogleUser(profile: GoogleProfileInput) {
  let user = await prisma.user.findFirst({
    where: { OR: [{ googleId: profile.googleId }, { email: profile.email }] },
  });

  if (user?.googleId && user.googleId !== profile.googleId) {
    throw new HttpError(409, 'This email is already linked to a different Google account.');
  }

  let created = false;
  if (!user) {
    const handle = await uniqueHandle(profile.email.split('@')[0] || 'sathi');
    user = await prisma.user.create({
      data: {
        name: (profile.name || '').trim() || profile.email.split('@')[0],
        email: profile.email,
        handle,
        googleId: profile.googleId,
        passwordHash: await bcrypt.hash(randomUUID(), 10),
        avatar: profile.picture || avatarFor(handle),
        bio: 'New on Sathi',
        notificationPrefs: JSON.stringify({
          likes: true,
          comments: true,
          follows: true,
          gifts: true,
          messages: true,
          jobs: true,
          product: false,
        }),
      },
    });
    created = true;
  } else {
    const data: Record<string, unknown> = {};
    if (!user.googleId) data.googleId = profile.googleId;
    if (!user.avatar && profile.picture) data.avatar = profile.picture;
    if (Object.keys(data).length > 0) {
      user = await prisma.user.update({ where: { id: user.id }, data });
    }
  }

  return { user, created };
}

authRouter.get('/google/config', (_req, res) => {
  res.json({
    enabled: env.google.clientIds.length > 0,
    clientId: env.google.clientIds[0] || null,
  });
});

const googleSchema = z
  .object({
    idToken: z.string().trim().min(20).optional(),
    accessToken: z.string().trim().min(20).optional(),
  })
  .refine((value) => Boolean(value.idToken || value.accessToken), {
    message: 'Missing Google credential.',
  });

authRouter.post(
  '/google',
  authLimiter,
  asyncHandler(async (req, res) => {
    const body = validate(googleSchema, req.body);
    const profile = body.idToken
      ? await verifyGoogleIdToken(body.idToken)
      : await verifyGoogleAccessToken(body.accessToken!);

    const { user, created } = await upsertGoogleUser({
      email: profile.email,
      name: profile.name,
      picture: profile.picture,
      googleId: profile.sub,
    });

    const token = signToken(user.id);
    res.status(created ? 201 : 200).json({
      token,
      user: publicUser(user, user.id),
      isNew: created,
    });
  }),
);

authRouter.get(
  '/me',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user) throw new HttpError(404, 'Account not found.');

    const [notifications, messages, requests, unreadConversations] = await Promise.all([
      prisma.notification.count({ where: { userId: user.id, read: false } }),
      prisma.message.count({
        where: {
          readAt: null,
          senderId: { not: user.id },
          conversation: { members: { some: { userId: user.id } } },
        },
      }),
      prisma.friendRequest.count({ where: { toId: user.id, status: 'pending' } }),
      prisma.conversationMember.count({
        where: {
          userId: user.id,
          conversation: { messages: { some: { readAt: null, senderId: { not: user.id } } } },
        },
      }),
    ]);

    res.json({
      user: publicUser(user, user.id),
      badges: {
        notifications,
        messages,
        friendRequests: requests,
        unreadConversations,
      },
    });
  }),
);

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  handle: z.string().trim().min(3).max(20).optional(),
  bio: z.string().trim().max(600).optional(),
  links: z.string().trim().max(300).optional(),
  avatar: z.string().trim().max(500).optional(),
  district: z.string().trim().max(60).optional(),
});

authRouter.patch(
  '/me',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(updateProfileSchema, req.body);
    const data: Record<string, unknown> = { ...body };
    if (body.handle) {
      const handle = safeHandle(body.handle);
      const taken = await prisma.user.findFirst({
        where: { handle, id: { not: req.userId! } },
      });
      if (taken) throw new HttpError(409, 'That handle is already taken.');
      data.handle = handle;
    }
    const user = await prisma.user.update({ where: { id: req.userId! }, data });
    res.json({ user: publicUser(user, user.id) });
  }),
);

const preferencesSchema = z.object({
  privacy: z.enum(['public', 'private']).optional(),
  whoCanFollow: z.enum(['everyone', 'friends', 'nobody']).optional(),
  whoCanMessage: z.enum(['everyone', 'friends', 'nobody']).optional(),
  whoCanComment: z.enum(['everyone', 'friends', 'nobody']).optional(),
  activityStatus: z.boolean().optional(),
  notificationPrefs: z.record(z.boolean()).optional(),
});

authRouter.patch(
  '/me/preferences',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(preferencesSchema, req.body);
    const user = await prisma.user.update({
      where: { id: req.userId! },
      data: {
        ...(body.privacy ? { privacy: body.privacy } : {}),
        ...(body.whoCanFollow ? { whoCanFollow: body.whoCanFollow } : {}),
        ...(body.whoCanMessage ? { whoCanMessage: body.whoCanMessage } : {}),
        ...(body.whoCanComment ? { whoCanComment: body.whoCanComment } : {}),
        ...(body.activityStatus !== undefined ? { activityStatus: body.activityStatus } : {}),
        ...(body.notificationPrefs
          ? { notificationPrefs: JSON.stringify(body.notificationPrefs) }
          : {}),
      },
    });
    res.json({ user: publicUser(user, user.id) });
  }),
);

authRouter.delete(
  '/me',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const password = String(req.body?.password || '');
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user) throw new HttpError(404, 'Account not found.');
    if (user.role === 'admin') throw new HttpError(400, 'Admin accounts cannot be deleted from the app.');
    if (!(await bcrypt.compare(password, user.passwordHash))) {
      throw new HttpError(401, 'Password is incorrect.');
    }
    await prisma.user.delete({ where: { id: user.id } });
    res.json({ ok: true });
  }),
);

authRouter.get(
  '/me/preferences',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user) throw new HttpError(404, 'Account not found.');
    res.json({
      privacy: user.privacy,
      whoCanFollow: user.whoCanFollow,
      whoCanMessage: user.whoCanMessage,
      whoCanComment: user.whoCanComment,
      activityStatus: user.activityStatus,
      notificationPrefs: parseJson(user.notificationPrefs, {}),
    });
  }),
);
