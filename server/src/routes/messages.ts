import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../prisma';
import { requireAuth, type AuthRequest } from '../auth';
import { asyncHandler, HttpError, publicUser, validate } from '../utils';
import { emitToUser } from '../realtime';

export const messagesRouter = Router();

function emitToMembers(members: { userId: string }[], event: string, payload: unknown) {
  members.forEach((member) => emitToUser(member.userId, event, payload));
}

async function conversationForUser(conversationId: string, userId: string) {
  const conversation = await prisma.conversation.findFirst({
    where: { id: conversationId, members: { some: { userId } } },
    include: { members: { include: { user: true } } },
  });
  if (!conversation) throw new HttpError(404, 'Conversation not found.');
  return conversation;
}

function previewOf(message?: { kind?: string | null; content?: string | null } | null) {
  if (!message) return 'Say hi 👋';
  if (message.kind === 'image') return message.content?.trim() || '📷 Photo';
  if (message.kind === 'voice') return '🎤 Voice message';
  return message.content || 'Message';
}

function serializeMessage(message: any, viewerId: string, includeConversation = false) {
  return {
    id: message.id,
    ...(includeConversation ? { conversationId: message.conversationId } : {}),
    content: message.content || '',
    kind: message.kind || 'text',
    mediaUrl: message.mediaUrl || null,
    mediaMime: message.mediaMime || null,
    duration: message.duration ?? null,
    createdAt: message.createdAt,
    readAt: message.readAt ?? null,
    mine: message.senderId === viewerId,
    senderId: message.senderId,
    sender: {
      id: message.sender.id,
      name: message.sender.name,
      handle: message.sender.handle,
      avatar: message.sender.avatar,
      verified: message.sender.verified,
    },
  };
}

messagesRouter.get(
  '/conversations',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const memberships = await prisma.conversationMember.findMany({
      where: { userId: req.userId! },
      include: {
        conversation: {
          include: {
            members: { include: { user: true } },
            messages: { orderBy: { createdAt: 'desc' }, take: 1, include: { sender: true } },
          },
        },
      },
      orderBy: { conversation: { lastMessageAt: 'desc' } },
    });

    const conversations = await Promise.all(
      memberships.map(async (membership) => {
        const conversation = membership.conversation;
        const unread = await prisma.message.count({
          where: {
            conversationId: conversation.id,
            readAt: null,
            senderId: { not: req.userId! },
          },
        });
        const other = conversation.type === 'direct'
          ? conversation.members.find((member) => member.userId !== req.userId)?.user
          : null;
        const last = conversation.messages[0];
        return {
          id: conversation.id,
          type: conversation.type,
          title: conversation.title || other?.name || 'Conversation',
          avatar: conversation.avatar || other?.avatar || null,
          verified: other?.verified || false,
          handle: other?.handle || null,
          lastMessage: last ? previewOf(last) : conversation.lastMessage || 'Say hi 👋',
          lastMessageKind: last?.kind || 'text',
          lastMessageAt: conversation.lastMessageAt,
          lastSenderId: last?.senderId || null,
          lastMessageMine: last ? last.senderId === req.userId : false,
          lastMessageRead: last ? Boolean(last.readAt) : false,
          unread,
          online: other?.activityStatus || false,
          membersCount: conversation.members.length,
        };
      }),
    );
    res.json({ conversations });
  }),
);

messagesRouter.get(
  '/conversations/unread-count',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const [messages, conversations] = await Promise.all([
      prisma.message.count({
        where: {
          readAt: null,
          senderId: { not: req.userId! },
          conversation: { members: { some: { userId: req.userId! } } },
        },
      }),
      prisma.conversationMember.count({
        where: {
          userId: req.userId!,
          conversation: {
            messages: { some: { readAt: null, senderId: { not: req.userId! } } },
          },
        },
      }),
    ]);
    res.json({ messages, conversations });
  }),
);

messagesRouter.get(
  '/conversations/community',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const conversation = await prisma.conversation.findFirst({
      where: { type: 'community', members: { some: { userId: req.userId! } } },
      include: { members: { include: { user: true } } },
    });
    if (!conversation) return res.json({ conversation: null });
    res.json({
      conversation: {
        id: conversation.id,
        title: conversation.title,
        avatar: conversation.avatar,
        type: conversation.type,
        members: conversation.members.map((member) => publicUser(member.user, req.userId)),
      },
    });
  }),
);

const directSchema = z.object({ userId: z.string().min(1) });

messagesRouter.post(
  '/conversations',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const { userId } = validate(directSchema, req.body);
    if (userId === req.userId) throw new HttpError(400, 'You cannot message yourself.');
    const target = await prisma.user.findUnique({ where: { id: userId } });
    if (!target) throw new HttpError(404, 'User not found.');

    const candidates = await prisma.conversation.findMany({
      where: {
        type: 'direct',
        AND: [
          { members: { some: { userId: req.userId! } } },
          { members: { some: { userId } } },
        ],
      },
      include: { members: true },
    });
    const existing = candidates.find((conversation) => conversation.members.length === 2);
    if (existing) return res.json({ conversationId: existing.id });

    const conversation = await prisma.conversation.create({
      data: {
        type: 'direct',
        members: { create: [{ userId: req.userId! }, { userId }] },
        lastMessage: 'Say hi 👋',
      },
    });
    res.status(201).json({ conversationId: conversation.id });
  }),
);

const groupSchema = z.object({
  title: z.string().trim().min(2).max(80),
  memberIds: z.array(z.string()).default([]),
});

messagesRouter.post(
  '/conversations/group',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(groupSchema, req.body);
    const memberIds = [...new Set([req.userId!, ...(body.memberIds || [])])];
    const conversation = await prisma.conversation.create({
      data: {
        type: 'group',
        title: body.title,
        members: { create: memberIds.map((userId) => ({ userId })) },
        lastMessage: 'Group created',
      },
    });
    res.status(201).json({ conversationId: conversation.id });
  }),
);

messagesRouter.get(
  '/conversations/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const conversation = await conversationForUser(req.params.id, req.userId!);
    res.json({
      conversation: {
        id: conversation.id,
        type: conversation.type,
        title:
          conversation.title ||
          conversation.members.find((member) => member.userId !== req.userId)?.user.name ||
          'Conversation',
        avatar:
          conversation.avatar ||
          conversation.members.find((member) => member.userId !== req.userId)?.user.avatar,
        members: conversation.members.map((member) => publicUser(member.user, req.userId)),
      },
    });
  }),
);

/** Marks every unread inbound message as seen and tells the other members. */
async function markConversationRead(
  conversation: { id: string; members: { userId: string }[] },
  userId: string,
) {
  const unread = await prisma.message.findMany({
    where: { conversationId: conversation.id, senderId: { not: userId }, readAt: null },
    select: { id: true },
  });
  const readAt = new Date();
  if (unread.length) {
    await prisma.message.updateMany({
      where: { id: { in: unread.map((message) => message.id) } },
      data: { readAt },
    });
  }
  await prisma.conversationMember.updateMany({
    where: { conversationId: conversation.id, userId },
    data: { lastReadAt: readAt },
  });
  if (unread.length) {
    emitToMembers(conversation.members, 'message:read', {
      conversationId: conversation.id,
      userId,
      readAt,
      messageIds: unread.map((message) => message.id),
    });
  }
  return { readAt, messageIds: unread.map((message) => message.id) };
}

messagesRouter.get(
  '/conversations/:id/messages',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const conversation = await conversationForUser(req.params.id, req.userId!);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit || 50)));
    const beforeRaw = String(req.query.before || '');

    let before: Date | undefined;
    if (beforeRaw) {
      const cursor = await prisma.message.findFirst({
        where: { id: beforeRaw, conversationId: conversation.id },
        select: { createdAt: true },
      });
      const parsed = cursor?.createdAt ?? new Date(beforeRaw);
      if (Number.isNaN(parsed.getTime())) throw new HttpError(400, 'Invalid message cursor.');
      before = parsed;
    }

    // Opening the conversation (or polling the latest page) marks inbound
    // messages seen and updates the member's lastReadAt cursor.
    if (!before) await markConversationRead(conversation, req.userId!);

    const rows = await prisma.message.findMany({
      where: {
        conversationId: conversation.id,
        ...(before ? { createdAt: { lt: before } } : {}),
      },
      include: { sender: true },
      orderBy: { createdAt: 'desc' },
      take: limit + 1,
    });
    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit).reverse();

    res.json({
      conversation: {
        id: conversation.id,
        type: conversation.type,
        title:
          conversation.title ||
          conversation.members.find((member) => member.userId !== req.userId)?.user.name ||
          'Conversation',
        avatar:
          conversation.avatar ||
          conversation.members.find((member) => member.userId !== req.userId)?.user.avatar,
        members: conversation.members.map((member) => ({
          id: member.user.id,
          name: member.user.name,
          handle: member.user.handle,
          avatar: member.user.avatar,
          verified: member.user.verified,
        })),
      },
      messages: page.map((message) => serializeMessage(message, req.userId!)),
      hasMore,
      nextBefore: page.length ? page[0].createdAt : null,
    });
  }),
);

const messageSchema = z
  .object({
    content: z.string().trim().max(2000).optional(),
    kind: z.enum(['text', 'image', 'voice']).default('text'),
    mediaUrl: z
      .string()
      .trim()
      .max(500)
      .optional(),
    mediaMime: z.string().trim().max(80).optional(),
    duration: z.coerce.number().min(0).max(600).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.kind === 'text') {
      if (!value.content || value.content.length < 1) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['content'], message: 'Write a message first.' });
      }
      return;
    }
    if (!value.mediaUrl || !/^\/media\/[A-Za-z0-9._-]{1,160}$/.test(value.mediaUrl)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['mediaUrl'], message: 'Upload the attachment again.' });
    }
  });

messagesRouter.post(
  '/conversations/:id/messages',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const body = validate(messageSchema, req.body);
    const conversation = await conversationForUser(req.params.id, req.userId!);
    const kind = body.kind || 'text';
    const content = kind === 'text' ? body.content!.trim() : (body.content || '').trim();
    const message = await prisma.message.create({
      data: {
        conversationId: conversation.id,
        senderId: req.userId!,
        content,
        kind,
        mediaUrl: kind === 'text' ? null : body.mediaUrl,
        mediaMime: kind === 'text' ? null : body.mediaMime || null,
        duration: kind === 'voice' ? body.duration ?? null : null,
      },
      include: { sender: true },
    });
    const preview = previewOf(message);
    await prisma.conversation.update({
      where: { id: conversation.id },
      data: { lastMessage: preview, lastMessageAt: new Date() },
    });
    const payload = {
      ...serializeMessage({ ...message, conversationId: conversation.id, readAt: null }, req.userId!, true),
    };
    emitToMembers(conversation.members, 'message:new', payload);
    emitToMembers(conversation.members, 'conversation:updated', {
      conversationId: conversation.id,
    });
    res.status(201).json({ message: payload });
  }),
);

messagesRouter.delete(
  '/messages/:id',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const message = await prisma.message.findUnique({
      where: { id: req.params.id },
      include: { conversation: { include: { members: true } } },
    });
    if (!message) throw new HttpError(404, 'Message not found.');
    if (message.senderId !== req.userId) {
      throw new HttpError(403, 'You can only delete your own messages.');
    }
    await prisma.message.delete({ where: { id: message.id } });
    const latest = await prisma.message.findFirst({
      where: { conversationId: message.conversationId },
      orderBy: { createdAt: 'desc' },
    });
    await prisma.conversation.update({
      where: { id: message.conversationId },
      data: {
        lastMessage: latest ? previewOf(latest) : '',
        lastMessageAt: latest?.createdAt || new Date(),
      },
    });
    emitToMembers(message.conversation.members, 'message:deleted', {
      id: message.id,
      conversationId: message.conversationId,
    });
    emitToMembers(message.conversation.members, 'conversation:updated', {
      conversationId: message.conversationId,
    });
    res.json({ ok: true });
  }),
);

messagesRouter.post(
  '/conversations/:id/read',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const conversation = await conversationForUser(req.params.id, req.userId!);
    const result = await markConversationRead(conversation, req.userId!);
    res.json({ ok: true, ...result });
  }),
);

messagesRouter.post(
  '/conversations/:id/typing',
  requireAuth,
  asyncHandler(async (req: AuthRequest, res) => {
    const conversation = await conversationForUser(req.params.id, req.userId!);
    conversation.members.forEach((member) => {
      if (member.userId !== req.userId) {
        emitToUser(member.userId, 'typing', { conversationId: conversation.id, userId: req.userId });
      }
    });
    res.json({ ok: true });
  }),
);
