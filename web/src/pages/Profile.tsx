import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  BadgeCheck,
  Briefcase,
  Building2,
  CalendarDays,
  Check,
  Copy,
  Ellipsis,
  Gift,
  Grid3X3,
  Link2,
  MapPin,
  MessageCircle,
  Pencil,
  Play,
  Plus,
  Settings,
  ShieldBan,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
  Users,
  VolumeX,
  Wallet,
} from 'lucide-react';
import {
  Avatar,
  Button,
  EmptyState,
  GlassCard,
  PageLoader,
  Tabs,
  VerifiedBadge,
} from '../components/ui';
import { PostGridCard } from '../components/PostCard';
import { FollowListSheet } from '../components/FollowListSheet';
import { GiftSheet } from '../components/GiftSheet';
import { api } from '../lib/api';
import {
  useFollow,
  useFriendAction,
  useProfile,
  useStartConversation,
} from '../lib/queries';
import { cn, copyText, formatDate, formatNumber, mediaUrl, timeAgo } from '../lib/utils';
import { useAuthStore } from '../store/auth';
import { toast } from '../store/toast';

type ProfileTab = 'posts' | 'reels' | 'about';

export default function Profile() {
  const { handle } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const me = useAuthStore((state) => state.user);
  const profile = useProfile(handle);
  const follow = useFollow();
  const friend = useFriendAction();
  const startConversation = useStartConversation();
  const [tab, setTab] = useState<ProfileTab>('posts');
  const [menuOpen, setMenuOpen] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);
  const [followList, setFollowList] = useState<'followers' | 'following' | null>(null);

  const data = profile.data;

  const block = useMutation({
    mutationFn: ({ action }: { action: 'block' | 'unblock' | 'mute' | 'unmute' }) =>
      api.post<{ ok: boolean }>(`/users/${data?.user.id}/${action}`),
    onSuccess: (_result, variables) => {
      toast.success(
        variables.action === 'block'
          ? 'User blocked.'
          : variables.action === 'unblock'
            ? 'User unblocked.'
            : variables.action === 'mute'
              ? 'User muted.'
              : 'User unmuted.',
      );
      setMenuOpen(false);
      queryClient.invalidateQueries({ queryKey: ['user'] });
      queryClient.invalidateQueries({ queryKey: ['feed'] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const openChat = async () => {
    if (!data) return;
    try {
      const result = await startConversation.mutateAsync(data.user.id);
      navigate(`/messages/${result.conversationId}`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const posts = useMemo(() => data?.posts || [], [data]);
  const reels = useMemo(() => posts.filter((post) => post.type === 'reel'), [posts]);
  const shown = tab === 'reels' ? reels : posts;

  if (profile.isLoading) return <PageLoader label="Loading profile" />;

  if (profile.isError || !data) {
    return (
      <EmptyState
        title="Profile not found"
        description="This account may have been removed, or the handle is incorrect."
        action={
          <Link to="/" className="btn btn-primary">
            Back home
          </Link>
        }
      />
    );
  }

  const user = data.user;
  const isSelf = data.isSelf;

  const copyProfile = async () => {
    const copied = await copyText(`${window.location.origin}/u/${user.handle}`);
    toast[copied ? 'success' : 'error'](copied ? 'Profile link copied.' : 'Could not copy the link.');
    setMenuOpen(false);
  };

  return (
    <div className="animate-fade-up">
      <div className="glass card overflow-hidden p-0">
        <div className="relative h-36 overflow-hidden bg-[linear-gradient(135deg,#4b9a70,#1f6b4a_45%,#0b3d2a)] sm:h-44">
          {user.cover ? (
            <>
              <img
                src={mediaUrl(user.cover)}
                alt={`${user.name}'s cover`}
                className="absolute inset-0 h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-b from-black/25 via-transparent to-black/25" />
            </>
          ) : (
            <div className="absolute inset-0 opacity-30 [background-image:radial-gradient(circle_at_18%_30%,#ffd27d_0,transparent_32%),radial-gradient(circle_at_82%_70%,#ff8f6b_0,transparent_28%),radial-gradient(circle_at_50%_120%,#9be7bd_0,transparent_45%)]" />
          )}
          <div className="absolute inset-x-0 top-0 flex items-center justify-between p-3">
            <button
              onClick={() => navigate(-1)}
              className="flex h-9 items-center gap-1 rounded-full bg-black/30 px-3 text-[0.72rem] font-bold text-white backdrop-blur hover:bg-black/45"
            >
              ← Back
            </button>
            <div className="relative">
              <button
                onClick={() => setMenuOpen((value) => !value)}
                aria-label="Profile options"
                className="flex h-9 w-9 items-center justify-center rounded-full bg-black/30 text-white backdrop-blur hover:bg-black/45"
              >
                <Ellipsis size={19} />
              </button>
              {menuOpen && (
                <>
                  <button
                    className="fixed inset-0 z-20 cursor-default"
                    onClick={() => setMenuOpen(false)}
                    aria-label="Close menu"
                  />
                  <div className="absolute right-0 top-11 z-30 w-52 overflow-hidden rounded-2xl border border-white/60 bg-[#f4fcf7] p-1 shadow-2xl">
                    <MenuItem icon={<Copy size={15} />} label="Copy profile link" onClick={copyProfile} />
                    {!isSelf && (
                      <>
                        <MenuItem
                          icon={<MessageCircle size={15} />}
                          label="Send message"
                          onClick={() => {
                            setMenuOpen(false);
                            openChat();
                          }}
                        />
                        <MenuItem
                          icon={<VolumeX size={15} />}
                          label="Mute account"
                          onClick={() => block.mutate({ action: 'mute' })}
                        />
                        <MenuItem
                          icon={<ShieldBan size={15} />}
                          label={data.blocked ? 'Unblock account' : 'Block account'}
                          danger
                          onClick={() => block.mutate({ action: data.blocked ? 'unblock' : 'block' })}
                        />
                      </>
                    )}
                    {isSelf && (
                      <>
                        <MenuItem
                          icon={<Pencil size={15} />}
                          label="Edit profile"
                          onClick={() => {
                            setMenuOpen(false);
                            navigate('/settings/profile');
                          }}
                        />
                        <MenuItem
                          icon={<Settings size={15} />}
                          label="Settings"
                          onClick={() => {
                            setMenuOpen(false);
                            navigate('/settings');
                          }}
                        />
                      </>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
          <div className="absolute inset-x-3 bottom-0 flex items-end justify-between">
            <div className="translate-y-2/3">
              <Avatar
                src={user.avatar}
                name={user.name}
                size="hero"
                verified={user.verified}
                className="rounded-full ring-4 ring-[#e7f7ec] shadow-lg"
              />
            </div>
            <div className="mb-2 flex flex-wrap items-center justify-end gap-1.5">
              {isSelf ? (
                <>
                  <Link to="/settings/profile" className="btn btn-white px-3 py-2 text-[0.74rem]">
                    <Pencil size={14} /> Edit profile
                  </Link>
                  <Link to="/settings" className="btn btn-soft px-3 py-2 text-[0.74rem]">
                    <Settings size={14} />
                  </Link>
                </>
              ) : (
                <>
                  <Button
                    variant={data.isFollowing ? 'soft' : 'primary'}
                    size="sm"
                    loading={follow.isPending}
                    onClick={() => follow.mutate(user.id)}
                  >
                    {data.isFollowing ? <Check size={14} /> : <Plus size={14} />}
                    {data.isFollowing ? 'Following' : 'Follow'}
                  </Button>
                  {data.isFriend ? (
                    <Button variant="cream" size="sm" onClick={() => friend.mutate({ action: 'remove', userId: user.id })}>
                      <UserCheck size={14} /> Friends
                    </Button>
                  ) : data.requestDirection === 'outgoing' ? (
                    <Button variant="soft" size="sm" disabled>
                      Request sent
                    </Button>
                  ) : data.requestDirection === 'incoming' ? (
                    <Button
                      variant="cream"
                      size="sm"
                      onClick={() => {
                        toast.info('Open your friend requests to accept.');
                        navigate('/friends');
                      }}
                    >
                      <UserPlus size={14} /> Respond
                    </Button>
                  ) : (
                    <Button
                      variant="soft"
                      size="sm"
                      loading={friend.isPending}
                      onClick={() => friend.mutate({ action: 'request', userId: user.id })}
                    >
                      <UserPlus size={14} /> Add friend
                    </Button>
                  )}
                  <Button variant="white" size="sm" loading={startConversation.isPending} onClick={openChat}>
                    <MessageCircle size={14} /> Message
                  </Button>
                  <Button variant="cream" size="sm" onClick={() => setGiftOpen(true)}>
                    <Gift size={14} /> Gift
                  </Button>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="px-4 pb-4 pt-24 sm:px-5 sm:pt-24">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h1 className="flex items-center gap-1.5 font-display text-[1.45rem] font-extrabold leading-tight">
                {user.name}
                {user.verified && <VerifiedBadge />}
              </h1>
              <p className="text-[0.8rem] text-[var(--ink-muted)]">@{user.handle}</p>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {user.district && (
                <span className="chip chip-cream">
                  <MapPin size={12} /> {user.district}
                </span>
              )}
              {user.isFreelancer && (
                <Link to={`/freelancers/${user.handle}`} className="chip">
                  <Sparkles size={12} /> Freelancer
                </Link>
              )}
              {user.role === 'admin' && (
                <span className="chip">
                  <ShieldCheck size={12} /> Admin
                </span>
              )}
              {user.role === 'moderator' && (
                <span className="chip">
                  <ShieldCheck size={12} /> Moderator
                </span>
              )}
            </div>
          </div>

          {user.bio && <p className="mt-2 max-w-xl text-[0.86rem] leading-relaxed">{user.bio}</p>}

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.7rem] text-[var(--ink-muted)]">
            {user.links && (
              <a href={user.links.startsWith('http') ? user.links : `https://${user.links}`} target="_blank" rel="noreferrer" className="flex items-center gap-1 font-semibold text-[#0f6b46] hover:underline">
                <Link2 size={12} /> {user.links.replace(/^https?:\/\//, '')}
              </a>
            )}
            {user.createdAt && (
              <span className="flex items-center gap-1">
                <CalendarDays size={12} /> Joined {formatDate(user.createdAt)}
              </span>
            )}
            {user.agencyId && (
              <span className="flex items-center gap-1">
                <Building2 size={12} /> Agency member
              </span>
            )}
          </div>

          <div className="mt-3 grid grid-cols-3 divide-x divide-[#0b2318]/10 rounded-2xl bg-[#0b2318]/6 py-2.5 text-center">
            <div>
              <p className="font-display text-lg font-extrabold leading-none">{formatNumber(user.postsCount)}</p>
              <p className="mt-0.5 text-[0.62rem] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">Posts</p>
            </div>
            <button
              type="button"
              onClick={() => setFollowList('followers')}
              className="rounded-xl px-1 py-0.5 transition hover:bg-white/40"
              aria-label={`View ${user.name}'s followers`}
            >
              <p className="font-display text-lg font-extrabold leading-none">{formatNumber(user.followersCount)}</p>
              <p className="mt-0.5 text-[0.62rem] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">Followers</p>
            </button>
            <button
              type="button"
              onClick={() => setFollowList('following')}
              className="rounded-xl px-1 py-0.5 transition hover:bg-white/40"
              aria-label={`View profiles ${user.name} follows`}
            >
              <p className="font-display text-lg font-extrabold leading-none">{formatNumber(user.followingCount)}</p>
              <p className="mt-0.5 text-[0.62rem] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">Following</p>
            </button>
          </div>

          {isSelf && (
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
              <Link to="/earnings" className="flex items-center gap-2 rounded-xl bg-white/35 px-2.5 py-2 text-[0.72rem] font-bold hover:bg-white/50">
                <Wallet size={14} className="text-[#0f6b46]" /> NPR {formatNumber(me?.balance || 0)}
              </Link>
              <Link to="/gifts" className="flex items-center gap-2 rounded-xl bg-white/35 px-2.5 py-2 text-[0.72rem] font-bold hover:bg-white/50">
                <Gift size={14} className="text-[#8a5a00]" /> {formatNumber(me?.coins || 0)} coins
              </Link>
              <Link to="/analytics" className="flex items-center gap-2 rounded-xl bg-white/35 px-2.5 py-2 text-[0.72rem] font-bold hover:bg-white/50">
                <Play size={14} className="text-[#0f6b46]" /> Analytics
              </Link>
              <Link to="/monetization" className="flex items-center gap-2 rounded-xl bg-white/35 px-2.5 py-2 text-[0.72rem] font-bold hover:bg-white/50">
                <Sparkles size={14} className="text-[#b07b00]" /> Monetization
              </Link>
            </div>
          )}
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <Tabs
          value={tab}
          onChange={(value) => setTab(value)}
          items={[
            { key: 'posts', label: `Posts`, icon: <Grid3X3 size={13} /> },
            { key: 'reels', label: 'Reels', icon: <Play size={13} /> },
            { key: 'about', label: 'About', icon: <Users size={13} /> },
          ]}
        />
        <span className="hidden text-[0.68rem] font-semibold text-white/75 sm:block">
          {user.privacy === 'private' ? 'Private account' : 'Public account'}
        </span>
      </div>

      <div className="mt-3">
        {tab === 'about' ? (
          <GlassCard className="p-4">
            <h2 className="section-title mb-3 text-[1.05rem]">About {user.name.split(' ')[0]}</h2>
            <dl className="space-y-2.5 text-[0.82rem]">
              <div className="flex items-start gap-2">
                <dt className="w-24 flex-none font-semibold text-[var(--ink-muted)]">Bio</dt>
                <dd className="flex-1">{user.bio || 'No bio yet.'}</dd>
              </div>
              <div className="flex items-start gap-2">
                <dt className="w-24 flex-none font-semibold text-[var(--ink-muted)]">District</dt>
                <dd className="flex-1">{user.district || 'Nepal'}</dd>
              </div>
              <div className="flex items-start gap-2">
                <dt className="w-24 flex-none font-semibold text-[var(--ink-muted)]">Links</dt>
                <dd className="flex-1 break-all">{user.links || '—'}</dd>
              </div>
              <div className="flex items-start gap-2">
                <dt className="w-24 flex-none font-semibold text-[var(--ink-muted)]">Joined</dt>
                <dd className="flex-1">{user.createdAt ? formatDate(user.createdAt) : '—'}</dd>
              </div>
              <div className="flex items-start gap-2">
                <dt className="w-24 flex-none font-semibold text-[var(--ink-muted)]">Verification</dt>
                <dd className="flex-1">
                  {user.verified ? (
                    <span className="flex items-center gap-1 font-semibold text-[#0f6b46]">
                      <BadgeCheck size={14} /> Verified creator
                      {user.verifiedUntil ? ` · until ${formatDate(user.verifiedUntil)}` : ''}
                    </span>
                  ) : (
                    'Not verified'
                  )}
                </dd>
              </div>
            </dl>
            {!isSelf && (
              <div className="mt-4 flex gap-2">
                <Button variant="soft" onClick={() => follow.mutate(user.id)}>
                  {data.isFollowing ? 'Following' : 'Follow'}
                </Button>
                <Button variant="cream" onClick={openChat}>
                  <MessageCircle size={15} /> Message
                </Button>
              </div>
            )}
          </GlassCard>
        ) : shown.length ? (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {shown.map((post) => (
              <PostGridCard key={post.id} post={post} />
            ))}
          </div>
        ) : (
          <EmptyState
            icon={tab === 'reels' ? <Play size={24} /> : <Grid3X3 size={24} />}
            title={tab === 'reels' ? 'No reels yet' : 'No posts yet'}
            description={
              isSelf
                ? tab === 'reels'
                  ? 'Publish your first reel to start getting discovered.'
                  : 'Share your first post with your community.'
                : `${user.name.split(' ')[0]} has not shared anything here yet.`
            }
            action={
              isSelf ? (
                <Link to={`/create?type=${tab === 'reels' ? 'reel' : 'post'}`} className="btn btn-primary">
                  <Plus size={15} /> Create now
                </Link>
              ) : undefined
            }
          />
        )}
      </div>

      {!data.canViewPosts && (
        <GlassCard className="mt-3 flex items-center gap-2 p-3 text-[0.78rem] font-semibold">
          <ShieldCheck size={16} className="text-[#0f6b46]" /> This account is private. Follow to see their posts.
        </GlassCard>
      )}

      {!isSelf && (
        <p className="mt-4 text-center text-[0.64rem] text-white/60">
          Member since {user.createdAt ? formatDate(user.createdAt) : '—'} · {formatNumber(user.followersCount)} followers
          {posts.length ? ` · latest post ${timeAgo(posts[0].createdAt)} ago` : ''}
        </p>
      )}

      <GiftSheet open={giftOpen} onClose={() => setGiftOpen(false)} receiver={user} />

      <FollowListSheet
        open={followList !== null}
        onClose={() => setFollowList(null)}
        userId={user.id}
        handle={user.handle}
        initial={followList || 'followers'}
      />
    </div>
  );
}

function MenuItem({
  icon,
  label,
  onClick,
  danger,
}: {
  icon: React.ReactNode;
  label: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={cn(
        'flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-left text-[0.8rem] font-medium hover:bg-black/5',
        danger && 'text-[#a52c2c] hover:bg-[#a52c2c]/10',
      )}
    >
      {icon} {label}
    </button>
  );
}
