import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  BadgeCheck,
  Bell,
  BellOff,
  Briefcase,
  Building2,
  CheckCheck,
  Gift,
  Heart,
  MessageCircle,
  Share2,
  ShoppingBag,
  Sparkles,
  Trash2,
  UserPlus,
  UsersRound,
  Wallet,
} from 'lucide-react';
import { Avatar, EmptyState, GlassCard, PageHeader, Tabs, VerifiedBadge } from '../components/ui';
import { api } from '../lib/api';
import { useMarkNotificationsRead, useNotifications } from '../lib/queries';
import { cn, timeAgo } from '../lib/utils';
import { useAuthStore } from '../store/auth';
import { toast } from '../store/toast';
import type { NotificationItem } from '../lib/types';

type NotificationTab = 'all' | 'unread';

const iconFor: Record<string, { icon: typeof Heart; className: string }> = {
  like: { icon: Heart, className: 'bg-[#ff6b6b]/15 text-[#c43d3d]' },
  comment: { icon: MessageCircle, className: 'bg-[#3a7bd5]/15 text-[#2a5fa8]' },
  follow: { icon: UserPlus, className: 'bg-[#2f8b5e]/15 text-[#1f6b4a]' },
  friend_request: { icon: UserPlus, className: 'bg-[#e8bd58]/25 text-[#8a5a00]' },
  friend_accept: { icon: UserPlus, className: 'bg-[#2f8b5e]/15 text-[#1f6b4a]' },
  gift: { icon: Gift, className: 'bg-[#e8bd58]/25 text-[#8a5a00]' },
  payment: { icon: Wallet, className: 'bg-[#2f8b5e]/15 text-[#1f6b4a]' },
  verification: { icon: BadgeCheck, className: 'bg-[#3a7bd5]/15 text-[#2a5fa8]' },
  verification_request: { icon: BadgeCheck, className: 'bg-[#e8bd58]/25 text-[#8a5a00]' },
  withdrawal: { icon: Wallet, className: 'bg-[#2f8b5e]/15 text-[#1f6b4a]' },
  job_application: { icon: Briefcase, className: 'bg-[#8e6bd5]/15 text-[#5a3fa8]' },
  order: { icon: ShoppingBag, className: 'bg-[#e8bd58]/25 text-[#8a5a00]' },
  sale: { icon: ShoppingBag, className: 'bg-[#2f8b5e]/15 text-[#1f6b4a]' },
  agency: { icon: Building2, className: 'bg-[#8e6bd5]/15 text-[#5a3fa8]' },
  agency_join: { icon: Building2, className: 'bg-[#8e6bd5]/15 text-[#5a3fa8]' },
  agency_approved: { icon: Building2, className: 'bg-[#2f8b5e]/15 text-[#1f6b4a]' },
  monetization: { icon: Sparkles, className: 'bg-[#e8bd58]/25 text-[#8a5a00]' },
  group_join: { icon: UsersRound, className: 'bg-[#2f8b5e]/15 text-[#1f6b4a]' },
  share: { icon: Share2, className: 'bg-[#3a7bd5]/15 text-[#2a5fa8]' },
};

export default function Notifications() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const badges = useAuthStore((state) => state.badges);
  const notifications = useNotifications();
  const markAll = useMarkNotificationsRead();
  const [tab, setTab] = useState<NotificationTab>('all');

  const items = notifications.data?.notifications || [];
  const unread = notifications.data?.unread ?? badges.notifications;
  const filtered = useMemo(
    () => (tab === 'unread' ? items.filter((item) => !item.read) : items),
    [items, tab],
  );
  const groups = useMemo(() => groupNotifications(filtered), [filtered]);

  const remove = useMutation({
    mutationFn: (id: string) => api.del<{ ok: boolean }>(`/notifications/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      queryClient.invalidateQueries({ queryKey: ['me'] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const open = async (item: NotificationItem) => {
    try {
      if (!item.read) {
        await api.post(`/notifications/${item.id}/read`);
        queryClient.invalidateQueries({ queryKey: ['notifications'] });
        queryClient.invalidateQueries({ queryKey: ['me'] });
      }
    } catch {
      // navigation still useful
    }
    if (item.link) navigate(item.link);
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Notifications"
        subtitle={unread ? `${unread} unread update${unread === 1 ? '' : 's'}` : 'You are all caught up.'}
        action={
          <button
            onClick={() => markAll.mutate()}
            disabled={!unread || markAll.isPending}
            className="btn btn-cream px-3 py-2 text-[0.72rem] disabled:opacity-50"
          >
            <CheckCheck size={14} /> Mark all read
          </button>
        }
      />

      <Tabs
        value={tab}
        onChange={(value) => setTab(value)}
        items={[
          { key: 'all', label: 'All', badge: items.length },
          { key: 'unread', label: 'Unread', badge: unread },
        ]}
      />

      <div className="mt-3 space-y-3">
        {notifications.isLoading && (
          <GlassCard className="p-3">
            {Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="flex items-center gap-2.5 px-1 py-3">
                <div className="skeleton h-9 w-9 rounded-full" />
                <div className="flex-1 space-y-2">
                  <div className="skeleton h-2.5 w-48" />
                  <div className="skeleton h-2 w-20" />
                </div>
              </div>
            ))}
          </GlassCard>
        )}

        {!notifications.isLoading && !filtered.length && (
          <EmptyState
            icon={tab === 'unread' ? <BellOff size={24} /> : <Bell size={24} />}
            title={tab === 'unread' ? 'No unread notifications' : 'No notifications yet'}
            description={
              tab === 'unread'
                ? 'Everything is read. New likes, comments and payments will appear here.'
                : 'When people like, comment, follow or support you, you will see it here.'
            }
            action={
              <Link to="/explore" className="btn btn-soft">
                Explore Sathi
              </Link>
            }
          />
        )}

        {groups.map((group) => (
          <div key={group.label}>
            <p className="mb-1.5 px-1 text-[0.62rem] font-extrabold uppercase tracking-[0.14em] text-white/70">
              {group.label}
            </p>
            <GlassCard className="p-1.5">
              {group.items.map((item) => {
                const meta = iconFor[item.type] || { icon: Bell, className: 'bg-[#0b2318]/8 text-[var(--ink-soft)]' };
                const Icon = meta.icon;
                return (
                  <div
                    key={item.id}
                    className={cn(
                      'group flex items-start gap-2.5 rounded-2xl px-2 py-2.5 transition hover:bg-white/30',
                      !item.read && 'bg-white/20',
                    )}
                  >
                    <button onClick={() => open(item)} className="relative flex-none" aria-label="Open notification">
                      {item.actor ? (
                        <Avatar src={item.actor.avatar} name={item.actor.name} size="md" verified={item.actor.verified} />
                      ) : (
                        <span className={cn('flex h-11 w-11 items-center justify-center rounded-full', meta.className)}>
                          <Icon size={19} />
                        </span>
                      )}
                      <span
                        className={cn(
                          'absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#e7f7ec]',
                          meta.className,
                        )}
                      >
                        <Icon size={10} />
                      </span>
                    </button>
                    <button onClick={() => open(item)} className="min-w-0 flex-1 text-left">
                      <p className="text-[0.82rem] leading-snug">
                        {item.actor && (
                          <span className="font-bold">{item.actor.name} </span>
                        )}
                        <span className={cn(!item.read && 'font-semibold')}>{item.text}</span>
                        {item.actor?.verified && <VerifiedBadge className="ml-1 align-middle" />}
                      </p>
                      <p className="mt-0.5 flex items-center gap-1 text-[0.64rem] text-[var(--ink-muted)]">
                        {timeAgo(item.createdAt)}
                        {!item.read && <span className="h-1.5 w-1.5 rounded-full bg-[var(--coral)]" />}
                      </p>
                    </button>
                    <button
                      onClick={() => remove.mutate(item.id)}
                      aria-label="Delete notification"
                      className="flex-none rounded-full p-1.5 text-[var(--ink-muted)] opacity-0 transition hover:bg-[#a52c2c]/10 hover:text-[#a52c2c] group-hover:opacity-100"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </GlassCard>
          </div>
        ))}
      </div>

      <p className="mt-4 text-center text-[0.64rem] text-white/60">
        Manage what you receive in{' '}
        <Link to="/settings/notifications" className="font-bold text-white/85 underline">
          notification preferences
        </Link>
        .
      </p>
    </div>
  );
}

function groupNotifications(items: NotificationItem[]) {
  const groups: { label: string; items: NotificationItem[] }[] = [];
  items.forEach((item) => {
    const date = new Date(item.createdAt);
    const today = new Date();
    const yesterday = new Date();
    yesterday.setDate(today.getDate() - 1);
    const label =
      date.toDateString() === today.toDateString()
        ? 'Today'
        : date.toDateString() === yesterday.toDateString()
          ? 'Yesterday'
          : date.toLocaleDateString('en-GB', { day: 'numeric', month: 'long' });
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.items.push(item);
    else groups.push({ label, items: [item] });
  });
  return groups;
}
