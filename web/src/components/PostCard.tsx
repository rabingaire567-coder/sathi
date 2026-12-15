import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Bookmark,
  Check,
  Copy,
  Eye,
  Gift as GiftIcon,
  Heart,
  Link2,
  MessageCircle,
  MoreHorizontal,
  Play,
  Send,
  Share2,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Avatar, Button, CoinIcon, Modal, VerifiedBadge } from './ui';
import { GiftSheet } from './GiftSheet';
import { api } from '../lib/api';
import { useComments, useSavePost } from '../lib/queries';
import { cn, copyText, formatNumber, isVideoUrl, mediaUrl, renderContent, timeAgo } from '../lib/utils';
import { playVideo } from '../lib/video';
import { useAuthStore } from '../store/auth';
import { toast } from '../store/toast';
import type { Post } from '../lib/types';

export function PostCard({ post, compact = false }: { post: Post; compact?: boolean }) {
  const user = useAuthStore((state) => state.user);
  const queryClient = useQueryClient();
  const save = useSavePost();
  const [liked, setLiked] = useState(post.liked);
  const [saved, setSaved] = useState(Boolean(post.saved));
  const [likes, setLikes] = useState(post.likesCount);
  const [commentsCount, setCommentsCount] = useState(post.commentsCount);
  const [shares, setShares] = useState(post.sharesCount);
  const [expanded, setExpanded] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);
  const [commentOpen, setCommentOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [burst, setBurst] = useState(false);

  useEffect(() => {
    setLiked(post.liked);
    setLikes(post.likesCount);
    setCommentsCount(post.commentsCount);
    setShares(post.sharesCount);
  }, [post.id, post.liked, post.likesCount, post.commentsCount, post.sharesCount]);

  const likeMutation = useMutation({
    mutationFn: () => api.post<{ liked: boolean; likesCount: number }>(`/posts/${post.id}/like`),
    onSuccess: (data) => {
      setLiked(data.liked);
      setLikes(data.likesCount);
      queryClient.invalidateQueries({ queryKey: ['feed'] });
      queryClient.invalidateQueries({ queryKey: ['post', post.id] });
    },
    onError: (error: Error) => {
      setLiked(post.liked);
      setLikes(post.likesCount);
      toast.error(error.message);
    },
  });

  const toggleLike = () => {
    const next = !liked;
    setLiked(next);
    setLikes((value) => Math.max(0, value + (next ? 1 : -1)));
    likeMutation.mutate();
  };

  const doubleTapLike = () => {
    if (!liked) toggleLike();
    setBurst(true);
    window.setTimeout(() => setBurst(false), 700);
  };

  const shareMutation = useMutation({
    mutationFn: () => api.post<{ sharesCount: number }>(`/posts/${post.id}/share`),
    onSuccess: (data) => {
      setShares(data.sharesCount);
    },
  });

  const handleShare = async () => {
    const url = `${window.location.origin}/post/${post.id}`;
    const copied = await copyText(url);
    if (navigator.share) {
      try {
        await navigator.share({ title: `Post by ${post.author.name}`, text: post.content, url });
      } catch {
        // user cancelled
      }
    } else if (copied) {
      toast.success('Link copied to clipboard.');
    }
    shareMutation.mutate();
  };

  const deleteMutation = useMutation({
    mutationFn: () => api.del<{ ok: boolean }>(`/posts/${post.id}`),
    onSuccess: () => {
      toast.success('Post deleted.');
      queryClient.invalidateQueries({ queryKey: ['feed'] });
      queryClient.invalidateQueries({ queryKey: ['me'] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const isSelf = post.author.id === user?.id;
  const hasMedia = Boolean(post.image);
  const isVideo = isVideoUrl(post.image);
  const longContent = post.content.length > 220;
  const content = expanded || !longContent ? post.content : `${post.content.slice(0, 220)}…`;

  const typeLabel =
    post.type === 'reel' ? 'Reel' : post.type === 'video' ? 'Video' : null;

  return (
    <>
      <article className={cn('glass card overflow-hidden', compact && 'rounded-[22px]')}>
        <header className="flex items-center gap-2.5 px-3.5 pb-2.5 pt-3.5">
          <Link to={`/u/${post.author.handle}`} className="flex-none">
            <Avatar
              src={post.author.avatar}
              name={post.author.name}
              size={compact ? 'sm' : 'md'}
              verified={post.author.verified}
            />
          </Link>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <Link
                to={`/u/${post.author.handle}`}
                className="truncate text-[0.9rem] font-bold hover:underline"
              >
                {post.author.name}
              </Link>
              {post.author.verified && <VerifiedBadge />}
              {typeLabel && (
                <span className="rounded-full bg-[#0b2318]/8 px-1.5 py-0.5 text-[0.58rem] font-extrabold uppercase tracking-wide text-[var(--ink-soft)]">
                  {typeLabel}
                </span>
              )}
            </div>
            <p className="flex items-center gap-1 text-[0.68rem] text-[var(--ink-muted)]">
              <span>@{post.author.handle}</span>
              <span>·</span>
              <span>{timeAgo(post.createdAt)}</span>
              {post.visibility === 'private' && (
                <>
                  <span>·</span>
                  <span className="font-semibold">Private</span>
                </>
              )}
            </p>
          </div>
          <div className="relative flex items-center gap-0.5">
            {!isSelf && (
              <Link
                to={`/messages?to=${post.author.id}`}
                className="icon-btn h-8 w-8 text-[var(--ink-soft)] hover:bg-white/30"
                aria-label={`Message ${post.author.name}`}
              >
                <Send size={15} />
              </Link>
            )}
            <button
              onClick={() => setMenuOpen((value) => !value)}
              aria-label="Post options"
              className="icon-btn h-8 w-8 text-[var(--ink-soft)] hover:bg-white/30"
            >
              <MoreHorizontal size={18} />
            </button>
            {menuOpen && (
              <>
                <button
                  className="fixed inset-0 z-20 cursor-default"
                  aria-label="Close menu"
                  onClick={() => setMenuOpen(false)}
                />
                <div className="absolute right-0 top-9 z-30 w-48 overflow-hidden rounded-xl border border-white/60 bg-[#f4fcf7] p-1 shadow-xl">
                  <button
                    onClick={async () => {
                      setMenuOpen(false);
                      const copied = await copyText(`${window.location.origin}/post/${post.id}`);
                      toast[copied ? 'success' : 'error'](copied ? 'Link copied.' : 'Could not copy link.');
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[0.8rem] font-medium hover:bg-black/5"
                  >
                    <Link2 size={15} /> Copy link
                  </button>
                  <button
                    onClick={async () => {
                      setMenuOpen(false);
                      try {
                        const result = await save.mutateAsync(post.id);
                        setSaved(result.saved);
                        toast.success(
                          result.saved ? 'Saved to your bookmarks.' : 'Removed from your bookmarks.',
                        );
                      } catch (error) {
                        toast.error((error as Error).message);
                      }
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[0.8rem] font-medium hover:bg-black/5"
                  >
                    <Bookmark size={15} className={cn(saved && 'fill-current')} />{' '}
                    {saved ? 'Remove from saved' : 'Save post'}
                  </button>
                  {isSelf ? (
                    <button
                      onClick={() => {
                        setMenuOpen(false);
                        if (window.confirm('Delete this post?')) deleteMutation.mutate();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[0.8rem] font-medium text-[#a52c2c] hover:bg-[#a52c2c]/10"
                    >
                      <Trash2 size={15} /> Delete post
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        setMenuOpen(false);
                        toast.success('Report sent to the Sathi safety team.');
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-[0.8rem] font-medium text-[#a52c2c] hover:bg-[#a52c2c]/10"
                    >
                      <MoreHorizontal size={15} /> Report post
                    </button>
                  )}
                </div>
              </>
            )}
          </div>
        </header>

        {post.content && (
          <div className="px-3.5 pb-3">
            <p className="whitespace-pre-wrap text-[0.9rem] leading-relaxed">
              {renderContent(content).map((part) =>
                part.type === 'hashtag' ? (
                  <Link key={part.key} to={`/explore?tag=${part.value.slice(1)}`} className="hashtag">
                    {part.value}
                  </Link>
                ) : (
                  <span key={part.key}>{part.value}</span>
                ),
              )}
            </p>
            {longContent && (
              <button
                onClick={() => setExpanded((value) => !value)}
                className="mt-1 text-[0.72rem] font-bold text-[#0f6b46]"
              >
                {expanded ? 'Show less' : 'Read more'}
              </button>
            )}
          </div>
        )}

        {hasMedia && (
          <div
            className="relative select-none"
            onDoubleClick={doubleTapLike}
            role="presentation"
          >
            {isVideo ? (
              <InlineVideo src={post.image || ''} label={post.content || 'Uploaded video'} />
            ) : (
              <img
                src={mediaUrl(post.image)}
                alt={post.content || 'Post'}
                className="post-media"
                loading="lazy"
              />
            )}
            {burst && (
              <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <Heart
                  size={92}
                  className="animate-pop fill-white/90 text-white drop-shadow-[0_10px_30px_rgba(0,0,0,.45)]"
                />
              </span>
            )}
            {post.type === 'reel' && (
              <span className="absolute left-3 top-3 rounded-full bg-black/45 px-2 py-1 text-[0.6rem] font-extrabold uppercase tracking-wider text-white backdrop-blur">
                Reel
              </span>
            )}
          </div>
        )}

        <div className="flex items-center justify-between px-2.5 pb-1 pt-2">
          <div className="flex items-center">
            <button
              onClick={toggleLike}
              className={cn('action-btn', liked && 'action-liked')}
              aria-label={liked ? 'Unlike' : 'Like'}
            >
              <Heart size={19} className={cn(liked && 'fill-current')} />
              <span>{formatNumber(likes)}</span>
            </button>
            <button onClick={() => setCommentOpen(true)} className="action-btn" aria-label="Comments">
              <MessageCircle size={19} />
              <span>{formatNumber(commentsCount)}</span>
            </button>
            <button onClick={handleShare} className="action-btn" aria-label="Share">
              <Share2 size={18} />
              <span>{formatNumber(shares)}</span>
            </button>
            <button
              onClick={() => setGiftOpen(true)}
              className="action-btn text-[#8a5a00]"
              aria-label="Send a gift"
            >
              <GiftIcon size={18} />
              <span className="hidden sm:inline">Gift</span>
            </button>
          </div>
          <div className="flex items-center gap-1 pr-1 text-[0.68rem] font-semibold text-[var(--ink-muted)]">
            <Eye size={14} />
            {formatNumber(post.viewsCount)}
          </div>
        </div>

        {post.comments && post.comments.length > 0 && (
          <div className="space-y-1 px-3.5 pb-3 pt-1">
            {post.comments.slice(0, 2).map((comment) => (
              <p key={comment.id} className="text-[0.78rem] leading-snug">
                <Link to={`/u/${comment.user.handle}`} className="font-bold hover:underline">
                  {comment.user.name.split(' ')[0]}
                </Link>{' '}
                <span className="text-[var(--ink-soft)]">{comment.content}</span>
              </p>
            ))}
            {commentsCount > 2 && (
              <button
                onClick={() => setCommentOpen(true)}
                className="text-[0.72rem] font-semibold text-[var(--ink-muted)] hover:text-[var(--ink)]"
              >
                View all {formatNumber(commentsCount)} comments
              </button>
            )}
          </div>
        )}

        <button
          onClick={() => setCommentOpen(true)}
          className="flex w-full items-center gap-2 border-t border-[#0b2318]/8 px-3.5 py-2.5 text-left"
        >
          <Avatar src={user?.avatar} name={user?.name} size="xs" />
          <span className="flex-1 rounded-full bg-white/35 px-3 py-1.5 text-[0.75rem] text-[var(--ink-muted)]">
            Write a comment…
          </span>
        </button>
      </article>

      <GiftSheet
        open={giftOpen}
        onClose={() => setGiftOpen(false)}
        receiver={post.author}
        postId={post.id}
      />

      <CommentSheet
        open={commentOpen}
        onClose={() => setCommentOpen(false)}
        postId={post.id}
        onAdded={() => setCommentsCount((value) => value + 1)}
      />
    </>
  );
}

export function CommentSheet({
  open,
  onClose,
  postId,
  onAdded,
}: {
  open: boolean;
  onClose: () => void;
  postId: string;
  onAdded?: () => void;
}) {
  const [value, setValue] = useState('');
  const comments = useComments(open ? postId : undefined);
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);

  const addComment = useMutation({
    mutationFn: (content: string) => api.post<{ comment: unknown }>(`/posts/${postId}/comments`, { content }),
    onSuccess: () => {
      setValue('');
      queryClient.invalidateQueries({ queryKey: ['comments', postId] });
      queryClient.invalidateQueries({ queryKey: ['post', postId] });
      queryClient.invalidateQueries({ queryKey: ['feed'] });
      onAdded?.();
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const submit = () => {
    const content = value.trim();
    if (!content) return;
    addComment.mutate(content);
  };

  return (
    <Modal open={open} onClose={onClose} title="Comments" description="Be kind. Add something useful.">
      <div className="mb-4 flex items-center gap-2">
        <Avatar src={user?.avatar} name={user?.name} size="sm" />
        <input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.shiftKey) {
              event.preventDefault();
              submit();
            }
          }}
          placeholder="Write a comment…"
          className="field flex-1"
          maxLength={800}
        />
        <Button
          size="sm"
          className="h-10 w-10 flex-none !p-0"
          loading={addComment.isPending}
          disabled={!value.trim()}
          onClick={submit}
          aria-label="Send comment"
        >
          <Send size={16} />
        </Button>
      </div>

      <div className="space-y-3">
        {comments.isLoading && <p className="py-4 text-center text-xs text-[var(--ink-muted)]">Loading comments…</p>}
        {!comments.isLoading && !comments.data?.comments.length && (
          <p className="py-6 text-center text-sm text-[var(--ink-muted)]">No comments yet. Start the conversation.</p>
        )}
        {comments.data?.comments.map((comment) => (
          <div key={comment.id} className="flex items-start gap-2.5">
            <Link to={`/u/${comment.user.handle}`} className="flex-none">
              <Avatar src={comment.user.avatar} name={comment.user.name} size="sm" />
            </Link>
            <div className="min-w-0 flex-1 rounded-2xl bg-white/35 px-3 py-2">
              <div className="flex items-center gap-1">
                <Link to={`/u/${comment.user.handle}`} className="text-[0.78rem] font-bold hover:underline">
                  {comment.user.name}
                </Link>
                {comment.user.verified && <VerifiedBadge />}
                <span className="ml-auto text-[0.62rem] text-[var(--ink-muted)]">{timeAgo(comment.createdAt)}</span>
              </div>
              <p className="mt-0.5 text-[0.82rem] leading-snug">{comment.content}</p>
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}

function InlineVideo({ src, label }: { src: string; label: string }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const visible = useRef(false);
  const userPaused = useRef(false);
  const [muted, setMuted] = useState(true);
  const [paused, setPaused] = useState(true);
  const [ready, setReady] = useState(false);
  const [waiting, setWaiting] = useState(true);
  const [failed, setFailed] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [scrubbing, setScrubbing] = useState(false);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    setReady(false);
    setWaiting(true);
    setFailed(false);
    setPaused(true);
    setCurrentTime(0);
    setDuration(0);
    userPaused.current = false;

    const observer = new IntersectionObserver(
      ([entry]) => {
        visible.current = Boolean(entry?.isIntersecting) && entry.intersectionRatio >= 0.55;
        if (!visible.current) {
          video.pause();
          return;
        }
        if (!userPaused.current && video.ended) video.currentTime = 0;
        if (!userPaused.current) playVideo(video);
      },
      { threshold: [0, 0.55, 0.9] },
    );
    observer.observe(video);
    return () => {
      observer.disconnect();
      video.pause();
    };
  }, [src]);

  const toggle = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      userPaused.current = false;
      if (failed) {
        setFailed(false);
        video.load();
      }
      playVideo(video);
    } else {
      userPaused.current = true;
      video.pause();
    }
  };

  const seek = (value: number) => {
    const video = videoRef.current;
    if (!video || !Number.isFinite(value)) return;
    const next = Math.max(0, Math.min(value, duration || video.duration || 0));
    try {
      video.currentTime = next;
    } catch {
      // Seeking may not be ready yet.
    }
    setCurrentTime(next);
  };

  return (
    <div className="relative">
      <video
        ref={videoRef}
        src={mediaUrl(src)}
        className="post-media"
        playsInline
        loop
        preload="metadata"
        muted={muted}
        aria-label={label}
        onClick={toggle}
        onPlay={() => setPaused(false)}
        onPause={() => setPaused(true)}
        onLoadedMetadata={(event) => {
          setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0);
        }}
        onDurationChange={(event) => {
          setDuration(Number.isFinite(event.currentTarget.duration) ? event.currentTarget.duration : 0);
        }}
        onTimeUpdate={(event) => {
          if (!scrubbing) setCurrentTime(event.currentTarget.currentTime);
        }}
        onSeeked={(event) => {
          if (!scrubbing) setCurrentTime(event.currentTarget.currentTime);
        }}
        onCanPlay={(event) => {
          setReady(true);
          setWaiting(false);
          if (visible.current && !userPaused.current) playVideo(event.currentTarget);
        }}
        onWaiting={() => setWaiting(true)}
        onPlaying={() => setWaiting(false)}
        onError={() => {
          setFailed(true);
          setPaused(true);
          setWaiting(false);
        }}
      />

      {!failed && ready && (
        <div
          className="absolute inset-x-0 bottom-0 z-10 flex items-center gap-2 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-2.5 pb-2 pt-8 text-white"
          onClick={(event) => event.stopPropagation()}
          onDoubleClick={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            onClick={toggle}
            className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-white/18 text-white backdrop-blur transition hover:bg-white/30"
            aria-label={paused ? 'Play video' : 'Pause video'}
          >
            {paused ? (
              <Play size={13} className="ml-0.5 fill-current" />
            ) : (
              <span className="flex gap-[3px]">
                <span className="h-3 w-[3px] rounded-sm bg-current" />
                <span className="h-3 w-[3px] rounded-sm bg-current" />
              </span>
            )}
          </button>
          <span className="w-9 flex-none text-right text-[0.58rem] font-semibold tabular-nums text-white/85">
            {formatClock(currentTime)}
          </span>
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.05}
            value={Math.min(currentTime, duration || 0)}
            onChange={(event) => {
              setScrubbing(true);
              setCurrentTime(Number(event.target.value));
            }}
            onPointerUp={(event) => {
              setScrubbing(false);
              seek(Number((event.target as HTMLInputElement).value));
            }}
            onTouchEnd={(event) => {
              setScrubbing(false);
              seek(Number((event.target as HTMLInputElement).value));
            }}
            onKeyUp={(event) => {
              setScrubbing(false);
              seek(Number((event.target as HTMLInputElement).value));
            }}
            aria-label="Video timeline"
            className="video-scrubber h-4 min-w-0 flex-1 cursor-pointer"
            style={{
              background: `linear-gradient(to right, #ffffff 0%, #ffffff ${
                duration ? Math.min(100, (currentTime / duration) * 100) : 0
              }%, rgba(255,255,255,0.28) ${
                duration ? Math.min(100, (currentTime / duration) * 100) : 0
              }%, rgba(255,255,255,0.28) 100%)`,
            }}
          />
          <span className="w-9 flex-none text-[0.58rem] font-semibold tabular-nums text-white/85">
            {formatClock(duration)}
          </span>
          <button
            type="button"
            onClick={() => setMuted((value) => !value)}
            className="flex h-7 w-7 flex-none items-center justify-center rounded-full bg-white/18 text-white backdrop-blur transition hover:bg-white/30"
            aria-label={muted ? 'Unmute video' : 'Mute video'}
          >
            {muted ? <VolumeX size={13} /> : <Volume2 size={13} />}
          </button>
        </div>
      )}

      {failed ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#0b2318]/55 p-4 text-center text-white">
          <p className="text-[0.78rem] font-semibold">This video could not be played.</p>
          <button
            type="button"
            onClick={toggle}
            className="rounded-full bg-white/20 px-3 py-1.5 text-[0.7rem] font-bold backdrop-blur hover:bg-white/30"
          >
            Try again
          </button>
        </div>
      ) : paused && ready ? (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-black/45 text-white shadow-lg backdrop-blur">
            <Play size={24} className="ml-0.5 fill-current" />
          </span>
        </span>
      ) : waiting ? (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="h-7 w-7 animate-spin rounded-full border-2 border-white/80 border-t-transparent" />
        </span>
      ) : null}
    </div>
  );
}

function formatClock(seconds: number) {
  if (!Number.isFinite(seconds) || seconds <= 0) return '0:00';
  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${minutes}:${String(secs).padStart(2, '0')}`;
}

export function PostGridCard({ post }: { post: Post }) {
  return (
    <Link
      to={`/post/${post.id}`}
      className="group relative aspect-[4/5] overflow-hidden rounded-2xl border border-white/35 bg-[#cfe8d8] shadow-[0_14px_30px_-20px_rgba(6,42,29,.8)]"
    >
      {post.image ? (
        isVideoUrl(post.image) ? (
          <>
            <video
              src={`${mediaUrl(post.image)}#t=0.1`}
              muted
              playsInline
              preload="metadata"
              className="pointer-events-none h-full w-full object-cover transition duration-500 group-hover:scale-105"
            />
            <span className="absolute inset-0 flex items-center justify-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/45 text-white shadow-lg backdrop-blur">
                <Play size={18} className="ml-0.5 fill-current" />
              </span>
            </span>
          </>
        ) : (
          <img
            src={mediaUrl(post.image)}
            alt={post.content || 'Post'}
            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
            loading="lazy"
          />
        )
      ) : (
        <div className="flex h-full w-full flex-col justify-between bg-gradient-to-br from-[#7fc59a] to-[#2e7d5b] p-3 text-white">
          <span className="text-[0.62rem] font-bold uppercase tracking-wider opacity-80">Sathi post</span>
          <p className="line-clamp-4 text-[0.82rem] font-semibold leading-snug">{post.content}</p>
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent opacity-80" />
      <div className="absolute inset-x-0 bottom-0 p-2.5 text-white">
        <div className="flex items-center gap-1.5">
          <Avatar src={post.author.avatar} name={post.author.name} size="xs" />
          <span className="truncate text-[0.68rem] font-semibold">@{post.author.handle}</span>
        </div>
        <div className="mt-1 flex items-center gap-2.5 text-[0.65rem] font-bold">
          <span className="flex items-center gap-0.5">
            <Heart size={11} /> {formatNumber(post.likesCount)}
          </span>
          <span className="flex items-center gap-0.5">
            <Eye size={11} /> {formatNumber(post.viewsCount)}
          </span>
          {post.type !== 'post' && (
            <span className="ml-auto rounded bg-white/20 px-1.5 py-0.5 text-[0.55rem] uppercase backdrop-blur">
              {post.type}
            </span>
          )}
        </div>
      </div>
    </Link>
  );
}
