import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { requireAuth, type AuthRequest } from '../auth';
import { asyncHandler, HttpError, notify, validate } from '../utils';

export const monetizationRouter = Router();

const REAPPLY_COOLDOWN_DAYS = 7;
const DAY_MS = 24 * 60 * 60 * 1000;

export const CREATOR_TIERS = [
  {
    key: 'rising',
    name: 'Rising Creator',
    requirements: [
      { key: 'followers', label: 'At least 100 Followers', target: 100 },
      { key: 'views', label: '1,000 valid views in the last 30 days', target: 1000 },
      { key: 'uploads', label: '3 public uploads in the last 90 days', target: 3 },
      { key: 'age', label: 'Account at least 30 days old', target: 30 },
    ],
    unlocks: ['Tips', 'Basic Creator Analytics', 'Affiliate program applications'],
  },
  {
    key: 'active',
    name: 'Active',
    requirements: [
      { key: 'followers', label: 'At least 500 Followers', target: 500 },
      { key: 'views', label: '10,000 valid views in the last 30 days', target: 10000 },
      { key: 'uploads', label: '5 public uploads in the last 90 days', target: 5 },
      { key: 'age', label: 'Account at least 60 days old', target: 60 },
    ],
    unlocks: ['Eligible advertisements', 'Gifts and Live Gifts', 'Brand collaborations'],
  },
  {
    key: 'professional',
    name: 'Professional',
    requirements: [
      { key: 'followers', label: 'At least 1,000 Followers', target: 1000 },
      { key: 'views', label: '100,000 valid views in the last 30 days', target: 100000 },
      { key: 'uploads', label: '10 public uploads in the last 90 days', target: 10 },
      { key: 'age', label: 'Account at least 60 days old', target: 60 },
    ],
    unlocks: [
      'Memberships',
      'Paid communities',
      'Premium content',
      'Advanced partnerships',
      'Special creator rewards',
    ],
  },
] as const;

const TIER_KEYS = CREATOR_TIERS.map((tier) => tier.key);

async function monetizationState(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new HttpError(404, 'Account not found.');
  const now = new Date();
  const days30 = new Date(now.getTime() - 30 * DAY_MS);
  const days90 = new Date(now.getTime() - 90 * DAY_MS);
  const [views, uploads, latestRejection, pending] = await Promise.all([
    prisma.post.aggregate({
      where: { authorId: userId, createdAt: { gte: days30 } },
      _sum: { viewsCount: true },
    }),
    prisma.post.count({ where: { authorId: userId, createdAt: { gte: days90 } } }),
    prisma.monetizationApplication.findFirst({
      where: { userId, status: 'rejected' },
      orderBy: { createdAt: 'desc' },
    }),
    prisma.monetizationApplication.findFirst({
      where: { userId, status: 'pending' },
      orderBy: { createdAt: 'desc' },
    }),
  ]);
  const ageDays = Math.floor((now.getTime() - user.createdAt.getTime()) / DAY_MS);
  const values: Record<string, number> = {
    followers: user.followersCount,
    views: views._sum.viewsCount || 0,
    uploads,
    age: ageDays,
  };
  const tiers = CREATOR_TIERS.map((tier) => {
    const requirements = tier.requirements.map((requirement) => ({
      ...requirement,
      current: values[requirement.key],
      met: values[requirement.key] >= requirement.target,
    }));
    return {
      ...tier,
      requirements,
      met: requirements.every((requirement) => requirement.met),
    };
  });
  const highestTier = [...tiers].reverse().find((tier) => tier.met);
  const nextTier = tiers.find((tier) => !tier.met) || null;
  const currentTier = user.monetizationTier && user.monetizationTier !== 'none'
    ? tiers.find((tier) => tier.key === user.monetizationTier) || null
    : null;
  const cooldownUntil =
    latestRejection && user.monetizationStatus !== 'active'
      ? new Date((latestRejection.reviewedAt || latestRejection.createdAt).getTime() + REAPPLY_COOLDOWN_DAYS * DAY_MS)
      : null;
  const cooldownActive = Boolean(cooldownUntil && cooldownUntil.getTime() > now.getTime());
  const active = user.monetizationStatus === 'active';
  const canApply =
    !active &&
    !pending &&
    Boolean(user.verified) &&
    tiers[0].met &&
    !cooldownActive;

  return {
    user,
    tiers,
    values,
    verified: user.verified,
    eligible: user.verified && tiers[0].met,
    highestTier: highestTier?.key || null,
    nextTier,
    benefits: currentTier?.unlocks || [],
    status: user.monetizationStatus,
    tier: user.monetizationTier,
    accountAgeDays: ageDays,
    pendingApplication: pending,
    cooldownUntil,
    cooldownDays: REAPPLY_COOLDOWN_DAYS,
    canApply,
  };
}

monetizationRouter.get(
  '/monetization',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const state = await monetizationState(req.userId!);
    const applications = await prisma.monetizationApplication.findMany({
      where: { userId: req.userId! },
      orderBy: { createdAt: 'desc' },
    });
    const activeApplication = applications.find((application) => application.status === 'pending') || null;
    res.json({
      status: state.status,
      tier: state.tier,
      eligible: state.eligible,
      verified: state.verified,
      highestTier: state.highestTier,
      nextTier: state.nextTier,
      benefits: state.benefits,
      accountAgeDays: state.accountAgeDays,
      tiers: state.tiers,
      applications,
      activeApplication,
      canApply: state.canApply,
      cooldownUntil: state.cooldownUntil,
      cooldownDays: state.cooldownDays,
      verificationRequired: !state.verified,
      programme: {
        revenueSharePercent: 70,
        payoutCurrency: 'NPR',
        minimumWithdrawal: 1500,
      },
    });
  }),
);

const applySchema = z.object({ note: z.string().trim().max(500).default('') });

monetizationRouter.post(
  '/monetization/apply',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(applySchema, req.body);
    const state = await monetizationState(req.userId!);
    if (state.status === 'active') {
      throw new HttpError(409, 'You are already enrolled in the creator programme.');
    }
    if (!state.verified) {
      throw new HttpError(400, 'Profile verification is required before applying for monetization.');
    }
    if (!state.tiers[0].met) {
      throw new HttpError(400, 'You do not meet the Rising Creator requirements yet.');
    }
    if (state.pendingApplication) throw new HttpError(409, 'Your application is already under review.');
    if (state.cooldownUntil && state.cooldownUntil.getTime() > Date.now()) {
      throw new HttpError(
        429,
        `Please wait until ${state.cooldownUntil.toISOString().slice(0, 10)} before applying again.`,
      );
    }

    const tier = state.highestTier || 'rising';
    const application = await prisma.$transaction(async (tx) => {
      const created = await tx.monetizationApplication.create({
        data: {
          userId: req.userId!,
          tier,
          note: body.note,
        },
      });
      await tx.user.update({
        where: { id: req.userId! },
        data: { monetizationStatus: 'pending' },
      });
      return created;
    });
    const admins = await prisma.user.findMany({ where: { role: 'admin' }, select: { id: true } });
    await Promise.all(
      admins.map((admin) =>
        notify({
          userId: admin.id,
          actorId: req.userId,
          type: 'monetization',
          text: `applied for ${tier} creator monetization`,
          link: '/admin',
        }),
      ),
    );
    res.status(201).json({ application });
  }),
);

monetizationRouter.delete(
  '/monetization/applications/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const application = await prisma.monetizationApplication.findUnique({
      where: { id: req.params.id },
    });
    if (!application) throw new HttpError(404, 'Application not found.');
    if (application.userId !== req.userId) throw new HttpError(403, 'This application is not yours.');
    if (application.status !== 'pending') {
      throw new HttpError(409, 'Only an application under review can be cancelled.');
    }
    await prisma.$transaction([
      prisma.monetizationApplication.update({
        where: { id: application.id },
        data: {
          status: 'cancelled',
          decisionNote: 'Cancelled by the creator.',
          reviewedAt: new Date(),
        },
      }),
      prisma.user.update({
        where: { id: req.userId! },
        data: { monetizationStatus: 'none' },
      }),
    ]);
    res.json({ ok: true, status: 'cancelled' });
  }),
);

monetizationRouter.get(
  '/monetization/applications',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const applications = await prisma.monetizationApplication.findMany({
      where: { userId: req.userId! },
      orderBy: { createdAt: 'desc' },
      include: { reviewedBy: { select: { id: true, name: true, handle: true } } },
    });
    res.json({ applications });
  }),
);

monetizationRouter.get(
  '/monetization/tiers',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const state = await monetizationState(req.userId!);
    res.json({
      tiers: state.tiers,
      currentTier: state.tier,
      highestTier: state.highestTier,
      nextTier: state.nextTier,
      revenueSharePercent: 70,
    });
  }),
);

// ─── Creator analytics ─────────────────────────────────────────────────────
export const analyticsRouter = Router();

const DISTRICT_DEFAULTS = [
  { district: 'Kathmandu', percent: 34 },
  { district: 'Lalitpur', percent: 18 },
  { district: 'Pokhara', percent: 14 },
  { district: 'Bhaktapur', percent: 9 },
  { district: 'Chitwan', percent: 7 },
  { district: 'Biratnagar', percent: 5 },
  { district: 'Other', percent: 13 },
];

function startOfDay(date: Date) {
  const value = new Date(date);
  value.setHours(0, 0, 0, 0);
  return value;
}

function endOfDay(date: Date) {
  const value = new Date(date);
  value.setHours(23, 59, 59, 999);
  return value;
}

function percentChange(current: number, previous: number) {
  if (previous === 0) return current === 0 ? 0 : 100;
  return Math.round(((current - previous) / previous) * 1000) / 10;
}

function sum(items: number[]) {
  return items.reduce((total, value) => total + value, 0);
}

analyticsRouter.get(
  '/analytics',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const rangeParam = String(req.query.range || '7');
    const user = await prisma.user.findUnique({ where: { id: req.userId! } });
    if (!user) throw new HttpError(404, 'Account not found.');

    const now = new Date();
    let days: number;
    let from: Date;
    let to: Date;
    if (rangeParam === 'custom') {
      if (!req.query.from || !req.query.to) {
        throw new HttpError(400, 'Custom ranges need both a from and a to date.');
      }
      const parsedFrom = new Date(String(req.query.from));
      const parsedTo = new Date(String(req.query.to));
      if (Number.isNaN(parsedFrom.getTime()) || Number.isNaN(parsedTo.getTime())) {
        throw new HttpError(400, 'Invalid custom date range.');
      }
      from = startOfDay(parsedFrom);
      to = endOfDay(parsedTo);
      if (from.getTime() > to.getTime()) {
        throw new HttpError(400, 'The start date must be before the end date.');
      }
      days = Math.floor((to.getTime() - from.getTime()) / DAY_MS) + 1;
      if (days > 365) throw new HttpError(400, 'Custom ranges are limited to 365 days.');
    } else {
      const requested = Number(rangeParam);
      days = [7, 30, 60, 90].includes(requested) ? requested : 7;
      from = startOfDay(new Date(now.getTime() - (days - 1) * DAY_MS));
      to = now;
    }

    let scope = 'self';
    let scopeName: string | null = null;
    let authorIds = [user.id];
    if (String(req.query.scope || '') === 'agency') {
      const agency =
        (await prisma.agency.findFirst({ where: { ownerId: user.id } })) ||
        (await prisma.agency.findFirst({
          where: {
            members: { some: { userId: user.id, status: 'completed', role: 'manager' } },
          },
        }));
      if (!agency) throw new HttpError(403, 'Only the agency owner or a manager can view agency analytics.');
      const members = await prisma.agencyMember.findMany({
        where: { agencyId: agency.id, status: 'completed' },
        select: { userId: true },
      });
      authorIds = [...new Set([agency.ownerId, ...members.map((member) => member.userId)])];
      scope = 'agency';
      scopeName = agency.name;
    }

    const previousTo = new Date(from.getTime() - 1);
    const previousFrom = new Date(from.getTime() - days * DAY_MS);

    const [posts, previousPosts, follows, gifts, previousGifts, totals] = await Promise.all([
      prisma.post.findMany({
        where: { authorId: { in: authorIds }, createdAt: { gte: from, lte: to } },
        orderBy: { viewsCount: 'desc' },
      }),
      prisma.post.findMany({
        where: {
          authorId: { in: authorIds },
          createdAt: { gte: previousFrom, lte: previousTo },
        },
        select: { viewsCount: true, likesCount: true, commentsCount: true, sharesCount: true },
      }),
      prisma.follow.findMany({
        where: { followingId: { in: authorIds }, createdAt: { gte: from, lte: to } },
        select: { createdAt: true },
      }),
      prisma.giftTransaction.aggregate({
        where: { receiverId: { in: authorIds }, createdAt: { gte: from, lte: to } },
        _sum: { coins: true },
      }),
      prisma.giftTransaction.aggregate({
        where: { receiverId: { in: authorIds }, createdAt: { gte: previousFrom, lte: previousTo } },
        _sum: { coins: true },
      }),
      prisma.user.aggregate({
        where: { id: { in: authorIds } },
        _sum: { followersCount: true, followingCount: true, postsCount: true },
      }),
    ]);

    const views = sum(posts.map((post) => post.viewsCount));
    const likes = sum(posts.map((post) => post.likesCount));
    const comments = sum(posts.map((post) => post.commentsCount));
    const shares = sum(posts.map((post) => post.sharesCount));
    const previousViews = sum(previousPosts.map((post) => post.viewsCount));
    const previousLikes = sum(previousPosts.map((post) => post.likesCount));
    const followersTotal = totals._sum.followersCount || 0;
    const followingTotal = totals._sum.followingCount || 0;
    const giftsCoins = gifts._sum.coins || 0;
    const followersGained = follows.length;
    const previousFollowersGained = await prisma.follow.count({
      where: { followingId: { in: authorIds }, createdAt: { gte: previousFrom, lte: previousTo } },
    });
    const profileViews = Math.round(views * 0.18 + followersTotal * 0.06);
    const uniqueViewers = Math.round(views * 0.68);
    const engagementRate = views ? Math.round(((likes + comments + shares) / views) * 1000) / 10 : 0;

    const followerBaseline = Math.max(0, followersTotal - followersGained);
    let runningFollowers = followerBaseline;
    let dayCursor = new Date(from);
    const series = Array.from({ length: days }, () => {
      const dayEnd = new Date(dayCursor.getTime() + DAY_MS);
      const dayPosts = posts.filter(
        (post) => post.createdAt.getTime() >= dayCursor.getTime() && post.createdAt.getTime() < dayEnd.getTime(),
      );
      const newFollowers = follows.filter(
        (follow) =>
          follow.createdAt.getTime() >= dayCursor.getTime() && follow.createdAt.getTime() < dayEnd.getTime(),
      ).length;
      runningFollowers += newFollowers;
      const dayViews = sum(dayPosts.map((post) => post.viewsCount));
      const dayLikes = sum(dayPosts.map((post) => post.likesCount));
      const entry = {
        date: dayCursor.toISOString().slice(0, 10),
        label: dayCursor.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        views: dayViews,
        likes: dayLikes,
        profileViews: Math.round((profileViews / Math.max(days, 1)) * (dayViews ? 1 : 0.35)),
        followers: runningFollowers,
        newFollowers,
        posts: dayPosts.length,
      };
      dayCursor = dayEnd;
      return entry;
    });
    const bestDay = series.reduce(
      (best, entry) => (entry.views > best.views ? entry : best),
      series[0],
    );

    const audienceRows = await prisma.follow.findMany({
      where: { followingId: { in: authorIds } },
      select: { follower: { select: { district: true } } },
      take: 5000,
    });
    let audience: Array<{ district: string; percent: number; followers?: number }> = DISTRICT_DEFAULTS;
    if (audienceRows.length) {
      const counts = new Map<string, number>();
      audienceRows.forEach((row) => {
        const district = row.follower.district?.trim() || 'Other';
        counts.set(district, (counts.get(district) || 0) + 1);
      });
      const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1]);
      const top = sorted.slice(0, 6);
      const rest = sorted.slice(6).reduce((total, [, count]) => total + count, 0);
      const total = audienceRows.length;
      const toPercent = (count: number) => Math.round((count / total) * 1000) / 10;
      audience = top.map(([district, count]) => ({
        district,
        percent: toPercent(count),
        followers: count,
      }));
      if (rest > 0) audience.push({ district: 'Other', percent: toPercent(rest), followers: rest });
    } else {
      audience = DISTRICT_DEFAULTS.map((entry) => ({ ...entry, followers: 0 }));
    }

    const typeCounts = ['post', 'reel', 'video'].map((type) => ({
      name: type === 'post' ? 'Posts' : type === 'reel' ? 'Reels' : 'Videos',
      value: posts.filter((post) => post.type === type).length,
    }));
    const typeTotal = typeCounts.reduce((total, entry) => total + entry.value, 0);
    const contentTypes = typeCounts.map((entry) => ({
      ...entry,
      percent: typeTotal ? Math.round((entry.value / typeTotal) * 1000) / 10 : 0,
    }));

    const limit = Math.min(10, Math.max(1, Number(req.query.limit) || 5));

    res.json({
      range: rangeParam,
      from: from.toISOString(),
      to: to.toISOString(),
      days,
      scope,
      scopeName,
      metrics: {
        postViews: views,
        profileViews,
        likes,
        shares,
        comments,
        uniqueViewers,
        followersGained,
        earningsCoins: giftsCoins,
        engagementRate,
        postsPublished: posts.length,
        avgViewsPerPost: posts.length ? Math.round(views / posts.length) : 0,
      },
      estimates: {
        profileViews: true,
        uniqueViewers: true,
      },
      deltas: {
        views: percentChange(views, previousViews),
        likes: percentChange(likes, previousLikes),
        followers: previousFollowersGained
          ? percentChange(followersGained, previousFollowersGained)
          : followersGained
            ? 100
            : 0,
      },
      bestDay: bestDay ? { date: bestDay.date, label: bestDay.label, views: bestDay.views } : null,
      previous: {
        from: previousFrom.toISOString(),
        to: previousTo.toISOString(),
        views: previousViews,
        likes: previousLikes,
        followersGained: previousFollowersGained,
        earningsCoins: previousGifts._sum.coins || 0,
      },
      series,
      topPosts: posts.slice(0, limit).map((post) => ({
        id: post.id,
        type: post.type,
        content: post.content.slice(0, 120),
        image: post.image,
        views: post.viewsCount,
        likes: post.likesCount,
        comments: post.commentsCount,
        shares: post.sharesCount,
        createdAt: post.createdAt,
      })),
      contentTypes,
      audience,
      followers: followersTotal,
      following: followingTotal,
      postsCount: totals._sum.postsCount || 0,
    });
  }),
);
