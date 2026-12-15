import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../prisma';
import { requireAuth, type AuthRequest } from '../auth';
import { asyncHandler, HttpError, isVerifiedNow, notify, parseJson, validate } from '../utils';

export const verificationRouter = Router();

export const VERIFICATION_PLANS = {
  monthly: { key: 'monthly', label: 'Monthly', coins: 100, days: 30 },
  annual: { key: 'annual', label: 'Annual', coins: 1100, days: 365 },
} as const;

export type VerificationPlanKey = keyof typeof VERIFICATION_PLANS;

/** PlatformSetting key holding the eSewa QR / eSewa ID shown on the verify page. */
export const VERIFICATION_PAYMENT_KEY = 'verification_payment';
const DAY_MS = 24 * 60 * 60 * 1000;

export function verificationPlan(key: string) {
  return VERIFICATION_PLANS[key as VerificationPlanKey] ?? VERIFICATION_PLANS.monthly;
}

export function isUploadedProof(value: string): boolean {
  return /^\/media\/[A-Za-z0-9._-]{1,160}$/.test(value) || /^https:\/\/[^\s]+$/i.test(value);
}

async function paymentDetails() {
  const setting = await prisma.platformSetting.findUnique({
    where: { key: VERIFICATION_PAYMENT_KEY },
  });
  const value = parseJson<{ qr?: string; esewaId?: string; note?: string }>(setting?.value, {});
  return {
    qr: value.qr || '',
    esewaId: value.esewaId || '',
    note: value.note || 'Scan the eSewa QR, pay the verification fee, then upload the payment screenshot with your citizenship card.',
  };
}

const requestLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 8,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  keyGenerator: (req) => (req as AuthRequest).userId || req.ip || 'anonymous',
  message: { error: 'Too many verification attempts. Please wait an hour and try again.' },
});

verificationRouter.get(
  '/verification/status',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const [user, payment, requests] = await Promise.all([
      prisma.user.findUnique({
        where: { id: req.userId! },
        select: { verified: true, verifiedUntil: true, coins: true },
      }),
      paymentDetails(),
      prisma.verificationRequest.findMany({
        where: { userId: req.userId! },
        orderBy: { createdAt: 'desc' },
        take: 12,
      }),
    ]);
    if (!user) throw new HttpError(404, 'Account not found.');
    const pending = requests.find((request) => request.status === 'pending') || null;
    res.json({
      verified: isVerifiedNow(user),
      verifiedUntil: isVerifiedNow(user) ? user.verifiedUntil : null,
      coins: user.coins,
      plans: Object.values(VERIFICATION_PLANS),
      payment,
      pending,
      requests,
    });
  }),
);

const requestSchema = z.object({
  plan: z.enum(['monthly', 'annual']),
  paymentRef: z.string().trim().min(3, 'Enter the eSewa transaction code.').max(80),
  paymentProof: z
    .string()
    .trim()
    .min(1, 'Upload your eSewa payment screenshot.')
    .max(500)
    .refine(isUploadedProof, 'Upload the eSewa payment screenshot again.'),
  citizenshipImage: z
    .string()
    .trim()
    .min(1, 'Upload a photo of your citizenship card.')
    .max(500)
    .refine(isUploadedProof, 'Upload the citizenship card photo again.'),
  note: z.string().trim().max(300).optional(),
});

verificationRouter.post(
  '/verification/request',
  requireAuth,
  requestLimiter,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(requestSchema, req.body);
    const plan = verificationPlan(body.plan);

    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user) throw new HttpError(404, 'Account not found.');
    if (isVerifiedNow(user)) {
      throw new HttpError(409, 'Your profile is already verified. Renew after your current plan expires.');
    }

    const pending = await prisma.verificationRequest.findFirst({
      where: { userId: user.id, status: 'pending' },
    });
    if (pending) {
      throw new HttpError(409, 'Your verification request is already under review.');
    }

    if (user.coins < plan.coins) {
      throw new HttpError(
        402,
        `Not enough coins. ${plan.label} verification costs ${plan.coins.toLocaleString()} coins and you have ${user.coins.toLocaleString()}.`,
      );
    }

    const created = await prisma.$transaction(async (tx) => {
      // Conditional debit so two taps can never spend the same coins twice.
      const debit = await tx.user.updateMany({
        where: { id: user.id, coins: { gte: plan.coins } },
        data: {
          coins: { decrement: plan.coins },
          verificationSubmittedAt: new Date(),
        },
      });
      if (debit.count === 0) {
        throw new HttpError(402, 'Not enough coins for this verification plan.');
      }
      const request = await tx.verificationRequest.create({
        data: {
          userId: user.id,
          plan: plan.key,
          coins: plan.coins,
          paymentRef: body.paymentRef,
          paymentProof: body.paymentProof,
          citizenshipImage: body.citizenshipImage,
          note: body.note || '',
        },
      });
      await tx.coinTransaction.create({
        data: {
          userId: user.id,
          amount: -plan.coins,
          type: 'verification',
          note: `${plan.label} verification plan (${plan.coins.toLocaleString()} coins)`,
          refId: request.id,
        },
      });
      return request;
    });

    const refreshed = await prisma.user.findUnique({
      where: { id: user.id },
      select: { coins: true },
    });

    const staff = await prisma.user.findMany({
      where: { role: { in: ['admin', 'moderator'] } },
      select: { id: true },
    });
    await Promise.all(
      staff.map((member) =>
        notify({
          userId: member.id,
          actorId: user.id,
          type: 'verification',
          text: `${user.name} (@${user.handle}) paid ${plan.coins.toLocaleString()} coins for ${plan.label.toLowerCase()} verification.`,
          link: '/admin',
        }),
      ),
    );

    res.status(201).json({ request: created, coins: refreshed?.coins ?? user.coins - plan.coins });
  }),
);
