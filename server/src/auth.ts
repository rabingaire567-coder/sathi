import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { env } from './env';
import { prisma } from './prisma';

export interface AuthRequest extends Request {
  userId?: string;
  userRole?: string;
  userRestricted?: boolean;
  userRestrictedReason?: string | null;
}

export function signToken(userId: string): string {
  return jwt.sign({ sub: userId }, env.jwtSecret, { expiresIn: '30d' });
}

function readToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (header?.startsWith('Bearer ')) return header.slice(7);
  const cookie = req.headers.cookie
    ?.split(';')
    .map((part) => part.trim())
    .find((part) => part.startsWith('sathi_token='));
  return cookie ? decodeURIComponent(cookie.split('=')[1]) : null;
}

export async function attachUser(req: AuthRequest, _res: Response, next: NextFunction) {
  const token = readToken(req);
  if (!token) return next();
  try {
    const payload = jwt.verify(token, env.jwtSecret) as { sub: string };
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        role: true,
        restricted: true,
        restrictedReason: true,
        deactivatedAt: true,
        deletionScheduledAt: true,
      },
    });
    // Deactivated or deletion-scheduled accounts lose API access immediately.
    if (user && !user.deactivatedAt && !user.deletionScheduledAt) {
      req.userId = user.id;
      req.userRole = user.role;
      req.userRestricted = user.restricted;
      req.userRestrictedReason = user.restrictedReason;
    }
  } catch {
    // Invalid/expired token: treat as anonymous.
  }
  next();
}

export function requireAuth(req: AuthRequest, res: Response, next: NextFunction) {
  if (!req.userId) {
    return res.status(401).json({ error: 'Please sign in to continue.' });
  }
  next();
}

export function requireAdmin(req: AuthRequest, res: Response, next: NextFunction) {
  if (req.userRole !== 'admin') {
    return res.status(403).json({ error: 'Admin access required.' });
  }
  next();
}

export function requireStaff(req: AuthRequest, res: Response, next: NextFunction) {
  if (req.userRole !== 'admin' && req.userRole !== 'moderator') {
    return res.status(403).json({ error: 'Moderator access required.' });
  }
  next();
}
