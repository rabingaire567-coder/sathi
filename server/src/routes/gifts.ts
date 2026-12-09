import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { prisma } from '../prisma';
import { requireAuth, type AuthRequest } from '../auth';
import { asyncHandler, HttpError, notify, validate } from '../utils';

export const giftsRouter = Router();

const giftLimiter = rateLimit({
  windowMs: 60_000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => (req as AuthRequest).userId || req.ip || 'anonymous',
  message: { error: 'Too many gift attempts. Please wait a minute and try again.' },
});

const CREATOR_SHARE = 0.7;

function creatorShareFor(coins: number) {
  return Math.round(coins * CREATOR_SHARE * 100) / 100;
}

function giftView(gift: { name: string; emoji: string; key: string }, price: number) {
  return { name: gift.name, emoji: gift.emoji, key: gift.key, price };
}

giftsRouter.get(
  '/gifts',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const [gifts, user] = await Promise.all([
      prisma.gift.findMany({ where: { active: true }, orderBy: [{ order: 'asc' }, { price: 'asc' }] }),
      prisma.user.findUnique({ where: { id: req.userId! }, select: { coins: true } }),
    ]);
    res.json({
      gifts,
      coins: user?.coins ?? 0,
      creatorSharePercent: Math.round(CREATOR_SHARE * 100),
      minCustomCoins: 10,
      maxCustomCoins: 100000,
    });
  }),
);

const sendSchema = z.object({
  giftId: z.string().optional(),
  giftKey: z.string().optional(),
  receiverId: z.string().min(1),
  postId: z.string().optional(),
  customCoins: z.coerce.number().int().min(10).max(100000).optional(),
  message: z.string().trim().max(200).optional(),
  idempotencyKey: z.string().trim().min(8).max(100).optional(),
});

giftsRouter.post(
  '/gifts/send',
  requireAuth,
  giftLimiter,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(sendSchema, req.body);
    const idempotencyKey =
      body.idempotencyKey || String(req.header('Idempotency-Key') || '').trim() || undefined;
    const senderId = req.userId!;

    if (body.receiverId === senderId) throw new HttpError(400, 'You cannot gift yourself.');

    if (idempotencyKey) {
      const existing = await prisma.giftTransaction.findUnique({
        where: { senderId_idempotencyKey: { senderId, idempotencyKey } },
        include: { gift: true },
      });
      if (existing) {
        const current = await prisma.user.findUnique({
          where: { id: senderId },
          select: { coins: true },
        });
        return res.json({
          duplicate: true,
          coins: current?.coins ?? 0,
          giftTransaction: existing,
          gift: giftView(existing.gift, existing.coins),
          creatorShare: creatorShareFor(existing.coins),
        });
      }
    }

    const [receiver, sender] = await Promise.all([
      prisma.user.findUnique({ where: { id: body.receiverId } }),
      prisma.user.findUnique({ where: { id: senderId } }),
    ]);
    if (!receiver) throw new HttpError(404, 'Recipient not found.');
    if (!sender) throw new HttpError(404, 'Account not found.');

    const blocked = await prisma.block.findFirst({
      where: {
        OR: [
          { blockerId: senderId, blockedId: receiver.id },
          { blockerId: receiver.id, blockedId: senderId },
        ],
      },
      select: { id: true },
    });
    if (blocked) throw new HttpError(403, 'You cannot send a gift to this member.');

    let gift = body.giftId
      ? await prisma.gift.findUnique({ where: { id: body.giftId } })
      : body.giftKey
        ? await prisma.gift.findUnique({ where: { key: body.giftKey } })
        : null;

    const isCustom = Boolean(body.customCoins);
    if (!gift && !isCustom) throw new HttpError(400, 'Choose a gift to send.');
    if (gift && !gift.active) throw new HttpError(400, 'That gift is no longer available.');
    if (isCustom && (!body.customCoins || body.customCoins < 10)) {
      throw new HttpError(400, 'Custom gifts start at 10 coins.');
    }
    if (gift?.key === 'custom' && !isCustom) {
      throw new HttpError(400, 'Enter the custom gift amount.');
    }

    const price = isCustom ? body.customCoins! : gift!.price;
    if (sender.coins < price) {
      throw new HttpError(
        402,
        `You need ${price - sender.coins} more coins. Buy coins from a money loader to continue.`,
      );
    }

    if (!gift && isCustom) {
      gift = await prisma.gift.upsert({
        where: { key: 'custom' },
        create: { key: 'custom', name: 'Custom gift', emoji: '🎁', price: 10, order: 99 },
        update: {},
      });
    }

    const share = creatorShareFor(price);

    try {
      const result = await prisma.$transaction(async (tx) => {
        // Conditional debit: the balance check and the write happen atomically.
        const debited = await tx.user.updateMany({
          where: { id: sender.id, coins: { gte: price } },
          data: { coins: { decrement: price } },
        });
        if (debited.count === 0) {
          throw new HttpError(402, 'Your coin balance changed. Check it and try again.');
        }

        const updatedReceiver = await tx.user.update({
          where: { id: receiver.id },
          data: { balance: { increment: share } },
        });

        const giftTransaction = await tx.giftTransaction.create({
          data: {
            giftId: gift!.id,
            senderId: sender.id,
            receiverId: receiver.id,
            postId: body.postId,
            coins: price,
            message: body.message || '',
            idempotencyKey,
          },
        });

        await tx.coinTransaction.create({
          data: {
            userId: sender.id,
            amount: -price,
            type: 'gift_sent',
            note: `Sent ${gift!.name} to @${receiver.handle}`,
            refId: giftTransaction.id,
            idempotencyKey: idempotencyKey ? `gift:${idempotencyKey}` : undefined,
          },
        });

        await tx.walletTransaction.create({
          data: {
            userId: receiver.id,
            type: 'gift',
            title: `Gift from @${sender.handle}`,
            amount: share,
            status: 'completed',
            refId: giftTransaction.id,
          },
        });

        const updatedSender = await tx.user.findUnique({
          where: { id: sender.id },
          select: { coins: true },
        });

        return {
          coins: updatedSender?.coins ?? sender.coins - price,
          receiverBalance: updatedReceiver.balance,
          giftTransaction,
        };
      });

      await notify({
        userId: receiver.id,
        actorId: sender.id,
        type: 'gift',
        text: body.message
          ? `sent you a ${gift!.name} ${gift!.emoji} — “${body.message}”`
          : `sent you a ${gift!.name} ${gift!.emoji}`,
        link: body.postId ? `/post/${body.postId}` : `/u/${receiver.handle}`,
      });

      return res.status(201).json({
        ...result,
        gift: giftView(gift!, price),
        creatorShare: share,
      });
    } catch (error: any) {
      // A concurrent retry with the same key: return the first result.
      if (error?.code === 'P2002' && idempotencyKey) {
        const existing = await prisma.giftTransaction.findUnique({
          where: { senderId_idempotencyKey: { senderId, idempotencyKey } },
          include: { gift: true },
        });
        if (existing) {
          const current = await prisma.user.findUnique({
            where: { id: senderId },
            select: { coins: true },
          });
          return res.json({
            duplicate: true,
            coins: current?.coins ?? 0,
            giftTransaction: existing,
            gift: giftView(existing.gift, existing.coins),
            creatorShare: creatorShareFor(existing.coins),
          });
        }
      }
      throw error;
    }
  }),
);

giftsRouter.get(
  '/gifts/history',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const [sent, received] = await Promise.all([
      prisma.giftTransaction.findMany({
        where: { senderId: req.userId! },
        include: { gift: true, receiver: true, post: true },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      prisma.giftTransaction.findMany({
        where: { receiverId: req.userId! },
        include: { gift: true, sender: true, post: true },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
    ]);
    res.json({ sent, received });
  }),
);

giftsRouter.get(
  '/gifts/analytics',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const received = await prisma.giftTransaction.findMany({
      where: { receiverId: req.userId! },
      include: { gift: true, sender: true },
      orderBy: { createdAt: 'desc' },
    });
    const sent = await prisma.giftTransaction.findMany({
      where: { senderId: req.userId! },
      include: { gift: true, receiver: true },
      orderBy: { createdAt: 'desc' },
    });

    const bySupporter = new Map<string, { user: (typeof received)[number]['sender']; coins: number; count: number }>();
    received.forEach((gift) => {
      const current = bySupporter.get(gift.senderId);
      if (current) {
        current.coins += gift.coins;
        current.count += 1;
      } else {
        bySupporter.set(gift.senderId, { user: gift.sender, coins: gift.coins, count: 1 });
      }
    });
    const byGift = new Map<string, { name: string; emoji: string; coins: number; count: number }>();
    received.forEach((gift) => {
      const current = byGift.get(gift.giftId);
      if (current) {
        current.coins += gift.coins;
        current.count += 1;
      } else {
        byGift.set(gift.giftId, {
          name: gift.gift.name,
          emoji: gift.gift.emoji,
          coins: gift.coins,
          count: 1,
        });
      }
    });

    const totalReceivedCoins = received.reduce((sum, gift) => sum + gift.coins, 0);
    const totalSentCoins = sent.reduce((sum, gift) => sum + gift.coins, 0);

    res.json({
      totalReceivedCoins,
      totalSentCoins,
      totalReceivedNpr: Math.round(totalReceivedCoins * CREATOR_SHARE * 100) / 100,
      receivedCount: received.length,
      sentCount: sent.length,
      topSupporters: [...bySupporter.values()]
        .sort((a, b) => b.coins - a.coins)
        .slice(0, 5)
        .map((entry) => ({
          id: entry.user.id,
          name: entry.user.name,
          handle: entry.user.handle,
          avatar: entry.user.avatar,
          coins: entry.coins,
          count: entry.count,
        })),
      giftBreakdown: [...byGift.values()].sort((a, b) => b.coins - a.coins),
      recent: received.slice(0, 8).map((gift) => ({
        id: gift.id,
        coins: gift.coins,
        message: gift.message,
        createdAt: gift.createdAt,
        gift: gift.gift,
        sender: {
          id: gift.sender.id,
          name: gift.sender.name,
          handle: gift.sender.handle,
          avatar: gift.sender.avatar,
        },
      })),
    });
  }),
);

giftsRouter.get(
  '/coins/transactions',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const [transactions, user] = await Promise.all([
      prisma.coinTransaction.findMany({
        where: { userId: req.userId! },
        orderBy: { createdAt: 'desc' },
        take: 50,
      }),
      prisma.user.findUnique({ where: { id: req.userId! }, select: { coins: true } }),
    ]);
    res.json({ transactions, coins: user?.coins ?? 0 });
  }),
);
