import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Ban,
  Check,
  Eye,
  Globe2,
  Lock,
  MessageCircle,
  Save,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Users,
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
import { cn } from '../lib/utils';
import { toast } from '../store/toast';

type Audience = 'everyone' | 'friends' | 'nobody';

const audienceOptions: { key: Audience; label: string; hint: string }[] = [
  { key: 'everyone', label: 'Everyone', hint: 'Any Sathi member' },
  { key: 'friends', label: 'Friends only', hint: 'People you added' },
  { key: 'nobody', label: 'Nobody', hint: 'Turned off' },
];

export default function Privacy() {
  const navigate = useNavigate();
  const preferences = usePreferences();
  const update = useUpdatePreferences();
  const [privacy, setPrivacy] = useState<'public' | 'private'>('public');
  const [whoCanFollow, setWhoCanFollow] = useState<Audience>('everyone');
  const [whoCanMessage, setWhoCanMessage] = useState<Audience>('everyone');
  const [whoCanComment, setWhoCanComment] = useState<Audience>('everyone');
  const [activityStatus, setActivityStatus] = useState(true);
  const [initialised, setInitialised] = useState(false);

  useEffect(() => {
    if (!preferences.data || initialised) return;
    const data = preferences.data;
    setPrivacy(data.privacy === 'private' ? 'private' : 'public');
    setWhoCanFollow((data.whoCanFollow as Audience) || 'everyone');
    setWhoCanMessage((data.whoCanMessage as Audience) || 'everyone');
    setWhoCanComment((data.whoCanComment as Audience) || 'everyone');
    setActivityStatus(data.activityStatus !== false);
    setInitialised(true);
  }, [preferences.data, initialised]);

  const save = async () => {
    try {
      await update.mutateAsync({ privacy, whoCanFollow, whoCanMessage, whoCanComment, activityStatus });
      toast.success('Privacy settings saved.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  if (preferences.isLoading) return <PageLoader label="Loading privacy settings" />;

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Privacy & safety"
        subtitle="Control who sees your content and how people reach you."
        back
        onBack={() => navigate(-1)}
      />

      <GlassCard strong className="p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className={cn('flex h-10 w-10 flex-none items-center justify-center rounded-xl', privacy === 'private' ? 'bg-[#8e6bd5]/15 text-[#5a3fa8]' : 'bg-[#2f8b5e]/15 text-[#1f6b4a]')}>
              {privacy === 'private' ? <Lock size={18} /> : <Globe2 size={18} />}
            </span>
            <div>
              <p className="text-[0.88rem] font-bold">Private account</p>
              <p className="mt-0.5 max-w-sm text-[0.7rem] leading-snug text-[var(--ink-muted)]">
                {privacy === 'private'
                  ? 'Only approved followers and friends can see your posts, reels and stories.'
                  : 'Anyone on Sathi can see your posts, reels and stories.'}
              </p>
            </div>
          </div>
          <Toggle
            checked={privacy === 'private'}
            onChange={(value) => setPrivacy(value ? 'private' : 'public')}
            label="Private account"
          />
        </div>
      </GlassCard>

      <GlassCard className="mt-3 p-4">
        <h2 className="section-title mb-1 text-[1.02rem]">Who can interact with you</h2>
        <p className="mb-3 text-[0.68rem] text-[var(--ink-muted)]">
          Friends are people you have mutually accepted. You can change this any time.
        </p>

        <AudiencePicker
          icon={<UserPlus size={15} />}
          label="Who can follow you"
          value={whoCanFollow}
          onChange={setWhoCanFollow}
        />
        <div className="divider my-3" />
        <AudiencePicker
          icon={<MessageCircle size={15} />}
          label="Who can message you"
          value={whoCanMessage}
          onChange={setWhoCanMessage}
        />
        <div className="divider my-3" />
        <AudiencePicker
          icon={<Users size={15} />}
          label="Who can comment"
          value={whoCanComment}
          onChange={setWhoCanComment}
        />
      </GlassCard>

      <GlassCard className="mt-3 p-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-[#3a7bd5]/12 text-[#2a5fa8]">
              <Eye size={16} />
            </span>
            <div>
              <p className="text-[0.84rem] font-bold">Activity status</p>
              <p className="text-[0.68rem] text-[var(--ink-muted)]">
                Show a green dot when you are online. Friends can see when you were last active.
              </p>
            </div>
          </div>
          <Toggle checked={activityStatus} onChange={setActivityStatus} label="Activity status" />
        </div>
      </GlassCard>

      <GlassCard className="mt-3 p-4">
        <h2 className="section-title mb-2 flex items-center gap-1.5 text-[1.02rem]">
          <ShieldCheck size={15} /> Safety tools
        </h2>
        <div className="space-y-2">
          {[
            { icon: Ban, title: 'Blocked accounts', text: 'Manage people you have blocked from your profile menu.', link: '/settings' },
            { icon: UserCheck, title: 'Friend requests', text: 'Review and accept or decline pending requests.', link: '/friends' },
            { icon: Lock, title: 'Login & security', text: 'Passwords are hashed and never shown to anyone.', link: '/help' },
          ].map((item) => (
            <Link key={item.title} to={item.link} className="flex items-start gap-2 rounded-xl px-1.5 py-2 hover:bg-white/30">
              <item.icon size={15} className="mt-0.5 flex-none text-[var(--ink-soft)]" />
              <span className="min-w-0 flex-1">
                <span className="block text-[0.8rem] font-semibold">{item.title}</span>
                <span className="block text-[0.66rem] text-[var(--ink-muted)]">{item.text}</span>
              </span>
              <Check size={14} className="mt-0.5 flex-none text-[#2f8b5e]" />
            </Link>
          ))}
        </div>
      </GlassCard>

      <Button className="mt-3" full loading={update.isPending} onClick={save}>
        <Save size={16} /> Save privacy settings
      </Button>

      <InfoBanner tone="warn" className="mt-3">
        <span className="flex items-center gap-1.5 font-semibold">
          <ShieldCheck size={14} /> Your email and phone number are never public.
        </span>
        <p className="mt-1 text-[0.68rem] opacity-85">
          Private accounts still appear in search. People must request to follow you.
        </p>
      </InfoBanner>

      <Link to="/settings" className="mx-auto mt-4 flex items-center gap-1 text-[0.72rem] font-bold text-white/75 hover:text-white">
        <ArrowLeft size={13} /> Back to settings
      </Link>
    </div>
  );
}

function AudiencePicker({
  icon,
  label,
  value,
  onChange,
}: {
  icon: React.ReactNode;
  label: string;
  value: Audience;
  onChange: (value: Audience) => void;
}) {
  return (
    <div>
      <p className="flex items-center gap-1.5 text-[0.8rem] font-semibold">
        <span className="text-[var(--ink-soft)]">{icon}</span> {label}
      </p>
      <div className="mt-1.5 grid grid-cols-3 gap-1.5">
        {audienceOptions.map((option) => (
          <button
            key={option.key}
            onClick={() => onChange(option.key)}
            className={cn(
              'rounded-xl border px-2 py-2 text-left transition',
              value === option.key
                ? 'border-[#2f8b5e]/50 bg-white/60'
                : 'border-white/40 bg-white/20 hover:bg-white/35',
            )}
          >
            <p className="text-[0.72rem] font-bold">{option.label}</p>
            <p className="text-[0.58rem] text-[var(--ink-muted)]">{option.hint}</p>
          </button>
        ))}
      </div>
    </div>
  );
}
