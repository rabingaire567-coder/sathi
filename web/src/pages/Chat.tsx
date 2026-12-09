import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  CheckCheck,
  ChevronRight,
  Info,
  MessageCircle,
  MoreHorizontal,
  Send,
  ShieldCheck,
  Users,
} from 'lucide-react';
import { Avatar, EmptyState, PageLoader, VerifiedBadge } from '../components/ui';
import { api } from '../lib/api';
import { useMessages, useSendMessage } from '../lib/queries';
import { connectSocket } from '../lib/socket';
import { cn, formatDateTime, mediaUrl, timeAgo } from '../lib/utils';
import { useAuthStore } from '../store/auth';
import { toast } from '../store/toast';
import type { ChatMessage } from '../lib/types';

export default function Chat() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const me = useAuthStore((state) => state.user);
  const messages = useMessages(id);
  const send = useSendMessage(id || '');
  const [value, setValue] = useState('');
  const [typingName, setTypingName] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const lastTypingSent = useRef(0);

  const conversation = messages.data?.conversation;
  const list = messages.data?.messages || [];
  const other = useMemo(
    () => conversation?.members.find((member) => member.id !== me?.id) || null,
    [conversation, me?.id],
  );

  useEffect(() => {
    const socket = connectSocket();
    if (!socket) return;
    const onMessage = (payload: { conversationId?: string }) => {
      if (payload?.conversationId !== id) return;
      queryClient.invalidateQueries({ queryKey: ['messages', id] });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    };
    const onTyping = (payload: { conversationId?: string; userId?: string }) => {
      if (payload?.conversationId !== id) return;
      if (payload.userId === me?.id) return;
      const member = conversation?.members.find((item) => item.id === payload.userId);
      setTypingName(member?.name?.split(' ')[0] || 'Someone');
      window.setTimeout(() => setTypingName(''), 2500);
    };
    socket.on('message:new', onMessage);
    socket.on('typing', onTyping);
    return () => {
      socket.off('message:new', onMessage);
      socket.off('typing', onTyping);
    };
  }, [id, queryClient, conversation, me?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [list.length, typingName]);

  useEffect(() => {
    if (id) api.post(`/conversations/${id}/read`).catch(() => undefined);
  }, [id, list.length]);

  const submit = async () => {
    const content = value.trim();
    if (!content || send.isPending) return;
    setValue('');
    try {
      await send.mutateAsync(content);
      inputRef.current?.focus();
    } catch (error) {
      setValue(content);
      toast.error((error as Error).message);
    }
  };

  const onType = (next: string) => {
    setValue(next);
    const now = Date.now();
    if (!id || now - lastTypingSent.current < 1800) return;
    lastTypingSent.current = now;
    api.post(`/conversations/${id}/typing`).catch(() => undefined);
  };

  if (messages.isLoading) return <PageLoader label="Opening conversation" />;

  if (messages.isError || !conversation) {
    return (
      <EmptyState
        title="Conversation unavailable"
        description="This conversation may have been removed, or you are not a member."
        action={
          <Link to="/messages" className="btn btn-primary">
            Back to messages
          </Link>
        }
      />
    );
  }

  const isDirect = conversation.type === 'direct';

  return (
    <div className="flex h-full min-h-0 flex-col">
      <header className="glass card mb-2 flex flex-none items-center gap-2.5 p-2.5">
        <button
          onClick={() => navigate('/messages')}
          className="icon-btn h-9 w-9 flex-none bg-white/40"
          aria-label="Back to messages"
        >
          <ArrowLeft size={18} />
        </button>
        {other ? (
          <Link to={`/u/${other.handle}`} className="flex min-w-0 flex-1 items-center gap-2.5">
            <Avatar src={other.avatar} name={other.name} size="md" verified={other.verified} />
            <div className="min-w-0">
              <p className="flex items-center gap-1 truncate text-[0.88rem] font-bold">
                {conversation.title} {other.verified && <VerifiedBadge />}
              </p>
              <p className="truncate text-[0.66rem] text-[var(--ink-muted)]">
                @{other.handle} · {typingName ? `${typingName} is typing…` : 'Tap to view profile'}
              </p>
            </div>
          </Link>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-[#0b2318]/10">
              <Users size={18} />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[0.88rem] font-bold">{conversation.title}</p>
              <p className="truncate text-[0.66rem] text-[var(--ink-muted)]">
                {conversation.members.length} members
              </p>
            </div>
          </div>
        )}
        <button
          onClick={() => toast.info('Conversation options: mute, report or block from the profile page.')}
          className="icon-btn h-9 w-9 flex-none bg-white/40"
          aria-label="Conversation options"
        >
          <MoreHorizontal size={17} />
        </button>
      </header>

      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-1 pb-2">
        {isDirect && (
          <div className="mx-auto mb-3 mt-1 max-w-sm rounded-2xl bg-white/20 px-3 py-2 text-center">
            <p className="text-[0.66rem] leading-snug text-[var(--ink-soft)]">
              <ShieldCheck size={11} className="mr-1 inline" />
              Messages are private. Never share your password, PIN or OTP with anyone.
            </p>
          </div>
        )}

        {!list.length && (
          <div className="mx-auto mt-8 max-w-xs text-center">
            <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-white/30">
              <MessageCircle size={24} />
            </span>
            <p className="mt-3 font-display text-base font-bold">Say hello 👋</p>
            <p className="mt-1 text-[0.74rem] leading-relaxed text-[var(--ink-muted)]">
              This is the beginning of your conversation. Be friendly and clear about what you need.
            </p>
          </div>
        )}

        {groupMessagesByDay(list).map((group) => (
          <div key={group.day}>
            <div className="my-3 flex items-center justify-center">
              <span className="rounded-full bg-[#0b2318]/8 px-2.5 py-0.5 text-[0.6rem] font-bold text-[var(--ink-muted)]">
                {group.day}
              </span>
            </div>
            <div className="space-y-1.5">
              {group.messages.map((message, index) => {
                const previous = group.messages[index - 1];
                const grouped = previous?.mine === message.mine && previous?.sender.id === message.sender.id;
                return (
                  <div
                    key={message.id}
                    className={cn('flex items-end gap-1.5', message.mine ? 'justify-end' : 'justify-start')}
                  >
                    {!message.mine && !grouped ? (
                      <Avatar src={message.sender.avatar} name={message.sender.name} size="xs" />
                    ) : (
                      !message.mine && <span className="w-7 flex-none" />
                    )}
                    <div
                      className={cn(
                        'max-w-[78%] rounded-2xl px-3 py-2 text-[0.84rem] leading-snug shadow-sm',
                        message.mine
                          ? 'rounded-br-md bg-gradient-to-br from-[#3b9c6b] to-[#1f6b4a] text-white'
                          : 'rounded-bl-md border border-white/50 bg-white/55 text-[var(--ink)]',
                      )}
                    >
                      {!message.mine && !grouped && isDirect === false && (
                        <p className="mb-0.5 text-[0.62rem] font-extrabold text-[#0f6b46]">
                          {message.sender.name.split(' ')[0]}
                        </p>
                      )}
                      <p className="whitespace-pre-wrap break-words">{message.content}</p>
                      <p
                        className={cn(
                          'mt-1 flex items-center justify-end gap-1 text-[0.56rem]',
                          message.mine ? 'text-white/65' : 'text-[var(--ink-muted)]',
                        )}
                      >
                        {formatTime(message.createdAt)}
                        {message.mine && <CheckCheck size={11} />}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}

        {typingName && (
          <div className="mt-2 flex items-center gap-1.5 px-2">
            <span className="flex gap-0.5 rounded-full bg-white/45 px-2.5 py-1.5">
              {[0, 1, 2].map((dot) => (
                <span
                  key={dot}
                  className="h-1.5 w-1.5 animate-bounce rounded-full bg-[var(--ink-muted)]"
                  style={{ animationDelay: `${dot * 120}ms` }}
                />
              ))}
            </span>
            <span className="text-[0.62rem] text-[var(--ink-muted)]">{typingName} is typing…</span>
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      <div className="glass card flex flex-none items-end gap-2 p-2">
        <textarea
          ref={inputRef}
          value={value}
          onChange={(event) => onType(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              submit();
            }
          }}
          rows={1}
          placeholder="Write a message…"
          className="field max-h-28 min-h-[42px] flex-1 resize-none py-2.5"
          maxLength={2000}
        />
        <button
          onClick={submit}
          disabled={!value.trim() || send.isPending}
          aria-label="Send message"
          className="flex h-[42px] w-[42px] flex-none items-center justify-center rounded-full bg-gradient-to-br from-[#3b9c6b] to-[#1f6b4a] text-white shadow-md transition active:scale-95 disabled:opacity-40"
        >
          {send.isPending ? (
            <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
          ) : (
            <Send size={17} />
          )}
        </button>
      </div>

      {isDirect && other && (
        <div className="mt-2 flex items-center justify-between gap-2 px-1">
          <Link
            to={`/u/${other.handle}`}
            className="flex items-center gap-1 text-[0.68rem] font-bold text-white/75 hover:text-white"
          >
            View profile <ChevronRight size={12} />
          </Link>
          <span className="flex items-center gap-1 text-[0.62rem] text-white/55">
            <Info size={11} /> Read receipts on
          </span>
        </div>
      )}
    </div>
  );
}

function formatTime(value: string) {
  const date = new Date(value);
  return date.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' });
}

function groupMessagesByDay(messages: ChatMessage[]) {
  const groups: { day: string; messages: ChatMessage[] }[] = [];
  messages.forEach((message) => {
    const date = new Date(message.createdAt);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    const day =
      date.toDateString() === today.toDateString()
        ? 'Today'
        : date.toDateString() === yesterday.toDateString()
          ? 'Yesterday'
          : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    const last = groups[groups.length - 1];
    if (last && last.day === day) last.messages.push(message);
    else groups.push({ day, messages: [message] });
  });
  return groups;
}
