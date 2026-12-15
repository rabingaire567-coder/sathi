import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { requireAuth, type AuthRequest } from '../auth';
import { emitToUser } from '../realtime';
import {
  asyncHandler,
  containsText,
  HttpError,
  notify,
  parseJson,
  publicUser,
  validate,
} from '../utils';

import { LOADER_RETAIL_RATE } from './coins';

export const freelancersRouter = Router();

/** One coin is worth NPR 3.40 (money-loader retail rate: 340 per 100 coins). */
const COIN_NPR_RATE = LOADER_RETAIL_RATE / 100;
const GIG_FEE_RATE = 0;

function coinsToNpr(coins: number) {
  return Math.round(coins * COIN_NPR_RATE * 100) / 100;
}

function gigCoins(gig: any): number {
  if (gig.priceCoins > 0) return gig.priceCoins;
  return Math.max(1, Math.round((Number(gig.price) || 0) / COIN_NPR_RATE));
}

function profileOf(user: any) {
  return parseJson<Record<string, any> | null>(user.freelancerProfile, null);
}

function freelancerCard(user: any) {
  const published = (user.gigs || []).filter((gig: any) => gig.status === 'published');
  const coins = published.map(gigCoins);
  return {
    ...publicUser(user, undefined),
    profile: profileOf(user),
    gigs: published.map((gig: any) => ({ ...gig, priceCoins: gigCoins(gig), price: coinsToNpr(gigCoins(gig)) })),
    gigsCount: published.length,
    startingCoins: coins.length ? Math.min(...coins) : null,
    startingPrice: coins.length ? coinsToNpr(Math.min(...coins)) : null,
  };
}

function serializeGig(gig: any, viewerId?: string) {
  const priceCoins = gigCoins(gig);
  return {
    id: gig.id,
    userId: gig.userId,
    title: gig.title,
    description: gig.description,
    price: coinsToNpr(priceCoins),
    priceCoins,
    priceNpr: coinsToNpr(priceCoins),
    deliveryDays: gig.deliveryDays,
    skills: gig.skills,
    media: gig.media,
    status: gig.status,
    viewsCount: gig.viewsCount ?? 0,
    ordersCount: gig.ordersCount ?? 0,
    createdAt: gig.createdAt,
    updatedAt: gig.updatedAt,
    mine: gig.userId === viewerId,
    freelancer: gig.user
      ? {
          id: gig.user.id,
          name: gig.user.name,
          handle: gig.user.handle,
          avatar: gig.user.avatar,
          verified: gig.user.verified,
          profile: profileOf(gig.user),
        }
      : undefined,
  };
}

async function directConversation(userId: string, otherId: string) {
  const candidates = await prisma.conversation.findMany({
    where: {
      type: 'direct',
      AND: [
        { members: { some: { userId } } },
        { members: { some: { userId: otherId } } },
      ],
    },
    include: { members: true },
  });
  const existing = candidates.find((conversation) => conversation.members.length === 2);
  if (existing) return existing;
  return prisma.conversation.create({
    data: {
      type: 'direct',
      members: { create: [{ userId }, { userId: otherId }] },
      lastMessage: 'Say hi 👋',
    },
    include: { members: true },
  });
}

freelancersRouter.get(
  '/freelancers',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const q = String(req.query.q || '').trim();
    const skill = String(req.query.skill || '').trim();
    const district = String(req.query.district || '').trim();
    const minRate = Number(req.query.minRate || 0);
    const maxRate = Number(req.query.maxRate || 0);
    const sort = String(req.query.sort || 'followers');
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(40, Math.max(1, Number(req.query.limit || 20)));

    const filters: Record<string, unknown>[] = [];
    if (q) {
      filters.push({
        OR: [
          { name: containsText(q) },
          { handle: containsText(q) },
          { freelancerProfile: containsText(q) },
        ],
      });
    }
    if (skill) filters.push({ freelancerProfile: containsText(skill) });
    if (district) filters.push({ freelancerProfile: containsText(district) });

    const users = await prisma.user.findMany({
      where: {
        isFreelancer: true,
        ...(filters.length ? { AND: filters } : {}),
      },
      include: {
        gigs: { where: { status: 'published' }, orderBy: { createdAt: 'desc' } },
      },
      orderBy:
        sort === 'newest'
          ? { createdAt: 'desc' }
          : sort === 'rate_asc' || sort === 'rate_desc'
            ? { createdAt: 'desc' }
            : { followersCount: 'desc' },
      take: 200,
    });

    let cards = users.map(freelancerCard);
    if (minRate > 0) {
      cards = cards.filter((card) => Number(card.profile?.hourlyRate || 0) >= minRate);
    }
    if (maxRate > 0) {
      cards = cards.filter((card) => Number(card.profile?.hourlyRate || 0) <= maxRate);
    }
    if (sort === 'rate_asc') {
      cards.sort((a, b) => Number(a.profile?.hourlyRate || 0) - Number(b.profile?.hourlyRate || 0));
    } else if (sort === 'rate_desc') {
      cards.sort((a, b) => Number(b.profile?.hourlyRate || 0) - Number(a.profile?.hourlyRate || 0));
    }

    const total = cards.length;
    const start = (page - 1) * limit;
    res.json({
      freelancers: cards.slice(start, start + limit),
      total,
      page,
      hasMore: start + limit < total,
    });
  }),
);

freelancersRouter.get(
  '/freelancer/profile',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.userId! },
      include: { gigs: { orderBy: { createdAt: 'desc' } } },
    });
    if (!user) throw new HttpError(404, 'Account not found.');
    const inquiries = await prisma.gigInquiry.count({
      where: { freelancerId: user.id },
    });
    res.json({
      user: publicUser(user, req.userId),
      profile: profileOf(user),
      gigs: user.gigs,
      stats: {
        totalGigs: user.gigs.length,
        publishedGigs: user.gigs.filter((gig) => gig.status === 'published').length,
        inquiries,
      },
    });
  }),
);

freelancersRouter.get(
  '/freelancer/inquiries',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const inquiries = await prisma.gigInquiry.findMany({
      where: { freelancerId: req.userId! },
      include: { gig: true, buyer: true },
      orderBy: { createdAt: 'desc' },
      take: 100,
    });
    res.json({
      inquiries: inquiries.map((inquiry) => ({
        id: inquiry.id,
        message: inquiry.message,
        conversationId: inquiry.conversationId,
        createdAt: inquiry.createdAt,
        gig: {
          id: inquiry.gig.id,
          title: inquiry.gig.title,
          price: inquiry.gig.price,
        },
        buyer: publicUser(inquiry.buyer, req.userId),
      })),
    });
  }),
);

freelancersRouter.delete(
  '/freelancer/inquiries/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const inquiry = await prisma.gigInquiry.findUnique({
      where: { id: req.params.id },
    });
    if (!inquiry) throw new HttpError(404, 'Inquiry not found.');
    if (inquiry.freelancerId !== req.userId) {
      throw new HttpError(403, 'You can only remove inquiries sent to you.');
    }
    await prisma.gigInquiry.delete({ where: { id: inquiry.id } });
    res.json({ ok: true });
  }),
);

freelancersRouter.get(
  '/freelancers/:handle',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const handle = req.params.handle.toLowerCase().replace(/^@/, '');
    const user = await prisma.user.findUnique({
      where: { handle },
      include: { gigs: { orderBy: { createdAt: 'desc' } } },
    });
    if (!user) throw new HttpError(404, 'Freelancer not found.');
    const isSelf = user.id === req.userId;
    const published = user.gigs.filter((gig) => gig.status === 'published');
    res.json({
      user: publicUser(user, req.userId),
      profile: profileOf(user),
      gigs: isSelf ? user.gigs : published,
      stats: {
        publishedGigs: published.length,
        startingCoins: published.length
          ? Math.min(...published.map((gig) => gigCoins(gig)))
          : null,
        startingPrice: published.length
          ? coinsToNpr(Math.min(...published.map((gig) => gigCoins(gig))))
          : null,
        inquiries: await prisma.gigInquiry.count({ where: { freelancerId: user.id } }),
      },
      isSelf,
    });
  }),
);

const freelancerSchema = z.object({
  name: z.string().trim().min(2).max(60),
  district: z.string().trim().min(2).max(60),
  specialization: z.string().trim().min(2).max(80),
  experienceYears: z.coerce.number().min(0).max(50).default(1),
  description: z.string().trim().min(10).max(1500),
  hourlyRate: z.coerce.number().min(1).max(100000).default(500),
  skills: z.array(z.string().trim().min(1).max(30)).max(12).default([]),
});

freelancersRouter.post(
  '/freelancer/apply',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(freelancerSchema, req.body);
    const profile = {
      district: body.district,
      specialization: body.specialization,
      experienceYears: body.experienceYears,
      description: body.description,
      hourlyRate: body.hourlyRate,
      skills: body.skills,
    };
    const user = await prisma.user.update({
      where: { id: req.userId! },
      data: {
        isFreelancer: true,
        freelancerProfile: JSON.stringify(profile),
        ...(body.name ? { name: body.name } : {}),
      },
    });
    res.status(201).json({ user: publicUser(user, req.userId), profile });
  }),
);

freelancersRouter.patch(
  '/freelancer/profile',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(freelancerSchema.partial(), req.body);
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user) throw new HttpError(404, 'Account not found.');
    const current = profileOf(user) || {};
    const profile = {
      ...current,
      ...(body.district !== undefined ? { district: body.district } : {}),
      ...(body.specialization !== undefined ? { specialization: body.specialization } : {}),
      ...(body.experienceYears !== undefined ? { experienceYears: body.experienceYears } : {}),
      ...(body.description !== undefined ? { description: body.description } : {}),
      ...(body.hourlyRate !== undefined ? { hourlyRate: body.hourlyRate } : {}),
      ...(body.skills !== undefined ? { skills: body.skills } : {}),
    };
    const updated = await prisma.user.update({
      where: { id: user.id },
      data: {
        freelancerProfile: JSON.stringify(profile),
        isFreelancer: true,
        ...(body.name !== undefined ? { name: body.name } : {}),
      },
    });
    res.json({ user: publicUser(updated, req.userId), profile });
  }),
);

freelancersRouter.delete(
  '/freelancer/profile',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    await prisma.$transaction([
      prisma.user.update({
        where: { id: req.userId! },
        data: { isFreelancer: false },
      }),
      prisma.gig.updateMany({
        where: { userId: req.userId! },
        data: { status: 'draft' },
      }),
    ]);
    res.json({ ok: true });
  }),
);

const gigSchema = z.object({
  title: z.string().trim().min(3).max(100),
  description: z.string().trim().min(10).max(2000),
  priceCoins: z.coerce.number().int().min(1).max(10_000_000).optional(),
  price: z.coerce.number().min(1).max(50_000_000).optional(),
  deliveryDays: z.coerce.number().min(1).max(90).default(3),
  skills: z.array(z.string().trim().max(30)).max(12).default([]),
  media: z.string().trim().max(500).optional(),
  status: z.enum(['draft', 'published']).default('draft'),
});

freelancersRouter.get(
  '/gigs',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const q = String(req.query.q || '').trim();
    const skill = String(req.query.skill || '').trim();
    const maxPrice = Number(req.query.maxPrice || req.query.maxCoins || 0);
    const maxDays = Number(req.query.maxDays || 0);
    const sort = String(req.query.sort || 'newest');
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(40, Math.max(1, Number(req.query.limit || 20)));

    const filters: Record<string, unknown>[] = [];
    if (q) {
      filters.push({
        OR: [
          { title: containsText(q) },
          { description: containsText(q) },
          { skills: containsText(q) },
        ],
      });
    }
    if (skill) filters.push({ skills: containsText(skill) });
    if (maxPrice > 0) filters.push({ priceCoins: { lte: maxPrice } });
    if (maxDays > 0) filters.push({ deliveryDays: { lte: maxDays } });

    const where = {
      status: 'published',
      ...(filters.length ? { AND: filters } : {}),
    };
    const orderBy =
      sort === 'price_asc'
        ? { priceCoins: 'asc' as const }
        : sort === 'price_desc'
          ? { priceCoins: 'desc' as const }
          : { createdAt: 'desc' as const };

    const [gigs, total] = await Promise.all([
      prisma.gig.findMany({
        where,
        include: { user: true },
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.gig.count({ where }),
    ]);
    res.json({
      gigs: gigs.map((gig) => serializeGig(gig, req.userId)),
      total,
      page,
      hasMore: page * limit < total,
    });
  }),
);

freelancersRouter.get(
  '/gigs/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const gig = await prisma.gig.findUnique({
      where: { id: req.params.id },
      include: { user: true },
    });
    if (!gig) throw new HttpError(404, 'Gig not found.');
    if (gig.status !== 'published' && gig.userId !== req.userId) {
      throw new HttpError(404, 'Gig not found.');
    }
    await prisma.gig.update({
      where: { id: gig.id },
      data: { viewsCount: { increment: 1 } },
    });
    res.json({
      gig: {
        ...serializeGig(gig, req.userId),
        viewsCount: gig.viewsCount + 1,
        inquiriesCount: await prisma.gigInquiry.count({ where: { gigId: gig.id } }),
      },
    });
  }),
);

freelancersRouter.post(
  '/gigs',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(gigSchema, req.body);
    const priceCoins =
      body.priceCoins ?? (body.price !== undefined ? Math.max(1, Math.round(body.price / COIN_NPR_RATE)) : null);
    if (!priceCoins) {
      throw new HttpError(400, 'Set a price in coins.');
    }
    const gig = await prisma.gig.create({
      data: {
        userId: req.userId!,
        title: body.title,
        description: body.description,
        price: coinsToNpr(priceCoins),
        priceCoins,
        deliveryDays: body.deliveryDays,
        skills: (body.skills || []).join(','),
        media: body.media,
        status: body.status,
      },
      include: { user: true },
    });
    await prisma.user.update({ where: { id: req.userId! }, data: { isFreelancer: true } });
    res.status(201).json({ gig: serializeGig(gig, req.userId) });
  }),
);

freelancersRouter.patch(
  '/gigs/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const gig = await prisma.gig.findUnique({ where: { id: req.params.id } });
    if (!gig) throw new HttpError(404, 'Gig not found.');
    if (gig.userId !== req.userId) throw new HttpError(403, 'You can only edit your own gigs.');
    const body = validate(gigSchema.partial(), req.body);
    let nextPriceCoins: number | undefined;
    if (body.priceCoins !== undefined) {
      nextPriceCoins = body.priceCoins;
    } else if (body.price !== undefined) {
      nextPriceCoins = Math.max(1, Math.round(body.price / COIN_NPR_RATE));
    }
    const updated = await prisma.gig.update({
      where: { id: gig.id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(nextPriceCoins !== undefined
          ? { priceCoins: nextPriceCoins, price: coinsToNpr(nextPriceCoins) }
          : {}),
        ...(body.deliveryDays !== undefined ? { deliveryDays: body.deliveryDays } : {}),
        ...(body.skills !== undefined ? { skills: (body.skills || []).join(',') } : {}),
        ...(body.media !== undefined ? { media: body.media } : {}),
        ...(body.status !== undefined ? { status: body.status } : {}),
      },
      include: { user: true },
    });
    res.json({ gig: serializeGig(updated, req.userId) });
  }),
);

freelancersRouter.delete(
  '/gigs/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const gig = await prisma.gig.findUnique({ where: { id: req.params.id } });
    if (!gig) throw new HttpError(404, 'Gig not found.');
    if (gig.userId !== req.userId) throw new HttpError(403, 'You can only delete your own gigs.');
    await prisma.gig.delete({ where: { id: gig.id } });
    res.json({ ok: true });
  }),
);

const inquirySchema = z.object({
  message: z.string().trim().max(1000).optional(),
});

freelancersRouter.post(
  '/gigs/:id/inquire',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(inquirySchema, req.body);
    const gig = await prisma.gig.findUnique({
      where: { id: req.params.id },
      include: { user: true },
    });
    if (!gig) throw new HttpError(404, 'Gig not found.');
    if (gig.status !== 'published') throw new HttpError(409, 'This gig is not available.');
    if (gig.userId === req.userId) throw new HttpError(400, 'You cannot order your own gig.');

    const buyer = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!buyer) throw new HttpError(404, 'Account not found.');

    const content =
      body.message?.trim() ||
      `Hi ${gig.user.name.split(' ')[0]}, I'm interested in “${gig.title}”. Can we discuss the details?`;

    const conversation = await directConversation(req.userId!, gig.userId);
    const message = await prisma.message.create({
      data: {
        conversationId: conversation.id,
        senderId: req.userId!,
        content,
      },
    });
    await prisma.conversation.update({
      where: { id: conversation.id },
      data: { lastMessage: content, lastMessageAt: new Date() },
    });

    const inquiry = await prisma.gigInquiry.create({
      data: {
        gigId: gig.id,
        buyerId: req.userId!,
        freelancerId: gig.userId,
        conversationId: conversation.id,
        message: content,
      },
    });
    await prisma.gig.update({
      where: { id: gig.id },
      data: { ordersCount: { increment: 1 } },
    });

    const payload = {
      id: message.id,
      conversationId: conversation.id,
      content: message.content,
      createdAt: message.createdAt,
      senderId: message.senderId,
      sender: {
        id: buyer.id,
        name: buyer.name,
        handle: buyer.handle,
        avatar: buyer.avatar,
      },
    };
    const members = await prisma.conversationMember.findMany({
      where: { conversationId: conversation.id },
      select: { userId: true },
    });
    members.forEach((member) => {
      emitToUser(member.userId, 'message:new', payload);
      emitToUser(member.userId, 'conversation:updated', { conversationId: conversation.id });
    });

    await notify({
      userId: gig.userId,
      actorId: req.userId,
      type: 'gig_inquiry',
      text: `asked about your gig “${gig.title}”`,
      link: `/messages/${conversation.id}`,
    });

    res.status(201).json({
      inquiry: {
        id: inquiry.id,
        conversationId: conversation.id,
        message: inquiry.message,
        createdAt: inquiry.createdAt,
      },
      conversationId: conversation.id,
      messageId: message.id,
    });
  }),
);

/* ── Coin orders with escrow ──────────────────────────────────────────── */

function userSummary(user: any) {
  if (!user) return undefined;
  return {
    id: user.id,
    name: user.name,
    handle: user.handle,
    avatar: user.avatar,
    verified: user.verified,
  };
}

function serializeGigOrder(order: any, viewerId: string) {
  const isBuyer = order.buyerId === viewerId;
  const isSeller = order.sellerId === viewerId;
  const status = order.status;
  return {
    id: order.id,
    gigId: order.gigId,
    buyerId: order.buyerId,
    sellerId: order.sellerId,
    coins: order.coins,
    feeCoins: order.feeCoins || 0,
    sellerCoins: order.sellerCoins || order.coins,
    priceNpr: coinsToNpr(order.coins),
    status,
    note: order.note || '',
    deliveryNote: order.deliveryNote || '',
    role: isBuyer ? 'buyer' : isSeller ? 'seller' : 'viewer',
    canDeliver: isSeller && status === 'in_progress',
    canComplete: isBuyer && status === 'delivered',
    canCancel: (isBuyer || isSeller) && status === 'in_progress',
    canDispute: isBuyer && status === 'delivered',
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    deliveredAt: order.deliveredAt || null,
    completedAt: order.completedAt || null,
    cancelledAt: order.cancelledAt || null,
    refundedAt: order.refundedAt || null,
    gig: order.gig
      ? {
          id: order.gig.id,
          title: order.gig.title,
          description: order.gig.description,
          deliveryDays: order.gig.deliveryDays,
          media: order.gig.media,
          skills: order.gig.skills,
          priceCoins: gigCoins(order.gig),
        }
      : null,
    buyer: userSummary(order.buyer),
    seller: userSummary(order.seller),
  };
}

async function loadGigOrder(id: string) {
  const order = await prisma.gigOrder.findUnique({
    where: { id },
    include: {
      gig: true,
      buyer: { select: { id: true, name: true, handle: true, avatar: true, verified: true } },
      seller: { select: { id: true, name: true, handle: true, avatar: true, verified: true } },
    },
  });
  if (!order) throw new HttpError(404, 'Order not found.');
  return order;
}

freelancersRouter.get(
  '/gig-orders',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const include = {
      gig: true,
      buyer: { select: { id: true, name: true, handle: true, avatar: true, verified: true } },
      seller: { select: { id: true, name: true, handle: true, avatar: true, verified: true } },
    };
    const [purchases, sales] = await Promise.all([
      prisma.gigOrder.findMany({
        where: { buyerId: req.userId! },
        include,
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.gigOrder.findMany({
        where: { sellerId: req.userId! },
        include,
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
    ]);
    res.json({
      purchases: purchases.map((order) => serializeGigOrder(order, req.userId!)),
      sales: sales.map((order) => serializeGigOrder(order, req.userId!)),
    });
  }),
);

freelancersRouter.get(
  '/gig-orders/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const order = await loadGigOrder(req.params.id);
    const participant = order.buyerId === req.userId || order.sellerId === req.userId;
    if (!participant && req.userRole !== 'admin') {
      throw new HttpError(403, 'You can only view your own orders.');
    }
    res.json({ order: serializeGigOrder(order, req.userId!) });
  }),
);

const gigOrderSchema = z.object({
  note: z.string().trim().max(500).optional(),
  idempotencyKey: z.string().trim().min(8).max(100).optional(),
});

freelancersRouter.post(
  '/gigs/:id/orders',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(gigOrderSchema, req.body || {});
    const idempotencyKey =
      body.idempotencyKey || String(req.header('Idempotency-Key') || '').trim() || undefined;
    const include = {
      gig: true,
      buyer: { select: { id: true, name: true, handle: true, avatar: true, verified: true } },
      seller: { select: { id: true, name: true, handle: true, avatar: true, verified: true } },
    };

    if (idempotencyKey) {
      const existing = await prisma.gigOrder.findUnique({
        where: { buyerId_idempotencyKey: { buyerId: req.userId!, idempotencyKey } },
        include,
      });
      if (existing) {
        const buyer = await prisma.user.findUnique({ where: { id: req.userId! }, select: { coins: true } });
        res.json({
          order: serializeGigOrder(existing, req.userId!),
          balance: buyer?.coins ?? 0,
          duplicate: true,
        });
        return;
      }
    }

    const gig = await prisma.gig.findUnique({ where: { id: req.params.id } });
    if (!gig) throw new HttpError(404, 'Gig not found.');
    if (gig.status !== 'published') throw new HttpError(409, 'This gig is not available.');
    if (gig.userId === req.userId) throw new HttpError(400, 'You cannot order your own gig.');

    const coins = gigCoins(gig);
    const feeCoins = Math.round((coins * GIG_FEE_RATE) / 100);
    const sellerCoins = coins - feeCoins;

    try {
      const created = await prisma.$transaction(async (tx) => {
        const debit = await tx.user.updateMany({
          where: { id: req.userId!, coins: { gte: coins } },
          data: { coins: { decrement: coins } },
        });
        if (debit.count === 0) {
          throw new HttpError(
            402,
            `Not enough coins. This gig costs ${coins.toLocaleString()} coins. Top up your wallet to continue.`,
          );
        }
        const order = await tx.gigOrder.create({
          data: {
            gigId: gig.id,
            buyerId: req.userId!,
            sellerId: gig.userId,
            coins,
            feeCoins,
            sellerCoins,
            status: 'in_progress',
            note: body.note || '',
            idempotencyKey,
          },
        });
        await tx.coinTransaction.create({
          data: {
            userId: req.userId!,
            amount: -coins,
            type: 'gig_hold',
            note: `Held in escrow for gig “${gig.title}”`,
            refId: order.id,
          },
        });
        return order;
      });

      const full = await prisma.gigOrder.findUnique({ where: { id: created.id }, include });
      const buyer = await prisma.user.findUnique({ where: { id: req.userId! }, select: { coins: true } });
      await notify({
        userId: gig.userId,
        actorId: req.userId,
        type: 'gig_order',
        text: `placed an order for your gig “${gig.title}”. ${sellerCoins.toLocaleString()} coins are held in escrow until you deliver and the buyer accepts.`,
        link: '/freelancer/studio',
      });
      emitToUser(gig.userId, 'gig_order:new', { orderId: created.id, gigId: gig.id });
      res.status(201).json({
        order: serializeGigOrder(full!, req.userId!),
        balance: buyer?.coins ?? 0,
        message: `${coins.toLocaleString()} coins are held in escrow until you accept the delivery.`,
      });
    } catch (error) {
      if (idempotencyKey && (error as { code?: string }).code === 'P2002') {
        const existing = await prisma.gigOrder.findUnique({
          where: { buyerId_idempotencyKey: { buyerId: req.userId!, idempotencyKey } },
          include,
        });
        if (existing) {
          res.json({ order: serializeGigOrder(existing, req.userId!), duplicate: true });
          return;
        }
      }
      throw error;
    }
  }),
);

freelancersRouter.post(
  '/gig-orders/:id/deliver',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(z.object({ note: z.string().trim().max(1000).optional() }), req.body || {});
    const order = await loadGigOrder(req.params.id);
    if (order.sellerId !== req.userId) throw new HttpError(403, 'Only the freelancer can deliver this order.');
    const moved = await prisma.gigOrder.updateMany({
      where: { id: order.id, status: 'in_progress' },
      data: { status: 'delivered', deliveryNote: body.note || '', deliveredAt: new Date() },
    });
    if (!moved.count) throw new HttpError(409, 'This order is no longer waiting for delivery.');
    await notify({
      userId: order.buyerId,
      actorId: req.userId,
      type: 'gig_order',
      text: `delivered your order for “${order.gig.title}”. Review it and accept to release the escrow coins.`,
      link: '/freelancer/orders',
    });
    emitToUser(order.buyerId, 'gig_order:update', { orderId: order.id });
    res.json({ order: serializeGigOrder(await loadGigOrder(order.id), req.userId!) });
  }),
);

freelancersRouter.post(
  '/gig-orders/:id/complete',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const order = await loadGigOrder(req.params.id);
    if (order.buyerId !== req.userId) {
      throw new HttpError(403, 'Only the buyer can accept the delivery.');
    }
    const payout = order.sellerCoins > 0 ? order.sellerCoins : order.coins;
    await prisma.$transaction(async (tx) => {
      const moved = await tx.gigOrder.updateMany({
        where: { id: order.id, status: 'delivered' },
        data: { status: 'completed', completedAt: new Date() },
      });
      if (!moved.count) throw new HttpError(409, 'The freelancer has not delivered this order yet.');
      if (payout > 0) {
        await tx.user.update({ where: { id: order.sellerId }, data: { coins: { increment: payout } } });
        await tx.coinTransaction.create({
          data: {
            userId: order.sellerId,
            amount: payout,
            type: 'gig_sale',
            note: `Gig order completed: “${order.gig.title}”`,
            refId: order.id,
          },
        });
      }
    });
    await notify({
      userId: order.sellerId,
      actorId: req.userId,
      type: 'gig_order',
      text: `accepted your delivery for “${order.gig.title}”. ${payout.toLocaleString()} coins were released to your wallet.`,
      link: '/freelancer/studio',
    });
    emitToUser(order.sellerId, 'gig_order:update', { orderId: order.id });
    res.json({
      order: serializeGigOrder(await loadGigOrder(order.id), req.userId!),
      releasedCoins: payout,
    });
  }),
);

freelancersRouter.post(
  '/gig-orders/:id/cancel',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const order = await loadGigOrder(req.params.id);
    const isBuyer = order.buyerId === req.userId;
    const isSeller = order.sellerId === req.userId;
    if (!isBuyer && !isSeller) throw new HttpError(403, 'You are not part of this order.');
    const refund = order.coins;
    await prisma.$transaction(async (tx) => {
      const moved = await tx.gigOrder.updateMany({
        where: { id: order.id, status: 'in_progress' },
        data: {
          status: 'cancelled',
          cancelledAt: new Date(),
          refundedAt: new Date(),
        },
      });
      if (!moved.count) {
        throw new HttpError(409, 'This order can no longer be cancelled. Open a dispute after delivery instead.');
      }
      if (refund > 0) {
        await tx.user.update({ where: { id: order.buyerId }, data: { coins: { increment: refund } } });
        await tx.coinTransaction.create({
          data: {
            userId: order.buyerId,
            amount: refund,
            type: 'gig_refund',
            note: `Refund for gig “${order.gig.title}”`,
            refId: order.id,
          },
        });
      }
    });
    const otherId = isBuyer ? order.sellerId : order.buyerId;
    await notify({
      userId: otherId,
      actorId: req.userId,
      type: 'gig_order',
      text: `cancelled the order for “${order.gig.title}”. ${refund.toLocaleString()} escrow coins were refunded to the buyer.`,
      link: isBuyer ? '/freelancer/studio' : '/freelancer/orders',
    });
    emitToUser(otherId, 'gig_order:update', { orderId: order.id });
    res.json({
      order: serializeGigOrder(await loadGigOrder(order.id), req.userId!),
      refundedCoins: refund,
    });
  }),
);

freelancersRouter.post(
  '/gig-orders/:id/dispute',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const order = await loadGigOrder(req.params.id);
    if (order.buyerId !== req.userId) throw new HttpError(403, 'Only the buyer can open a dispute.');
    const moved = await prisma.gigOrder.updateMany({
      where: { id: order.id, status: 'delivered' },
      data: { status: 'disputed' },
    });
    if (!moved.count) throw new HttpError(409, 'Only delivered orders can be disputed.');
    await notify({
      userId: order.sellerId,
      actorId: req.userId,
      type: 'gig_order',
      text: `opened a dispute for “${order.gig.title}”. Escrow is on hold while Sathi reviews it.`,
      link: '/freelancer/studio',
    });
    res.json({ order: serializeGigOrder(await loadGigOrder(order.id), req.userId!) });
  }),
);
