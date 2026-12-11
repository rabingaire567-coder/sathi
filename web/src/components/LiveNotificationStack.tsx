import {
  BadgeCheck,
  Bell,
  Briefcase,
  Building2,
  Gift,
  Heart,
  MessageCircle,
  Share2,
  ShoppingBag,
  Sparkles,
  UserPlus,
  UsersRound,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react';
import { Avatar, VerifiedBadge } from './ui';
import { cn, timeAgo } from '../lib/utils';

export type LivePopup = {
  key: string;
  kind: 'notification' | 'message';
  title: string;
  text: string;
  link?: string | null;
  avatar?: string | null;
  verified?: boolean;
  type?: string;
  createdAt?: string;
  notificationId?: string;
};

const iconFor: Record<string, { icon: LucideIcon; className: string }> = {
  like: { icon: Heart, className: 'bg-[#ff6b6b]/15 text-[#c43d3d]' },
  comment: { icon: MessageCircle, className: 'bg-[#3a7bd5]/15 text-[#2a5fa8]' },
  follow: { icon: UserPlus, className: 'bg-[#2f8b5e]/15 text-[#1f6b4a]' },
  friend_request: { icon: UserPlus, className: 'bg-[#e8bd58]/25 text-[#8a5a00]' },
  friend_accept: { icon: UserPlus, className: 'bg-[#2f8b5e]/15 text-[#1f6b4a]' },
  gift: { icon: Gift, className: 'bg-[#e8bd58]/25 text-[#8a5a00]' },
  gift_sent: { icon: Gift, className: 'bg-[#e8bd58]/25 text-[#8a5a00]' },
  payment: { icon: Wallet, className: 'bg-[#2f8b5e]/15 text-[#1f6b4a]' },
  verification: { icon: BadgeCheck, className: 'bg-[#3a7bd5]/15 text-[#2a5fa8]' },
  verification_request: { icon: BadgeCheck, className: 'bg-[#e8bd58]/25 text-[#8a5a00]' },
  withdrawal: { icon: Wallet, className: 'bg-[#2f8b5e]/15 text-[#1f6b4a]' },
  job_application: { icon: Briefcase, className: 'bg-[#8e6bd5]/15 text-[#5a3fa8]' },
  job_status: { icon: Briefcase, className: 'bg-[#8e6bd5]/15 text-[#5a3fa8]' },
  order: { icon: ShoppingBag, className: 'bg-[#e8bd58]/25 text-[#8a5a00]' },
  sale: { icon: ShoppingBag, className: 'bg-[#2f8b5e]/15 text-[#1f6b4a]' },
  agency: { icon: Building2, className: 'bg-[#8e6bd5]/15 text-[#5a3fa8]' },
  agency_join: { icon: Building2, className: 'bg-[#8e6bd5]/15 text-[#5a3fa8]' },
  agency_approved: { icon: Building2, className: 'bg-[#2f8b5e]/15 text-[#1f6b4a]' },
  monetization: { icon: Sparkles, className: 'bg-[#e8bd58]/25 text-[#8a5a00]' },
  group_join: { icon: UsersRound, className: 'bg-[#2f8b5e]/15 text-[#1f6b4a]' },
  share: { icon: Share2, className: 'bg-[#3a7bd5]/15 text-[#2a5fa8]' },
  message: { icon: MessageCircle, className: 'bg-[#2f8b5e]/15 text-[#1f6b4a]' },
};

const fallback = { icon: Bell, className: 'bg-[#2f8b5e]/15 text-[#1f6b4a]' };

export function LiveNotificationStack({
  items,
  onOpen,
  onDismiss,
}: {
  items: LivePopup[];
  onOpen: (item: LivePopup) => void;
  onDismiss: (key: string) => void;
}) {
  if (!items.length) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-[calc(3.45rem+env(safe-area-inset-top))] z-[120] flex justify-center px-3 lg:top-3">
      <div className="flex w-full max-w-[440px] flex-col gap-2">
        {items.map((item) => {
          const meta = (item.type && iconFor[item.type]) || fallback;
          const Icon = meta.icon;
          return (
            <div
              key={item.key}
              role="button"
              tabIndex={0}
              onClick={() => onOpen(item)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault();
                  onOpen(item);
                }
              }}
              className="group pointer-events-auto flex w-full animate-drop-in cursor-pointer items-center gap-3 rounded-2xl border border-white/70 bg-[#fffdf6]/95 p-3 pr-2.5 text-left shadow-[0_20px_45px_-22px_rgba(11,35,24,0.55)] backdrop-blur-xl transition hover:bg-white focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2f8b5e]/45"
            >
              <span className="relative flex-none">
                {item.avatar ? (
                  <Avatar src={item.avatar} name={item.title} size="md" />
                ) : (
                  <span className={cn('flex h-11 w-11 items-center justify-center rounded-full', meta.className)}>
                    <Icon size={19} strokeWidth={2.1} />
                  </span>
                )}
                {item.avatar && (
                  <span
                    className={cn(
                      'absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-[#fffdf6]',
                      meta.className,
                    )}
                  >
                    <Icon size={10} strokeWidth={2.7} />
                  </span>
                )}
              </span>

              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-1.5">
                  <span className="truncate text-[0.84rem] font-extrabold text-[var(--ink)]">{item.title}</span>
                  {item.verified && <VerifiedBadge />}
                  <span className="ml-auto flex-none text-[0.58rem] font-bold uppercase tracking-[0.08em] text-[var(--ink-muted)]">
                    {item.kind === 'message' ? 'Message' : item.createdAt ? timeAgo(item.createdAt) : 'Now'}
                  </span>
                </span>
                <span className="mt-0.5 block truncate text-[0.78rem] font-medium leading-snug text-[var(--ink-soft)]">
                  {item.text}
                </span>
              </span>

              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={(event) => {
                  event.stopPropagation();
                  onDismiss(item.key);
                }}
                className="flex h-7 w-7 flex-none items-center justify-center rounded-full text-[var(--ink-muted)] transition hover:bg-black/5 hover:text-[var(--ink)]"
              >
                <X size={14} />
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
