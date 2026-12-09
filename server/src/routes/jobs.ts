import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { requireAuth, type AuthRequest } from '../auth';
import {
  asyncHandler,
  containsText,
  HttpError,
  notify,
  parseJson,
  publicUser,
  validate,
} from '../utils';

export const jobsRouter = Router();

const APPLICATION_STATUSES = ['pending', 'shortlisted', 'accepted', 'rejected'] as const;

function serializeJob(job: any, viewerId?: string) {
  return {
    id: job.id,
    title: job.title,
    company: job.company,
    location: job.location,
    type: job.type,
    salary: job.salary,
    description: job.description,
    requirements: job.requirements,
    active: job.active,
    viewsCount: job.viewsCount ?? 0,
    closedAt: job.closedAt,
    createdAt: job.createdAt,
    updatedAt: job.updatedAt,
    applicantsCount: job._count?.applications ?? job.applications?.length ?? 0,
    applied: job.applications
      ? job.applications.some((application: any) => application.userId === viewerId)
      : false,
    mine: job.posterId === viewerId,
    poster: job.poster
      ? {
          id: job.poster.id,
          name: job.poster.name,
          handle: job.poster.handle,
          avatar: job.poster.avatar,
          verified: job.poster.verified,
        }
      : undefined,
  };
}

jobsRouter.get(
  '/jobs',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const q = String(req.query.q || '').trim();
    const location = String(req.query.location || '').trim();
    const type = String(req.query.type || '').trim();
    const company = String(req.query.company || '').trim();
    const sort = String(req.query.sort || 'newest');
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));

    const where: Record<string, unknown> = { active: true };
    const filters: Record<string, unknown>[] = [];
    if (q) {
      filters.push({
        OR: [
          { title: containsText(q) },
          { company: containsText(q) },
          { description: containsText(q) },
        ],
      });
    }
    if (location) filters.push({ location: containsText(location) });
    if (type) filters.push({ type });
    if (company) filters.push({ company: containsText(company) });
    if (filters.length) where.AND = filters;

    const orderBy =
      sort === 'oldest'
        ? { createdAt: 'asc' as const }
        : sort === 'applicants'
          ? { applications: { _count: 'desc' as const } }
          : { createdAt: 'desc' as const };

    const [jobs, total] = await Promise.all([
      prisma.job.findMany({
        where,
        include: {
          poster: true,
          applications: { select: { userId: true } },
          _count: { select: { applications: true } },
        },
        orderBy,
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.job.count({ where }),
    ]);

    res.json({
      jobs: jobs.map((job) => serializeJob(job, req.userId)),
      total,
      page,
      hasMore: page * limit < total,
    });
  }),
);

jobsRouter.get(
  '/jobs/mine/applications',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const applications = await prisma.jobApplication.findMany({
      where: { userId: req.userId! },
      include: {
        job: {
          include: {
            poster: true,
            applications: { select: { userId: true } },
            _count: { select: { applications: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json({
      applications: applications.map((application) => ({
        id: application.id,
        status: application.status,
        coverLetter: application.coverLetter,
        createdAt: application.createdAt,
        updatedAt: application.updatedAt,
        reviewedAt: application.reviewedAt,
        job: serializeJob(application.job, req.userId),
      })),
    });
  }),
);

jobsRouter.get(
  '/jobs/mine/posted',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(50, Math.max(1, Number(req.query.limit || 20)));
    const [jobs, total] = await Promise.all([
      prisma.job.findMany({
        where: { posterId: req.userId! },
        include: {
          applications: {
            include: { user: true },
            orderBy: { createdAt: 'desc' },
          },
          _count: { select: { applications: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.job.count({ where: { posterId: req.userId! } }),
    ]);

    res.json({
      jobs: jobs.map((job) => ({
        ...serializeJob(job, req.userId),
        applications: job.applications.map((application) => ({
          id: application.id,
          status: application.status,
          coverLetter: application.coverLetter,
          createdAt: application.createdAt,
          updatedAt: application.updatedAt,
          reviewedAt: application.reviewedAt,
          user: {
            ...publicUser(application.user, req.userId),
            freelancerProfile: parseJson(application.user.freelancerProfile, null),
          },
        })),
      })),
      total,
      page,
      hasMore: page * limit < total,
    });
  }),
);

jobsRouter.get(
  '/jobs/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const job = await prisma.job.findUnique({
      where: { id: req.params.id },
      include: {
        poster: true,
        applications: { select: { userId: true, status: true } },
        _count: { select: { applications: true } },
      },
    });
    if (!job) throw new HttpError(404, 'Job not found.');

    await prisma.job.update({
      where: { id: job.id },
      data: { viewsCount: { increment: 1 } },
    });

    const application = job.applications.find(
      (item) => item.userId === req.userId,
    );
    res.json({
      job: {
        ...serializeJob(job, req.userId),
        viewsCount: job.viewsCount + 1,
        myApplicationStatus: application?.status || null,
      },
    });
  }),
);

const jobSchema = z.object({
  title: z.string().trim().min(3).max(100),
  company: z.string().trim().min(2).max(80),
  location: z.string().trim().min(2).max(80),
  type: z.enum(['Full-time', 'Part-time', 'Contract', 'Freelance', 'Internship']).default('Full-time'),
  salary: z.string().trim().max(60).default('Negotiable'),
  description: z.string().trim().min(10).max(2000),
  requirements: z.string().trim().max(2000).default(''),
});

jobsRouter.post(
  '/jobs',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(jobSchema, req.body);
    const job = await prisma.job.create({
      data: { ...body, posterId: req.userId! },
      include: { poster: true, _count: { select: { applications: true } } },
    });
    res.status(201).json({ job: serializeJob(job, req.userId) });
  }),
);

const jobUpdateSchema = jobSchema.partial().extend({
  active: z.boolean().optional(),
});

jobsRouter.patch(
  '/jobs/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(jobUpdateSchema, req.body);
    const job = await prisma.job.findUnique({ where: { id: req.params.id } });
    if (!job) throw new HttpError(404, 'Job not found.');
    if (job.posterId !== req.userId) throw new HttpError(403, 'You can only edit your own job posts.');

    const updated = await prisma.job.update({
      where: { id: job.id },
      data: {
        ...(body.title !== undefined ? { title: body.title } : {}),
        ...(body.company !== undefined ? { company: body.company } : {}),
        ...(body.location !== undefined ? { location: body.location } : {}),
        ...(body.type !== undefined ? { type: body.type } : {}),
        ...(body.salary !== undefined ? { salary: body.salary } : {}),
        ...(body.description !== undefined ? { description: body.description } : {}),
        ...(body.requirements !== undefined ? { requirements: body.requirements } : {}),
        ...(body.active !== undefined
          ? { active: body.active, closedAt: body.active ? null : new Date() }
          : {}),
      },
      include: {
        poster: true,
        applications: { select: { userId: true } },
        _count: { select: { applications: true } },
      },
    });
    res.json({ job: serializeJob(updated, req.userId) });
  }),
);

jobsRouter.delete(
  '/jobs/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const job = await prisma.job.findUnique({ where: { id: req.params.id } });
    if (!job) throw new HttpError(404, 'Job not found.');
    if (job.posterId !== req.userId) throw new HttpError(403, 'You can only remove your own job posts.');
    await prisma.job.delete({ where: { id: job.id } });
    res.json({ ok: true });
  }),
);

const applySchema = z.object({ coverLetter: z.string().trim().max(1500).default('') });

jobsRouter.post(
  '/jobs/:id/apply',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(applySchema, req.body);
    const job = await prisma.job.findUnique({ where: { id: req.params.id } });
    if (!job) throw new HttpError(404, 'Job not found.');
    if (!job.active) throw new HttpError(409, 'This job is closed and no longer accepts applications.');
    if (job.posterId === req.userId) throw new HttpError(400, 'You cannot apply to your own job.');

    const existing = await prisma.jobApplication.findUnique({
      where: { jobId_userId: { jobId: job.id, userId: req.userId! } },
    });
    if (existing) throw new HttpError(409, 'You have already applied to this job.');

    const application = await prisma.jobApplication.create({
      data: { jobId: job.id, userId: req.userId!, coverLetter: body.coverLetter },
    });
    await notify({
      userId: job.posterId,
      actorId: req.userId,
      type: 'job_application',
      text: `applied for ${job.title}`,
      link: `/jobs/${job.id}`,
    });
    res.status(201).json({ application });
  }),
);

jobsRouter.delete(
  '/jobs/:id/apply',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const application = await prisma.jobApplication.findUnique({
      where: { jobId_userId: { jobId: req.params.id, userId: req.userId! } },
    });
    if (!application) throw new HttpError(404, 'You have not applied to this job.');
    if (application.status !== 'pending') {
      throw new HttpError(409, 'Your application has already been reviewed and cannot be withdrawn.');
    }
    await prisma.jobApplication.delete({ where: { id: application.id } });
    res.json({ ok: true });
  }),
);

jobsRouter.get(
  '/jobs/:id/applications',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const job = await prisma.job.findUnique({ where: { id: req.params.id } });
    if (!job) throw new HttpError(404, 'Job not found.');
    if (job.posterId !== req.userId) {
      throw new HttpError(403, 'Only the job poster can view applicants.');
    }
    const applications = await prisma.jobApplication.findMany({
      where: { jobId: job.id },
      include: { user: true },
      orderBy: { createdAt: 'desc' },
    });
    res.json({
      applications: applications.map((application) => ({
        id: application.id,
        status: application.status,
        coverLetter: application.coverLetter,
        createdAt: application.createdAt,
        updatedAt: application.updatedAt,
        reviewedAt: application.reviewedAt,
        user: {
          ...publicUser(application.user, req.userId),
          freelancerProfile: parseJson(application.user.freelancerProfile, null),
        },
      })),
      total: applications.length,
    });
  }),
);

const applicationStatusSchema = z.object({
  status: z.enum(APPLICATION_STATUSES),
});

jobsRouter.patch(
  '/jobs/:id/applications/:applicationId',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(applicationStatusSchema, req.body);
    const job = await prisma.job.findUnique({ where: { id: req.params.id } });
    if (!job) throw new HttpError(404, 'Job not found.');
    if (job.posterId !== req.userId) {
      throw new HttpError(403, 'Only the job poster can review applicants.');
    }
    const application = await prisma.jobApplication.findFirst({
      where: { id: req.params.applicationId, jobId: job.id },
      include: { user: true },
    });
    if (!application) throw new HttpError(404, 'Application not found.');

    const updated = await prisma.jobApplication.update({
      where: { id: application.id },
      data: { status: body.status, reviewedAt: new Date() },
      include: { user: true },
    });
    await notify({
      userId: application.userId,
      actorId: req.userId,
      type: 'job_status',
      text: `your application for ${job.title} is now ${body.status}`,
      link: `/jobs/${job.id}`,
    });
    res.json({
      application: {
        id: updated.id,
        status: updated.status,
        reviewedAt: updated.reviewedAt,
        updatedAt: updated.updatedAt,
        user: publicUser(updated.user, req.userId),
      },
    });
  }),
);
