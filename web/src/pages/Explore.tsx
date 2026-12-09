import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ArrowUpRight,
  BadgeCheck,
  Flame,
  Hash,
  Play,
  Search,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import { Avatar, Button, EmptyState, GlassCard, PageHeader, VerifiedBadge } from '../components/ui';
import { PostGridCard } from '../components/PostCard';
import { useExplore, useFollow, useGlobalSearch } from '../lib/queries';
import { useDebouncedValue } from '../lib/hooks';
import { cn, formatNumber, mediaUrl } from '../lib/utils';

export default function Explore() {
  const [params, setParams] = useSearchParams();
  const tag = params.get('tag') || '';
  const [query, setQuery] = useState('');
  const debounced = useDebouncedValue(query, 250);
  const explore = useExplore();
  const search = useGlobalSearch(debounced);
  const follow = useFollow();

  const filteredPosts = useMemo(() => {
    if (!tag) return explore.data?.posts || [];
    return (explore.data?.posts || []).filter((post) => post.hashtags.includes(tag.toLowerCase()));
  }, [explore.data, tag]);

  const creators = explore.data?.creators || [];
  const hashtags = explore.data?.hashtags || [];

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Explore"
        subtitle="Find your next favourite creator, story or opportunity."
        action={
          <span className="hidden items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[0.66rem] font-bold text-white/90 sm:flex">
            <Sparkles size={12} /> Nepal trending
          </span>
        }
      />

      <GlassCard strong className="mb-4 p-3">
        <div className="relative">
          <Search size={18} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search people, posts, #hashtags, jobs…"
            className="field pl-10!"
          />
        </div>

        {debounced && (
          <div className="mt-3 space-y-3">
            {search.isLoading && <p className="py-3 text-center text-xs text-[var(--ink-muted)]">Searching…</p>}
            {!search.isLoading && search.data && (
              <>
                {search.data.users.length > 0 && (
                  <div>
                    <p className="mb-1 text-[0.62rem] font-extrabold uppercase tracking-widest text-[var(--ink-muted)]">People</p>
                    {search.data.users.slice(0, 4).map((person) => (
                      <Link
                        key={person.id}
                        to={`/u/${person.handle}`}
                        className="flex items-center gap-2.5 rounded-xl px-1.5 py-1.5 hover:bg-white/35"
                      >
                        <Avatar src={person.avatar} name={person.name} size="sm" verified={person.verified} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[0.8rem] font-semibold">{person.name}</span>
                          <span className="block truncate text-[0.66rem] text-[var(--ink-muted)]">@{person.handle}</span>
                        </span>
                        <ArrowUpRight size={14} className="text-[var(--ink-muted)]" />
                      </Link>
                    ))}
                  </div>
                )}
                {search.data.posts.length > 0 && (
                  <div>
                    <p className="mb-1 text-[0.62rem] font-extrabold uppercase tracking-widest text-[var(--ink-muted)]">Posts</p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {search.data.posts.slice(0, 6).map((post) => (
                        <PostGridCard key={post.id} post={post} />
                      ))}
                    </div>
                  </div>
                )}
                {search.data.groups.length > 0 && (
                  <div>
                    <p className="mb-1 text-[0.62rem] font-extrabold uppercase tracking-widest text-[var(--ink-muted)]">Groups</p>
                    {search.data.groups.slice(0, 3).map((group) => (
                      <Link key={group.id} to={`/groups/${group.id}`} className="flex items-center gap-2 rounded-xl px-1.5 py-1.5 hover:bg-white/35">
                        <Users size={16} className="text-[var(--ink-soft)]" />
                        <span className="truncate text-[0.8rem] font-semibold">{group.name}</span>
                        <span className="ml-auto text-[0.66rem] text-[var(--ink-muted)]">{formatNumber(group.membersCount)}</span>
                      </Link>
                    ))}
                  </div>
                )}
                {!search.data.users.length && !search.data.posts.length && !search.data.groups.length && (
                  <p className="py-3 text-center text-xs text-[var(--ink-muted)]">No results. Try a different search.</p>
                )}
              </>
            )}
          </div>
        )}
      </GlassCard>

      <div className="mb-4">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="section-title flex items-center gap-1.5 text-[1rem] text-white">
            <Hash size={16} /> Trending hashtags
          </h2>
          {tag && (
            <button
              onClick={() => setParams({})}
              className="text-[0.68rem] font-bold text-white/85 hover:text-white"
            >
              Clear filter
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {hashtags.map((item) => (
            <button
              key={item.tag}
              onClick={() => setParams({ tag: item.tag })}
              className={cn('chip', tag === item.tag && 'chip-cream')}
            >
              #{item.tag}
              <span className="ml-0.5 text-[0.62rem] opacity-70">{item.count}</span>
            </button>
          ))}
          {!hashtags.length && <span className="text-xs text-white/70">Hashtags will appear as people post.</span>}
        </div>
      </div>

      <div className="mb-5">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="section-title flex items-center gap-1.5 text-[1rem] text-white">
            <Flame size={16} className="text-[#ffd27d]" /> Trending posts
          </h2>
          {tag && (
            <span className="rounded-full bg-[#f6d98f]/90 px-2 py-0.5 text-[0.62rem] font-extrabold text-[#4c3510]">
              #{tag}
            </span>
          )}
        </div>
        {explore.isLoading ? (
          <div className="grid grid-cols-3 gap-1.5">
            {Array.from({ length: 6 }).map((_, index) => (
              <div key={index} className="skeleton aspect-[4/5] rounded-2xl" />
            ))}
          </div>
        ) : filteredPosts.length ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {filteredPosts.slice(0, 9).map((post) => (
              <PostGridCard key={post.id} post={post} />
            ))}
          </div>
        ) : (
          <EmptyState title="Nothing here yet" description={tag ? `No posts with #${tag} right now.` : 'Check back soon.'} />
        )}
      </div>

      {explore.data?.videos.length ? (
        <div className="mb-5">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="section-title flex items-center gap-1.5 text-[1rem] text-white">
              <Play size={16} /> Trending videos
            </h2>
            <Link to="/reels" className="text-[0.7rem] font-bold text-white/80 hover:text-white">
              Watch all
            </Link>
          </div>
          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
            {explore.data.videos.slice(0, 6).map((post) => (
              <Link
                key={post.id}
                to={`/post/${post.id}`}
                className="relative aspect-[9/13] w-[9.5rem] flex-none overflow-hidden rounded-2xl border border-white/30 bg-[#143f2c] shadow-lg"
              >
                {post.image ? (
                  <img src={mediaUrl(post.image)} alt="" className="h-full w-full object-cover opacity-90" />
                ) : (
                  <div className="h-full w-full bg-gradient-to-br from-[#4c9a70] to-[#0b2318]" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/15" />
                <span className="absolute left-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-white/25 text-white backdrop-blur">
                  <Play size={13} className="fill-white" />
                </span>
                <div className="absolute inset-x-2 bottom-2">
                  <p className="line-clamp-2 text-[0.7rem] font-semibold leading-snug text-white">
                    {post.content || 'Watch now'}
                  </p>
                  <p className="mt-1 text-[0.6rem] text-white/70">@{post.author.handle}</p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      ) : null}

      <div className="mb-2 flex items-center justify-between">
        <h2 className="section-title flex items-center gap-1.5 text-[1rem] text-white">
          <TrendingUp size={16} /> Top creators this week
        </h2>
        <Link to="/freelancers" className="text-[0.7rem] font-bold text-white/80 hover:text-white">
          Hire talent
        </Link>
      </div>
      <GlassCard className="overflow-hidden p-2">
        {creators.map((creator, index) => (
          <div
            key={creator.id}
            className={cn(
              'flex items-center gap-2.5 rounded-2xl px-2 py-2.5',
              index === 0 && 'bg-gradient-to-r from-[#f6d98f]/55 to-transparent',
            )}
          >
            <span
              className={cn(
                'flex h-7 w-7 flex-none items-center justify-center rounded-full text-[0.7rem] font-extrabold',
                index === 0
                  ? 'bg-[#e8bd58] text-[#4c3510]'
                  : index === 1
                    ? 'bg-[#cfd8dc] text-[#37474f]'
                    : index === 2
                      ? 'bg-[#d8a47f] text-[#4e2e1b]'
                      : 'bg-white/40 text-[var(--ink-soft)]',
              )}
            >
              {index + 1}
            </span>
            <Link to={`/u/${creator.handle}`} className="flex min-w-0 flex-1 items-center gap-2.5">
              <Avatar src={creator.avatar} name={creator.name} size="sm" verified={creator.verified} />
              <span className="min-w-0">
                <span className="flex items-center gap-1 truncate text-[0.82rem] font-bold">
                  {creator.name}
                  {creator.verified && <BadgeCheck size={13} className="text-[var(--verified)]" />}
                </span>
                <span className="block truncate text-[0.66rem] text-[var(--ink-muted)]">
                  @{creator.handle} · {formatNumber(creator.followersCount)} followers
                </span>
              </span>
            </Link>
            <Button
              size="sm"
              variant="soft"
              className="px-2.5 py-1.5 text-[0.68rem]"
              loading={follow.isPending && follow.variables === creator.id}
              onClick={() => follow.mutate(creator.id)}
            >
              Follow
            </Button>
          </div>
        ))}
        {!creators.length && !explore.isLoading && (
          <p className="py-6 text-center text-xs text-[var(--ink-muted)]">Creators will appear here.</p>
        )}
      </GlassCard>
    </div>
  );
}
