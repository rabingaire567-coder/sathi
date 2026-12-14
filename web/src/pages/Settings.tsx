import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  BadgeCheck,
  BarChart3,
  Bell,
  Bookmark,
  Briefcase,
  Building2,
  ChevronRight,
  CircleHelp,
  Gift,
  Globe2,
  LogOut,
  Pencil,
  Settings as SettingsIcon,
  ShieldCheck,
  Sparkles,
  UserRound,
  UsersRound,
  Wallet,
} from 'lucide-react';
import {
  Avatar,
  Button,
  GlassCard,
  InfoBanner,
  Modal,
  PageHeader,
  VerifiedBadge,
} from '../components/ui';
import { disconnectSocket } from '../lib/socket';
import { useMe } from '../lib/queries';
import { formatNumber } from '../lib/utils';
import { useAuthStore } from '../store/auth';
import { toast } from '../store/toast';

type Row = {
  to: string;
  label: string;
  description: string;
  icon: typeof UserRound;
  tone: string;
  badge?: string;
};

export default function Settings() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const me = useMe();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const [logoutOpen, setLogoutOpen] = useState(false);

  const profile = me.data?.user || user;

  const groups: { title: string; rows: Row[] }[] = [
    {
      title: 'Account',
      rows: [
        {
          to: '/settings/profile',
          label: 'Edit profile',
          description: 'Name, handle, bio, photo and links',
          icon: Pencil,
          tone: 'bg-[#2f8b5e]/12 text-[#1f6b4a]',
        },
        {
          to: '/settings/verification',
          label: 'Verification',
          description: profile?.verified ? 'Your blue check is active' : 'Get verified and unlock creator tools',
          icon: BadgeCheck,
          tone: 'bg-[#3a7bd5]/12 text-[#2a5fa8]',
          badge: profile?.verified ? 'Active' : undefined,
        },
        {
          to: '/settings/notifications',
          label: 'Notification preferences',
          description: 'Choose what you want to be notified about',
          icon: Bell,
          tone: 'bg-[#e8bd58]/22 text-[#8a5a00]',
        },
        {
          to: '/settings/privacy',
          label: 'Privacy & safety',
          description: 'Account privacy, messages, comments and blocking',
          icon: ShieldCheck,
          tone: 'bg-[#8e6bd5]/12 text-[#5a3fa8]',
        },
      ],
    },
    {
      title: 'Jobs & freelancing',
      rows: [
        {
          to: '/jobs',
          label: 'Jobs',
          description: 'Browse open roles, post a vacancy and track applications',
          icon: Briefcase,
          tone: 'bg-[#2f8b5e]/12 text-[#1f6b4a]',
        },
        {
          to: '/freelancers',
          label: 'Hire a freelancer',
          description: 'Find editors, designers, developers and writers across Nepal',
          icon: UsersRound,
          tone: 'bg-[#3a7bd5]/12 text-[#2a5fa8]',
        },
      ],
    },
    {
      title: 'Creator tools',
      rows: [
        {
          to: '/analytics',
          label: 'Analytics',
          description: 'Views, engagement, audience and top posts',
          icon: BarChart3,
          tone: 'bg-[#2f8b5e]/12 text-[#1f6b4a]',
        },
        {
          to: '/earnings',
          label: 'Earnings & wallet',
          description: 'Balance, bank payouts and receipts',
          icon: Wallet,
          tone: 'bg-[#2f8b5e]/12 text-[#1f6b4a]',
        },
        {
          to: '/monetization',
          label: 'Monetization',
          description: 'Creator tiers, gifts, memberships and brand deals',
          icon: Sparkles,
          tone: 'bg-[#e8bd58]/22 text-[#8a5a00]',
        },
        {
          to: '/gifts',
          label: 'Gifts & coins',
          description: 'Send gifts, view supporters and recharge coins',
          icon: Gift,
          tone: 'bg-[#ff6b6b]/12 text-[#c43d3d]',
        },
        {
          to: '/settings/freelancer',
          label: 'Freelancer studio',
          description: 'Offer services, create gigs and manage orders',
          icon: Briefcase,
          tone: 'bg-[#3a7bd5]/12 text-[#2a5fa8]',
        },
        {
          to: '/agency/mine',
          label: 'My agency',
          description: 'Team, weekly tasks and shared wallet',
          icon: Building2,
          tone: 'bg-[#8e6bd5]/12 text-[#5a3fa8]',
        },
      ],
    },
    {
      title: 'Support & legal',
      rows: [
        {
          to: '/help',
          label: 'Help & about',
          description: 'FAQs, contact support, privacy policy and terms',
          icon: CircleHelp,
          tone: 'bg-[#0b2318]/8 text-[var(--ink-soft)]',
        },
        {
          to: '/help#privacy',
          label: 'Privacy policy',
          description: 'How Sathi collects, uses and protects your data',
          icon: ShieldCheck,
          tone: 'bg-[#0b2318]/8 text-[var(--ink-soft)]',
        },
        {
          to: '/help#terms',
          label: 'Terms of service',
          description: 'The rules for using Sathi',
          icon: Bookmark,
          tone: 'bg-[#0b2318]/8 text-[var(--ink-soft)]',
        },
      ],
    },
  ];

  const confirmLogout = () => {
    logout();
    disconnectSocket();
    queryClient.clear();
    toast.success('You have been logged out.');
    navigate('/login', { replace: true });
  };

  return (
    <div className="animate-fade-up">
      <PageHeader title="Settings" subtitle="Your account, privacy and creator tools." />

      {profile && (
        <GlassCard strong className="p-4">
          <div className="flex items-center gap-3">
            <Link to={`/u/${profile.handle}`}>
              <Avatar src={profile.avatar} name={profile.name} size="lg" verified={profile.verified} ring />
            </Link>
            <div className="min-w-0 flex-1">
              <Link to={`/u/${profile.handle}`} className="flex items-center gap-1 truncate font-display text-[1.1rem] font-extrabold hover:underline">
                {profile.name} {profile.verified && <VerifiedBadge />}
              </Link>
              <p className="truncate text-[0.72rem] text-[var(--ink-muted)]">@{profile.handle}</p>
              <p className="mt-0.5 flex flex-wrap items-center gap-2 text-[0.64rem] text-[var(--ink-muted)]">
                <span>{formatNumber(profile.followersCount)} followers</span>
                <span>·</span>
                <span className="flex items-center gap-1">
                  {profile.privacy === 'private' ? <ShieldCheck size={10} /> : <Globe2 size={10} />}
                  {profile.privacy === 'private' ? 'Private' : 'Public'}
                </span>
                {profile.role === 'admin' && (
                  <>
                    <span>·</span>
                    <span className="font-bold text-[#0f6b46]">Admin</span>
                  </>
                )}
                {profile.role === 'moderator' && (
                  <>
                    <span>·</span>
                    <span className="font-bold text-[#2a5fa8]">Moderator</span>
                  </>
                )}
              </p>
            </div>
            <Link to="/settings/profile" className="icon-btn h-9 w-9 bg-white/40" aria-label="Edit profile">
              <Pencil size={16} />
            </Link>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2">
            <Link to="/earnings" className="rounded-xl bg-[#0b2318]/7 px-2 py-2 text-center">
              <p className="font-display text-[0.92rem] font-extrabold">{formatNumber(profile.balance || 0)}</p>
              <p className="text-[0.58rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">NPR</p>
            </Link>
            <Link to="/gifts" className="rounded-xl bg-[#0b2318]/7 px-2 py-2 text-center">
              <p className="font-display text-[0.92rem] font-extrabold">{formatNumber(profile.coins || 0)}</p>
              <p className="text-[0.58rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Coins</p>
            </Link>
            <Link to="/monetization" className="rounded-xl bg-[#0b2318]/7 px-2 py-2 text-center">
              <p className="truncate font-display text-[0.92rem] font-extrabold capitalize">{profile.monetizationStatus || 'None'}</p>
              <p className="text-[0.58rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Creator</p>
            </Link>
          </div>
        </GlassCard>
      )}

      <div className="mt-3 space-y-3">
        {groups.map((group) => (
          <div key={group.title}>
            <p className="mb-1.5 px-1 text-[0.62rem] font-extrabold uppercase tracking-[0.14em] text-white/70">
              {group.title}
            </p>
            <GlassCard className="p-1.5">
              {group.rows.map((row) => (
                <Link
                  key={row.to}
                  to={row.to}
                  className="flex items-center gap-2.5 rounded-2xl px-2 py-2.5 transition hover:bg-white/30"
                >
                  <span className={`flex h-9 w-9 flex-none items-center justify-center rounded-xl ${row.tone}`}>
                    <row.icon size={16} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1.5 text-[0.82rem] font-bold">
                      {row.label}
                      {row.badge && (
                        <span className="rounded-full bg-[#2f8b5e]/15 px-1.5 py-0.5 text-[0.55rem] font-extrabold uppercase text-[#145538]">
                          {row.badge}
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block truncate text-[0.66rem] text-[var(--ink-muted)]">{row.description}</span>
                  </span>
                  <ChevronRight size={16} className="flex-none text-[var(--ink-muted)]" />
                </Link>
              ))}
            </GlassCard>
          </div>
        ))}

        {(profile?.role === 'admin' || profile?.role === 'moderator') && (
          <Link
            to="/admin"
            className="glass card flex items-center gap-2.5 p-3 transition hover:bg-white/45"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0b2318]/10">
              <SettingsIcon size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[0.82rem] font-bold">
                {profile.role === 'admin' ? 'Admin console' : 'Moderator console'}
              </p>
              <p className="text-[0.66rem] text-[var(--ink-muted)]">
                {profile.role === 'admin'
                  ? 'Payouts, monetization, agencies and money loaders'
                  : 'Reports, listings and verification requests'}
              </p>
            </div>
            <ArrowRight size={16} className="text-[var(--ink-muted)]" />
          </Link>
        )}

        <GlassCard className="p-1.5">
          <button
            onClick={() => setLogoutOpen(true)}
            className="flex w-full items-center gap-2.5 rounded-2xl px-2 py-2.5 text-left transition hover:bg-[#a52c2c]/8"
          >
            <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-[#a52c2c]/10 text-[#a52c2c]">
              <LogOut size={16} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[0.82rem] font-bold text-[#a52c2c]">Log out</span>
              <span className="block text-[0.66rem] text-[var(--ink-muted)]">Sign out of Sathi on this device</span>
            </span>
          </button>
        </GlassCard>
      </div>

      <InfoBanner tone="info" className="mt-3">
        <span className="flex items-center gap-1.5 font-semibold">
          <ShieldCheck size={14} /> Your account is protected with encrypted passwords.
        </span>
        <p className="mt-1 text-[0.68rem] opacity-85">
          Sathi will never ask for your password, OTP or bank PIN in a message.
        </p>
      </InfoBanner>

      <p className="mt-4 text-center text-[0.62rem] text-white/60">
        Sathi for Nepal · v1.0.0 · Made with care in Kathmandu
      </p>

      <Modal
        open={logoutOpen}
        onClose={() => setLogoutOpen(false)}
        title="Log out of Sathi?"
        description="You can sign back in any time with your email and password."
        footer={
          <div className="flex gap-2">
            <Button variant="soft" className="flex-1" onClick={() => setLogoutOpen(false)}>
              Stay signed in
            </Button>
            <Button variant="danger" className="flex-1" onClick={confirmLogout}>
              <LogOut size={15} /> Log out
            </Button>
          </div>
        }
      >
        <div className="flex items-center gap-3 rounded-2xl bg-white/35 p-3">
          <Avatar src={profile?.avatar} name={profile?.name} size="md" verified={profile?.verified} />
          <div className="min-w-0">
            <p className="truncate text-[0.82rem] font-bold">{profile?.name || 'Sathi member'}</p>
            <p className="truncate text-[0.68rem] text-[var(--ink-muted)]">{profile?.email || `@${profile?.handle}`}</p>
          </div>
        </div>
        <p className="mt-2 text-[0.68rem] leading-snug text-[var(--ink-muted)]">
          Drafts saved on this device will remain. Anything unsent will be lost.
        </p>
      </Modal>
    </div>
  );
}
