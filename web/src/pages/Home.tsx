import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Camera,
  ChevronLeft,
  ChevronRight,
  ImagePlus,
  Loader2,
  Play,
  Plus,
  Sparkles,
  TrendingUp,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { Avatar, Button, EmptyState, GlassCard, PostSkeleton, Tabs, VerifiedBadge } from '../components/ui';
import { PostCard } from '../components/PostCard';
import { useInfiniteFeed, useStories } from '../lib/queries';
import { useAuthStore } from '../store/auth';
import { cn, formatNumber, greeting, mediaUrl, timeAgo } from '../lib/utils';
import { pauseAllVideos, playVideo } from '../lib/video';
import type { Story } from '../lib/types';

type FeedTab = 'for-you' | 'following' | 'reels' | 'videos';

export default function Home() {
  const user = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  const [tab, setTab] = useState<FeedTab>('for-you');
  const feed = useInfiniteFeed(
    tab === 'reels' ? 'reel' : tab === 'videos' ? 'video' : '',
    tab === 'following' ? 'following' : '',
  );
  const stories = useStories();
  const [storyIndex, setStoryIndex] = useState<number | null>(null);
  const [seen, setSeen] = useState<string[]>([]);

  const posts = useMemo(() => {
    const all = feed.data?.pages.flatMap((page) => page.posts) || [];
    if (tab === 'following') return all.filter((post) => post.author.isFollowing || post.author.isSelf);
    return all;
  }, [feed.data, tab]);

  const storyList = stories.data?.stories || [];

  return (
    <div className="animate-fade-up">
      <div className="mb-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[0.68rem] font-extrabold uppercase tracking-[0.14em] text-white/70">
            {greeting()}
          </p>
          <h1 className="mt-0.5 truncate font-display text-[1.6rem] font-extrabold leading-tight text-white drop-shadow-sm sm:text-[1.9rem]">
            {user?.name.split(' ')[0] || 'Sathi'}{' '}
            <span className="inline-block animate-pop">👋</span>
          </h1>
          <p className="mt-0.5 text-[0.74rem] text-white/75">Here is what your people are sharing today.</p>
        </div>
        <Button
          variant="cream"
          size="sm"
          className="flex-none"
          onClick={() => navigate('/create?type=post')}
        >
          <Plus size={15} /> Post
        </Button>
      </div>

      <GlassCard strong className="mb-3 p-3">
        <div className="flex items-center gap-2.5">
          <Link to={user ? `/u/${user.handle}` : '/settings'} className="flex-none">
            <Avatar src={user?.avatar} name={user?.name} size="md" ring />
          </Link>
          <button
            onClick={() => navigate('/create?type=post')}
            className="flex h-10 flex-1 items-center rounded-full border border-[#0b2318]/10 bg-white/45 px-3.5 text-left text-[0.8rem] text-[var(--ink-muted)] transition hover:bg-white/65"
          >
            What are you doing, {user?.name.split(' ')[0] || 'friend'}?
          </button>
          <Link
            to="/create?type=story"
            aria-label="Add a story"
            className="icon-btn h-10 w-10 flex-none bg-[#f6d98f]/80 text-[#5c4110] hover:bg-[#f6d98f]"
          >
            <ImagePlus size={18} />
          </Link>
        </div>
        <div className="mt-2 flex items-center gap-1.5 overflow-x-auto no-scrollbar">
          {[
            { label: 'Photo', icon: Camera, type: 'post' },
            { label: 'Reel', icon: Sparkles, type: 'reel' },
            { label: 'Story', icon: ImagePlus, type: 'story' },
          ].map((item) => (
            <button
              key={item.label}
              onClick={() => navigate(`/create?type=${item.type}`)}
              className="flex flex-none items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[0.7rem] font-bold text-[var(--ink-soft)] transition hover:bg-white/35"
            >
              <item.icon size={13} /> {item.label}
            </button>
          ))}
          <span className="ml-auto flex flex-none items-center gap-1 rounded-full bg-[#0b2318]/6 px-2 py-1 text-[0.62rem] font-bold text-[var(--ink-muted)]">
            <Sparkles size={11} /> {formatNumber(user?.followersCount || 0)} followers
          </span>
        </div>
      </GlassCard>

      <div className="mb-4">
        <div className="mb-2 flex items-end justify-between">
          <h2 className="section-title text-[1.02rem] text-white">Stories</h2>
          <Link to="/create?type=story" className="text-[0.7rem] font-bold text-white/80 hover:text-white">
            Add yours
          </Link>
        </div>
        <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          <Link
            to="/create?type=story"
            className="story-card group flex flex-col items-center justify-end"
            style={{ width: '7.6rem' }}
          >
            <div className="absolute inset-0 bg-[linear-gradient(160deg,#5fae7e,#2e7d5b)]" />
            <div className="absolute inset-x-0 top-0 h-[68%] overflow-hidden">
              {user?.avatar ? (
                <img src={mediaUrl(user.avatar)} alt="" className="h-full w-full object-cover opacity-95" />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-3xl">🇳🇵</div>
              )}
            </div>
            <div className="relative z-10 mb-8 flex h-9 w-9 items-center justify-center rounded-full border-[3px] border-[#e7f7ec] bg-[#2f8b5e] text-white shadow-md">
              <Plus size={17} />
            </div>
            <p className="relative z-10 pb-2.5 text-[0.7rem] font-bold text-white">Your story</p>
          </Link>

          {stories.isLoading &&
            Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="skeleton h-[12.4rem] w-[8.2rem] flex-none rounded-3xl" />
            ))}

          {storyList.map((story, index) => (
            <button
              key={story.id}
              onClick={() => setStoryIndex(index)}
              className="story-card group text-left"
            >
              {story.video ? (
                <>
                  <video
                    src={mediaUrl(story.video)}
                    muted
                    playsInline
                    preload="metadata"
                    className="h-full w-full object-cover"
                  />
                  <span className="absolute right-2 top-2.5 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur">
                    <Play size={12} className="fill-current" />
                  </span>
                </>
              ) : story.image ? (
                <img src={mediaUrl(story.image)} alt={story.text || story.author.name} />
              ) : (
                <div className="flex h-full w-full items-end bg-gradient-to-br from-[#79c496] to-[#276b4c] p-3">
                  <p className="text-sm font-bold text-white">{story.text}</p>
                </div>
              )}
              <div className="story-overlay" />
              <div className="absolute left-2.5 top-2.5">
                <Avatar
                  src={story.author.avatar}
                  name={story.author.name}
                  size="sm"
                  verified={story.author.verified}
                  className={cn(
                    seen.includes(story.id) && 'opacity-70',
                    'rounded-full ring-2 ring-[#ffd27d]',
                  )}
                />
              </div>
              <p className="absolute inset-x-2 bottom-2.5 truncate text-[0.7rem] font-bold text-white">
                {story.author.name.split(' ')[0]}
              </p>
              {story.text && (story.image || story.video) && (
                <p className="absolute inset-x-2 bottom-7 line-clamp-2 text-[0.62rem] leading-snug text-white/80">
                  {story.text}
                </p>
              )}
            </button>
          ))}
        </div>
      </div>

      <div className="mb-3 flex items-center justify-between gap-2">
        <Tabs
          value={tab}
          onChange={(value) => setTab(value)}
          items={[
            { key: 'for-you', label: 'For you' },
            { key: 'following', label: 'Following' },
            { key: 'reels', label: 'Reels' },
            { key: 'videos', label: 'Videos' },
          ]}
        />
        <Link
          to="/explore"
          className="hidden flex-none items-center gap-1 text-[0.7rem] font-bold text-white/80 hover:text-white sm:flex"
        >
          <TrendingUp size={13} /> Trending
        </Link>
      </div>

      <div className="space-y-3">
        {feed.isLoading && (
          <>
            <PostSkeleton />
            <PostSkeleton />
          </>
        )}

        {!feed.isLoading && posts.length === 0 && (
          <EmptyState
            icon={<Sparkles size={24} />}
            title={tab === 'following' ? 'Follow more people' : 'No posts yet'}
            description={
              tab === 'following'
                ? 'Follow creators and friends to fill this feed with their latest posts.'
                : 'Be the first to share something with your community today.'
            }
            action={
              <div className="flex gap-2">
                <Link to="/explore" className="btn btn-soft">
                  Explore creators
                </Link>
                <Link to="/create?type=post" className="btn btn-primary">
                  Create a post
                </Link>
              </div>
            }
          />
        )}

        {posts.map((post) => (
          <PostCard key={post.id} post={post} />
        ))}

        {posts.length > 0 && (
          <div className="flex justify-center py-4">
            {feed.hasNextPage ? (
              <Button
                variant="ghost"
                loading={feed.isFetchingNextPage}
                onClick={() => feed.fetchNextPage()}
              >
                {feed.isFetchingNextPage ? 'Loading more' : 'Load more posts'}
              </Button>
            ) : (
              <p className="flex items-center gap-1.5 text-[0.72rem] font-semibold text-white/70">
                <Sparkles size={13} /> You are all caught up for now
              </p>
            )}
          </div>
        )}
      </div>

      {storyIndex !== null && storyList[storyIndex] && (
        <StoryViewer
          stories={storyList}
          index={storyIndex}
          onIndex={(index) => {
            setStoryIndex(index);
            if (storyList[index]) setSeen((current) => [...new Set([...current, storyList[index].id])]);
          }}
          onClose={() => setStoryIndex(null)}
        />
      )}
    </div>
  );
}

function StoryViewer({
  stories,
  index,
  onIndex,
  onClose,
}: {
  stories: Story[];
  index: number;
  onIndex: (index: number) => void;
  onClose: () => void;
}) {
  const story = stories[index];
  const videoRef = useRef<HTMLVideoElement>(null);
  const [progress, setProgress] = useState(0);
  const [muted, setMuted] = useState(true);
  const storyVideo = story?.video;

  useEffect(() => {
    setProgress(0);
    setMuted(true);
    // Videos drive their own progress bar from playback time. Photos stay up
    // for 6 seconds each.
    if (storyVideo) return;
    const started = Date.now();
    const timer = window.setInterval(() => {
      const value = Math.min(100, ((Date.now() - started) / 6000) * 100);
      setProgress(value);
      if (value >= 100) {
        if (index < stories.length - 1) onIndex(index + 1);
        else onClose();
      }
    }, 50);
    return () => window.clearInterval(timer);
  }, [index, storyVideo, stories.length, onIndex, onClose]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      if (event.key === 'ArrowRight' && index < stories.length - 1) onIndex(index + 1);
      if (event.key === 'ArrowLeft' && index > 0) onIndex(index - 1);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, stories.length, onIndex, onClose]);

  // The feed behind the viewer keeps its own video elements mounted. Pause
  // them when a story opens (photos have no video element to stop them).
  useEffect(() => {
    pauseAllVideos(story?.video ? videoRef.current : undefined);
  }, [story?.id, story?.video]);

  // Some WebViews ignore autoplay even when the video is muted. Asking for
  // playback explicitly (and keeping it muted for the policy) makes story
  // videos start reliably on Android as well as desktop.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = true;
    playVideo(video);
  }, [index, storyVideo]);

  if (!story) return null;

  return createPortal(
    <div className="fixed inset-0 z-[95] flex items-center justify-center bg-[#04120b]/95 p-2 sm:p-6">
      <div className="relative flex h-full max-h-[860px] w-full max-w-[440px] flex-col overflow-hidden rounded-[28px] bg-[#0b2318] shadow-2xl">
        <div className="absolute inset-x-2 top-2 z-20 flex gap-1">
          {stories.map((item, itemIndex) => (
            <span key={item.id} className="h-0.5 flex-1 overflow-hidden rounded-full bg-white/30">
              <span
                className="block h-full rounded-full bg-white transition-[width]"
                style={{
                  width: itemIndex < index ? '100%' : itemIndex === index ? `${progress}%` : '0%',
                }}
              />
            </span>
          ))}
        </div>

        <div className="absolute inset-x-3 top-5 z-20 flex items-center gap-2 pt-2">
          <Avatar src={story.author.avatar} name={story.author.name} size="sm" verified={story.author.verified} />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1 truncate text-[0.8rem] font-bold text-white">
              {story.author.name}
              {story.author.verified && <VerifiedBadge />}
            </p>
            <p className="text-[0.64rem] text-white/70">{timeAgo(story.createdAt)} · Story</p>
          </div>
          {story.video && (
            <button
              onClick={() => setMuted((value) => !value)}
              aria-label={muted ? 'Unmute story' : 'Mute story'}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur"
            >
              {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
            </button>
          )}
          <button
            onClick={onClose}
            aria-label="Close story"
            className="flex h-8 w-8 items-center justify-center rounded-full bg-black/35 text-white backdrop-blur"
          >
            <X size={17} />
          </button>
        </div>

        {story.video ? (
          <video
            key={story.id}
            ref={videoRef}
            src={mediaUrl(story.video)}
            className="h-full w-full object-cover"
            autoPlay
            muted={muted}
            playsInline
            onTimeUpdate={(event) => {
              const video = event.currentTarget;
              if (Number.isFinite(video.duration) && video.duration > 0) {
                setProgress(Math.min(100, (video.currentTime / video.duration) * 100));
              }
            }}
            onClick={(event) => {
              const video = event.currentTarget;
              if (video.paused) playVideo(video);
              else video.pause();
            }}
            onEnded={() => (index < stories.length - 1 ? onIndex(index + 1) : onClose())}
          />
        ) : story.image ? (
          <img
            src={mediaUrl(story.image)}
            alt={story.text || `${story.author.name}'s story`}
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#3e916a] to-[#0b2318] p-8 text-center">
            <p className="font-display text-2xl font-bold leading-snug text-white">{story.text}</p>
          </div>
        )}

        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 to-transparent p-4 pb-6">
          {story.text && (story.image || story.video) && (
            <p className="text-[0.85rem] leading-snug text-white">{story.text}</p>
          )}
          <Link
            to={`/u/${story.author.handle}`}
            onClick={onClose}
            className="mt-2 inline-flex items-center gap-1 text-[0.7rem] font-bold text-white/85 hover:text-white"
          >
            View profile <ArrowRight size={13} />
          </Link>
        </div>

        <button
          onClick={() => index > 0 && onIndex(index - 1)}
          className="absolute left-0 top-0 z-10 h-full w-1/3 cursor-default"
          aria-label="Previous story"
        />
        <button
          onClick={() => (index < stories.length - 1 ? onIndex(index + 1) : onClose())}
          className="absolute right-0 top-0 z-10 h-full w-1/3 cursor-default"
          aria-label="Next story"
        />
        <div className="pointer-events-none absolute inset-y-0 left-1/3 z-10 flex w-1/3 items-center justify-center opacity-0">
          <ChevronRight size={24} className="text-white" />
        </div>
      </div>
      <button
        onClick={() => index > 0 && onIndex(index - 1)}
        className="absolute left-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/25 sm:flex"
        aria-label="Previous story"
      >
        <ChevronLeft size={22} />
      </button>
      <button
        onClick={() => (index < stories.length - 1 ? onIndex(index + 1) : onClose())}
        className="absolute right-3 top-1/2 hidden h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur hover:bg-white/25 sm:flex"
        aria-label="Next story"
      >
        <ChevronRight size={22} />
      </button>
    </div>,
    document.body,
  );
}
