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

export const freelancersRouter = Router();

function profileOf(user: any) {
  return parseJson<Record<string, any> | null>(user.freelancerProfile, null);
}

function freelancerCard(user: any) {
  const published = (user.gigs || []).filter((gig: any) => gig.status === 'published');
  return {
    ...publicUser(user, undefined),
    profile: profileOf(user),
    gigs: published,
    gigsCount: published.length,
    startingPrice: published.length
      ? Math.min(...published.map((gig: any) => gig.price))
      : null,
  };
}

function serializeGig(gig: any, viewerId?: string) {
  return {
    id: gig.id,
    userId: gig.userId,
    title: gig.title,
    description: gig.description,
    price: gig.price,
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
        startingPrice: published.length
          ? Math.min(...published.map((gig) => gig.price))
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
  hourlyRate: z.coerce.number().min(100).max(100000).default(500),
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
  price: z.coerce.number().min(100).max(500000),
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
    const maxPrice = Number(req.query.maxPrice || 0);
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
    if (maxPrice > 0) filters.push({ price: { lte: maxPrice } });
    if (maxDays > 0) filters.push({ deliveryDays: { lte: maxDays } });

    const where = {
      status: 'published',
      ...(filters.length ? { AND: filters } : {}),
    };
    const orderBy =
      sort === 'price_asc'
        ? { price: 'asc' as const }
        : sort === 'price_desc'
          ? { price: 'desc' as const }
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
    const gig = await prisma.gig.create({
      data: {
        userId: req.userId!,
        title: body.title,
        description: body.description,
        price: body.price,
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
    const updated = await prisma.gig.update({
      where: { id: gig.id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.price !== undefined ? { price: body.price } : {}),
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
