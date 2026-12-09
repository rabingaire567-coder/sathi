import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { requireAuth, type AuthRequest } from '../auth';
import { asyncHandler, HttpError, notify, validate } from '../utils';

export const walletRouter = Router();

const MIN_WITHDRAWAL = 1500;

walletRouter.get(
  '/wallet',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user) throw new HttpError(404, 'Account not found.');
    const [transactions, sources, pending] = await Promise.all([
      prisma.walletTransaction.findMany({
        where: { userId: user.id },
        orderBy: { createdAt: 'desc' },
        take: 20,
      }),
      prisma.walletTransaction.groupBy({
        by: ['type'],
        where: {
          userId: user.id,
          amount: { gt: 0 },
          status: 'completed',
          type: { in: ['video', 'gift', 'membership', 'tip', 'sale', 'agency'] },
        },
        _sum: { amount: true },
      }),
      prisma.withdrawal.findMany({
        where: { userId: user.id, status: 'pending' },
        orderBy: { createdAt: 'desc' },
      }),
    ]);

    const sourceMap: Record<string, number> = {
      video: 0,
      gift: 0,
      membership: 0,
      tip: 0,
      sale: 0,
      agency: 0,
    };
    sources.forEach((source) => {
      sourceMap[source.type] = source._sum.amount || 0;
    });

    res.json({
      balance: user.balance,
      coins: user.coins,
      minimumWithdrawal: MIN_WITHDRAWAL,
      loaderStatus: user.loaderStatus,
      loaderCode: user.loaderCode,
      sources: sourceMap,
      lifetimeEarned: Object.values(sourceMap).reduce((sum, value) => sum + value, 0),
      pendingWithdrawals: pending.reduce((sum, item) => sum + item.amount, 0),
      pendingWithdrawalCount: pending.length,
      transactions,
      withdrawals: pending,
    });
  }),
);

walletRouter.get(
  '/wallet/transactions',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const transactions = await prisma.walletTransaction.findMany({
      where: { userId: req.userId! },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({ transactions });
  }),
);

const withdrawSchema = z.object({
  amount: z.coerce.number().min(MIN_WITHDRAWAL, `Minimum withdrawal is NPR ${MIN_WITHDRAWAL}.`),
  method: z.enum(['bank', 'wallet']).default('bank'),
  account: z.string().trim().min(4, 'Enter the account or wallet number to receive the money.'),
  idempotencyKey: z.string().trim().min(8).max(100).optional(),
});

function withdrawalReference() {
  const stamp = Date.now().toString(36).toUpperCase().slice(-6);
  const random = Math.random().toString(36).toUpperCase().slice(2, 6);
  return `WD-${stamp}${random}`;
}

walletRouter.post(
  '/wallet/withdraw',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(withdrawSchema, req.body);
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user) throw new HttpError(404, 'Account not found.');
    const idempotencyKey =
      body.idempotencyKey || String(req.header('Idempotency-Key') || '').trim() || undefined;

    if (idempotencyKey) {
      const existing = await prisma.withdrawal.findUnique({
        where: { userId_idempotencyKey: { userId: user.id, idempotencyKey } },
      });
      if (existing) return res.json({ withdrawal: existing, duplicate: true });
    }

    if (body.amount > user.balance) {
      throw new HttpError(400, 'Withdrawal amount exceeds your available balance.');
    }

    let withdrawal;
    try {
      withdrawal = await prisma.$transaction(async (tx) => {
        // Conditional debit: two requests cannot spend the same balance twice.
        const reserved = await tx.user.updateMany({
          where: { id: user.id, balance: { gte: body.amount } },
          data: { balance: { decrement: body.amount } },
        });
        if (reserved.count === 0) {
          throw new HttpError(400, 'Withdrawal amount exceeds your available balance.');
        }

        const record = await tx.withdrawal.create({
          data: {
            userId: user.id,
            amount: body.amount,
            method: body.method,
            account: body.account,
            status: 'pending',
            reference: withdrawalReference(),
            idempotencyKey,
          },
        });
        await tx.walletTransaction.create({
          data: {
            userId: user.id,
            type: 'withdrawal',
            title:
              body.method === 'bank'
                ? `Withdrawal to bank account · ${record.reference}`
                : `Withdrawal to wallet · ${record.reference}`,
            amount: -body.amount,
            status: 'pending',
            refId: record.id,
          },
        });
        return record;
      });
    } catch (error: any) {
      if (error?.code === 'P2002' && idempotencyKey) {
        const existing = await prisma.withdrawal.findUnique({
          where: { userId_idempotencyKey: { userId: user.id, idempotencyKey } },
        });
        if (existing) return res.json({ withdrawal: existing, duplicate: true });
      }
      throw error;
    }

    await notify({
      userId: user.id,
      type: 'withdrawal',
      text: `Your withdrawal of NPR ${body.amount.toLocaleString()} is being processed · ${withdrawal.reference}.`,
      link: '/earnings',
    });

    res.status(201).json({ withdrawal });
  }),
);

walletRouter.get(
  '/wallet/withdrawals',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const withdrawals = await prisma.withdrawal.findMany({
      where: { userId: req.userId! },
      include: { reviewedBy: { select: { name: true, handle: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ withdrawals });
  }),
);
