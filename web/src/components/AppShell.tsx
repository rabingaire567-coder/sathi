import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  BarChart3,
  Bell,
  Bookmark,
  Briefcase,
  Building2,
  ChevronRight,
  Clapperboard,
  Compass,
  Coins,
  Gift,
  Home,
  LogOut,
  MessageCircle,
  Plus,
  Radio,
  Search,
  Settings,
  ShieldBan,
  Sparkles,
  Store,
  UserRound,
  Users,
  UsersRound,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Avatar, Button, GlassCard, Logo, Modal, VerifiedBadge } from './ui';
import { cn, formatNumber, mediaUrl, timeAgo } from '../lib/utils';
import { useAuthStore } from '../store/auth';
import { useMe, useSuggestions, useGlobalSearch, useFollow } from '../lib/queries';
import { useDebouncedValue } from '../lib/hooks';
import { useToastStore } from '../store/toast';
import { connectSocket, disconnectSocket, getSocket } from '../lib/socket';
import { api } from '../lib/api';
import {
  initLocalNotifications,
  onLocalNotificationTap,
  showLocalNotification,
} from '../lib/local-notifications';
import { LiveNotificationStack, type LivePopup } from './LiveNotificationStack';

type NavItem = {
  to: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
  end?: boolean;
};

type NotificationEvent = {
  id: string;
  type: string;
  text: string;
  link?: string | null;
  createdAt?: string;
  unread?: number;
  actor?: {
    id: string;
    name: string;
    handle: string;
    avatar?: string | null;
    verified?: boolean;
  } | null;
};

type MessageEvent = {
  id: string;
  conversationId: string;
  content: string;
  createdAt?: string;
  senderId: string;
  sender?: {
    id: string;
    name: string;
    handle: string;
    avatar?: string | null;
  };
};

export function AppShell() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const token = useAuthStore((state) => state.token);
  const user = useAuthStore((state) => state.user);
  const badges = useAuthStore((state) => state.badges);
  const setUser = useAuthStore((state) => state.setUser);
  const setBadges = useAuthStore((state) => state.setBadges);
  const logout = useAuthStore((state) => state.logout);
  const me = useMe();
  const [searchOpen, setSearchOpen] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [popups, setPopups] = useState<LivePopup[]>([]);
  const popupTimers = useRef(new Map<string, number>());
  const pathRef = useRef(location.pathname);

  useEffect(() => {
    if (!me.data) return;
    setUser(me.data.user);
    setBadges(me.data.badges);
  }, [me.data, setUser, setBadges]);

  useEffect(() => {
    pathRef.current = location.pathname;
  }, [location.pathname]);

  const dismissPopup = useCallback((key: string) => {
    const timer = popupTimers.current.get(key);
    if (timer) window.clearTimeout(timer);
    popupTimers.current.delete(key);
    setPopups((prev) => prev.filter((item) => item.key !== key));
  }, []);

  const pushPopup = useCallback((popup: LivePopup) => {
    setPopups((prev) => [popup, ...prev.filter((item) => item.key !== popup.key)].slice(0, 3));
    const previous = popupTimers.current.get(popup.key);
    if (previous) window.clearTimeout(previous);
    const timer = window.setTimeout(() => {
      popupTimers.current.delete(popup.key);
      setPopups((prev) => prev.filter((item) => item.key !== popup.key));
    }, 6500);
    popupTimers.current.set(popup.key, timer);
  }, []);

  useEffect(() => {
    const timers = popupTimers.current;
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      timers.clear();
    };
  }, []);

  const openPopup = async (item: LivePopup) => {
    dismissPopup(item.key);
    if (item.kind === 'notification' && item.notificationId) {
      try {
        await api.post(`/notifications/${item.notificationId}/read`);
        queryClient.invalidateQueries({ queryKey: ['notifications'] });
        queryClient.invalidateQueries({ queryKey: ['me'] });
      } catch {
        // Opening the target is still useful if marking read fails.
      }
    }
    if (item.kind === 'message') {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      queryClient.invalidateQueries({ queryKey: ['messages'] });
    }
    if (item.link) navigate(item.link);
    else navigate('/notifications');
  };

  useEffect(() => {
    if (!token) return;
    const socket = connectSocket();
    if (!socket) return;

    const refreshMessages = () => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
      queryClient.invalidateQueries({ queryKey: ['messages'] });
      queryClient.invalidateQueries({ queryKey: ['me'] });
    };

    const onMessageNew = (payload: MessageEvent) => {
      refreshMessages();
      if (payload.senderId === useAuthStore.getState().user?.id) return;
      if (pathRef.current === `/messages/${payload.conversationId}`) return;
      void showLocalNotification({
        title: payload.sender?.name || 'New message',
        body: payload.content || 'Sent you a message',
        link: `/messages/${payload.conversationId}`,
      });
      if (document.visibilityState !== 'visible') return;
      pushPopup({
        key: `message-${payload.id}`,
        kind: 'message',
        title: payload.sender?.name || 'New message',
        text: payload.content,
        link: `/messages/${payload.conversationId}`,
        avatar: payload.sender?.avatar,
        type: 'message',
        createdAt: payload.createdAt,
      });
    };

    const onUpdated = () => {
      queryClient.invalidateQueries({ queryKey: ['conversations'] });
    };

    const onNotificationNew = (payload: NotificationEvent) => {
      queryClient.invalidateQueries({ queryKey: ['me'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['admin-verifications'] });
      const actor = payload.actor || null;
      void showLocalNotification({
        title: actor?.name || 'Sathi',
        body: payload.text,
        link: payload.link || '/notifications',
      });
      if (document.visibilityState !== 'visible') return;
      pushPopup({
        key: `notification-${payload.id}`,
        kind: 'notification',
        title: actor?.name || 'Sathi',
        text: payload.text,
        link: payload.link || '/notifications',
        avatar: actor?.avatar,
        verified: actor?.verified,
        type: payload.type,
        createdAt: payload.createdAt,
        notificationId: payload.id,
      });
    };

    const onNotificationChanged = () => {
      queryClient.invalidateQueries({ queryKey: ['me'] });
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['admin-verifications'] });
    };

    socket.on('message:new', onMessageNew);
    socket.on('message:deleted', refreshMessages);
    socket.on('conversation:updated', onUpdated);
    socket.on('notification:new', onNotificationNew);
    socket.on('notification:read', onNotificationChanged);
    return () => {
      socket.off('message:new', onMessageNew);
      socket.off('message:deleted', refreshMessages);
      socket.off('conversation:updated', onUpdated);
      socket.off('notification:new', onNotificationNew);
      socket.off('notification:read', onNotificationChanged);
    };
  }, [token, queryClient, pushPopup]);

  useEffect(() => () => disconnectSocket(), []);

  useEffect(() => {
    if (!token) return;
    void initLocalNotifications();
    let disposed = false;
    let remove: (() => void) | undefined;
    void onLocalNotificationTap((link) => navigate(link)).then((off) => {
      if (disposed) off();
      else remove = off;
    });
    return () => {
      disposed = true;
      remove?.();
    };
  }, [token, navigate]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const mainNav: NavItem[] = [
    { to: '/', label: 'Home', icon: Home, end: true },
    { to: '/explore', label: 'Explore', icon: Compass },
    { to: '/reels', label: 'Reels', icon: Clapperboard },
    { to: '/live', label: 'Live', icon: Radio },
    { to: '/messages', label: 'Messages', icon: MessageCircle, badge: badges.messages },
    { to: '/notifications', label: 'Notifications', icon: Bell, badge: badges.notifications },
  ];

  const workNav: NavItem[] = [
    { to: '/friends', label: 'Friends', icon: Users, badge: badges.friendRequests },
    { to: '/groups', label: 'Groups', icon: UsersRound },
    { to: '/jobs', label: 'Jobs', icon: Briefcase },
    { to: '/freelancers', label: 'Freelancers', icon: Sparkles },
    { to: '/marketplace', label: 'Marketplace', icon: Store },
  ];

  const creatorNav: NavItem[] = [
    { to: '/analytics', label: 'Analytics', icon: BarChart3 },
    { to: '/earnings', label: 'Earnings', icon: Wallet },
    { to: '/money-loader', label: 'Money loader', icon: Coins },
    { to: '/monetization', label: 'Monetization', icon: Sparkles },
    { to: '/gifts', label: 'Gifts', icon: Gift },
    { to: '/agency', label: 'Agency', icon: Building2 },
  ];

  const handleLogout = () => {
    logout();
    disconnectSocket();
    queryClient.clear();
    navigate('/login', { replace: true });
  };

  const isChat = location.pathname.startsWith('/messages/');
  const isReels = location.pathname === '/reels';

  return (
    <div className="min-h-dvh">
      <LiveNotificationStack items={popups} onOpen={openPopup} onDismiss={dismissPopup} />

      {/* Desktop sidebar */}
      <aside className="side-rail fixed inset-y-0 left-0 z-40 hidden w-[264px] flex-col px-4 py-5 lg:flex">
        <Link to="/" className="mb-6 flex items-center justify-between px-2">
          <Logo className="text-[2.1rem]" />
          <span className="rounded-full border border-white/40 bg-white/25 px-2.5 py-1 text-[0.62rem] font-extrabold uppercase tracking-widest text-[var(--ink-soft)]">
            Nepal
          </span>
        </Link>

        <nav className="thin-scroll flex-1 space-y-5 overflow-y-auto pb-4">
          <SidebarGroup items={mainNav} />
          <div>
            <p className="mb-1.5 px-3 text-[0.62rem] font-extrabold uppercase tracking-[0.16em] text-[var(--ink-muted)]">
              Community & work
            </p>
            <SidebarGroup items={workNav} />
          </div>
          <div>
            <p className="mb-1.5 px-3 text-[0.62rem] font-extrabold uppercase tracking-[0.16em] text-[var(--ink-muted)]">
              Creator studio
            </p>
            <SidebarGroup items={creatorNav} />
          </div>
          <div>
            <p className="mb-1.5 px-3 text-[0.62rem] font-extrabold uppercase tracking-[0.16em] text-[var(--ink-muted)]">
              Account
            </p>
            <SidebarGroup
              items={[
                { to: '/settings', label: 'Settings', icon: Settings },
                ...(user?.role === 'admin' || user?.role === 'moderator'
                  ? [
                      {
                        to: '/admin',
                        label: user.role === 'admin' ? 'Admin console' : 'Moderator console',
                        icon: Bookmark,
                      },
                    ]
                  : []),
              ]}
            />
          </div>
        </nav>

        <div className="mt-2 space-y-2">
          <button
            onClick={() => setSearchOpen(true)}
            className="flex w-full items-center gap-2 rounded-2xl border border-white/25 bg-white/15 px-3 py-2.5 text-sm font-semibold text-[var(--ink-soft)] transition hover:bg-white/25"
          >
            <Search size={17} />
            Search Sathi
            <span className="ml-auto rounded-md border border-white/30 px-1.5 py-0.5 text-[0.6rem] font-bold">
              ⌘K
            </span>
          </button>

          {user && (
            <div className="rounded-2xl border border-white/30 bg-white/18 p-3">
              <div className="flex items-center gap-2.5">
                <Avatar src={user.avatar} name={user.name} size="sm" verified={user.verified} />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1 truncate text-[0.82rem] font-bold">
                    {user.name}
                    {user.verified && <VerifiedBadge />}
                  </p>
                  <p className="truncate text-[0.68rem] text-[var(--ink-muted)]">@{user.handle}</p>
                </div>
                <button
                  onClick={handleLogout}
                  aria-label="Log out"
                  title="Log out"
                  className="rounded-full p-1.5 text-[var(--ink-muted)] transition hover:bg-black/10 hover:text-[#a52c2c]"
                >
                  <LogOut size={15} />
                </button>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <Link
                  to="/gifts"
                  className="flex items-center justify-center gap-1 rounded-xl bg-[#0b2318]/8 px-2 py-1.5 text-[0.68rem] font-bold"
                >
                  <Gift size={12} /> {formatNumber(user.coins || 0)} coins
                </Link>
                <Link
                  to="/earnings"
                  className="flex items-center justify-center gap-1 rounded-xl bg-[#0b2318]/8 px-2 py-1.5 text-[0.68rem] font-bold"
                >
                  <Wallet size={12} /> NPR {formatNumber(user.balance || 0)}
                </Link>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile top bar */}
      <header className="topbar lg:hidden">
        <div className="mx-auto flex max-w-[720px] items-center gap-2 px-3.5 py-2.5">
          <Link to="/" className="flex items-center gap-1.5">
            <Logo className="text-[1.7rem]" />
          </Link>
          <div className="ml-auto flex items-center gap-1">
            <button
              onClick={() => setSearchOpen(true)}
              aria-label="Search"
              className="icon-btn h-9 w-9 text-[var(--ink)] hover:bg-white/25"
            >
              <Search size={20} />
            </button>
            <Link
              to="/notifications"
              aria-label="Notifications"
              className="icon-btn relative h-9 w-9 text-[var(--ink)] hover:bg-white/25"
            >
              <Bell size={20} />
              {badges.notifications > 0 && (
                <span className="absolute right-0 top-0 flex h-4 min-w-4 items-center justify-center rounded-full bg-[var(--coral)] px-1 text-[0.55rem] font-extrabold text-white">
                  {badges.notifications > 9 ? '9+' : badges.notifications}
                </span>
              )}
            </Link>
            <Link to={user ? `/u/${user.handle}` : '/settings'} aria-label="Profile" className="ml-0.5">
              <Avatar src={user?.avatar} name={user?.name} size="sm" verified={user?.verified} />
            </Link>
          </div>
        </div>
      </header>

      <div className="lg:pl-[264px]">
        <main
          className={cn(
            'mx-auto w-full max-w-[1240px] px-3 pb-28 pt-3 sm:px-5 lg:px-6 lg:pb-10 lg:pt-6',
            isReels && 'max-w-[1100px]',
          )}
        >
          <div className={cn('flex gap-6', isChat && 'h-[calc(100dvh-7rem)] lg:h-[calc(100dvh-3rem)]')}>
            <div className={cn('min-w-0 flex-1', !isChat && 'mx-auto max-w-[700px] xl:mx-0')}>
              {user?.restricted && (
                <div className="mb-3 flex items-start gap-2 rounded-2xl border border-[#d94c4c]/25 bg-[#d94c4c]/12 px-3.5 py-2.5 text-[0.72rem] font-semibold text-[#8f2020]">
                  <ShieldBan size={16} className="mt-0.5 flex-none" />
                  <span>
                    Your account is restricted
                    {user.restrictedReason ? `: ${user.restrictedReason}` : '.'} You can still browse
                    Sathi, but posting, messaging and uploading are paused. Contact support to appeal.
                  </span>
                </div>
              )}
              <Outlet context={{ openCreate: () => setCreateOpen(true), openSearch: () => setSearchOpen(true) }} />
            </div>
            {!isChat && !isReels && <RightRail onSearch={() => setSearchOpen(true)} />}
          </div>
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav className="bottom-nav lg:hidden">
        <div className="flex items-end">
          <BottomLink to="/" label="Home" icon={Home} end />
          <BottomLink to="/reels" label="Reels" icon={Clapperboard} />
          <button
            onClick={() => setCreateOpen(true)}
            aria-label="Create"
            className="nav-create mx-1"
          >
            <Plus size={24} strokeWidth={2.6} />
          </button>
          <BottomLink to="/messages" label="Chats" icon={MessageCircle} badge={badges.messages} />
          <BottomLink to="/live" label="Live" icon={Radio} />
        </div>
      </nav>

      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
      <CreateMenu
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onPick={(type) => {
          setCreateOpen(false);
          navigate(`/create?type=${type}`);
        }}
      />
    </div>
  );
}

function SidebarGroup({ items }: { items: NavItem[] }) {
  return (
    <div className="space-y-0.5">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) => cn('side-link', isActive && 'side-link-active')}
          >
            <Icon size={19} strokeWidth={2.1} />
            <span className="flex-1 text-[0.86rem]">{item.label}</span>
            {item.badge ? (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-[var(--coral)] px-1.5 text-[0.6rem] font-extrabold text-white">
                {item.badge > 9 ? '9+' : item.badge}
              </span>
            ) : null}
          </NavLink>
        );
      })}
    </div>
  );
}

function BottomLink({
  to,
  label,
  icon: Icon,
  badge,
  end,
}: {
  to: string;
  label: string;
  icon: LucideIcon;
  badge?: number;
  end?: boolean;
}) {
  return (
    <NavLink
      to={to}
      end={end}
      className={({ isActive }) => cn('nav-item', isActive && 'nav-item-active')}
    >
      <span className="relative">
        <Icon size={21} strokeWidth={2.1} />
        {badge ? <span className="nav-badge">{badge > 9 ? '9+' : badge}</span> : null}
      </span>
      <span className="text-[0.6rem] font-bold">{label}</span>
    </NavLink>
  );
}

function RightRail({ onSearch }: { onSearch: () => void }) {
  const user = useAuthStore((state) => state.user);
  const suggestions = useSuggestions();
  const follow = useFollow();

  return (
    <aside className="hidden w-[320px] flex-none space-y-4 xl:block">
      {user && (
        <GlassCard strong className="p-4">
          <div className="flex items-center gap-3">
            <Avatar src={user.avatar} name={user.name} size="md" verified={user.verified} ring />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1 truncate font-display text-[0.98rem] font-bold">
                {user.name}
                {user.verified && <VerifiedBadge />}
              </p>
              <p className="truncate text-xs text-[var(--ink-muted)]">@{user.handle}</p>
            </div>
            <Link to={`/u/${user.handle}`} className="icon-btn h-8 w-8 bg-white/40">
              <ChevronRight size={16} />
            </Link>
          </div>
          <div className="mt-3 grid grid-cols-3 divide-x divide-[#0b2318]/10 rounded-2xl bg-[#0b2318]/6 py-2 text-center">
            <div>
              <p className="font-display text-sm font-bold">{formatNumber(user.postsCount)}</p>
              <p className="text-[0.6rem] font-semibold text-[var(--ink-muted)]">Posts</p>
            </div>
            <div>
              <p className="font-display text-sm font-bold">{formatNumber(user.followersCount)}</p>
              <p className="text-[0.6rem] font-semibold text-[var(--ink-muted)]">Followers</p>
            </div>
            <div>
              <p className="font-display text-sm font-bold">{formatNumber(user.followingCount)}</p>
              <p className="text-[0.6rem] font-semibold text-[var(--ink-muted)]">Following</p>
            </div>
          </div>
          <div className="mt-2.5 flex gap-2">
            <Link to="/earnings" className="btn btn-soft flex-1 px-2 py-2 text-[0.72rem]">
              <Wallet size={13} /> NPR {formatNumber(user.balance || 0)}
            </Link>
            <Link to="/gifts" className="btn btn-cream flex-1 px-2 py-2 text-[0.72rem]">
              <Gift size={13} /> {formatNumber(user.coins || 0)} coins
            </Link>
          </div>
        </GlassCard>
      )}

      <GlassCard className="p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="section-title text-[0.98rem]">Suggested for you</h3>
          <Link to="/explore" className="text-[0.68rem] font-bold text-[#0f6b46]">
            See all
          </Link>
        </div>
        <div className="space-y-2.5">
          {suggestions.isLoading &&
            Array.from({ length: 3 }).map((_, index) => (
              <div key={index} className="flex items-center gap-2.5">
                <div className="skeleton h-9 w-9 rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <div className="skeleton h-2.5 w-24" />
                  <div className="skeleton h-2 w-16" />
                </div>
              </div>
            ))}
          {suggestions.data?.users.slice(0, 4).map((person) => (
            <div key={person.id} className="flex items-center gap-2.5">
              <Link to={`/u/${person.handle}`}>
                <Avatar src={person.avatar} name={person.name} size="sm" verified={person.verified} />
              </Link>
              <div className="min-w-0 flex-1">
                <Link
                  to={`/u/${person.handle}`}
                  className="block truncate text-[0.8rem] font-bold hover:underline"
                >
                  {person.name}
                </Link>
                <p className="truncate text-[0.66rem] text-[var(--ink-muted)]">
                  @{person.handle} · {formatNumber(person.followersCount || 0)} followers
                </p>
              </div>
              <Button
                variant="soft"
                size="sm"
                className="px-2.5 py-1.5 text-[0.68rem]"
                loading={follow.isPending && follow.variables === person.id}
                onClick={() => follow.mutate(person.id)}
              >
                Follow
              </Button>
            </div>
          ))}
          {!suggestions.isLoading && !suggestions.data?.users.length && (
            <p className="text-xs text-[var(--ink-muted)]">You are following everyone on Sathi.</p>
          )}
        </div>
      </GlassCard>

      <GlassCard className="p-4">
        <h3 className="section-title mb-2 text-[0.98rem]">Quick access</h3>
        <div className="grid grid-cols-2 gap-2">
          {[
            { to: '/jobs', label: 'Find work', icon: Briefcase },
            { to: '/marketplace', label: 'Sell items', icon: Store },
            { to: '/agency', label: 'My agency', icon: Building2 },
            { to: '/monetization', label: 'Earn more', icon: Sparkles },
          ].map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className="flex items-center gap-2 rounded-xl bg-white/25 px-2.5 py-2 text-[0.74rem] font-semibold transition hover:bg-white/40"
            >
              <item.icon size={14} /> {item.label}
            </Link>
          ))}
        </div>
      </GlassCard>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2 text-[0.62rem] text-white/70">
        <Link to="/help" className="hover:text-white">
          Help
        </Link>
        <Link to="/help#privacy" className="hover:text-white">
          Privacy
        </Link>
        <Link to="/help#terms" className="hover:text-white">
          Terms
        </Link>
        <span>© {new Date().getFullYear()} Sathi</span>
      </div>
    </aside>
  );
}

function SearchOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [query, setQuery] = useState('');
  const debounced = useDebouncedValue(query, 250);
  const navigate = useNavigate();
  const results = useGlobalSearch(debounced);

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const go = (path: string) => {
    onClose();
    navigate(path);
  };

  const hasResults = Boolean(
    results.data &&
      (results.data.users.length ||
        results.data.posts.length ||
        results.data.groups.length ||
        results.data.jobs.length),
  );

  return (
    <Modal open={open} onClose={onClose} title="Search Sathi" description="People, posts, groups and jobs." size="lg">
      <div className="relative">
        <Search
          size={18}
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]"
        />
        <input
          autoFocus
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search people, #hashtags, jobs..."
          className="field pl-10!"
        />
        {query && (
          <button
            onClick={() => setQuery('')}
            aria-label="Clear"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--ink-muted)] hover:bg-black/5"
          >
            <X size={15} />
          </button>
        )}
      </div>

      <div className="mt-4">
        {!debounced && (
          <div>
            <p className="mb-2 text-[0.68rem] font-extrabold uppercase tracking-widest text-[var(--ink-muted)]">
              Jump to
            </p>
            <div className="grid grid-cols-2 gap-2">
              {[
                { to: '/explore', label: 'Explore', icon: Compass },
                { to: '/live', label: 'Live', icon: Radio },
                { to: '/jobs', label: 'Jobs', icon: Briefcase },
                { to: '/freelancers', label: 'Freelancers', icon: Sparkles },
                { to: '/marketplace', label: 'Marketplace', icon: Store },
                { to: '/groups', label: 'Groups', icon: UsersRound },
                { to: '/agency', label: 'Agencies', icon: Building2 },
              ].map((item) => (
                <button
                  key={item.to}
                  onClick={() => go(item.to)}
                  className="flex items-center gap-2 rounded-xl bg-white/30 px-3 py-2.5 text-left text-sm font-semibold hover:bg-white/45"
                >
                  <item.icon size={16} /> {item.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {debounced && results.isLoading && (
          <p className="py-6 text-center text-sm text-[var(--ink-muted)]">Searching Sathi…</p>
        )}

        {debounced && !results.isLoading && !hasResults && (
          <p className="py-6 text-center text-sm text-[var(--ink-muted)]">
            No results for “{debounced}”. Try a different name or hashtag.
          </p>
        )}

        {results.data?.users.length ? (
          <div className="mb-4">
            <p className="mb-1.5 text-[0.68rem] font-extrabold uppercase tracking-widest text-[var(--ink-muted)]">
              People
            </p>
            {results.data.users.map((person) => (
              <button
                key={person.id}
                onClick={() => go(`/u/${person.handle}`)}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white/30"
              >
                <Avatar src={person.avatar} name={person.name} size="sm" verified={person.verified} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{person.name}</span>
                  <span className="block truncate text-xs text-[var(--ink-muted)]">
                    @{person.handle} · {formatNumber(person.followersCount || 0)} followers
                  </span>
                </span>
              </button>
            ))}
          </div>
        ) : null}

        {results.data?.posts.length ? (
          <div className="mb-4">
            <p className="mb-1.5 text-[0.68rem] font-extrabold uppercase tracking-widest text-[var(--ink-muted)]">
              Posts
            </p>
            {results.data.posts.slice(0, 4).map((post) => (
              <button
                key={post.id}
                onClick={() => go(`/post/${post.id}`)}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white/30"
              >
                {post.image ? (
                  <img src={mediaUrl(post.image)} alt="" className="h-10 w-10 rounded-lg object-cover" />
                ) : (
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/40 text-xs">
                    {post.type === 'reel' ? 'Reel' : 'Post'}
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium">{post.content || 'Media post'}</span>
                  <span className="block text-xs text-[var(--ink-muted)]">
                    @{post.author.handle} · {timeAgo(post.createdAt)}
                  </span>
                </span>
              </button>
            ))}
          </div>
        ) : null}

        {results.data?.groups.length ? (
          <div className="mb-4">
            <p className="mb-1.5 text-[0.68rem] font-extrabold uppercase tracking-widest text-[var(--ink-muted)]">
              Groups
            </p>
            {results.data.groups.map((group) => (
              <button
                key={group.id}
                onClick={() => go(`/groups/${group.id}`)}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white/30"
              >
                {group.cover ? (
                  <img src={mediaUrl(group.cover)} alt="" className="h-10 w-10 rounded-lg object-cover" />
                ) : (
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/40">
                    <UsersRound size={16} />
                  </span>
                )}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{group.name}</span>
                  <span className="block truncate text-xs text-[var(--ink-muted)]">
                    {formatNumber(group.membersCount)} members
                  </span>
                </span>
              </button>
            ))}
          </div>
        ) : null}

        {results.data?.jobs.length ? (
          <div>
            <p className="mb-1.5 text-[0.68rem] font-extrabold uppercase tracking-widest text-[var(--ink-muted)]">
              Jobs
            </p>
            {results.data.jobs.map((job) => (
              <button
                key={job.id}
                onClick={() => go(`/jobs/${job.id}`)}
                className="flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-white/30"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-white/40">
                  <Briefcase size={16} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{job.title}</span>
                  <span className="block truncate text-xs text-[var(--ink-muted)]">
                    {job.company} · {job.location}
                  </span>
                </span>
              </button>
            ))}
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

const createOptions: {
  type: string;
  title: string;
  description: string;
  icon: LucideIcon;
  accent: string;
}[] = [
  {
    type: 'post',
    title: 'Post',
    description: 'Share a photo, update or thought with your community.',
    icon: UserRound,
    accent: 'from-[#3b9c6b] to-[#1f6b4a]',
  },
  {
    type: 'reel',
    title: 'Reel',
    description: 'Short vertical video up to 1 minute. Get discovered.',
    icon: Clapperboard,
    accent: 'from-[#ffb08a] to-[#ff6b6b]',
  },
  {
    type: 'video',
    title: 'Video',
    description: 'Long-form video up to 10 minutes with a title and full description.',
    icon: Radio,
    accent: 'from-[#8ec9ff] to-[#3a7bd5]',
  },
  {
    type: 'story',
    title: 'Story',
    description: 'A photo or video that disappears in 24 hours.',
    icon: Sparkles,
    accent: 'from-[#f7d488] to-[#e0a51c]',
  },
  {
    type: 'live',
    title: 'Live',
    description: 'Go live with your audience in real time.',
    icon: Radio,
    accent: 'from-[#e6a6ff] to-[#a14fd0]',
  },
];

function CreateMenu({
  open,
  onClose,
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (type: string) => void;
}) {
  return (
    <Modal open={open} onClose={onClose} title="Create on Sathi" description="What would you like to share today?">
      <div className="space-y-2">
        {createOptions.map((option) => (
          <button
            key={option.type}
            onClick={() => onPick(option.type)}
            className="flex w-full items-center gap-3.5 rounded-2xl border border-white/40 bg-white/30 p-3 text-left transition hover:bg-white/45"
          >
            <span
              className={cn(
                'flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-sm',
                option.accent,
              )}
            >
              <option.icon size={20} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-display text-[0.95rem] font-bold">{option.title}</span>
              <span className="mt-0.5 block text-[0.72rem] leading-snug text-[var(--ink-muted)]">
                {option.description}
              </span>
            </span>
            <ChevronRight size={17} className="flex-none text-[var(--ink-muted)]" />
          </button>
        ))}
      </div>
    </Modal>
  );
}

export function useToastReady() {
  return useToastStore((state) => state.push);
}
