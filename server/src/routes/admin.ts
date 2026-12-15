import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { requireAdmin, requireAuth, requireStaff, type AuthRequest } from '../auth';
import { asyncHandler, containsText, HttpError, notify, parseJson, safeHandle, validate } from '../utils';
import { LOADER_RETAIL_RATE, LOADER_WHOLESALE_RATE, nprForCoins } from './coins';
import { auditView, logAdminAction } from '../audit';
import { verificationPlan } from './verification';
import { adminEndLiveRoom, adminListLiveRooms, adminRemoveLiveParticipant } from './live';

export const adminRouter = Router();

/** Moderation tools a community moderator may use (read-only member directory). */
const moderatorRoutes: Array<{ method: string; pattern: RegExp }> = [
  { method: 'GET', pattern: /^\/product-reports\/?$/ },
  { method: 'PATCH', pattern: /^\/product-reports\/[^/]+\/?$/ },
  { method: 'GET', pattern: /^\/disputes\/?$/ },
  { method: 'GET', pattern: /^\/members\/?$/ },
  { method: 'GET', pattern: /^\/verifications\/?$/ },
  { method: 'POST', pattern: /^\/verifications\/[^/]+\/?$/ },
];

adminRouter.use(requireAuth, requireStaff);
adminRouter.use((req: AuthRequest, res, next) => {
  if (req.userRole === 'admin') return next();
  const path = req.path.replace(/\/+$/, '') || '/';
  const allowed = moderatorRoutes.some(
    (route) => route.method === req.method && route.pattern.test(path),
  );
  if (!allowed) return res.status(403).json({ error: 'Admin access required.' });
  next();
});

adminRouter.get(
  '/overview',
  asyncHandler(async (_req, res) => {
    const [
      users,
      posts,
      loaderOrders,
      pendingLoaders,
      pendingWithdrawals,
      pendingMonetization,
      pendingVerifications,
      agencies,
      products,
      openReports,
      disputedOrders,
      giftAgg,
      giftCount,
      coinTransfers,
      pendingWithdrawalSum,
    ] = await Promise.all([
      prisma.user.count(),
      prisma.post.count(),
      prisma.loaderOrder.findMany({ where: { status: { in: ['paid', 'delivered'] } } }),
      prisma.user.count({ where: { loaderStatus: 'pending' } }),
      prisma.withdrawal.count({ where: { status: 'pending' } }),
      prisma.monetizationApplication.count({ where: { status: 'pending' } }),
      prisma.verificationRequest.count({ where: { status: 'pending' } }),
      prisma.agency.count(),
      prisma.product.count({ where: { status: 'active' } }),
      prisma.productReport.count({ where: { status: 'open' } }),
      prisma.order.count({ where: { status: 'disputed' } }),
      prisma.giftTransaction.aggregate({ _sum: { coins: true } }),
      prisma.giftTransaction.count(),
      prisma.coinTransfer.count(),
      prisma.withdrawal.aggregate({ where: { status: 'pending' }, _sum: { amount: true } }),
    ]);
    const revenue = loaderOrders.reduce((sum, order) => sum + order.amountNpr, 0);
    const coinsSold = loaderOrders.reduce((sum, order) => sum + order.coins, 0);
    res.json({
      users,
      posts,
      revenue,
      paymentsCount: loaderOrders.length,
      loaderOrdersCount: loaderOrders.length,
      coinsSold,
      pendingLoaders,
      pendingWithdrawals,
      pendingWithdrawalNpr: pendingWithdrawalSum._sum.amount || 0,
      pendingMonetization,
      pendingVerifications,
      agencies,
      activeProducts: products,
      openReports,
      disputedOrders,
      giftCoins: giftAgg._sum.coins || 0,
      giftCount,
      coinTransfers,
      revenueByKind: { coins: revenue },
    });
  }),
);

const verifyUserSchema = z.object({
  verified: z.boolean(),
  days: z.coerce.number().int().min(1).max(3650).optional(),
});

adminRouter.patch(
  '/users/:id/verify',
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(verifyUserSchema, req.body);
    const user = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!user) throw new HttpError(404, 'Member not found.');

    const verifiedUntil =
      body.verified && body.days ? new Date(Date.now() + body.days * 24 * 60 * 60 * 1000) : null;

    await prisma.user.update({
      where: { id: user.id },
      data: { verified: body.verified, verifiedUntil },
    });
    await prisma.notification.create({
      data: {
        userId: user.id,
        type: 'system',
        text: body.verified
          ? 'Your profile has been verified. The blue check is now active.'
          : 'Your profile verification was removed.',
        link: `/u/${user.handle}`,
      },
    });
    await logAdminAction(prisma, {
      actorId: req.userId!,
      action: body.verified ? 'user.verify' : 'user.unverify',
      targetUserId: user.id,
      entity: 'user',
      entityId: user.id,
      meta: { days: body.days || null, verifiedUntil },
    });

    res.json({ ok: true, verified: body.verified, verifiedUntil });
  }),
);

/* ── Paid verification queue ───────────────────────────────────────────── */

adminRouter.get(
  '/verifications',
  asyncHandler(async (req: AuthRequest, res) => {
    const status = String(req.query.status || '').trim();
    const rows = await prisma.verificationRequest.findMany({
      where: status ? { status } : {},
      include: {
        user: {
          select: {
            id: true,
            name: true,
            handle: true,
            avatar: true,
            email: true,
            phone: true,
            bio: true,
            verified: true,
            verifiedUntil: true,
            followersCount: true,
            postsCount: true,
            coins: true,
            createdAt: true,
          },
        },
        reviewedBy: { select: { id: true, name: true, handle: true } },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      take: 300,
    });

    res.json({
      requests: rows.map((row) => {
        const plan = verificationPlan(row.plan);
        return {
          id: row.id,
          userId: row.userId,
          plan: row.plan,
          planLabel: plan.label,
          coins: row.coins,
          paymentRef: row.paymentRef,
          paymentProof: row.paymentProof,
          citizenshipImage: row.citizenshipImage,
          note: row.note,
          decisionNote: row.decisionNote,
          status: row.status,
          createdAt: row.createdAt,
          requestedAt: row.createdAt,
          reviewedAt: row.reviewedAt,
          expiresAt: row.expiresAt,
          refundedAt: row.refundedAt,
          reviewedBy: row.reviewedBy,
          user: row.user,
        };
      }),
    });
  }),
);

const verificationReviewSchema = z.object({
  action: z.enum(['approve', 'reject']),
  note: z.string().trim().max(300).optional(),
});

adminRouter.post(
  '/verifications/:id',
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(verificationReviewSchema, req.body);
    const request = await prisma.verificationRequest.findUnique({
      where: { id: req.params.id },
      include: { user: true },
    });
    if (!request) throw new HttpError(404, 'Verification request not found.');
    if (request.status !== 'pending') {
      throw new HttpError(409, 'This verification request was already reviewed.');
    }

    const approved = body.action === 'approve';
    const plan = verificationPlan(request.plan);
    const now = new Date();
    const DAY_MS = 24 * 60 * 60 * 1000;
    const base =
      request.user.verified && request.user.verifiedUntil && request.user.verifiedUntil.getTime() > now.getTime()
        ? request.user.verifiedUntil
        : now;
    const expiresAt = approved ? new Date(base.getTime() + plan.days * DAY_MS) : null;

    await prisma.$transaction(async (tx) => {
      const moved = await tx.verificationRequest.updateMany({
        where: { id: request.id, status: 'pending' },
        data: {
          status: approved ? 'approved' : 'rejected',
          decisionNote: body.note || '',
          reviewedById: req.userId!,
          reviewedAt: now,
          expiresAt,
          ...(approved ? {} : { refundedAt: now }),
        },
      });
      if (moved.count === 0) throw new HttpError(409, 'This verification request was already reviewed.');

      if (approved) {
        await tx.user.update({
          where: { id: request.userId },
          data: { verified: true, verifiedUntil: expiresAt },
        });
      } else {
        // Rejected applications get their coins back automatically.
        await tx.user.update({
          where: { id: request.userId },
          data: { coins: { increment: request.coins } },
        });
        await tx.coinTransaction.create({
          data: {
            userId: request.userId,
            amount: request.coins,
            type: 'verification_refund',
            note: `Refund for ${plan.label.toLowerCase()} verification request`,
            refId: request.id,
          },
        });
      }

      await logAdminAction(tx, {
        actorId: req.userId!,
        action: approved ? 'user.verificationApproved' : 'user.verificationRejected',
        targetUserId: request.userId,
        entity: 'verificationRequest',
        entityId: request.id,
        amountCoins: approved ? request.coins : -request.coins,
        note: body.note || '',
        meta: { plan: request.plan, expiresAt, refunded: !approved },
      });
    });

    await notify({
      userId: request.userId,
      type: 'verification',
      text: approved
        ? `Your ${plan.label.toLowerCase()} verification was approved. Your blue check is active until ${expiresAt!
            .toISOString()
            .slice(0, 10)}.`
        : `Your verification request was not approved.${
            body.note ? ` Note: ${body.note}` : ''
          } ${request.coins.toLocaleString()} coins were refunded to your balance.`,
      link: `/u/${request.user.handle}`,
    });

    res.json({ ok: true, verified: approved, expiresAt });
  }),
);

/* ── Platform settings ─────────────────────────────────────────────────── */

const PLATFORM_SETTINGS_KEY = 'platform_settings';
const verificationPaymentKey = 'verification_payment';

const platformSettingsSchema = z.object({
  supportHours: z.string().trim().max(120).optional(),
  supportPhone: z.string().trim().max(40).optional(),
  supportEmail: z.string().trim().max(120).optional(),
  esewaId: z.string().trim().max(80).optional(),
  verificationQr: z.string().trim().max(500).optional(),
  verificationNote: z.string().trim().max(300).optional(),
});

adminRouter.get(
  '/platform-settings',
  asyncHandler(async (_req, res) => {
    const [mainSetting, paySetting] = await Promise.all([
      prisma.platformSetting.findUnique({ where: { key: PLATFORM_SETTINGS_KEY } }),
      prisma.platformSetting.findUnique({ where: { key: verificationPaymentKey } }),
    ]);
    const main = parseJson<Record<string, string>>(mainSetting?.value, {});
    const pay = parseJson<Record<string, string>>(paySetting?.value, {});
    res.json({
      supportHours: main.supportHours || 'Sunday–Friday, 9:00 AM – 6:00 PM (NPT)',
      supportPhone: main.supportPhone || '',
      supportEmail: main.supportEmail || '',
      esewaId: pay.esewaId || '',
      verificationQr: pay.qr || '',
      verificationNote: pay.note || '',
    });
  }),
);

adminRouter.patch(
  '/platform-settings',
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(platformSettingsSchema, req.body);
    const [mainSetting, paySetting] = await Promise.all([
      prisma.platformSetting.findUnique({ where: { key: PLATFORM_SETTINGS_KEY } }),
      prisma.platformSetting.findUnique({ where: { key: verificationPaymentKey } }),
    ]);
    const main = parseJson<Record<string, string>>(mainSetting?.value, {});
    const pay = parseJson<Record<string, string>>(paySetting?.value, {});
    const nextMain = {
      ...main,
      ...(body.supportHours !== undefined ? { supportHours: body.supportHours } : {}),
      ...(body.supportPhone !== undefined ? { supportPhone: body.supportPhone } : {}),
      ...(body.supportEmail !== undefined ? { supportEmail: body.supportEmail } : {}),
    };
    const nextPay = {
      ...pay,
      ...(body.esewaId !== undefined ? { esewaId: body.esewaId } : {}),
      ...(body.verificationQr !== undefined ? { qr: body.verificationQr } : {}),
      ...(body.verificationNote !== undefined ? { note: body.verificationNote } : {}),
    };
    await prisma.$transaction([
      prisma.platformSetting.upsert({
        where: { key: PLATFORM_SETTINGS_KEY },
        create: { key: PLATFORM_SETTINGS_KEY, value: JSON.stringify(nextMain) },
        update: { value: JSON.stringify(nextMain) },
      }),
      prisma.platformSetting.upsert({
        where: { key: verificationPaymentKey },
        create: { key: verificationPaymentKey, value: JSON.stringify(nextPay) },
        update: { value: JSON.stringify(nextPay) },
      }),
    ]);
    await logAdminAction(prisma, {
      actorId: req.userId!,
      action: 'platform.settings',
      entity: 'platformSetting',
      entityId: PLATFORM_SETTINGS_KEY,
      meta: nextMain,
    });
    res.json({
      supportHours: nextMain.supportHours || '',
      supportPhone: nextMain.supportPhone || '',
      supportEmail: nextMain.supportEmail || '',
      esewaId: nextPay.esewaId || '',
      verificationQr: nextPay.qr || '',
      verificationNote: nextPay.note || '',
    });
  }),
);

/* ── Live controls ─────────────────────────────────────────────────────── */

adminRouter.get(
  '/live-rooms',
  asyncHandler(async (_req, res) => {
    res.json({ rooms: await adminListLiveRooms() });
  }),
);

adminRouter.post(
  '/live-rooms/:id/end',
  asyncHandler(async (req: AuthRequest, res) => {
    const room = await adminEndLiveRoom(req.params.id);
    await logAdminAction(prisma, {
      actorId: req.userId!,
      action: 'live.end',
      targetUserId: room.hostId,
      entity: 'liveRoom',
      entityId: room.id,
      note: room.title,
    });
    await notify({
      userId: room.hostId,
      actorId: req.userId,
      type: 'system',
      text: 'Sathi support ended your live broadcast.',
      link: '/live',
    });
    res.json({ ok: true });
  }),
);

adminRouter.delete(
  '/live-rooms/:id/participants/:identity',
  asyncHandler(async (req: AuthRequest, res) => {
    const room = await prisma.liveRoom.findUnique({
      where: { id: req.params.id },
      select: { id: true, hostId: true },
    });
    if (!room) throw new HttpError(404, 'Live room not found.');
    await adminRemoveLiveParticipant(room.id, req.params.identity).catch(() => {
      throw new HttpError(404, 'That participant is no longer in the live room.');
    });
    await logAdminAction(prisma, {
      actorId: req.userId!,
      action: 'live.removeParticipant',
      entity: 'liveRoom',
      entityId: room.id,
      meta: { identity: req.params.identity },
    });
    res.json({ ok: true });
  }),
);

adminRouter.get(
  '/withdrawals',
  asyncHandler(async (req, res) => {
    const status = String(req.query.status || '').trim();
    const withdrawals = await prisma.withdrawal.findMany({
      where: status ? { status } : {},
      include: {
        user: { select: { id: true, name: true, handle: true, avatar: true, email: true, balance: true } },
        reviewedBy: { select: { name: true, handle: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    res.json({ withdrawals });
  }),
);

const withdrawalUpdateSchema = z.object({
  status: z.enum(['approved', 'rejected']),
  note: z.string().trim().max(300).optional(),
});

adminRouter.patch(
  '/withdrawals/:id',
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(withdrawalUpdateSchema, req.body);
    const withdrawal = await prisma.withdrawal.findUnique({ where: { id: req.params.id } });
    if (!withdrawal) throw new HttpError(404, 'Withdrawal not found.');
    if (withdrawal.status !== 'pending') throw new HttpError(409, 'Withdrawal already processed.');

    await prisma.$transaction(async (tx) => {
      const claimed = await tx.withdrawal.updateMany({
        where: { id: withdrawal.id, status: 'pending' },
        data: {
          status: body.status === 'approved' ? 'completed' : 'rejected',
          note: body.note || '',
          reviewedById: req.userId!,
          reviewedAt: new Date(),
        },
      });
      if (!claimed.count) throw new HttpError(409, 'Withdrawal already processed.');

      if (body.status === 'rejected') {
        await tx.user.update({
          where: { id: withdrawal.userId },
          data: { balance: { increment: withdrawal.amount } },
        });
        await tx.walletTransaction.updateMany({
          where: { refId: withdrawal.id, userId: withdrawal.userId, type: 'withdrawal' },
          data: { status: 'failed' },
        });
        await tx.walletTransaction.create({
          data: {
            userId: withdrawal.userId,
            type: 'withdrawal_refund',
            title: `Withdrawal refunded · ${withdrawal.reference || 'payout'}`,
            amount: withdrawal.amount,
            status: 'completed',
            refId: withdrawal.id,
          },
        });
      } else {
        await tx.walletTransaction.updateMany({
          where: { refId: withdrawal.id, userId: withdrawal.userId, type: 'withdrawal' },
          data: { status: 'completed' },
        });
      }

      await logAdminAction(tx, {
        actorId: req.userId!,
        action: body.status === 'approved' ? 'withdrawal.approve' : 'withdrawal.reject',
        targetUserId: withdrawal.userId,
        entity: 'withdrawal',
        entityId: withdrawal.id,
        amountNpr: withdrawal.amount,
        note: body.note || '',
        meta: { reference: withdrawal.reference, method: withdrawal.method },
      });

      await tx.notification.create({
        data: {
          userId: withdrawal.userId,
          type: 'withdrawal',
          text:
            body.status === 'approved'
              ? `Your withdrawal of NPR ${withdrawal.amount.toLocaleString()} has been paid to your saved account · ${withdrawal.reference || ''}.`
              : `Your withdrawal of NPR ${withdrawal.amount.toLocaleString()} was rejected and refunded${body.note ? `: ${body.note}` : ''}.`,
          link: '/earnings',
        },
      });
    });
    res.json({ ok: true });
  }),
);

adminRouter.get(
  '/monetization',
  asyncHandler(async (_req, res) => {
    const applications = await prisma.monetizationApplication.findMany({
      include: {
        user: true,
        reviewedBy: { select: { id: true, name: true, handle: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ applications });
  }),
);

const monetizationUpdateSchema = z.object({
  status: z.enum(['approved', 'rejected']),
  note: z.string().trim().max(500).default(''),
  tier: z.enum(['rising', 'active', 'professional']).optional(),
});

adminRouter.patch(
  '/monetization/:id',
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(monetizationUpdateSchema, req.body);
    const application = await prisma.monetizationApplication.findUnique({
      where: { id: req.params.id },
    });
    if (!application) throw new HttpError(404, 'Application not found.');
    if (application.status !== 'pending') throw new HttpError(409, 'Application already reviewed.');
    if (body.status === 'rejected' && !body.note) {
      throw new HttpError(400, 'Add a short note explaining the rejection.');
    }
    const tier = body.tier || application.tier;

    await prisma.$transaction([
      prisma.monetizationApplication.update({
        where: { id: application.id },
        data: {
          status: body.status,
          tier,
          decisionNote: body.note,
          reviewedById: req.userId!,
          reviewedAt: new Date(),
        },
      }),
      prisma.user.update({
        where: { id: application.userId },
        data: {
          monetizationStatus: body.status === 'approved' ? 'active' : 'rejected',
          monetizationTier: body.status === 'approved' ? tier : 'none',
        },
      }),
      prisma.notification.create({
        data: {
          userId: application.userId,
          type: 'monetization',
          text:
            body.status === 'approved'
              ? `Your ${tier} creator application was approved. Welcome to the creator program!`
              : `Your monetization application was not approved.${body.note ? ` Reason: ${body.note}` : ''}`,
          link: '/monetization',
        },
      }),
    ]);
    await logAdminAction(prisma, {
      actorId: req.userId!,
      action: `monetization.${body.status}`,
      targetUserId: application.userId,
      entity: 'monetizationApplication',
      entityId: application.id,
      note: body.note,
      meta: { tier, requestedTier: application.tier },
    });
    res.json({ ok: true, tier });
  }),
);

adminRouter.get(
  '/agencies',
  asyncHandler(async (_req, res) => {
    const agencies = await prisma.agency.findMany({
      include: {
        owner: true,
        members: { where: { status: 'completed' }, select: { id: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({
      agencies: agencies.map((agency) => ({
        ...agency,
        membersCount: agency.members.length,
        members: undefined,
      })),
    });
  }),
);

const agencyVerifySchema = z.object({ verified: z.boolean() });

adminRouter.patch(
  '/agencies/:id',
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(agencyVerifySchema, req.body);
    const agency = await prisma.agency.update({
      where: { id: req.params.id },
      data: { verified: body.verified },
    });
    await prisma.notification.create({
      data: {
        userId: agency.ownerId,
        type: 'agency',
        text: body.verified
          ? `${agency.name} is now verified.`
          : `${agency.name} verification was removed.`,
        link: '/agency/mine',
      },
    });
    await logAdminAction(prisma, {
      actorId: req.userId!,
      action: body.verified ? 'agency.verify' : 'agency.unverify',
      targetUserId: agency.ownerId,
      entity: 'agency',
      entityId: agency.id,
    });
    res.json({ agency });
  }),
);

/* ── Money loaders ─────────────────────────────────────────────────────── */

const ADMIN_STOCK_PAYMENT_KEY = 'loader_stock_payment';

const loaderSettingsSchema = z.object({
  qr: z.string().trim().max(500).optional(),
  note: z.string().trim().max(200).optional(),
});

adminRouter.get(
  '/loader-settings',
  asyncHandler(async (_req, res) => {
    const setting = await prisma.platformSetting.findUnique({
      where: { key: ADMIN_STOCK_PAYMENT_KEY },
    });
    const value = parseJson<{ qr?: string; note?: string }>(setting?.value, {});
    res.json({ qr: value.qr || '', note: value.note || '' });
  }),
);

adminRouter.patch(
  '/loader-settings',
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(loaderSettingsSchema, req.body);
    const setting = await prisma.platformSetting.findUnique({
      where: { key: ADMIN_STOCK_PAYMENT_KEY },
    });
    const current = parseJson<{ qr?: string; note?: string }>(setting?.value, {});
    const next = {
      qr: body.qr !== undefined ? body.qr : current.qr || '',
      note: body.note !== undefined ? body.note : current.note || '',
    };
    await prisma.platformSetting.upsert({
      where: { key: ADMIN_STOCK_PAYMENT_KEY },
      create: { key: ADMIN_STOCK_PAYMENT_KEY, value: JSON.stringify(next) },
      update: { value: JSON.stringify(next) },
    });
    await logAdminAction(prisma, {
      actorId: req.userId!,
      action: 'loader.paymentQr',
      entity: 'platformSetting',
      entityId: ADMIN_STOCK_PAYMENT_KEY,
      meta: { hasQr: Boolean(next.qr), note: next.note },
    });
    res.json(next);
  }),
);

adminRouter.get(
  '/loaders',
  asyncHandler(async (req, res) => {
    const status = String(req.query.status || '').trim();
    const loaders = await prisma.user.findMany({
      where: {
        loaderProfile: { isNot: null },
        ...(status ? { loaderStatus: status } : {}),
      },
      include: { loaderProfile: true },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });
    res.json({
      loaders: loaders.map((loader) => ({
        id: loader.id,
        name: loader.name,
        handle: loader.handle,
        avatar: loader.avatar,
        email: loader.email,
        status: loader.loaderStatus,
        loaderCode: loader.loaderCode,
        profile: loader.loaderProfile
          ? {
              ...loader.loaderProfile,
              wholesaleRate: LOADER_WHOLESALE_RATE,
              retailRate: LOADER_RETAIL_RATE,
            }
          : null,
      })),
    });
  }),
);

const loaderPatchSchema = z.object({
  status: z.enum(['none', 'pending', 'approved', 'suspended']).optional(),
  loaderCode: z.string().trim().min(2).max(20).optional(),
});

adminRouter.patch(
  '/loaders/:id',
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(loaderPatchSchema, req.body);
    const loader = await prisma.user.findUnique({
      where: { id: req.params.id },
      include: { loaderProfile: true },
    });
    if (!loader || !loader.loaderProfile) throw new HttpError(404, 'Money loader not found.');

    // Platform rates are fixed: loaders always buy at 320 and sell at 340 per
    // 100 coins. Admin edits can change status or loader code, never the rate.
    const wholesaleRate = LOADER_WHOLESALE_RATE;
    const retailRate = LOADER_RETAIL_RATE;

    if (body.status || body.loaderCode) {
      await prisma.user.update({
        where: { id: loader.id },
        data: {
          ...(body.status ? { loaderStatus: body.status } : {}),
          ...(body.loaderCode ? { loaderCode: body.loaderCode.toUpperCase() } : {}),
        },
      });
    }
    await prisma.loaderProfile.update({
      where: { userId: loader.id },
      data: { wholesaleRate, retailRate },
    });

    await logAdminAction(prisma, {
      actorId: req.userId!,
      action: 'loader.update',
      targetUserId: loader.id,
      entity: 'loaderProfile',
      entityId: loader.loaderProfile.id,
      meta: {
        status: body.status || null,
        loaderCode: body.loaderCode || null,
        wholesaleRate,
        retailRate,
      },
    });

    const updated = await prisma.user.findUnique({
      where: { id: loader.id },
      include: { loaderProfile: true },
    });
    res.json({
      loader: {
        id: updated!.id,
        name: updated!.name,
        handle: updated!.handle,
        status: updated!.loaderStatus,
        loaderCode: updated!.loaderCode,
        profile: updated!.loaderProfile
          ? { ...updated!.loaderProfile, wholesaleRate, retailRate }
          : null,
      },
    });
  }),
);

const stockSchema = z.object({
  coins: z.coerce.number().int().min(100).max(1000000),
  amountNpr: z.coerce.number().min(0).optional(),
  status: z.enum(['pending', 'paid', 'delivered']).default('delivered'),
  note: z.string().trim().max(200).optional(),
});

adminRouter.post(
  '/loaders/:id/stock',
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(stockSchema, req.body);
    const loader = await prisma.user.findUnique({
      where: { id: req.params.id },
      include: { loaderProfile: true },
    });
    if (!loader || !loader.loaderProfile) throw new HttpError(404, 'Money loader not found.');
    if (loader.loaderStatus !== 'approved') {
      throw new HttpError(400, 'Approve this money loader before giving stock.');
    }
    if (body.coins % 100 !== 0) throw new HttpError(400, 'Coins must be in steps of 100.');

    const amountNpr = body.amountNpr ?? nprForCoins(body.coins, LOADER_WHOLESALE_RATE);

    const order = await prisma.$transaction(async (tx) => {
      const created = await tx.loaderOrder.create({
        data: {
          loaderId: loader.id,
          coins: body.coins,
          amountNpr,
          status: body.status,
          note: body.note || '',
          createdById: req.userId!,
        },
      });
      if (body.status === 'delivered') {
        await tx.loaderProfile.update({
          where: { userId: loader.id },
          data: { stockCoins: { increment: body.coins } },
        });
      }
      await logAdminAction(tx, {
        actorId: req.userId!,
        action: 'loader.stock',
        targetUserId: loader.id,
        entity: 'loaderOrder',
        entityId: created.id,
        amountCoins: body.coins,
        amountNpr,
        note: body.note || '',
        meta: { status: body.status },
      });
      return created;
    });

    if (body.status === 'delivered') {
      await notify({
        userId: loader.id,
        actorId: req.userId!,
        type: 'coins',
        text: `${body.coins.toLocaleString()} points added to your loader stock.`,
        link: '/money-loader',
      });
    }

    res.status(201).json({ order });
  }),
);

adminRouter.get(
  '/loader-orders',
  asyncHandler(async (_req, res) => {
    const orders = await prisma.loaderOrder.findMany({
      include: { loader: true },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    res.json({
      orders: orders.map((order) => ({
        ...order,
        loader: {
          id: order.loader.id,
          name: order.loader.name,
          handle: order.loader.handle,
        },
      })),
    });
  }),
);

const orderPatchSchema = z.object({
  status: z.enum(['pending', 'paid', 'delivered', 'cancelled']),
});

adminRouter.patch(
  '/loader-orders/:id',
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(orderPatchSchema, req.body);
    const order = await prisma.loaderOrder.findUnique({ where: { id: req.params.id } });
    if (!order) throw new HttpError(404, 'Order not found.');

    if (body.status === 'delivered' && order.status !== 'delivered') {
      if (!order.paymentProof) {
        throw new HttpError(409, 'The loader has not uploaded a payment screenshot yet.');
      }
      const delivered = await prisma.$transaction(async (tx) => {
        const claimed = await tx.loaderOrder.updateMany({
          where: { id: order.id, status: { not: 'delivered' } },
          data: { status: 'delivered' },
        });
        if (claimed.count === 0) return false;
        await tx.loaderProfile.update({
          where: { userId: order.loaderId },
          data: { stockCoins: { increment: order.coins } },
        });
        await logAdminAction(tx, {
          actorId: req.userId!,
          action: 'loaderOrder.deliver',
          targetUserId: order.loaderId,
          entity: 'loaderOrder',
          entityId: order.id,
          amountCoins: order.coins,
          amountNpr: order.amountNpr,
        });
        return true;
      });
      if (delivered) {
        await notify({
          userId: order.loaderId,
          actorId: req.userId!,
          type: 'coins',
          text: `Payment verified. ${order.coins.toLocaleString()} points added to your loader stock.`,
          link: '/money-loader',
        });
      }
    } else {
      await prisma.loaderOrder.update({ where: { id: order.id }, data: { status: body.status } });
      await logAdminAction(prisma, {
        actorId: req.userId!,
        action: 'loaderOrder.status',
        targetUserId: order.loaderId,
        entity: 'loaderOrder',
        entityId: order.id,
        amountCoins: order.coins,
        amountNpr: order.amountNpr,
        meta: { from: order.status, to: body.status },
      });
    }

    res.json({ ok: true });
  }),
);

const settlementSchema = z.object({
  loaderId: z.string().trim().min(1),
  direction: z.enum(['owner_to_loader', 'loader_to_owner']),
  amountNpr: z.coerce.number().positive(),
  note: z.string().trim().max(200).optional(),
});

adminRouter.post(
  '/loader-settlements',
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(settlementSchema, req.body);
    const loader = await prisma.user.findUnique({
      where: { id: body.loaderId },
      include: { loaderProfile: true },
    });
    if (!loader || !loader.loaderProfile) throw new HttpError(404, 'Money loader not found.');

    const settlement = await prisma.loaderSettlement.create({
      data: {
        loaderId: loader.id,
        direction: body.direction,
        amountNpr: body.amountNpr,
        note: body.note || '',
        createdById: req.userId!,
      },
    });
    await prisma.notification.create({
      data: {
        userId: loader.id,
        type: 'coins',
        text:
          body.direction === 'owner_to_loader'
            ? `Settlement received: NPR ${body.amountNpr.toLocaleString()}.`
            : `Settlement recorded: NPR ${body.amountNpr.toLocaleString()} paid to the platform.`,
        link: '/money-loader',
      },
    });
    await logAdminAction(prisma, {
      actorId: req.userId!,
      action: 'loader.settlement',
      targetUserId: loader.id,
      entity: 'loaderSettlement',
      entityId: settlement.id,
      amountNpr: body.amountNpr,
      note: body.note || '',
      meta: { direction: body.direction },
    });
    res.status(201).json({ settlement });
  }),
);

adminRouter.get(
  '/loader-settlements',
  asyncHandler(async (_req, res) => {
    const settlements = await prisma.loaderSettlement.findMany({
      include: { loader: true },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    res.json({
      settlements: settlements.map((settlement) => ({
        ...settlement,
        loader: {
          id: settlement.loader.id,
          name: settlement.loader.name,
          handle: settlement.loader.handle,
        },
      })),
    });
  }),
);

/* ── Marketplace moderation ────────────────────────────────────────────── */

adminRouter.get(
  '/product-reports',
  asyncHandler(async (req, res) => {
    const status = String(req.query.status || '').trim();
    const reports = await prisma.productReport.findMany({
      where: status ? { status } : {},
      include: {
        product: { include: { seller: true } },
        reporter: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    res.json({
      reports: reports.map((report) => ({
        id: report.id,
        reason: report.reason,
        details: report.details,
        status: report.status,
        createdAt: report.createdAt,
        resolvedAt: report.resolvedAt,
        product: {
          id: report.product.id,
          title: report.product.title,
          image: report.product.image,
          status: report.product.status,
          seller: {
            id: report.product.seller.id,
            name: report.product.seller.name,
            handle: report.product.seller.handle,
          },
        },
        reporter: {
          id: report.reporter.id,
          name: report.reporter.name,
          handle: report.reporter.handle,
        },
      })),
    });
  }),
);

const reportResolveSchema = z.object({ action: z.enum(['dismiss', 'remove']) });

adminRouter.patch(
  '/product-reports/:id',
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(reportResolveSchema, req.body);
    const report = await prisma.productReport.findUnique({
      where: { id: req.params.id },
      include: { product: true },
    });
    if (!report) throw new HttpError(404, 'Report not found.');
    if (report.status !== 'open') throw new HttpError(409, 'This report was already reviewed.');

    await prisma.$transaction(async (tx) => {
      await tx.productReport.update({
        where: { id: report.id },
        data: {
          status: body.action === 'remove' ? 'actioned' : 'dismissed',
          resolvedAt: new Date(),
        },
      });
      if (body.action === 'remove') {
        await tx.product.update({
          where: { id: report.productId },
          data: { status: 'archived' },
        });
        await tx.notification.create({
          data: {
            userId: report.product.sellerId,
            type: 'system',
            text: `Your listing “${report.product.title}” was removed after a trust & safety review.`,
            link: '/marketplace',
          },
        });
      }
      await tx.notification.create({
        data: {
          userId: report.reporterId,
          type: 'system',
          text:
            body.action === 'remove'
              ? `Thanks. The listing you reported was reviewed and removed.`
              : `Thanks. The listing you reported was reviewed and stays live for now.`,
          link: `/marketplace/${report.productId}`,
        },
      });
      await logAdminAction(tx, {
        actorId: req.userId!,
        action: `productReport.${body.action}`,
        targetUserId: report.product.sellerId,
        entity: 'productReport',
        entityId: report.id,
        meta: { productId: report.productId, reason: report.reason },
      });
    });

    res.json({ ok: true, action: body.action });
  }),
);

adminRouter.get(
  '/disputes',
  asyncHandler(async (_req, res) => {
    const orders = await prisma.order.findMany({
      where: { status: 'disputed' },
      include: { product: { include: { seller: true } }, buyer: true },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });
    const gigOrders = await prisma.gigOrder.findMany({
      where: { status: 'disputed' },
      include: {
        gig: true,
        buyer: { select: { id: true, name: true, handle: true } },
        seller: { select: { id: true, name: true, handle: true } },
      },
      orderBy: { updatedAt: 'desc' },
      take: 200,
    });
    res.json({
      gigDisputes: gigOrders.map((order) => ({
        id: order.id,
        status: order.status,
        coins: order.coins,
        note: order.note,
        deliveryNote: order.deliveryNote,
        gigTitle: order.gig.title,
        createdAt: order.createdAt,
        deliveredAt: order.deliveredAt,
        buyer: order.buyer,
        seller: order.seller,
      })),
      disputes: orders.map((order) => ({
        id: order.id,
        status: order.status,
        amountCoins: order.amountCoins,
        quantity: order.quantity,
        productTitle: order.productTitle || order.product?.title || '',
        createdAt: order.createdAt,
        buyer: {
          id: order.buyer.id,
          name: order.buyer.name,
          handle: order.buyer.handle,
        },
        seller: order.product?.seller
          ? {
              id: order.product.seller.id,
              name: order.product.seller.name,
              handle: order.product.seller.handle,
            }
          : null,
      })),
    });
  }),
);

adminRouter.post(
  '/gig-disputes/:id/resolve',
  requireAdmin,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(z.object({ action: z.enum(['refund', 'release']) }), req.body);
    const order = await prisma.gigOrder.findUnique({
      where: { id: req.params.id },
      include: { gig: true },
    });
    if (!order) throw new HttpError(404, 'Gig order not found.');
    if (order.status !== 'disputed') throw new HttpError(409, 'Only disputed gig orders can be resolved.');
    const payout = order.sellerCoins > 0 ? order.sellerCoins : order.coins;

    if (body.action === 'release') {
      await prisma.$transaction(async (tx) => {
        const moved = await tx.gigOrder.updateMany({
          where: { id: order.id, status: 'disputed' },
          data: { status: 'completed', completedAt: new Date() },
        });
        if (!moved.count) throw new HttpError(409, 'This dispute was already resolved.');
        if (payout > 0) {
          await tx.user.update({ where: { id: order.sellerId }, data: { coins: { increment: payout } } });
          await tx.coinTransaction.create({
            data: {
              userId: order.sellerId,
              amount: payout,
              type: 'gig_sale',
              note: `Dispute released for gig “${order.gig.title}”`,
              refId: order.id,
            },
          });
        }
        await logAdminAction(tx, {
          actorId: req.userId!,
          action: 'gigDispute.release',
          targetUserId: order.sellerId,
          entity: 'gigOrder',
          entityId: order.id,
          amountCoins: payout,
          meta: { buyerId: order.buyerId },
        });
      });
    } else {
      await prisma.$transaction(async (tx) => {
        const moved = await tx.gigOrder.updateMany({
          where: { id: order.id, status: 'disputed' },
          data: { status: 'refunded', cancelledAt: new Date(), refundedAt: new Date() },
        });
        if (!moved.count) throw new HttpError(409, 'This dispute was already resolved.');
        if (order.coins > 0) {
          await tx.user.update({ where: { id: order.buyerId }, data: { coins: { increment: order.coins } } });
          await tx.coinTransaction.create({
            data: {
              userId: order.buyerId,
              amount: order.coins,
              type: 'gig_refund',
              note: `Dispute refund for gig “${order.gig.title}”`,
              refId: order.id,
            },
          });
        }
        await logAdminAction(tx, {
          actorId: req.userId!,
          action: 'gigDispute.refund',
          targetUserId: order.buyerId,
          entity: 'gigOrder',
          entityId: order.id,
          amountCoins: order.coins,
          meta: { sellerId: order.sellerId },
        });
      });
    }

    await notify({
      userId: order.buyerId,
      actorId: req.userId,
      type: 'gig_order',
      text: `resolved your dispute for “${order.gig.title}” (${body.action}).`,
      link: '/freelancer/orders',
    });
    await notify({
      userId: order.sellerId,
      actorId: req.userId,
      type: 'gig_order',
      text: `resolved the dispute for “${order.gig.title}” (${body.action}).`,
      link: '/freelancer/studio',
    });
    res.json({ ok: true });
  }),
);

/* ── Ledger, adjustments & gift catalogue ──────────────────────────────── */

adminRouter.get(
  '/members',
  asyncHandler(async (req: AuthRequest, res) => {
    const q = String(req.query.q || '').trim();
    const role = String(req.query.role || '').trim();
    const members = await prisma.user.findMany({
      where: {
        ...(q
          ? {
              OR: [
                { handle: containsText(q.replace(/^@/, '')) },
                { name: containsText(q) },
                { email: containsText(q) },
                { phone: containsText(q) },
              ],
            }
          : {}),
        ...(role ? { role } : {}),
      },
      select: {
        id: true,
        name: true,
        handle: true,
        avatar: true,
        email: true,
        phone: true,
        role: true,
        verified: true,
        verifiedUntil: true,
        coins: true,
        balance: true,
        bio: true,
        district: true,
        followersCount: true,
        postsCount: true,
        restricted: true,
        restrictedReason: true,
        liveUnlocked: true,
        monetizationStatus: true,
        monetizationTier: true,
        deactivatedAt: true,
        deletionScheduledAt: true,
        createdAt: true,
      },
      orderBy: [{ role: 'asc' }, { createdAt: 'desc' }],
      take: 200,
    });
    const canSeeEmail = req.userRole === 'admin';
    res.json({
      members: members.map((member) => ({
        ...member,
        email: canSeeEmail ? member.email : '',
        phone: canSeeEmail ? member.phone || '' : '',
      })),
    });
  }),
);

const memberEditSchema = z.object({
  name: z.string().trim().min(2).max(60).optional(),
  handle: z.string().trim().min(3).max(20).optional(),
  email: z.string().trim().email('Enter a valid email.').max(120).optional(),
  phone: z
    .string()
    .trim()
    .max(24)
    .refine((value) => value === '' || /^[0-9+\-\s()]{7,24}$/.test(value), 'Enter a valid phone number.')
    .optional(),
  district: z.string().trim().max(60).optional(),
  bio: z.string().trim().max(600).optional(),
  liveUnlocked: z.boolean().optional(),
});

adminRouter.patch(
  '/members/:id',
  requireAdmin,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(memberEditSchema, req.body);
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) throw new HttpError(404, 'Member not found.');

    const data: Record<string, unknown> = {};
    if (body.name !== undefined) data.name = body.name;
    if (body.district !== undefined) data.district = body.district;
    if (body.bio !== undefined) data.bio = body.bio;
    if (body.phone !== undefined) data.phone = body.phone || null;
    if (body.liveUnlocked !== undefined) data.liveUnlocked = body.liveUnlocked;

    if (body.email !== undefined) {
      const email = body.email.toLowerCase();
      if (email !== target.email) {
        const taken = await prisma.user.findFirst({
          where: { email, id: { not: target.id } },
          select: { id: true },
        });
        if (taken) throw new HttpError(409, 'That email is already used by another member.');
        data.email = email;
      }
    }
    if (body.handle !== undefined) {
      const handle = safeHandle(body.handle);
      if (handle.length < 3) throw new HttpError(400, 'Handle must be at least 3 characters.');
      if (handle !== target.handle) {
        const taken = await prisma.user.findFirst({
          where: { handle, id: { not: target.id } },
          select: { id: true },
        });
        if (taken) throw new HttpError(409, 'That handle is already taken.');
        data.handle = handle;
      }
    }

    if (Object.keys(data).length === 0) {
      return res.json({ ok: true, member: target });
    }

    const updated = await prisma.$transaction(async (tx) => {
      const next = await tx.user.update({ where: { id: target.id }, data });
      await logAdminAction(tx, {
        actorId: req.userId!,
        action: 'user.edit',
        targetUserId: target.id,
        entity: 'user',
        entityId: target.id,
        note: Object.keys(data).join(', '),
        meta: {
          before: {
            email: target.email,
            phone: target.phone,
            handle: target.handle,
            liveUnlocked: target.liveUnlocked,
          },
          after: data,
        },
      });
      return next;
    });

    if (body.liveUnlocked !== undefined && body.liveUnlocked !== target.liveUnlocked) {
      await notify({
        userId: target.id,
        actorId: req.userId,
        type: 'system',
        text: body.liveUnlocked
          ? 'Sathi support unlocked Live for your account. You can go live now.'
          : 'Live access was locked on your account. Contact support if you have questions.',
        link: '/live',
      });
    }

    res.json({
      ok: true,
      member: {
        id: updated.id,
        name: updated.name,
        handle: updated.handle,
        email: updated.email,
        phone: updated.phone || '',
        district: updated.district,
        bio: updated.bio,
        liveUnlocked: updated.liveUnlocked,
      },
    });
  }),
);

const liveUnlockSchema = z.object({ unlocked: z.boolean() });

adminRouter.patch(
  '/members/:id/live-unlock',
  requireAdmin,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(liveUnlockSchema, req.body);
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) throw new HttpError(404, 'Member not found.');
    await prisma.user.update({
      where: { id: target.id },
      data: { liveUnlocked: body.unlocked },
    });
    await logAdminAction(prisma, {
      actorId: req.userId!,
      action: body.unlocked ? 'user.liveUnlock' : 'user.liveLock',
      targetUserId: target.id,
      entity: 'user',
      entityId: target.id,
    });
    await notify({
      userId: target.id,
      actorId: req.userId,
      type: 'system',
      text: body.unlocked
        ? 'Sathi support unlocked Live for your account. You can go live now.'
        : 'Live access was locked on your account. Contact support if you have questions.',
      link: '/live',
    });
    res.json({ ok: true, liveUnlocked: body.unlocked });
  }),
);

const memberRoleSchema = z.object({
  role: z.enum(['user', 'moderator', 'admin']),
});

adminRouter.patch(
  '/members/:id/role',
  requireAdmin,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(memberRoleSchema, req.body);
    if (req.params.id === req.userId) {
      throw new HttpError(400, 'You cannot change your own role.');
    }

    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) throw new HttpError(404, 'Member not found.');
    if (target.role === body.role) return res.json({ ok: true, role: body.role });

    if (target.role === 'admin' && body.role !== 'admin') {
      const admins = await prisma.user.count({ where: { role: 'admin' } });
      if (admins <= 1) throw new HttpError(400, 'Keep at least one admin account.');
    }

    await prisma.user.update({ where: { id: target.id }, data: { role: body.role } });
    await logAdminAction(prisma, {
      actorId: req.userId!,
      action: 'user.role',
      targetUserId: target.id,
      entity: 'user',
      entityId: target.id,
      note: `${target.role} -> ${body.role}`,
      meta: { before: target.role, after: body.role },
    });

    await notify({
      userId: target.id,
      type: 'system',
      text:
        body.role === 'admin'
          ? 'You are now a Sathi admin. The full admin console is available to you.'
          : body.role === 'moderator'
            ? 'You are now a Sathi moderator. You can review reports and verification requests in the console.'
            : 'Your staff role was removed. Thanks for helping keep Sathi safe.',
      link: body.role === 'moderator' || body.role === 'admin' ? '/admin' : '/settings',
    });

    res.json({ ok: true, role: body.role });
  }),
);

/* ── Member restrictions ──────────────────────────────────────────────── */

const restrictionSchema = z
  .object({
    restricted: z.boolean(),
    reason: z.string().trim().max(300).optional(),
  })
  .refine((value) => !value.restricted || (value.reason?.length ?? 0) >= 3, {
    message: 'Add a short reason so the member knows why.',
    path: ['reason'],
  });

adminRouter.patch(
  '/members/:id/restriction',
  requireAdmin,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(restrictionSchema, req.body);
    if (req.params.id === req.userId) {
      throw new HttpError(400, 'You cannot restrict your own account.');
    }
    const target = await prisma.user.findUnique({
      where: { id: req.params.id },
      select: { id: true, handle: true, role: true, restricted: true },
    });
    if (!target) throw new HttpError(404, 'Member not found.');
    if (target.role === 'admin') throw new HttpError(400, 'Remove the admin role before restricting this account.');

    const reason = body.restricted ? body.reason!.trim() : null;
    await prisma.user.update({
      where: { id: target.id },
      data: {
        restricted: body.restricted,
        restrictedReason: reason,
        restrictedAt: body.restricted ? new Date() : null,
      },
    });
    await logAdminAction(prisma, {
      actorId: req.userId!,
      action: body.restricted ? 'user.restrict' : 'user.unrestrict',
      targetUserId: target.id,
      entity: 'user',
      entityId: target.id,
      note: reason || 'Restriction lifted',
    });
    await notify({
      userId: target.id,
      actorId: req.userId,
      type: 'restriction',
      text: body.restricted
        ? `restricted your account: ${reason}. You can still browse, but posting and messaging are paused.`
        : 'lifted the restriction on your account. You can post and message again.',
      link: '/settings',
    });
    res.json({ ok: true, restricted: body.restricted });
  }),
);

/* ── Direct and broadcast notifications ───────────────────────────────── */

const broadcastSchema = z.object({
  text: z.string().trim().min(1, 'Write a message to send.').max(280),
  link: z.string().trim().max(300).optional(),
  audience: z.enum(['all', 'creators', 'restricted']).default('all'),
  userIds: z.array(z.string().trim().min(1)).max(500).optional(),
});

adminRouter.post(
  '/notifications',
  requireAdmin,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(broadcastSchema, req.body);
    let recipients: { id: string }[] = [];

    if (body.userIds?.length) {
      recipients = await prisma.user.findMany({
        where: { id: { in: [...new Set(body.userIds)] } },
        select: { id: true },
        take: 500,
      });
    } else {
      recipients = await prisma.user.findMany({
        where:
          body.audience === 'creators'
            ? { OR: [{ isFreelancer: true }, { monetizationStatus: { not: 'none' } }] }
            : body.audience === 'restricted'
              ? { restricted: true }
              : {},
        select: { id: true },
        orderBy: { createdAt: 'desc' },
        take: 5000,
      });
    }

    if (!recipients.length) throw new HttpError(400, 'No members match that audience.');
    const link = body.link?.startsWith('/') || body.link?.startsWith('https://') ? body.link : undefined;

    let sent = 0;
    for (let index = 0; index < recipients.length; index += 10) {
      const chunk = recipients.slice(index, index + 10);
      await Promise.all(
        chunk.map(async (recipient) => {
          await notify({
            userId: recipient.id,
            actorId: req.userId,
            type: 'admin',
            text: body.text,
            link,
          });
          sent += 1;
        }),
      );
    }

    await logAdminAction(prisma, {
      actorId: req.userId!,
      action: 'notifications.send',
      entity: 'notification',
      note: body.text.slice(0, 120),
      meta: { audience: body.userIds?.length ? 'selected' : body.audience, sent },
    });
    res.json({ ok: true, sent });
  }),
);

const coinAdjustSchema = z.object({
  amount: z.coerce
    .number()
    .int()
    .min(-1000000)
    .max(1000000)
    .refine((value) => value !== 0, 'Enter a non-zero coin amount.'),
  note: z.string().trim().min(3, 'Add a short reason for the ledger.').max(300),
});

adminRouter.post(
  '/members/:id/coins',
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(coinAdjustSchema, req.body);
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) throw new HttpError(404, 'Member not found.');
    if (target.coins + body.amount < 0) {
      throw new HttpError(400, `This would take the balance below zero (current ${target.coins}).`);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: target.id },
        data: { coins: { increment: body.amount } },
        select: { coins: true },
      });
      await tx.coinTransaction.create({
        data: {
          userId: target.id,
          amount: body.amount,
          type: 'admin_adjustment',
          note: body.note,
        },
      });
      await tx.notification.create({
        data: {
          userId: target.id,
          type: 'coins',
          text:
            body.amount > 0
              ? `${body.amount.toLocaleString()} coins were added to your balance by support.`
              : `${Math.abs(body.amount).toLocaleString()} coins were removed from your balance by support.`,
          link: '/earnings',
        },
      });
      await logAdminAction(tx, {
        actorId: req.userId!,
        action: 'coins.adjust',
        targetUserId: target.id,
        entity: 'user',
        entityId: target.id,
        amountCoins: body.amount,
        note: body.note,
        meta: { before: target.coins, after: user.coins },
      });
      return user;
    });

    res.json({ ok: true, coins: updated.coins });
  }),
);

const balanceAdjustSchema = z.object({
  amount: z.coerce
    .number()
    .min(-10000000)
    .max(10000000)
    .refine((value) => Math.round(value * 100) !== 0, 'Enter a non-zero amount.'),
  note: z.string().trim().min(3, 'Add a short reason for the ledger.').max(300),
});

adminRouter.post(
  '/members/:id/balance',
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(balanceAdjustSchema, req.body);
    const amount = Math.round(body.amount * 100) / 100;
    const target = await prisma.user.findUnique({ where: { id: req.params.id } });
    if (!target) throw new HttpError(404, 'Member not found.');
    if (Math.round((target.balance + amount) * 100) / 100 < 0) {
      throw new HttpError(400, 'This would take the NPR balance below zero.');
    }

    const updated = await prisma.$transaction(async (tx) => {
      const user = await tx.user.update({
        where: { id: target.id },
        data: { balance: { increment: amount } },
        select: { balance: true },
      });
      await tx.walletTransaction.create({
        data: {
          userId: target.id,
          type: 'adjustment',
          title: body.note,
          amount,
          status: 'completed',
        },
      });
      await tx.notification.create({
        data: {
          userId: target.id,
          type: 'withdrawal',
          text:
            amount > 0
              ? `NPR ${amount.toLocaleString()} was added to your wallet by support.`
              : `NPR ${Math.abs(amount).toLocaleString()} was removed from your wallet by support.`,
          link: '/earnings',
        },
      });
      await logAdminAction(tx, {
        actorId: req.userId!,
        action: 'balance.adjust',
        targetUserId: target.id,
        entity: 'user',
        entityId: target.id,
        amountNpr: amount,
        note: body.note,
        meta: { before: target.balance, after: user.balance },
      });
      return user;
    });

    res.json({ ok: true, balance: updated.balance });
  }),
);

const giftCreateSchema = z.object({
  name: z.string().trim().min(2, 'Give the gift a name.').max(40),
  emoji: z.string().trim().min(1, 'Add an emoji.').max(16),
  price: z.coerce.number().int().min(10, 'Gifts start at 10 coins.').max(100000),
  order: z.coerce.number().int().min(0).max(999).optional(),
  key: z.string().trim().max(40).optional(),
});

adminRouter.get(
  '/gifts',
  asyncHandler(async (_req, res) => {
    const gifts = await prisma.gift.findMany({
      orderBy: [{ order: 'asc' }, { price: 'asc' }],
      include: { _count: { select: { transactions: true } } },
    });
    res.json({ gifts });
  }),
);

adminRouter.post(
  '/gifts',
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(giftCreateSchema, req.body);
    const base = safeHandle(body.key || body.name) || 'gift';
    let key = base;
    let suffix = 2;
    while (await prisma.gift.findUnique({ where: { key } })) {
      key = `${base}${suffix}`;
      suffix += 1;
    }

    const gift = await prisma.gift.create({
      data: {
        key,
        name: body.name,
        emoji: body.emoji,
        price: body.price,
        order: body.order ?? 50,
      },
    });
    await logAdminAction(prisma, {
      actorId: req.userId!,
      action: 'gift.create',
      entity: 'gift',
      entityId: gift.id,
      amountCoins: gift.price,
      note: gift.name,
      meta: { key: gift.key },
    });
    res.status(201).json({ gift });
  }),
);

const giftUpdateSchema = z.object({
  name: z.string().trim().min(2).max(40).optional(),
  emoji: z.string().trim().min(1).max(16).optional(),
  price: z.coerce.number().int().min(10).max(100000).optional(),
  order: z.coerce.number().int().min(0).max(999).optional(),
  active: z.boolean().optional(),
});

adminRouter.patch(
  '/gifts/:id',
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(giftUpdateSchema, req.body);
    const gift = await prisma.gift.findUnique({ where: { id: req.params.id } });
    if (!gift) throw new HttpError(404, 'Gift not found.');
    if (gift.key === 'custom' && body.price !== undefined) {
      throw new HttpError(400, 'The custom gift amount is chosen by the sender.');
    }

    const updated = await prisma.gift.update({
      where: { id: gift.id },
      data: {
        ...(body.name !== undefined ? { name: body.name } : {}),
        ...(body.emoji !== undefined ? { emoji: body.emoji } : {}),
        ...(body.price !== undefined ? { price: body.price } : {}),
        ...(body.order !== undefined ? { order: body.order } : {}),
        ...(body.active !== undefined ? { active: body.active } : {}),
      },
    });
    await logAdminAction(prisma, {
      actorId: req.userId!,
      action: 'gift.update',
      entity: 'gift',
      entityId: gift.id,
      amountCoins: updated.price,
      note: updated.name,
      meta: { changes: body },
    });
    res.json({ gift: updated });
  }),
);

adminRouter.delete(
  '/gifts/:id',
  asyncHandler(async (req: AuthRequest, res) => {
    const gift = await prisma.gift.findUnique({ where: { id: req.params.id } });
    if (!gift) throw new HttpError(404, 'Gift not found.');
    if (gift.key === 'custom') throw new HttpError(400, 'The custom gift cannot be removed.');
    const updated = await prisma.gift.update({
      where: { id: gift.id },
      data: { active: false },
    });
    await logAdminAction(prisma, {
      actorId: req.userId!,
      action: 'gift.deactivate',
      entity: 'gift',
      entityId: gift.id,
      amountCoins: gift.price,
      note: gift.name,
    });
    res.json({ ok: true, gift: updated });
  }),
);

adminRouter.get(
  '/audit',
  asyncHandler(async (req, res) => {
    const action = String(req.query.action || '').trim();
    const targetUserId = String(req.query.targetUserId || '').trim();
    const actorId = String(req.query.actorId || '').trim();
    const take = Math.min(500, Math.max(1, Number(req.query.limit) || 100));

    const entries = await prisma.adminAudit.findMany({
      where: {
        ...(action ? { action: containsText(action) } : {}),
        ...(targetUserId ? { targetUserId } : {}),
        ...(actorId ? { actorId } : {}),
      },
      include: {
        actor: { select: { id: true, name: true, handle: true } },
        target: { select: { id: true, name: true, handle: true, avatar: true } },
      },
      orderBy: { createdAt: 'desc' },
      take,
    });
    res.json({ entries: entries.map(auditView) });
  }),
);
