import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Check,
  CheckCheck,
  ChevronRight,
  ImagePlus,
  Info,
  MessageCircle,
  Mic,
  MoreHorizontal,
  Send,
  ShieldCheck,
  Square,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { Avatar, EmptyState, PageLoader, VerifiedBadge } from '../components/ui';
import { api } from '../lib/api';
import { useMessages, useSendMessage, useUpload } from '../lib/queries';
import { connectSocket } from '../lib/socket';
import { cn, formatDuration, mediaUrl, timeAgo } from '../lib/utils';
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
  const upload = useUpload();

  const [value, setValue] = useState('');
  const [typingName, setTypingName] = useState('');
  const [preview, setPreview] = useState<string | null>(null);
  const [sendingMedia, setSendingMedia] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const lastTypingSent = useRef(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const cancelRecordRef = useRef(false);
  const recordStartRef = useRef(0);
  const timerRef = useRef<number | null>(null);

  const conversation = messages.data?.conversation;
  const list = messages.data?.messages || [];
  const other = useMemo(
    () => conversation?.members.find((member) => member.id !== me?.id) || null,
    [conversation, me?.id],
  );

  useEffect(() => {
    const socket = connectSocket();
    if (!socket) return;
    const onMessage = (payload: { conversationId?: string; senderId?: string }) => {
      if (payload?.conversationId !== id) return;
      queryClient.invalidateQueries({ queryKey: ['messages', id] });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    };
    const onRead = (payload: { conversationId?: string; userId?: string }) => {
      if (payload?.conversationId !== id) return;
      if (payload.userId === me?.id) return;
      queryClient.invalidateQueries({ queryKey: ['messages', id] });
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    };
    const onDeleted = (payload: { conversationId?: string }) => {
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
    socket.on('message:read', onRead);
    socket.on('message:deleted', onDeleted);
    socket.on('typing', onTyping);
    return () => {
      socket.off('message:new', onMessage);
      socket.off('message:read', onRead);
      socket.off('message:deleted', onDeleted);
      socket.off('typing', onTyping);
    };
  }, [id, queryClient, conversation, me?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [list.length, typingName]);

  useEffect(() => {
    if (id) api.post(`/conversations/${id}/read`).catch(() => undefined);
  }, [id, list.length]);

  // Stop any active microphone recording when leaving the chat.
  useEffect(() => {
    return () => {
      if (timerRef.current) window.clearInterval(timerRef.current);
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        cancelRecordRef.current = true;
        recorder.stop();
      }
    };
  }, []);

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

  const pickImage = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Choose a photo (JPG, PNG or WEBP).');
      return;
    }
    if (file.size > 20 * 1024 * 1024) {
      toast.error('Photo is too large. Choose one under 20 MB.');
      return;
    }
    setSendingMedia(true);
    try {
      const uploaded = await upload.mutateAsync(file);
      await send.mutateAsync({
        kind: 'image',
        mediaUrl: uploaded.url,
        mediaMime: file.type,
        content: value.trim() || undefined,
      });
      setValue('');
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSendingMedia(false);
    }
  };

  const sendVoice = async (blob: Blob, seconds: number) => {
    setSendingMedia(true);
    try {
      const ext = blob.type.includes('mp4') ? 'm4a' : blob.type.includes('ogg') ? 'ogg' : 'webm';
      const file = new File([blob], `voice-${Date.now()}.${ext}`, { type: blob.type || 'audio/webm' });
      const uploaded = await upload.mutateAsync(file);
      await send.mutateAsync({
        kind: 'voice',
        mediaUrl: uploaded.url,
        mediaMime: blob.type || 'audio/webm',
        duration: Math.max(1, Math.round(seconds)),
      });
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setSendingMedia(false);
    }
  };

  const startRecording = async () => {
    if (recording || sendingMedia) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      toast.error('Voice recording is not supported on this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferred = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
      const mimeType = preferred.find((type) => MediaRecorder.isTypeSupported?.(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      chunksRef.current = [];
      cancelRecordRef.current = false;
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunksRef.current.push(event.data);
      };
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        if (timerRef.current) window.clearInterval(timerRef.current);
        timerRef.current = null;
        setRecording(false);
        setRecordSeconds(0);
        if (cancelRecordRef.current) return;
        const seconds = (Date.now() - recordStartRef.current) / 1000;
        const baseType = mimeType ? mimeType.split(';')[0] : 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: baseType });
        if (seconds < 0.8 || blob.size < 120) {
          toast.error('Voice message was too short.');
          return;
        }
        void sendVoice(blob, seconds);
      };
      recorderRef.current = recorder;
      recordStartRef.current = Date.now();
      recorder.start();
      setRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds(Math.floor((Date.now() - recordStartRef.current) / 1000));
      }, 250);
    } catch {
      toast.error('Microphone permission is needed to record voice messages.');
    }
  };

  const stopRecording = (cancel = false) => {
    cancelRecordRef.current = cancel;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') recorder.stop();
    else setRecording(false);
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
  const online = other?.activityStatus;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Header */}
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
            <div className="relative flex-none">
              <Avatar src={other.avatar} name={other.name} size="md" verified={other.verified} />
              {online && (
                <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-[#e7f7ec] bg-[#2fbb70]" />
              )}
            </div>
            <div className="min-w-0">
              <p className="flex items-center gap-1 truncate text-[0.9rem] font-bold">
                {conversation.title} {other.verified && <VerifiedBadge />}
              </p>
              <p className="truncate text-[0.66rem] text-[var(--ink-muted)]">
                {typingName
                  ? `${typingName} is typing…`
                  : online
                    ? 'Active now'
                    : `@${other.handle} · tap for profile`}
              </p>
            </div>
          </Link>
        ) : (
          <div className="flex min-w-0 flex-1 items-center gap-2.5">
            <span className="flex h-11 w-11 flex-none items-center justify-center rounded-full bg-[#0b2318]/10">
              <Users size={18} />
            </span>
            <div className="min-w-0">
              <p className="truncate text-[0.9rem] font-bold">{conversation.title}</p>
              <p className="truncate text-[0.66rem] text-[var(--ink-muted)]">
                {conversation.members.length} members
              </p>
            </div>
          </div>
        )}
        <button
          onClick={() => toast.info('Tap the profile to mute, block or report this person.')}
          className="icon-btn h-9 w-9 flex-none bg-white/40"
          aria-label="Conversation options"
        >
          <MoreHorizontal size={17} />
        </button>
      </header>

      {/* Message list */}
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto px-1 pb-2">
        {isDirect && (
          <div className="mx-auto mb-3 mt-1 max-w-sm rounded-2xl bg-white/20 px-3 py-2 text-center">
            <p className="text-[0.64rem] leading-snug text-[var(--ink-soft)]">
              <ShieldCheck size={11} className="mr-1 inline" />
              Messages are private. Never share your password, PIN or OTP with anyone.
            </p>
          </div>
        )}

        {!list.length && (
          <div className="mx-auto mt-8 max-w-xs text-center">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-white/35">
              {other ? (
                <Avatar src={other.avatar} name={other.name} size="lg" />
              ) : (
                <MessageCircle size={26} />
              )}
            </span>
            <p className="mt-3 font-display text-base font-bold">Say hello to {conversation.title} 👋</p>
            <p className="mt-1 text-[0.74rem] leading-relaxed text-[var(--ink-muted)]">
              Send a message, a photo or a voice note. Only members of this chat can see them.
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
            <div className="space-y-1">
              {group.messages.map((message, index) => {
                const previous = group.messages[index - 1];
                const next = group.messages[index + 1];
                const samePrev = previous?.mine === message.mine && previous?.sender.id === message.sender.id;
                const sameNext = next?.mine === message.mine && next?.sender.id === message.sender.id;
                const kind = message.kind || 'text';
                const isLastMine = message.mine && !sameNext;
                return (
                  <div
                    key={message.id}
                    className={cn(
                      'flex items-end gap-1.5',
                      message.mine ? 'justify-end' : 'justify-start',
                      samePrev ? 'mt-0.5' : 'mt-2',
                    )}
                  >
                    {!message.mine ? (
                      sameNext ? (
                        <span className="w-7 flex-none" />
                      ) : (
                        <Avatar src={message.sender.avatar} name={message.sender.name} size="xs" />
                      )
                    ) : null}
                    <div
                      className={cn(
                        'max-w-[80%] shadow-sm sm:max-w-[65%]',
                        kind === 'image'
                          ? cn(
                              'overflow-hidden rounded-2xl border p-1',
                              message.mine
                                ? 'rounded-br-md border-transparent bg-gradient-to-br from-[#3b9c6b] to-[#1f6b4a] text-white'
                                : 'rounded-bl-md border-white/60 bg-white/70 text-[var(--ink)]',
                            )
                          : cn(
                              'rounded-2xl px-3 py-2 text-[0.86rem] leading-snug',
                              message.mine
                                ? 'rounded-br-md bg-gradient-to-br from-[#3b9c6b] to-[#1f6b4a] text-white'
                                : 'rounded-bl-md border border-white/60 bg-white/70 text-[var(--ink)]',
                            ),
                        samePrev && (message.mine ? 'rounded-tr-md' : 'rounded-tl-md'),
                      )}
                    >
                      {!message.mine && !samePrev && !isDirect && (
                        <p className="mb-0.5 px-1 text-[0.62rem] font-extrabold text-[#0f6b46]">
                          {message.sender.name.split(' ')[0]}
                        </p>
                      )}

                      {kind === 'image' && message.mediaUrl && (
                        <button
                          type="button"
                          onClick={() => setPreview(mediaUrl(message.mediaUrl))}
                          className="block overflow-hidden rounded-xl"
                          aria-label="Open photo"
                        >
                          <img
                            src={mediaUrl(message.mediaUrl)}
                            alt="Shared photo"
                            className="max-h-72 w-full min-w-36 object-cover"
                            loading="lazy"
                          />
                        </button>
                      )}

                      {kind === 'voice' && message.mediaUrl && (
                        <div className="flex min-w-52 flex-col gap-1 px-0.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                'flex h-8 w-8 flex-none items-center justify-center rounded-full',
                                message.mine ? 'bg-white/20 text-white' : 'bg-[#0f6b46]/10 text-[#0f6b46]',
                              )}
                            >
                              <Mic size={15} />
                            </span>
                            <audio
                              controls
                              preload="metadata"
                              src={mediaUrl(message.mediaUrl)}
                              className="h-8 max-w-full flex-1"
                            />
                          </div>
                          {message.duration ? (
                            <span
                              className={cn(
                                'text-[0.58rem] font-semibold',
                                message.mine ? 'text-white/70' : 'text-[var(--ink-muted)]',
                              )}
                            >
                              Voice message · {formatDuration(Math.round(message.duration))}
                            </span>
                          ) : null}
                        </div>
                      )}

                      {message.content ? (
                        <p
                          className={cn(
                            'whitespace-pre-wrap break-words',
                            kind === 'image' && 'px-1.5 pb-1 pt-1.5 text-[0.8rem]',
                          )}
                        >
                          {message.content}
                        </p>
                      ) : null}

                      <p
                        className={cn(
                          'mt-0.5 flex items-center justify-end gap-1 text-[0.56rem]',
                          kind === 'image' && 'px-1.5 pb-0.5',
                          message.mine ? 'text-white/65' : 'text-[var(--ink-muted)]',
                        )}
                      >
                        {isLastMine && message.readAt && (
                          <span className={cn('mr-0.5 font-semibold', message.mine ? 'text-white/85' : '')}>
                            Seen
                          </span>
                        )}
                        {formatTime(message.createdAt)}
                        {message.mine &&
                          (message.readAt ? (
                            <CheckCheck
                              size={12}
                              className="text-[#8fe3ff]"
                              aria-label="Seen"
                            />
                          ) : (
                            <Check size={12} className="text-white/60" aria-label="Sent" />
                          ))}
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

      {/* Composer */}
      {recording ? (
        <div className="glass card flex flex-none items-center gap-2.5 p-2.5">
          <button
            type="button"
            onClick={() => stopRecording(true)}
            className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-white/60 text-[#8f2020] hover:bg-white/85"
            aria-label="Cancel recording"
          >
            <Trash2 size={17} />
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-2 rounded-full bg-white/55 px-3 py-2">
            <span className="h-2.5 w-2.5 flex-none animate-pulse rounded-full bg-[#d94c4c]" />
            <span className="font-mono text-[0.8rem] font-bold tabular-nums">
              {Math.floor(recordSeconds / 60)}:{String(recordSeconds % 60).padStart(2, '0')}
            </span>
            <div className="flex h-5 flex-1 items-center gap-0.5 overflow-hidden">
              {Array.from({ length: 22 }).map((_, index) => (
                <span
                  key={index}
                  className="w-1 flex-none animate-pulse rounded-full bg-[#0f6b46]/45"
                  style={{ height: `${5 + ((index * 7) % 14)}px`, animationDelay: `${index * 60}ms` }}
                />
              ))}
            </div>
            <span className="text-[0.62rem] font-semibold text-[var(--ink-muted)]">Recording…</span>
          </div>
          <button
            type="button"
            onClick={() => stopRecording(false)}
            className="flex h-10 items-center gap-1.5 rounded-full bg-gradient-to-br from-[#3b9c6b] to-[#1f6b4a] px-3.5 text-[0.76rem] font-bold text-white shadow-md transition active:scale-95"
            aria-label="Send voice message"
          >
            <Square size={12} fill="currentColor" /> Send
          </button>
        </div>
      ) : (
        <div className="glass card flex flex-none items-end gap-1.5 p-2">
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              void pickImage(file);
            }}
          />
          <button
            type="button"
            onClick={() => imageInputRef.current?.click()}
            disabled={sendingMedia}
            className="flex h-[42px] w-[42px] flex-none items-center justify-center rounded-full bg-white/55 text-[#0f6b46] transition hover:bg-white/85 disabled:opacity-50"
            aria-label="Send photo"
            title="Send photo"
          >
            {sendingMedia ? (
              <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#0f6b46] border-t-transparent" />
            ) : (
              <ImagePlus size={19} />
            )}
          </button>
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
            className="field max-h-28 min-h-[42px] flex-1 resize-none rounded-2xl py-2.5"
            maxLength={2000}
          />
          {value.trim() ? (
            <button
              onClick={submit}
              disabled={send.isPending}
              aria-label="Send message"
              className="flex h-[42px] w-[42px] flex-none items-center justify-center rounded-full bg-gradient-to-br from-[#3b9c6b] to-[#1f6b4a] text-white shadow-md transition active:scale-95 disabled:opacity-40"
            >
              {send.isPending ? (
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              ) : (
                <Send size={17} />
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void startRecording()}
              disabled={sendingMedia}
              aria-label="Record voice message"
              title="Record voice message"
              className="flex h-[42px] w-[42px] flex-none items-center justify-center rounded-full bg-gradient-to-br from-[#3b9c6b] to-[#1f6b4a] text-white shadow-md transition active:scale-95 disabled:opacity-40"
            >
              <Mic size={18} />
            </button>
          )}
        </div>
      )}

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

      {/* Photo lightbox */}
      {preview && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          onClick={() => setPreview(null)}
          role="dialog"
          aria-modal="true"
        >
          <button
            type="button"
            onClick={() => setPreview(null)}
            className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white"
            aria-label="Close photo"
          >
            <X size={20} />
          </button>
          <img
            src={preview}
            alt="Photo preview"
            className="max-h-[85vh] max-w-full rounded-2xl object-contain"
            onClick={(event) => event.stopPropagation()}
          />
        </div>
      )}
    </div>
  );
}

function formatTime(value: string) {
  const date = new Date(value);
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  const time = date.toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit' });
  return sameDay ? time : `${timeAgo(value)} · ${time}`;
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
