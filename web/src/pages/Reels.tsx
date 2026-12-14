import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Bookmark,
  Eye,
  Gift as GiftIcon,
  Heart,
  MessageCircle,
  MoreHorizontal,
  Music2,
  Play,
  Share2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Avatar, Button, EmptyState, VerifiedBadge } from '../components/ui';
import { CommentSheet } from '../components/PostCard';
import { GiftSheet } from '../components/GiftSheet';
import { api } from '../lib/api';
import { useReels, useSavePost } from '../lib/queries';
import { cn, copyText, formatNumber, isVideoUrl, mediaUrl, renderContent } from '../lib/utils';
import { playVideo } from '../lib/video';
import { useAuthStore } from '../store/auth';
import { toast } from '../store/toast';
import type { Post } from '../lib/types';

export default function Reels() {
  const reels = useReels();
  const user = useAuthStore((state) => state.user);

  return (
    <div className="animate-fade-up">
      <div className="mb-2 flex items-center justify-between px-1">
        <div>
          <h1 className="font-display text-[1.5rem] font-extrabold text-white drop-shadow">Reels</h1>
          <p className="text-[0.7rem] text-white/70">Short stories from across Nepal.</p>
        </div>
        <span className="rounded-full border border-white/30 bg-white/15 px-2.5 py-1 text-[0.62rem] font-extrabold uppercase tracking-widest text-white/85">
          For you
        </span>
      </div>

      <div className="reel-scroll">
        {reels.isLoading &&
          Array.from({ length: 2 }).map((_, index) => (
            <div key={index} className="reel-slide">
              <div className="skeleton h-full w-full rounded-[28px]" />
            </div>
          ))}

        {!reels.isLoading && !reels.data?.posts.length && (
          <div className="reel-slide">
            <EmptyState
              icon={<Play size={24} />}
              title="No reels yet"
              description="Be the first to post a short vertical video and get discovered on Sathi."
              action={
                <Link to="/create?type=reel" className="btn btn-primary">
                  Create a reel
                </Link>
              }
              className="w-full max-w-md"
            />
          </div>
        )}

        {reels.data?.posts.map((post) => (
          <div key={post.id} className="reel-slide">
            <ReelSlide post={post} viewerId={user?.id} />
          </div>
        ))}
      </div>
    </div>
  );
}

function ReelSlide({ post, viewerId }: { post: Post; viewerId?: string }) {
  const queryClient = useQueryClient();
  const save = useSavePost();
  const [liked, setLiked] = useState(post.liked);
  const [saved, setSaved] = useState(Boolean(post.saved));
  const [likes, setLikes] = useState(post.likesCount);
  const [shares, setShares] = useState(post.sharesCount);
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(() => !isVideoUrl(post.image));
  const [giftOpen, setGiftOpen] = useState(false);
  const [commentOpen, setCommentOpen] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const slideRef = useRef<HTMLDivElement>(null);
  const userPaused = useRef(false);
  const isVideo = isVideoUrl(post.image);
  const isSelf = post.author.id === viewerId;

  useEffect(() => {
    const slide = slideRef.current;
    const video = videoRef.current;
    if (!slide || !video) return;
    userPaused.current = false;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting && entry.intersectionRatio >= 0.6) {
          if (!userPaused.current) playVideo(video);
        } else {
          video.pause();
        }
      },
      { threshold: [0, 0.6, 0.95] },
    );
    observer.observe(slide);
    return () => {
      observer.disconnect();
      video.pause();
    };
  }, [post.id]);

  const likeMutation = useMutation({
    mutationFn: () => api.post<{ liked: boolean; likesCount: number }>(`/posts/${post.id}/like`),
    onSuccess: (data) => {
      setLiked(data.liked);
      setLikes(data.likesCount);
      queryClient.invalidateQueries({ queryKey: ['reels'] });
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

  const handleShare = async () => {
    const copied = await copyText(`${window.location.origin}/post/${post.id}`);
    if (copied) toast.success('Link copied to clipboard.');
    try {
      const data = await api.post<{ sharesCount: number }>(`/posts/${post.id}/share`);
      setShares(data.sharesCount);
    } catch {
      // ignore
    }
  };

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) {
      setPlaying((value) => !value);
      return;
    }
    if (video.paused) {
      userPaused.current = false;
      playVideo(video);
      setPlaying(true);
    } else {
      userPaused.current = true;
      video.pause();
      setPlaying(false);
    }
  };

  return (
    <div ref={slideRef} className="reel-frame mx-auto max-w-[440px]">
      {isVideo ? (
        <video
          ref={videoRef}
          src={mediaUrl(post.image)}
          className="h-full w-full object-cover"
          playsInline
          loop
          muted={muted}
          preload="metadata"
          onClick={togglePlay}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
        />
      ) : post.image ? (
        <img
          src={mediaUrl(post.image)}
          alt={post.content || 'Reel'}
          className={cn(
            'h-full w-full object-cover transition-transform duration-[12000ms]',
            playing ? 'scale-110' : 'scale-100',
          )}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#3e916a] to-[#0b2318] p-8 text-center">
          <p className="font-display text-2xl font-bold leading-snug text-white">{post.content}</p>
        </div>
      )}

      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/35 via-transparent to-black/85" />

      {isVideo && !playing && (
        <span className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/45 text-white shadow-xl backdrop-blur">
            <Play size={28} className="ml-1 fill-current" />
          </span>
        </span>
      )}

      <div className="absolute left-3 top-3 flex items-center gap-2">
        <span className="rounded-full bg-black/40 px-2.5 py-1 text-[0.62rem] font-extrabold uppercase tracking-widest text-white backdrop-blur">
          Reel
        </span>
        <span className="flex items-center gap-1 rounded-full bg-black/35 px-2 py-1 text-[0.62rem] font-bold text-white/85 backdrop-blur">
          <Eye size={11} /> {formatNumber(post.viewsCount)}
        </span>
      </div>

      <div className="absolute right-2.5 bottom-28 flex flex-col items-center gap-3.5">
        <div className="flex flex-col items-center">
          <Link to={`/u/${post.author.handle}`} className="relative">
            <Avatar src={post.author.avatar} name={post.author.name} size="md" verified={post.author.verified} className="ring-2 ring-white/80" />
          </Link>
          {!isSelf && (
            <Link
              to={`/u/${post.author.handle}`}
              className="-mt-2 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#0b2318] bg-[#ff6b6b] text-white"
              aria-label="View creator"
            >
              <span className="text-[0.7rem] font-bold leading-none">+</span>
            </Link>
          )}
        </div>

        <ReelAction
          icon={<Heart size={23} className={cn(liked && 'fill-[#ff6b81] text-[#ff6b81]')} />}
          label={formatNumber(likes)}
          onClick={toggleLike}
        />
        <ReelAction
          icon={<MessageCircle size={23} />}
          label={formatNumber(post.commentsCount)}
          onClick={() => setCommentOpen(true)}
        />
        <ReelAction icon={<GiftIcon size={23} />} label="Gift" onClick={() => setGiftOpen(true)} />
        <ReelAction icon={<Share2 size={22} />} label={formatNumber(shares)} onClick={handleShare} />
        <ReelAction
          icon={<Bookmark size={21} className={cn(saved && 'fill-current')} />}
          label={saved ? 'Saved' : 'Save'}
          onClick={async () => {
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
        />
        <ReelAction
          icon={muted ? <VolumeX size={20} /> : <Volume2 size={20} />}
          label={muted ? 'Muted' : 'Sound'}
          onClick={() => setMuted((value) => !value)}
        />
      </div>

      <div className="absolute inset-x-0 bottom-0 p-4 pb-5 pr-20">
        <div className="flex items-center gap-1.5">
          <Link to={`/u/${post.author.handle}`} className="text-[0.92rem] font-bold text-white hover:underline">
            @{post.author.handle}
          </Link>
          {post.author.verified && <VerifiedBadge />}
        </div>
        <p className="mt-1 line-clamp-3 text-[0.82rem] leading-snug text-white/95">
          {renderContent(post.content).map((part) =>
            part.type === 'hashtag' ? (
              <Link key={part.key} to={`/explore?tag=${part.value.slice(1)}`} className="font-bold text-[#c8f7d9]">
                {part.value}
              </Link>
            ) : (
              <span key={part.key}>{part.value}</span>
            ),
          )}
        </p>
        <p className="mt-2 flex items-center gap-1.5 text-[0.68rem] text-white/80">
          <Music2 size={12} /> Original audio · {post.author.name}
        </p>
        <Link
          to={`/post/${post.id}`}
          className="mt-2 inline-flex items-center gap-1 rounded-full bg-white/18 px-2.5 py-1 text-[0.64rem] font-bold text-white backdrop-blur hover:bg-white/28"
        >
          View post <MoreHorizontal size={12} />
        </Link>
      </div>

      {!isVideo && (
        <button
          onClick={() => setPlaying((value) => !value)}
          className="absolute inset-0 flex items-center justify-center"
          aria-label={playing ? 'Pause reel' : 'Play reel'}
        >
          {!playing && (
            <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/40 text-white backdrop-blur">
              <Play size={28} className="ml-1 fill-white" />
            </span>
          )}
        </button>
      )}

      <GiftSheet open={giftOpen} onClose={() => setGiftOpen(false)} receiver={post.author} postId={post.id} />
      <CommentSheet open={commentOpen} onClose={() => setCommentOpen(false)} postId={post.id} />
    </div>
  );
}

function ReelAction({
  icon,
  label,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button onClick={onClick} className="flex flex-col items-center gap-0.5 text-white drop-shadow-md">
      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/25 backdrop-blur-sm transition hover:bg-black/40">
        {icon}
      </span>
      <span className="text-[0.6rem] font-bold">{label}</span>
    </button>
  );
}
