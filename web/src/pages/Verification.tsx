import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeCheck,
  CheckCircle2,
  Crown,
  Infinity as InfinityIcon,
  ShieldCheck,
  Sparkles,
  Star,
  Zap,
} from 'lucide-react';
import { Button, GlassCard, InfoBanner, PageHeader, PageLoader } from '../components/ui';
import { useMe, useRequestVerification } from '../lib/queries';
import { formatDate } from '../lib/utils';
import { useAuthStore } from '../store/auth';
import { toast } from '../store/toast';

const benefits = [
  { icon: BadgeCheck, title: 'Verified badge', text: 'A blue check on your profile, posts and comments.' },
  { icon: Crown, title: 'Monetization access', text: 'Unlock creator tiers, gifts, tips and memberships.' },
  { icon: ShieldCheck, title: 'Trust & safety', text: 'Priority support and faster review on reports.' },
  { icon: Zap, title: 'Early features', text: 'Try new creator tools before everyone else.' },
  { icon: Star, title: 'Profile highlight', text: 'Stand out in search, explore and suggestions.' },
  { icon: InfinityIcon, title: 'No subscription', text: 'Verification is reviewed by the Sathi team and is free.' },
];

export default function Verification() {
  const navigate = useNavigate();
  const me = useMe();
  const user = useAuthStore((state) => state.user);
  const request = useRequestVerification();
  const [requested, setRequested] = useState(false);

  if (me.isLoading) return <PageLoader label="Loading verification" />;

  const current = me.data?.user || user;
  const verified = Boolean(current?.verified);
  const until = current?.verifiedUntil;

  const submit = async () => {
    try {
      const result = await request.mutateAsync();
      setRequested(true);
      toast.success(result.message || 'Verification request sent.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Profile verification"
        subtitle="Prove you are real. Unlock creator tools and trust."
        back
        onBack={() => navigate(-1)}
        action={
          <Link to="/help" className="hidden text-[0.72rem] font-bold text-white/80 hover:text-white sm:block">
            Why verify?
          </Link>
        }
      />

      <GlassCard strong className="overflow-hidden p-0">
        <div className="relative bg-[linear-gradient(120deg,#1f7a53,#14563c_55%,#08301f)] p-4 text-white">
          <div className="absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_15%_20%,#ffd27d_0,transparent_35%),radial-gradient(circle_at_85%_80%,#9ed8ff_0,transparent_30%)]" />
          <div className="relative flex items-center gap-3">
            <span className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl border border-white/30 bg-white/15 backdrop-blur">
              <BadgeCheck size={28} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[0.6rem] font-extrabold uppercase tracking-[0.18em] text-white/70">Sathi verification</p>
              <h2 className="font-display text-[1.3rem] font-extrabold leading-tight">
                {verified ? 'You are verified' : 'Get your blue check'}
              </h2>
              <p className="mt-0.5 text-[0.72rem] text-white/80">
                {verified
                  ? until
                    ? `Active until ${formatDate(until)}.`
                    : 'Your verified status is active.'
                  : 'Verified creators get discovered faster and earn more.'}
              </p>
            </div>
            {verified && (
              <span className="flex flex-none items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[0.6rem] font-extrabold uppercase tracking-wide backdrop-blur">
                <CheckCircle2 size={12} /> Active
              </span>
            )}
          </div>
        </div>
      </GlassCard>

      <GlassCard className="mt-3 p-4">
        <h2 className="section-title mb-2 text-[1.05rem]">What you unlock</h2>
        <div className="grid gap-2 sm:grid-cols-2">
          {benefits.map((benefit) => (
            <div key={benefit.title} className="flex items-start gap-2">
              <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-[#3a7bd5]/12 text-[#2a5fa8]">
                <benefit.icon size={15} />
              </span>
              <div>
                <p className="text-[0.78rem] font-bold">{benefit.title}</p>
                <p className="text-[0.66rem] leading-snug text-[var(--ink-muted)]">{benefit.text}</p>
              </div>
            </div>
          ))}
        </div>
      </GlassCard>

      <GlassCard className="mt-3 p-4">
        <h2 className="section-title mb-2 text-[1.05rem]">How verification works</h2>
        <ol className="space-y-2">
          {[
            'Complete your profile with a clear photo, bio and real details.',
            'Request a review — the Sathi team checks your account.',
            'If approved, your blue check activates on your profile and posts.',
          ].map((step, index) => (
            <li key={step} className="flex items-start gap-2 text-[0.78rem] leading-snug">
              <span className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full bg-[#0b2318]/8 text-[0.6rem] font-extrabold">
                {index + 1}
              </span>
              {step}
            </li>
          ))}
        </ol>
      </GlassCard>

      <div className="mt-3">
        <Button
          full
          size="lg"
          variant={verified || requested ? 'soft' : 'primary'}
          loading={request.isPending}
          disabled={verified || requested}
          onClick={submit}
        >
          <Sparkles size={16} />
          {verified ? 'You are already verified' : requested ? 'Request sent to the Sathi team' : 'Request verification'}
        </Button>
        <p className="mt-2 text-center text-[0.64rem] text-white/65">
          Verification is free. Reviews usually take 1–3 working days.
        </p>
      </div>

      <InfoBanner tone="info" className="mt-3">
        <span className="flex items-center gap-1.5 font-semibold">
          <ShieldCheck size={14} /> Verification is a trust badge, not an identity document.
        </span>
        <p className="mt-1 text-[0.68rem] opacity-85">
          Sathi may remove a badge if an account violates community guidelines or impersonates someone.
        </p>
      </InfoBanner>

      <Link to="/settings" className="mx-auto mt-4 flex items-center gap-1 text-[0.72rem] font-bold text-white/75 hover:text-white">
        <ArrowLeft size={13} /> Back to settings
      </Link>
    </div>
  );
}
