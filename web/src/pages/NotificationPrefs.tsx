import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Bell,
  BellRing,
  Briefcase,
  Building2,
  Gift,
  Heart,
  Mail,
  MessageCircle,
  Save,
  ShieldCheck,
  Sparkles,
  UserPlus,
  Wallet,
} from 'lucide-react';
import {
  Button,
  GlassCard,
  InfoBanner,
  PageHeader,
  PageLoader,
  Toggle,
} from '../components/ui';
import { usePreferences, useUpdatePreferences } from '../lib/queries';
import { toast } from '../store/toast';

const groups = [
  {
    title: 'Social',
    items: [
      { key: 'likes', label: 'Likes', description: 'When someone likes your post or reel', icon: Heart },
      { key: 'comments', label: 'Comments', description: 'New comments and replies', icon: MessageCircle },
      { key: 'follows', label: 'New followers', description: 'When someone follows you', icon: UserPlus },
      { key: 'friendRequests', label: 'Friend requests', description: 'Requests, accepts and declines', icon: UserPlus },
    ],
  },
  {
    title: 'Messages',
    items: [
      { key: 'messages', label: 'Direct messages', description: 'New chats from friends and creators', icon: Mail },
      { key: 'groupMessages', label: 'Group messages', description: 'Activity in groups you joined', icon: MessageCircle },
    ],
  },
  {
    title: 'Money',
    items: [
      { key: 'gifts', label: 'Gifts & coins', description: 'Gifts received and coin activity', icon: Gift },
      { key: 'payments', label: 'Payments', description: 'Coin receipts and failed payments', icon: Wallet },
      { key: 'withdrawals', label: 'Withdrawals', description: 'Payout approved or rejected', icon: Wallet },
    ],
  },
  {
    title: 'Creator & work',
    items: [
      { key: 'monetization', label: 'Monetization', description: 'Creator program and tier updates', icon: Sparkles },
      { key: 'agency', label: 'Agency', description: 'Team requests, tasks and wallet', icon: Building2 },
      { key: 'jobs', label: 'Jobs & applications', description: 'New applicants and application updates', icon: Briefcase },
    ],
  },
] as const;

type PrefKey = (typeof groups)[number]['items'][number]['key'];

const defaults: Record<PrefKey, boolean> = {
  likes: true,
  comments: true,
  follows: true,
  friendRequests: true,
  messages: true,
  groupMessages: true,
  gifts: true,
  payments: true,
  withdrawals: true,
  monetization: true,
  agency: true,
  jobs: true,
};

export default function NotificationPrefs() {
  const navigate = useNavigate();
  const preferences = usePreferences();
  const update = useUpdatePreferences();
  const [prefs, setPrefs] = useState<Record<PrefKey, boolean>>(defaults);
  const [initialised, setInitialised] = useState(false);

  useEffect(() => {
    if (!preferences.data || initialised) return;
    const stored = preferences.data.notificationPrefs || {};
    setPrefs({
      ...defaults,
      ...Object.fromEntries(
        Object.entries(stored).filter(([key]) => key in defaults),
      ),
    } as Record<PrefKey, boolean>);
    setInitialised(true);
  }, [preferences.data, initialised]);

  const toggle = (key: PrefKey) => {
    setPrefs((current) => ({ ...current, [key]: !current[key] }));
  };

  const allOn = Object.values(prefs).every(Boolean);
  const enabledCount = Object.values(prefs).filter(Boolean).length;

  const save = async () => {
    try {
      await update.mutateAsync({ notificationPrefs: prefs });
      toast.success('Notification preferences saved.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  if (preferences.isLoading) return <PageLoader label="Loading notification preferences" />;

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Notifications"
        subtitle="Choose what reaches you, and what can wait."
        back
        onBack={() => navigate(-1)}
        action={
          <Button
            size="sm"
            variant="soft"
            onClick={() => setPrefs(allOn ? Object.fromEntries(Object.keys(defaults).map((key) => [key, false])) as Record<PrefKey, boolean> : defaults)}
          >
            <BellRing size={14} /> {allOn ? 'Mute all' : 'Enable all'}
          </Button>
        }
      />

      <GlassCard strong className="p-3.5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-[#e8bd58]/22 text-[#8a5a00]">
            <Bell size={18} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[0.86rem] font-bold">
              {enabledCount} of {Object.keys(defaults).length} alerts on
            </p>
            <p className="text-[0.68rem] text-[var(--ink-muted)]">
              Critical security and payment notices are always delivered.
            </p>
          </div>
        </div>
      </GlassCard>

      <div className="mt-3 space-y-3">
        {groups.map((group) => (
          <div key={group.title}>
            <p className="mb-1.5 px-1 text-[0.62rem] font-extrabold uppercase tracking-[0.14em] text-white/70">
              {group.title}
            </p>
            <GlassCard className="p-1.5">
              {group.items.map((item, index) => (
                <div
                  key={item.key}
                  className={`flex items-center gap-2.5 rounded-2xl px-2 py-2.5 ${index > 0 ? 'border-t border-white/35' : ''}`}
                >
                  <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-[#0b2318]/7">
                    <item.icon size={14} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.8rem] font-semibold">{item.label}</p>
                    <p className="text-[0.64rem] text-[var(--ink-muted)]">{item.description}</p>
                  </div>
                  <Toggle
                    checked={prefs[item.key]}
                    onChange={() => toggle(item.key)}
                    label={item.label}
                  />
                </div>
              ))}
            </GlassCard>
          </div>
        ))}
      </div>

      <Button className="mt-3" full loading={update.isPending} onClick={save}>
        <Save size={16} /> Save preferences
      </Button>

      <InfoBanner tone="info" className="mt-3">
        <span className="flex items-center gap-1.5 font-semibold">
          <ShieldCheck size={14} /> We never sell your data or send spam.
        </span>
        <p className="mt-1 text-[0.68rem] opacity-85">
          Security alerts about logins and payments cannot be turned off.
        </p>
      </InfoBanner>

      <Link to="/notifications" className="mx-auto mt-4 flex items-center gap-1 text-[0.72rem] font-bold text-white/75 hover:text-white">
        <ArrowLeft size={13} /> Open notifications
      </Link>
    </div>
  );
}
