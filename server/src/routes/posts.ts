import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import multer from 'multer';
import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { requireAuth, type AuthRequest } from '../auth';
import { maxUploadBytes, saveUploadBuffer, usesBufferStorage } from '../storage';
import {
  asyncHandler,
  getLikedPostIds,
  getSavedPostIds,
  HttpError,
  notify,
  serializePost,
  validate,
} from '../utils';

export const postsRouter = Router();

const uploadsDir = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });

const storage = usesBufferStorage
  ? multer.memoryStorage()
  : multer.diskStorage({
      destination: (_req, _file, cb) => cb(null, uploadsDir),
      filename: (_req, file, cb) => {
        const ext = path.extname(file.originalname).toLowerCase() || '.bin';
        cb(null, `${Date.now()}-${crypto.randomUUID()}${ext}`);
      },
    });

const upload = multer({
  storage,
  limits: { fileSize: maxUploadBytes },
  fileFilter: (_req, file, cb) => {
    const ok = /^(image\/(jpeg|png|webp|gif|avif)|video\/(mp4|webm|quicktime))$/.test(file.mimetype);
    if (!ok) return cb(new Error('Only JPG, PNG, WEBP, GIF, AVIF, MP4, WEBM or MOV files are allowed.'));
    cb(null, true);
  },
});

postsRouter.post(
  '/uploads',
  requireAuth,
  upload.single('file'),
  asyncHandler(async (req: AuthRequest, res) => {
    if (!req.file) throw new HttpError(400, 'Choose a file to upload.');
    const kind = req.file.mimetype.startsWith('video/') ? 'video' : 'image';

    if (usesBufferStorage) {
      const saved = await saveUploadBuffer(req.file.buffer, req.file.mimetype, req.file.originalname);
      return res.status(201).json(saved);
    }

    res.status(201).json({
      url: `/media/${req.file.filename}`,
      kind,
      size: req.file.size,
    });
  }),
);

function extractHashtags(content: string): string {
  const matches = content.match(/#[\p{L}\p{N}_]+/gu) || [];
  return [...new Set(matches.map((tag) => tag.slice(1).toLowerCase()))].join(',');
}

async function attachLikes(posts: any[], viewerId?: string) {
  const ids = posts.map((post) => post.id);
  const [liked, saved] = await Promise.all([
    getLikedPostIds(viewerId, ids),
    getSavedPostIds(viewerId, ids),
  ]);
  const authorIds = [...new Set(posts.map((post) => post.authorId))];
  const follows = viewerId && authorIds.length
    ? await prisma.follow.findMany({
        where: { followerId: viewerId, followingId: { in: authorIds } },
        select: { followingId: true },
      })
    : [];
  const following = new Set(follows.map((follow) => follow.followingId));
  return posts.map((post) => {
    const serialized = serializePost(post, viewerId, liked, saved);
    return {
      ...serialized,
      author: {
        ...serialized.author,
        isFollowing: following.has(post.authorId),
        isSelf: post.authorId === viewerId,
      },
    };
  });
}

postsRouter.get(
  '/feed',
  asyncHandler(async (req: AuthRequest, res) => {
    const type = String(req.query.type || '');
    const tab = String(req.query.tab || '');
    const authorId = String(req.query.authorId || '');
    const hashtag = String(req.query.hashtag || '').trim().replace(/^#/, '').toLowerCase();
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(30, Math.max(1, Number(req.query.limit || 10)));
    const where: Record<string, unknown> = { visibility: 'public' };
    if (type === 'reel') where.type = 'reel';
    else if (type === 'video') where.type = 'video';
    else if (type === 'post') where.type = 'post';
    if (hashtag) where.hashtags = { contains: hashtag };

    const filters: Record<string, unknown>[] = [];
    if (authorId) filters.push({ authorId });
    if (tab === 'following') {
      if (!req.userId) {
        return res.json({ posts: [], total: 0, page, hasMore: false });
      }
      const following = await prisma.follow.findMany({
        where: { followerId: req.userId },
        select: { followingId: true },
      });
      filters.push({
        authorId: { in: [req.userId, ...following.map((follow) => follow.followingId)] },
      });
    }
    if (filters.length) where.AND = filters;

    const [posts, total] = await Promise.all([
      prisma.post.findMany({
        where,
        include: {
          author: true,
          comments: { include: { user: true }, orderBy: { createdAt: 'desc' }, take: 2 },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.post.count({ where }),
    ]);
    res.json({
      posts: await attachLikes(posts, req.userId),
      total,
      page,
      hasMore: page * limit < total,
    });
  }),
);

postsRouter.get(
  '/reels',
  asyncHandler(async (req: AuthRequest, res) => {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(30, Math.max(1, Number(req.query.limit || 20)));
    const followingOnly = req.query.following === 'true';
    const where: Record<string, unknown> = { type: 'reel', visibility: 'public' };
    if (followingOnly) {
      if (!req.userId) return res.json({ posts: [], total: 0, page, hasMore: false });
      const following = await prisma.follow.findMany({
        where: { followerId: req.userId },
        select: { followingId: true },
      });
      where.authorId = { in: [req.userId, ...following.map((follow) => follow.followingId)] };
    }
    const [posts, total] = await Promise.all([
      prisma.post.findMany({
        where,
        include: { author: true },
        orderBy: [{ viewsCount: 'desc' }, { createdAt: 'desc' }],
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.post.count({ where }),
    ]);
    res.json({
      posts: await attachLikes(posts, req.userId),
      total,
      page,
      hasMore: page * limit < total,
    });
  }),
);

postsRouter.get(
  '/stories',
  asyncHandler(async (_req: AuthRequest, res) => {
    const stories = await prisma.story.findMany({
      where: { expiresAt: { gt: new Date() } },
      include: { author: true },
      orderBy: { createdAt: 'desc' },
      take: 40,
    });
    res.json({
      stories: stories.map((story) => ({
        id: story.id,
        image: story.image,
        text: story.text,
        createdAt: story.createdAt,
        author: {
          id: story.author.id,
          name: story.author.name,
          handle: story.author.handle,
          avatar: story.author.avatar,
          verified: story.author.verified,
        },
      })),
    });
  }),
);

const storySchema = z.object({
  image: z.string().trim().max(500).optional(),
  text: z.string().trim().max(200).optional(),
});

postsRouter.post(
  '/stories',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(storySchema, req.body);
    if (!body.image && !body.text) throw new HttpError(400, 'Add a photo or some text to your story.');
    const story = await prisma.story.create({
      data: {
        authorId: req.userId!,
        image: body.image,
        text: body.text,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
      },
      include: { author: true },
    });
    res.status(201).json({ story });
  }),
);

postsRouter.get(
  '/explore',
  asyncHandler(async (req: AuthRequest, res) => {
    const [trendingPosts, trendingVideos, popularCreators, hashtagRows] = await Promise.all([
      prisma.post.findMany({
        where: { visibility: 'public' },
        include: { author: true },
        orderBy: [{ likesCount: 'desc' }, { createdAt: 'desc' }],
        take: 12,
      }),
      prisma.post.findMany({
        where: { visibility: 'public', type: { in: ['reel', 'video'] } },
        include: { author: true },
        orderBy: { viewsCount: 'desc' },
        take: 8,
      }),
      prisma.user.findMany({
        where: { role: { not: 'admin' } },
        orderBy: [{ followersCount: 'desc' }, { verified: 'desc' }],
        take: 6,
      }),
      prisma.post.findMany({
        where: { hashtags: { not: '' } },
        select: { hashtags: true },
        take: 200,
      }),
    ]);

    const hashtagCounts = new Map<string, number>();
    hashtagRows.forEach((row) => {
      row.hashtags.split(',').filter(Boolean).forEach((tag) => {
        hashtagCounts.set(tag, (hashtagCounts.get(tag) || 0) + 1);
      });
    });
    const hashtags = [...hashtagCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([tag, count]) => ({ tag, count }));

    res.json({
      posts: await attachLikes(trendingPosts, req.userId),
      videos: await attachLikes(trendingVideos, req.userId),
      creators: popularCreators.map((creator) => ({
        id: creator.id,
        name: creator.name,
        handle: creator.handle,
        avatar: creator.avatar,
        verified: creator.verified,
        followersCount: creator.followersCount,
      })),
      hashtags,
    });
  }),
);

const postSchema = z.object({
  type: z.enum(['post', 'reel', 'video']).default('post'),
  content: z.string().trim().max(3000).default(''),
  image: z.string().trim().max(500).optional(),
  visibility: z.enum(['public', 'private']).default('public'),
});

postsRouter.post(
  '/posts',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(postSchema, req.body);
    if (!body.content && !body.image) throw new HttpError(400, 'Write something or add media to publish.');
    const post = await prisma.post.create({
      data: {
        authorId: req.userId!,
        type: body.type,
        content: body.content,
        image: body.image,
        visibility: body.visibility,
        hashtags: extractHashtags(body.content || ''),
        viewsCount: 0,
      },
      include: { author: true },
    });
    await prisma.user.update({
      where: { id: req.userId! },
      data: { postsCount: { increment: 1 } },
    });
    res.status(201).json({ post: serializePost(post, req.userId) });
  }),
);

postsRouter.get(
  '/posts/saved',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(30, Math.max(1, Number(req.query.limit || 10)));
    const [rows, total] = await Promise.all([
      prisma.savedPost.findMany({
        where: { userId: req.userId! },
        include: {
          post: {
            include: {
              author: true,
              comments: { include: { user: true }, orderBy: { createdAt: 'desc' }, take: 2 },
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.savedPost.count({ where: { userId: req.userId! } }),
    ]);
    res.json({
      posts: await attachLikes(rows.map((row) => row.post), req.userId),
      total,
      page,
      hasMore: page * limit < total,
    });
  }),
);

postsRouter.get(
  '/posts/:id',
  asyncHandler(async (req: AuthRequest, res) => {
    const post = await prisma.post.findUnique({
      where: { id: req.params.id },
      include: {
        author: true,
        comments: { include: { user: true }, orderBy: { createdAt: 'desc' } },
      },
    });
    if (!post) throw new HttpError(404, 'Post not found.');
    if (post.visibility === 'private' && post.authorId !== req.userId) {
      throw new HttpError(403, 'This post is private.');
    }
    const [liked, saved] = await Promise.all([
      getLikedPostIds(req.userId, [post.id]),
      getSavedPostIds(req.userId, [post.id]),
    ]);
    res.json({ post: serializePost(post, req.userId, liked, saved) });
  }),
);

const postUpdateSchema = z
  .object({
    content: z.string().trim().max(3000).optional(),
    visibility: z.enum(['public', 'private']).optional(),
  })
  .refine((body) => body.content !== undefined || body.visibility !== undefined, {
    message: 'Nothing to update.',
  });

postsRouter.patch(
  '/posts/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(postUpdateSchema, req.body);
    const post = await prisma.post.findUnique({ where: { id: req.params.id } });
    if (!post) throw new HttpError(404, 'Post not found.');
    if (post.authorId !== req.userId) throw new HttpError(403, 'You can only edit your own posts.');
    const updated = await prisma.post.update({
      where: { id: post.id },
      data: {
        ...(body.content !== undefined
          ? { content: body.content, hashtags: extractHashtags(body.content) }
          : {}),
        ...(body.visibility !== undefined ? { visibility: body.visibility } : {}),
      },
      include: { author: true },
    });
    const [liked, saved] = await Promise.all([
      getLikedPostIds(req.userId, [updated.id]),
      getSavedPostIds(req.userId, [updated.id]),
    ]);
    res.json({ post: serializePost(updated, req.userId, liked, saved) });
  }),
);

postsRouter.delete(
  '/posts/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const post = await prisma.post.findUnique({ where: { id: req.params.id } });
    if (!post) throw new HttpError(404, 'Post not found.');
    if (post.authorId !== req.userId) throw new HttpError(403, 'You can only delete your own posts.');
    await prisma.post.delete({ where: { id: post.id } });
    await prisma.user.update({
      where: { id: req.userId! },
      data: { postsCount: { decrement: 1 } },
    });
    res.json({ ok: true });
  }),
);

postsRouter.post(
  '/posts/:id/like',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const post = await prisma.post.findUnique({
      where: { id: req.params.id },
      include: { author: true },
    });
    if (!post) throw new HttpError(404, 'Post not found.');
    const existing = await prisma.like.findUnique({
      where: { userId_postId: { userId: req.userId!, postId: post.id } },
    });
    if (existing) {
      await prisma.$transaction([
        prisma.like.delete({ where: { id: existing.id } }),
        prisma.post.update({ where: { id: post.id }, data: { likesCount: { decrement: 1 } } }),
      ]);
      return res.json({ liked: false, likesCount: Math.max(0, post.likesCount - 1) });
    }
    await prisma.$transaction([
      prisma.like.create({ data: { userId: req.userId!, postId: post.id } }),
      prisma.post.update({ where: { id: post.id }, data: { likesCount: { increment: 1 } } }),
    ]);
    await notify({
      userId: post.authorId,
      actorId: req.userId,
      type: 'like',
      text: 'liked your post',
      link: `/post/${post.id}`,
    });
    res.json({ liked: true, likesCount: post.likesCount + 1 });
  }),
);

postsRouter.post(
  '/posts/:id/save',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const post = await prisma.post.findUnique({ where: { id: req.params.id } });
    if (!post) throw new HttpError(404, 'Post not found.');
    if (post.visibility === 'private' && post.authorId !== req.userId) {
      throw new HttpError(403, 'This post is private.');
    }
    const existing = await prisma.savedPost.findUnique({
      where: { userId_postId: { userId: req.userId!, postId: post.id } },
    });
    if (existing) {
      await prisma.$transaction([
        prisma.savedPost.delete({ where: { id: existing.id } }),
        prisma.post.update({ where: { id: post.id }, data: { savesCount: { decrement: 1 } } }),
      ]);
      return res.json({ saved: false, savesCount: Math.max(0, post.savesCount - 1) });
    }
    await prisma.$transaction([
      prisma.savedPost.create({ data: { userId: req.userId!, postId: post.id } }),
      prisma.post.update({ where: { id: post.id }, data: { savesCount: { increment: 1 } } }),
    ]);
    res.json({ saved: true, savesCount: post.savesCount + 1 });
  }),
);

postsRouter.get(
  '/posts/:id/comments',
  asyncHandler(async (req: AuthRequest, res) => {
    const page = Math.max(1, Number(req.query.page || 1));
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));
    const [comments, total] = await Promise.all([
      prisma.comment.findMany({
        where: { postId: req.params.id },
        include: { user: true },
        orderBy: { createdAt: 'asc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      prisma.comment.count({ where: { postId: req.params.id } }),
    ]);
    res.json({
      comments: comments.map((comment) => ({
        id: comment.id,
        content: comment.content,
        createdAt: comment.createdAt,
        user: {
          id: comment.user.id,
          name: comment.user.name,
          handle: comment.user.handle,
          avatar: comment.user.avatar,
          verified: comment.user.verified,
        },
      })),
      total,
      page,
      hasMore: page * limit < total,
    });
  }),
);

postsRouter.post(
  '/posts/:id/comments',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const content = String(req.body?.content || '').trim();
    if (!content) throw new HttpError(400, 'Write a comment first.');
    if (content.length > 800) throw new HttpError(400, 'Comment is too long.');
    const post = await prisma.post.findUnique({ where: { id: req.params.id } });
    if (!post) throw new HttpError(404, 'Post not found.');
    const comment = await prisma.comment.create({
      data: { userId: req.userId!, postId: post.id, content },
      include: { user: true },
    });
    await prisma.post.update({
      where: { id: post.id },
      data: { commentsCount: { increment: 1 } },
    });
    await notify({
      userId: post.authorId,
      actorId: req.userId,
      type: 'comment',
      text: 'commented on your post',
      link: `/post/${post.id}`,
    });
    res.status(201).json({
      comment: {
        id: comment.id,
        content: comment.content,
        createdAt: comment.createdAt,
        user: {
          id: comment.user.id,
          name: comment.user.name,
          handle: comment.user.handle,
          avatar: comment.user.avatar,
          verified: comment.user.verified,
        },
      },
    });
  }),
);

postsRouter.delete(
  '/posts/:id/comments/:commentId',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const comment = await prisma.comment.findUnique({
      where: { id: req.params.commentId },
      include: { post: true },
    });
    if (!comment || comment.postId !== req.params.id) {
      throw new HttpError(404, 'Comment not found.');
    }
    const canDelete = comment.userId === req.userId || comment.post.authorId === req.userId;
    if (!canDelete) throw new HttpError(403, 'You cannot delete this comment.');
    await prisma.$transaction([
      prisma.comment.delete({ where: { id: comment.id } }),
      prisma.post.update({
        where: { id: comment.postId },
        data: { commentsCount: { decrement: 1 } },
      }),
    ]);
    res.json({ ok: true, commentsCount: Math.max(0, comment.post.commentsCount - 1) });
  }),
);

postsRouter.post(
  '/posts/:id/share',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const post = await prisma.post.update({
      where: { id: req.params.id },
      data: { sharesCount: { increment: 1 } },
    });
    await notify({
      userId: post.authorId,
      actorId: req.userId,
      type: 'share',
      text: 'shared your post',
      link: `/post/${post.id}`,
    });
    res.json({ sharesCount: post.sharesCount });
  }),
);

postsRouter.post(
  '/posts/:id/view',
  asyncHandler(async (req: AuthRequest, res) => {
    await prisma.post.update({
      where: { id: req.params.id },
      data: { viewsCount: { increment: 1 } },
    });
    res.json({ ok: true });
  }),
);

postsRouter.get(
  '/hashtags/trending',
  asyncHandler(async (_req, res) => {
    const rows = await prisma.post.findMany({
      where: { hashtags: { not: '' } },
      select: { hashtags: true },
      take: 300,
    });
    const counts = new Map<string, number>();
    rows.forEach((row) => {
      row.hashtags.split(',').filter(Boolean).forEach((tag) => {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      });
    });
    res.json({
      hashtags: [...counts.entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 10)
        .map(([tag, count]) => ({ tag, count })),
    });
  }),
);
