import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../prisma';
import { requireAuth, type AuthRequest } from '../auth';
import { asyncHandler, containsText, HttpError, notify, parseJson, validate } from '../utils';

export const coinsRouter = Router();

/**
 * Coins are sold by approved money loaders for cash. There is no payment
 * gateway: the buyer pays the loader directly, and the loader credits coins
 * from stock they bought from the platform owner.
 */
export const COIN_PACKAGES = [
  { id: 'coins100', label: 'Starter', coins: 100 },
  { id: 'coins500', label: 'Popular', coins: 500 },
  { id: 'coins1000', label: 'Creator', coins: 1000 },
  { id: 'coins2500', label: 'Superfan', coins: 2500 },
];

/**
 * Fixed platform rates in NPR per 100 coins:
 * - money loaders buy stock from the platform at NPR 320 per 100 coins
 * - money loaders sell coins to members at NPR 340 per 100 coins only
 */
export const LOADER_WHOLESALE_RATE = 320;
export const LOADER_RETAIL_RATE = 340;

const COIN_STEP = 100;
const MIN_COINS = 100;
const MAX_COINS = 100000;
const MIN_LOADER_STOCK_REQUEST = 100;
const MAX_LOADER_STOCK_REQUEST = 5000;
const ADMIN_STOCK_PAYMENT_KEY = 'loader_stock_payment';

/** NPR for a number of coins at a rate expressed per 100 coins. */
export function nprForCoins(coins: number, ratePer100: number): number {
  return Math.round((coins / 100) * ratePer100 * 100) / 100;
}

function normalizeHandle(value: string): string {
  return value.trim().replace(/^@/, '').toLowerCase();
}

type LoaderStats = {
  rating: number | null;
  ratingCount: number;
  salesCount: number;
};

/**
 * Public loader reputation. Points/stock stay private: the directory only
 * exposes the average rating and how many completed sales a loader has.
 */
async function loadersStats(loaderIds: string[]) {
  const stats = new Map<string, LoaderStats>();
  if (!loaderIds.length) return stats;

  const [sales, reviews] = await Promise.all([
    prisma.coinSale.groupBy({
      by: ['loaderId'],
      where: { loaderId: { in: loaderIds }, status: 'completed' },
      _count: { _all: true },
    }),
    prisma.coinSale.findMany({
      where: { loaderId: { in: loaderIds }, status: 'completed', rating: { not: null } },
      select: { loaderId: true, rating: true },
    }),
  ]);

  for (const row of sales) {
    stats.set(row.loaderId, {
      rating: null,
      ratingCount: 0,
      salesCount: row._count._all,
    });
  }
  const totals = new Map<string, { sum: number; count: number }>();
  for (const review of reviews) {
    if (!review.rating) continue;
    const current = totals.get(review.loaderId) || { sum: 0, count: 0 };
    current.sum += review.rating;
    current.count += 1;
    totals.set(review.loaderId, current);
  }
  for (const [loaderId, total] of totals) {
    const entry = stats.get(loaderId) || { rating: null, ratingCount: 0, salesCount: 0 };
    entry.rating = Math.round((total.sum / total.count) * 10) / 10;
    entry.ratingCount = total.count;
    stats.set(loaderId, entry);
  }
  return stats;
}

function loaderView(profile: any, user: any, stats?: LoaderStats) {
  return {
    id: user.id,
    loaderCode: user.loaderCode,
    name: user.name,
    handle: user.handle,
    avatar: user.avatar,
    verified: user.verified,
    businessName: profile.businessName,
    phone: profile.phone,
    area: profile.area,
    retailRate: LOADER_RETAIL_RATE,
    paymentQr: profile.paymentQr || '',
    paymentNote: profile.paymentNote || '',
    rating: stats?.rating ?? null,
    ratingCount: stats?.ratingCount ?? 0,
    salesCount: stats?.salesCount ?? 0,
  };
}

async function approvedLoader(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: { loaderProfile: true },
  });
  if (!user || user.loaderStatus !== 'approved' || !user.loaderProfile) {
    throw new HttpError(403, 'An approved money loader account is required.');
  }
  return user;
}

/**
 * Moves coins from a loader's stock to a buyer. The caller must run this inside
 * a transaction. The conditional update prevents overselling under concurrency.
 */
async function transferCoins(
  tx: any,
  params: {
    loaderProfileId: string;
    buyerId: string;
    coins: number;
    amountNpr: number;
    wholesaleRate: number;
    loaderName: string;
  },
) {
  const wholesaleCost = nprForCoins(params.coins, params.wholesaleRate);
  const earning = Math.round((params.amountNpr - wholesaleCost) * 100) / 100;

  const stock = await tx.loaderProfile.updateMany({
    where: { id: params.loaderProfileId, stockCoins: { gte: params.coins } },
    data: {
      stockCoins: { decrement: params.coins },
      soldCoins: { increment: params.coins },
      earnedNpr: { increment: earning },
    },
  });
  if (stock.count === 0) {
    throw new HttpError(409, 'Not enough coin stock. Buy stock from the platform owner first.');
  }

  await tx.user.update({
    where: { id: params.buyerId },
    data: { coins: { increment: params.coins } },
  });
  await tx.coinTransaction.create({
    data: {
      userId: params.buyerId,
      amount: params.coins,
      type: 'purchase',
      note: `Bought ${params.coins} coins from ${params.loaderName}`,
    },
  });

  return { wholesaleCost, earning };
}

const coinsSchema = z
  .coerce.number()
  .int()
  .min(MIN_COINS, `Minimum is ${MIN_COINS} coins.`)
  .max(MAX_COINS)
  .refine((value) => value % COIN_STEP === 0, `Coins must be in steps of ${COIN_STEP}.`);

/* ── Public / buyer ─────────────────────────────────────────────────────── */

coinsRouter.get('/coins/config', (_req, res) => {
  res.json({
    currency: 'coins',
    gateway: null,
    provider: 'money-loader',
    minCoins: MIN_COINS,
    step: COIN_STEP,
    defaultRetailRate: LOADER_RETAIL_RATE,
    defaultWholesaleRate: LOADER_WHOLESALE_RATE,
    coinsPerNpr: 100 / LOADER_RETAIL_RATE,
    packages: COIN_PACKAGES,
  });
});

coinsRouter.get(
  '/coins/loaders',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const q = String(req.query.q || '').trim();
    const area = String(req.query.area || '').trim();

    const profiles = await prisma.loaderProfile.findMany({
      where: {
        // A loader who wants coins for themselves must buy from another loader.
        userId: { not: req.userId! },
        user: { is: { loaderStatus: 'approved' } },
        ...(area ? { area: containsText(area) } : {}),
        ...(q
          ? {
              OR: [
                { businessName: containsText(q) },
                { area: containsText(q) },
                { user: { is: { name: containsText(q) } } },
                { user: { is: { handle: containsText(q) } } },
                { user: { is: { loaderCode: containsText(q) } } },
              ],
            }
          : {}),
      },
      include: { user: true },
      orderBy: [{ soldCoins: 'desc' }, { createdAt: 'asc' }],
      take: 50,
    });

    const stats = await loadersStats(profiles.map((profile) => profile.userId));
    // The 1.1.6 Android bundle still reads stockCoins in its old buy sheet.
    // Keep the field for native requests so those phones do not crash, but
    // always send 0: a loader's real point balance is never public.
    const nativeApp = /^https:\/\/localhost$|^capacitor:\/\/localhost$/.test(
      String(req.header('origin') || ''),
    );
    res.json({
      loaders: profiles.map((profile) => ({
        ...loaderView(profile, profile.user, stats.get(profile.userId)),
        ...(nativeApp ? { stockCoins: 0 } : {}),
      })),
    });
  }),
);

const paymentProofSchema = z
  .string({ required_error: 'Upload your payment screenshot.' })
  .trim()
  .min(1, 'Upload your payment screenshot.')
  .max(500);

const requestSchema = z.object({
  loaderId: z.string().trim().min(1, 'Choose a money loader.'),
  coins: coinsSchema,
  note: z.string().trim().max(200).optional(),
});

coinsRouter.post(
  '/coins/request',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(requestSchema, req.body);

    const loader = await prisma.user.findUnique({
      where: { id: body.loaderId },
      include: { loaderProfile: true },
    });
    if (!loader || loader.loaderStatus !== 'approved' || !loader.loaderProfile) {
      throw new HttpError(404, 'This money loader is not available.');
    }
    if (loader.id === req.userId) throw new HttpError(400, 'You cannot request coins from yourself.');

    const buyer = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!buyer) throw new HttpError(404, 'Account not found.');

    const pending = await prisma.coinSale.count({
      where: { buyerId: buyer.id, status: 'pending' },
    });
    if (pending > 0) {
      throw new HttpError(
        409,
        'You already have a pending coin request. Finish it or cancel it before sending another.',
      );
    }

    const amountNpr = nprForCoins(body.coins, LOADER_RETAIL_RATE);
    const sale = await prisma.coinSale.create({
      data: {
        loaderId: loader.id,
        buyerId: buyer.id,
        coins: body.coins,
        amountNpr,
        status: 'pending',
        note: body.note || '',
      },
    });

    await notify({
      userId: loader.id,
      actorId: buyer.id,
      type: 'coins',
      text: `${buyer.name} requested ${body.coins} coins (NPR ${amountNpr.toLocaleString()}).`,
      link: '/money-loader',
    });

    res.status(201).json({
      request: sale,
      payTo: {
        loaderId: loader.id,
        name: loader.loaderProfile.businessName,
        area: loader.loaderProfile.area,
        phone: loader.loaderProfile.phone,
        amountNpr,
        qr: loader.loaderProfile.paymentQr || '',
        paymentNote: loader.loaderProfile.paymentNote || '',
      },
    });
  }),
);

coinsRouter.get(
  '/coins/requests',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const requests = await prisma.coinSale.findMany({
      where: { buyerId: req.userId! },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: { loader: { include: { loaderProfile: true } } },
    });
    res.json({
      requests: requests.map((sale) => ({
        ...sale,
        loader: {
          id: sale.loader.id,
          name: sale.loader.name,
          handle: sale.loader.handle,
          avatar: sale.loader.avatar,
          businessName: sale.loader.loaderProfile?.businessName || sale.loader.name,
          phone: sale.loader.loaderProfile?.phone || '',
          area: sale.loader.loaderProfile?.area || '',
          retailRate: LOADER_RETAIL_RATE,
          paymentQr: sale.loader.loaderProfile?.paymentQr || '',
          paymentNote: sale.loader.loaderProfile?.paymentNote || '',
        },
      })),
    });
  }),
);

const proofSchema = z.object({ proof: paymentProofSchema });

coinsRouter.post(
  '/coins/requests/:id/payment-proof',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(proofSchema, req.body);
    const sale = await prisma.coinSale.findFirst({
      where: { id: req.params.id, buyerId: req.userId!, status: 'pending' },
      include: { buyer: true },
    });
    if (!sale) throw new HttpError(404, 'Pending request not found.');

    const updated = await prisma.coinSale.update({
      where: { id: sale.id },
      data: { paymentProof: body.proof },
    });
    await notify({
      userId: sale.loaderId,
      actorId: sale.buyerId,
      type: 'coins',
      text: `${sale.buyer.name} uploaded a payment screenshot for ${sale.coins.toLocaleString()} coins.`,
      link: '/money-loader',
    });
    res.json({ request: updated });
  }),
);

coinsRouter.post(
  '/coins/requests/:id/cancel',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const sale = await prisma.coinSale.findFirst({
      where: { id: req.params.id, buyerId: req.userId! },
    });
    if (!sale) throw new HttpError(404, 'Request not found.');
    if (sale.status !== 'pending') throw new HttpError(409, 'This request can no longer be cancelled.');
    await prisma.coinSale.update({ where: { id: sale.id }, data: { status: 'cancelled' } });
    res.json({ ok: true });
  }),
);

coinsRouter.get(
  '/coins/history',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const [purchases, transactions] = await Promise.all([
      prisma.coinSale.findMany({
        where: { buyerId: req.userId!, status: 'completed' },
        orderBy: { createdAt: 'desc' },
        take: 50,
        include: { loader: { include: { loaderProfile: true } } },
      }),
      prisma.coinTransaction.findMany({
        where: { userId: req.userId! },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);
    res.json({
      purchases: purchases.map((sale) => ({
        ...sale,
        loader: {
          id: sale.loader.id,
          name: sale.loader.name,
          handle: sale.loader.handle,
          avatar: sale.loader.avatar,
          businessName: sale.loader.loaderProfile?.businessName || sale.loader.name,
          area: sale.loader.loaderProfile?.area || '',
        },
      })),
      transactions,
    });
  }),
);

/* ── Member-to-member coin transfers ────────────────────────────────────── */

const transferLimiter = rateLimit({
  windowMs: 60_000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req as AuthRequest).userId || req.ip || 'anonymous',
  message: { error: 'Too many transfer attempts. Please wait a minute and try again.' },
});

const transferSchema = z.object({
  recipient: z.string().trim().min(2, 'Enter the handle or email of the member.'),
  coins: z.coerce.number().int().min(1, 'Send at least 1 coin.').max(100000),
  note: z.string().trim().max(200).optional(),
  idempotencyKey: z.string().trim().min(8).max(100).optional(),
});

function transferView(transfer: any) {
  return {
    id: transfer.id,
    coins: transfer.coins,
    note: transfer.note,
    createdAt: transfer.createdAt,
    sender: {
      id: transfer.sender.id,
      name: transfer.sender.name,
      handle: transfer.sender.handle,
      avatar: transfer.sender.avatar,
    },
    receiver: {
      id: transfer.receiver.id,
      name: transfer.receiver.name,
      handle: transfer.receiver.handle,
      avatar: transfer.receiver.avatar,
    },
  };
}

coinsRouter.post(
  '/coins/transfer',
  requireAuth,
  transferLimiter,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(transferSchema, req.body);
    const senderId = req.userId!;
    const idempotencyKey =
      body.idempotencyKey || String(req.header('Idempotency-Key') || '').trim() || undefined;

    if (idempotencyKey) {
      const existing = await prisma.coinTransfer.findUnique({
        where: { senderId_idempotencyKey: { senderId, idempotencyKey } },
        include: { sender: true, receiver: true },
      });
      if (existing) {
        const current = await prisma.user.findUnique({
          where: { id: senderId },
          select: { coins: true },
        });
        return res.json({
          duplicate: true,
          coins: current?.coins ?? 0,
          transfer: transferView(existing),
        });
      }
    }

    const raw = body.recipient;
    const handle = normalizeHandle(raw);
    const receiver = await prisma.user.findFirst({
      where: {
        OR: [{ id: raw }, { handle }, { email: raw.toLowerCase() }],
      },
    });
    if (!receiver) throw new HttpError(404, 'No Sathi account matches that handle or email.');
    if (receiver.id === senderId) throw new HttpError(400, 'You cannot send coins to yourself.');

    const [sender, blocked] = await Promise.all([
      prisma.user.findUnique({ where: { id: senderId } }),
      prisma.block.findFirst({
        where: {
          OR: [
            { blockerId: senderId, blockedId: receiver.id },
            { blockerId: receiver.id, blockedId: senderId },
          ],
        },
        select: { id: true },
      }),
    ]);
    if (!sender) throw new HttpError(404, 'Account not found.');
    if (blocked) throw new HttpError(403, 'You cannot send coins to this member.');
    if (sender.coins < body.coins) {
      throw new HttpError(
        402,
        `You need ${body.coins - sender.coins} more coins. Buy coins from a money loader to continue.`,
      );
    }

    try {
      const result = await prisma.$transaction(async (tx) => {
        const debited = await tx.user.updateMany({
          where: { id: senderId, coins: { gte: body.coins } },
          data: { coins: { decrement: body.coins } },
        });
        if (debited.count === 0) {
          throw new HttpError(402, 'Your coin balance changed. Check it and try again.');
        }

        await tx.user.update({
          where: { id: receiver.id },
          data: { coins: { increment: body.coins } },
        });

        const transfer = await tx.coinTransfer.create({
          data: {
            senderId,
            receiverId: receiver.id,
            coins: body.coins,
            note: body.note || '',
            idempotencyKey,
          },
          include: { sender: true, receiver: true },
        });

        await tx.coinTransaction.create({
          data: {
            userId: senderId,
            amount: -body.coins,
            type: 'transfer_sent',
            note: `Sent ${body.coins} coins to @${receiver.handle}`,
            refId: transfer.id,
            idempotencyKey: idempotencyKey ? `transfer:${idempotencyKey}` : undefined,
          },
        });
        await tx.coinTransaction.create({
          data: {
            userId: receiver.id,
            amount: body.coins,
            type: 'transfer_received',
            note: `Received ${body.coins} coins from @${sender.handle}`,
            refId: transfer.id,
            idempotencyKey: `transfer-rx:${transfer.id}`,
          },
        });

        const updatedSender = await tx.user.findUnique({
          where: { id: senderId },
          select: { coins: true },
        });

        return { transfer, coins: updatedSender?.coins ?? sender.coins - body.coins };
      });

      await notify({
        userId: receiver.id,
        actorId: senderId,
        type: 'coins',
        text: `${sender.name} sent you ${body.coins.toLocaleString()} coins.`,
        link: '/earnings',
      });

      return res.status(201).json({ ...result, transfer: transferView(result.transfer) });
    } catch (error: any) {
      if (error?.code === 'P2002' && idempotencyKey) {
        const existing = await prisma.coinTransfer.findUnique({
          where: { senderId_idempotencyKey: { senderId, idempotencyKey } },
          include: { sender: true, receiver: true },
        });
        if (existing) {
          const current = await prisma.user.findUnique({
            where: { id: senderId },
            select: { coins: true },
          });
          return res.json({
            duplicate: true,
            coins: current?.coins ?? 0,
            transfer: transferView(existing),
          });
        }
      }
      throw error;
    }
  }),
);

coinsRouter.get(
  '/coins/transfers',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const [sent, received, user] = await Promise.all([
      prisma.coinTransfer.findMany({
        where: { senderId: req.userId! },
        include: { sender: true, receiver: true },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      prisma.coinTransfer.findMany({
        where: { receiverId: req.userId! },
        include: { sender: true, receiver: true },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      prisma.user.findUnique({ where: { id: req.userId! }, select: { coins: true } }),
    ]);
    res.json({
      sent: sent.map(transferView),
      received: received.map(transferView),
      coins: user?.coins ?? 0,
    });
  }),
);

/* ── Money loader ───────────────────────────────────────────────────────── */

const applySchema = z.object({
  businessName: z.string().trim().min(2, 'Enter your shop or business name.').max(80),
  phone: z.string().trim().min(7, 'Enter a phone number customers can call.').max(30),
  area: z.string().trim().max(80).optional(),
});

coinsRouter.post(
  '/loader/apply',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(applySchema, req.body);
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user) throw new HttpError(404, 'Account not found.');
    if (user.loaderStatus === 'approved') {
      throw new HttpError(400, 'You are already an approved money loader.');
    }

    const profile = await prisma.loaderProfile.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        businessName: body.businessName,
        phone: body.phone,
        area: body.area || '',
        wholesaleRate: LOADER_WHOLESALE_RATE,
        retailRate: LOADER_RETAIL_RATE,
      },
      update: {
        businessName: body.businessName,
        phone: body.phone,
        area: body.area || '',
        wholesaleRate: LOADER_WHOLESALE_RATE,
        retailRate: LOADER_RETAIL_RATE,
      },
    });

    if (user.loaderStatus !== 'pending') {
      await prisma.user.update({ where: { id: user.id }, data: { loaderStatus: 'pending' } });
    }

    res.status(201).json({ status: 'pending', profile });
  }),
);

coinsRouter.get(
  '/loader/me',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.userId! },
      include: { loaderProfile: true },
    });
    if (!user) throw new HttpError(404, 'Account not found.');

    const [pendingRequests, pendingStockRequests, stats] = await Promise.all([
      prisma.coinSale.count({ where: { loaderId: user.id, status: 'pending' } }),
      prisma.loaderOrder.count({ where: { loaderId: user.id, status: 'pending' } }),
      loadersStats([user.id]),
    ]);

    res.json({
      status: user.loaderStatus,
      loaderCode: user.loaderCode,
      profile: user.loaderProfile
        ? {
            ...user.loaderProfile,
            wholesaleRate: LOADER_WHOLESALE_RATE,
            retailRate: LOADER_RETAIL_RATE,
          }
        : null,
      pendingRequests,
      pendingStockRequests,
      stats: stats.get(user.id) || { rating: null, ratingCount: 0, salesCount: 0 },
    });
  }),
);

const loaderProfileSchema = z.object({
  paymentQr: z.string().trim().max(500).optional(),
  paymentNote: z.string().trim().max(200).optional(),
});

coinsRouter.patch(
  '/loader/profile',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(loaderProfileSchema, req.body);
    const profile = await prisma.loaderProfile.findUnique({ where: { userId: req.userId! } });
    if (!profile) throw new HttpError(404, 'Send a money loader application first.');

    const updated = await prisma.loaderProfile.update({
      where: { userId: req.userId! },
      data: {
        ...(body.paymentQr !== undefined ? { paymentQr: body.paymentQr } : {}),
        ...(body.paymentNote !== undefined ? { paymentNote: body.paymentNote } : {}),
      },
    });
    res.json({ profile: updated });
  }),
);

coinsRouter.get(
  '/loader/stock-payment',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const loader = await approvedLoader(req.userId!);
    const setting = await prisma.platformSetting.findUnique({
      where: { key: ADMIN_STOCK_PAYMENT_KEY },
    });
    const payment = parseJson<{ qr?: string; note?: string }>(setting?.value, {});
    res.json({
      qr: payment.qr || '',
      note: payment.note || '',
      minCoins: MIN_LOADER_STOCK_REQUEST,
      maxCoins: MAX_LOADER_STOCK_REQUEST,
      wholesaleRate: LOADER_WHOLESALE_RATE,
    });
  }),
);

const stockRequestSchema = z.object({
  coins: z.coerce
    .number()
    .int()
    .min(MIN_LOADER_STOCK_REQUEST, `Minimum is ${MIN_LOADER_STOCK_REQUEST} points.`)
    .max(MAX_LOADER_STOCK_REQUEST, `You can request at most ${MAX_LOADER_STOCK_REQUEST} points at a time.`)
    .refine((value) => value % COIN_STEP === 0, `Points must be in steps of ${COIN_STEP}.`),
  note: z.string().trim().max(200).optional(),
  paymentProof: paymentProofSchema,
});

coinsRouter.post(
  '/loader/orders',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const loader = await approvedLoader(req.userId!);
    const body = validate(stockRequestSchema, req.body);
    const profile = loader.loaderProfile!;
    const amountNpr = nprForCoins(body.coins, LOADER_WHOLESALE_RATE);

    const pending = await prisma.loaderOrder.count({
      where: { loaderId: loader.id, status: 'pending' },
    });
    if (pending > 0) {
      throw new HttpError(
        409,
        'You already have a pending point request. Wait for Sathi to send it or cancel it first.',
      );
    }

    const order = await prisma.loaderOrder.create({
      data: {
        loaderId: loader.id,
        coins: body.coins,
        amountNpr,
        status: 'pending',
        note: body.note || '',
        paymentProof: body.paymentProof,
      },
    });

    const admins = await prisma.user.findMany({
      where: { role: 'admin' },
      select: { id: true },
    });
    await Promise.all(
      admins.map((admin) =>
        notify({
          userId: admin.id,
          actorId: loader.id,
          type: 'coins',
          text: `${profile.businessName} uploaded a payment screenshot and requested ${body.coins.toLocaleString()} points (NPR ${amountNpr.toLocaleString()}).`,
          link: '/admin',
        }),
      ),
    );

    res.status(201).json({ order });
  }),
);

coinsRouter.post(
  '/loader/orders/:id/cancel',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const loader = await approvedLoader(req.userId!);
    const order = await prisma.loaderOrder.findFirst({
      where: { id: req.params.id, loaderId: loader.id, status: 'pending' },
    });
    if (!order) throw new HttpError(404, 'Pending stock request not found.');
    await prisma.loaderOrder.update({
      where: { id: order.id },
      data: { status: 'cancelled' },
    });
    res.json({ ok: true });
  }),
);

coinsRouter.get(
  '/loader/requests',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    await approvedLoader(req.userId!);
    const requests = await prisma.coinSale.findMany({
      where: { loaderId: req.userId!, status: 'pending' },
      orderBy: { createdAt: 'asc' },
      take: 50,
      include: { buyer: true },
    });
    res.json({
      requests: requests.map((sale) => ({
        ...sale,
        buyer: {
          id: sale.buyer.id,
          name: sale.buyer.name,
          handle: sale.buyer.handle,
          avatar: sale.buyer.avatar,
        },
      })),
    });
  }),
);

const sellSchema = z.object({
  buyer: z.string().trim().min(2, 'Enter the buyer handle or email.'),
  coins: coinsSchema,
  note: z.string().trim().max(200).optional(),
});

coinsRouter.post(
  '/loader/sell',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const loader = await approvedLoader(req.userId!);
    const body = validate(sellSchema, req.body);

    const raw = body.buyer;
    const handle = normalizeHandle(raw);
    const buyer = await prisma.user.findFirst({
      where: {
        OR: [{ id: raw }, { handle }, { email: raw.toLowerCase() }],
      },
    });
    if (!buyer) throw new HttpError(404, 'No Sathi account matches that handle or email.');
    if (buyer.id === loader.id) throw new HttpError(400, 'You cannot sell coins to yourself.');

    const amountNpr = nprForCoins(body.coins, LOADER_RETAIL_RATE);
    const profileId = loader.loaderProfile!.id;

    const result = await prisma.$transaction(async (tx) => {
      const sale = await tx.coinSale.create({
        data: {
          loaderId: loader.id,
          buyerId: buyer.id,
          coins: body.coins,
          amountNpr,
          status: 'completed',
          note: body.note || '',
        },
      });

      await transferCoins(tx, {
        loaderProfileId: profileId,
        buyerId: buyer.id,
        coins: body.coins,
        amountNpr,
        wholesaleRate: LOADER_WHOLESALE_RATE,
        loaderName: loader.loaderProfile!.businessName,
      });

      return sale;
    });

    await notify({
      userId: buyer.id,
      actorId: loader.id,
      type: 'coins',
      text: `${body.coins} coins added by ${loader.loaderProfile!.businessName}.`,
      link: '/wallet',
    });

    res.status(201).json({ sale: result, buyer: { id: buyer.id, name: buyer.name, handle: buyer.handle } });
  }),
);

coinsRouter.get(
  '/loader/sales',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    await approvedLoader(req.userId!);
    const sales = await prisma.coinSale.findMany({
      where: { loaderId: req.userId! },
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: { buyer: true },
    });
    res.json({
      sales: sales.map((sale) => ({
        ...sale,
        buyer: {
          id: sale.buyer.id,
          name: sale.buyer.name,
          handle: sale.buyer.handle,
          avatar: sale.buyer.avatar,
        },
      })),
    });
  }),
);

coinsRouter.post(
  '/loader/sales/:id/complete',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const loader = await approvedLoader(req.userId!);
    const sale = await prisma.coinSale.findFirst({
      where: { id: req.params.id, loaderId: loader.id },
    });
    if (!sale) throw new HttpError(404, 'Request not found.');
    if (sale.status !== 'pending') throw new HttpError(409, 'This request is not pending.');
    if (!sale.paymentProof) {
      throw new HttpError(409, 'The buyer has not uploaded a payment screenshot yet.');
    }

    const profile = loader.loaderProfile!;
    await prisma.$transaction(async (tx) => {
      const claimed = await tx.coinSale.updateMany({
        where: { id: sale.id, status: 'pending' },
        data: { status: 'completed' },
      });
      if (claimed.count === 0) throw new HttpError(409, 'This request was already processed.');

      await transferCoins(tx, {
        loaderProfileId: profile.id,
        buyerId: sale.buyerId,
        coins: sale.coins,
        amountNpr: sale.amountNpr,
        wholesaleRate: LOADER_WHOLESALE_RATE,
        loaderName: profile.businessName,
      });
    });

    await notify({
      userId: sale.buyerId,
      actorId: loader.id,
      type: 'coins',
      text: `${sale.coins} coins added by ${profile.businessName}.`,
      link: '/wallet',
    });

    res.json({ ok: true });
  }),
);

coinsRouter.post(
  '/loader/sales/:id/cancel',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const sale = await prisma.coinSale.findFirst({
      where: {
        id: req.params.id,
        OR: [{ loaderId: req.userId! }, { buyerId: req.userId! }],
      },
    });
    if (!sale) throw new HttpError(404, 'Request not found.');
    if (sale.status !== 'pending') throw new HttpError(409, 'This request can no longer be cancelled.');
    await prisma.coinSale.update({ where: { id: sale.id }, data: { status: 'cancelled' } });
    res.json({ ok: true });
  }),
);

const ratingSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  note: z.string().trim().max(200).optional(),
});

coinsRouter.post(
  '/coins/requests/:id/rating',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(ratingSchema, req.body);
    const sale = await prisma.coinSale.findFirst({
      where: { id: req.params.id, buyerId: req.userId!, status: 'completed' },
      include: { buyer: true },
    });
    if (!sale) throw new HttpError(404, 'Completed purchase not found.');
    if (sale.rating) throw new HttpError(409, 'You already rated this purchase.');

    await prisma.coinSale.update({
      where: { id: sale.id },
      data: { rating: body.rating, ratingNote: body.note || '', ratedAt: new Date() },
    });
    await notify({
      userId: sale.loaderId,
      actorId: sale.buyerId,
      type: 'coins',
      text: `${sale.buyer.name} rated you ${body.rating}/5 after buying ${sale.coins.toLocaleString()} coins.`,
      link: '/money-loader',
    });
    res.json({ ok: true });
  }),
);

coinsRouter.get(
  '/loader/orders',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    await approvedLoader(req.userId!);
    const orders = await prisma.loaderOrder.findMany({
      where: { loaderId: req.userId! },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ orders });
  }),
);

coinsRouter.get(
  '/loader/settlements',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    await approvedLoader(req.userId!);
    const settlements = await prisma.loaderSettlement.findMany({
      where: { loaderId: req.userId! },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ settlements });
  }),
);
