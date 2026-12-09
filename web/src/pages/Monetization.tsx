import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeCheck,
  Check,
  CheckCircle2,
  Circle,
  Clock,
  Crown,
  Lock,
  Sparkles,
  TrendingUp,
  Unlock,
  XCircle,
} from 'lucide-react';
import {
  Button,
  EmptyState,
  GlassCard,
  InfoBanner,
  Modal,
  PageHeader,
  PageLoader,
  ProgressBar,
} from '../components/ui';
import { useApplyMonetization, useCancelMonetization, useMonetization } from '../lib/queries';
import { cn, formatDate, formatNumber } from '../lib/utils';
import { toast } from '../store/toast';
import type { MonetizationTier } from '../lib/types';

export default function Monetization() {
  const navigate = useNavigate();
  const monetization = useMonetization();
  const apply = useApplyMonetization();
  const cancel = useCancelMonetization();
  const [applyOpen, setApplyOpen] = useState(false);
  const [note, setNote] = useState('');

  if (monetization.isLoading) return <PageLoader label="Loading monetization" />;

  if (monetization.isError || !monetization.data) {
    return (
      <EmptyState
        title="Monetization unavailable"
        description="We could not load your creator program status. Try again in a moment."
        action={
          <Link to="/" className="btn btn-primary">
            Back home
          </Link>
        }
      />
    );
  }

  const data = monetization.data;
  const status = data.status || 'none';
  const currentTierKey = status === 'active' && data.tier !== 'none' ? data.tier : data.highestTier;
  const currentTier = data.tiers.find((tier) => tier.key === currentTierKey) || data.tiers[0];
  const pending = data.activeApplication || data.applications.find((application) => application.status === 'pending');
  const approved = status === 'active';
  const rejected = status === 'rejected';
  const approvedApplication = data.applications.find((application) => application.status === 'approved');
  const latestRejected = data.applications.find((application) => application.status === 'rejected');
  const canApply = data.canApply ?? (data.eligible && !pending && !approved);

  const cancelApplication = async () => {
    if (!pending) return;
    try {
      await cancel.mutateAsync(pending.id);
      toast.success('Application cancelled. You can apply again when you are ready.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const submit = async () => {
    try {
      await apply.mutateAsync(note.trim());
      toast.success('Application submitted. Our team reviews within 3 business days.');
      setApplyOpen(false);
      setNote('');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Monetization"
        subtitle="Turn your craft into a sustainable creator business."
        back
        onBack={() => navigate(-1)}
        action={
          <Link to="/earnings" className="btn btn-cream px-3 py-2 text-[0.72rem]">
            Earnings
          </Link>
        }
      />

      <GlassCard strong className="overflow-hidden p-0">
        <div className="relative bg-[linear-gradient(120deg,#3b9c6b,#1f6b4a_55%,#0b3d2a)] p-4 text-white">
          <div className="absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_15%_20%,#ffd27d_0,transparent_35%),radial-gradient(circle_at_85%_80%,#ff8f6b_0,transparent_30%)]" />
          <div className="relative">
            <p className="text-[0.6rem] font-extrabold uppercase tracking-[0.18em] text-white/70">Creator program</p>
            <h2 className="mt-0.5 flex items-center gap-1.5 font-display text-[1.35rem] font-extrabold">
              {approved ? currentTier.name : pending ? 'Application under review' : 'Get paid for your work'}
              {approved && <BadgeCheck size={18} />}
            </h2>
            <p className="mt-1 max-w-md text-[0.74rem] leading-snug text-white/80">
              {approved
                ? 'Your creator benefits are active. Keep creating to unlock the next tier.'
                : pending
                  ? 'We are reviewing your application. You will be notified as soon as there is an update.'
                  : 'Meet the requirements below, then apply to unlock tips, gifts, memberships and brand deals.'}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {approved ? (
                <span className="flex items-center gap-1 rounded-full bg-white/20 px-3 py-1.5 text-[0.7rem] font-bold backdrop-blur">
                  <CheckCircle2 size={13} /> Active since{' '}
                  {approvedApplication ? formatDate(approvedApplication.createdAt) : 'today'}
                </span>
              ) : pending ? (
                <span className="flex items-center gap-1 rounded-full bg-[#f0c14b]/30 px-3 py-1.5 text-[0.7rem] font-bold text-[#ffe9b0] backdrop-blur">
                  <Clock size={13} /> Review in progress
                </span>
              ) : (
                <Button
                  variant="cream"
                  size="sm"
                  onClick={() => setApplyOpen(true)}
                  disabled={!canApply}
                >
                  <Sparkles size={14} /> Apply to monetize
                </Button>
              )}
              {pending && (
                <Button
                  variant="soft"
                  size="sm"
                  className="px-3 py-1.5 text-[0.7rem]"
                  loading={cancel.isPending}
                  onClick={cancelApplication}
                >
                  Cancel application
                </Button>
              )}
              {data.verificationRequired && (
                <Link to="/settings/verification" className="flex items-center gap-1 rounded-full bg-white/15 px-3 py-1.5 text-[0.7rem] font-bold backdrop-blur hover:bg-white/25">
                  <BadgeCheck size={13} /> Verify profile
                </Link>
              )}
            </div>
          </div>
        </div>
      </GlassCard>

      {!data.verified && (
        <InfoBanner tone="warn" className="mt-3">
          <span className="flex items-center gap-1.5 font-semibold">
            <Lock size={14} /> Profile verification is required before you can apply.
          </span>
          <p className="mt-1 text-[0.68rem] opacity-90">
            Verification confirms you are a real creator and unlocks the Rising Creator tier.{' '}
            <Link to="/settings/verification" className="font-bold underline">
              Verify now
            </Link>
          </p>
        </InfoBanner>
      )}

      {rejected && (
        <InfoBanner tone="danger" className="mt-3">
          <span className="flex items-center gap-1.5 font-semibold">
            <XCircle size={14} /> Your last application was not approved.
          </span>
          {latestRejected?.decisionNote && (
            <p className="mt-1 text-[0.7rem] opacity-90">Reviewer note: {latestRejected.decisionNote}</p>
          )}
          <p className="mt-1 text-[0.68rem] opacity-90">
            {data.cooldownUntil
              ? `You can apply again from ${formatDate(data.cooldownUntil)} (${data.cooldownDays ?? 7}-day cooldown).`
              : 'Keep growing your audience and uploads, then apply again.'}
          </p>
        </InfoBanner>
      )}

      {!rejected && data.cooldownUntil && (
        <InfoBanner tone="warn" className="mt-3">
          <span className="flex items-center gap-1.5 font-semibold">
            <Clock size={14} /> Next application opens on {formatDate(data.cooldownUntil)}.
          </span>
        </InfoBanner>
      )}

      <div className="mt-4 flex items-center justify-between">
        <h2 className="section-title text-[1.1rem] text-white">Creator tiers</h2>
        <span className="text-[0.66rem] font-semibold text-white/70">Account age {data.accountAgeDays} days</span>
      </div>

      <div className="mt-2 space-y-3">
        {data.tiers.map((tier) => (
          <TierCard
            key={tier.key}
            tier={tier}
            current={data.highestTier === tier.key}
            locked={!tier.met}
          />
        ))}
      </div>

      <GlassCard className="mt-4 p-4">
        <h2 className="section-title mb-2 text-[1.05rem]">Application history</h2>
        {!data.applications.length && (
          <p className="py-4 text-center text-xs text-[var(--ink-muted)]">
            No applications yet. Once you apply, the status will appear here.
          </p>
        )}
        <div className="space-y-1.5">
          {data.applications.map((application) => (
            <div key={application.id} className="flex items-center gap-2 rounded-xl bg-white/30 px-2.5 py-2">
              <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-[#0b2318]/8">
                <Sparkles size={14} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[0.78rem] font-semibold capitalize">{application.tier} creator application</p>
                <p className="text-[0.64rem] text-[var(--ink-muted)]">{formatDate(application.createdAt)}</p>
                {application.decisionNote && (
                  <p className="mt-0.5 text-[0.66rem] text-[var(--ink-muted)]">{application.decisionNote}</p>
                )}
              </div>
              <span
                className={cn(
                  'status-pill',
                  application.status === 'approved'
                    ? 'status-approved'
                    : application.status === 'rejected'
                      ? 'status-rejected'
                      : application.status === 'cancelled'
                        ? 'status-cancelled'
                        : 'status-pending',
                )}
              >
                {application.status}
              </span>
            </div>
          ))}
        </div>
      </GlassCard>

      <InfoBanner tone="info" className="mt-3">
        <span className="flex items-center gap-1.5 font-semibold">
          <TrendingUp size={14} /> Payouts go to your bank or wallet after admin approval.
        </span>
        <p className="mt-1 text-[0.68rem] opacity-85">
          Sathi reviews each application for authentic activity. Fake engagement is not tolerated.
        </p>
      </InfoBanner>

      <Link to="/analytics" className="mx-auto mt-4 flex items-center gap-1 text-[0.72rem] font-bold text-white/75 hover:text-white">
        <ArrowLeft size={13} /> See what is working in your analytics
      </Link>

      <Modal
        open={applyOpen}
        onClose={() => setApplyOpen(false)}
        title="Apply for monetization"
        description="Tell us briefly about your content and how you would use creator tools."
        footer={
          <Button full loading={apply.isPending} disabled={!data.eligible} onClick={submit}>
            <Sparkles size={15} /> Submit application
          </Button>
        }
      >
        <div className="space-y-3">
          <div className="rounded-2xl bg-white/35 p-3">
            <p className="text-[0.68rem] font-extrabold uppercase tracking-wide text-[var(--ink-muted)]">Applying for</p>
            <p className="mt-0.5 font-display text-[1rem] font-bold">{currentTier.name}</p>
            <div className="mt-1.5 flex flex-wrap gap-1">
              {currentTier.unlocks.map((unlock) => (
                <span key={unlock} className="chip chip-cream px-2 py-0.5 text-[0.6rem]">
                  {unlock}
                </span>
              ))}
            </div>
          </div>
          <div>
            <label className="field-label" htmlFor="monetization-note">Note for the review team (optional)</label>
            <textarea
              id="monetization-note"
              value={note}
              onChange={(event) => setNote(event.target.value.slice(0, 500))}
              className="field min-h-[110px] resize-none"
              placeholder="What do you create? How often do you publish? What would monetization help you do?"
            />
            <p className="mt-1 text-right text-[0.64rem] text-[var(--ink-muted)]">{note.length}/500</p>
          </div>
          <p className="flex items-start gap-1.5 text-[0.68rem] leading-snug text-[var(--ink-muted)]">
            <CheckCircle2 size={12} className="mt-0.5 flex-none" /> By applying you confirm your content follows the Sathi community guidelines.
          </p>
        </div>
      </Modal>
    </div>
  );
}

function TierCard({ tier, current, locked }: { tier: MonetizationTier; current: boolean; locked: boolean }) {
  const met = tier.requirements.filter((requirement) => requirement.met).length;
  const percent = Math.round((met / tier.requirements.length) * 100);
  return (
    <GlassCard className={cn('p-4', current && 'ring-2 ring-[#f0c14b]/70')}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <span
            className={cn(
              'flex h-10 w-10 flex-none items-center justify-center rounded-xl',
              current ? 'bg-[#f0c14b]/25 text-[#8a5a00]' : 'bg-[#0b2318]/8 text-[var(--ink-soft)]',
            )}
          >
            {current ? <Crown size={18} /> : locked ? <Lock size={17} /> : <Unlock size={17} />}
          </span>
          <div>
            <p className="flex items-center gap-1.5 font-display text-[1.02rem] font-bold">
              {tier.name}
              {current && <span className="rounded-full bg-[#f0c14b] px-1.5 py-0.5 text-[0.55rem] font-extrabold uppercase text-[#4c3510]">Current</span>}
            </p>
            <p className="text-[0.66rem] text-[var(--ink-muted)]">{met}/{tier.requirements.length} requirements met</p>
          </div>
        </div>
        <span className={cn('status-pill', tier.met ? 'status-approved' : 'status-pending')}>
          {tier.met ? 'Unlocked' : 'Locked'}
        </span>
      </div>

      <div className="mt-2">
        <ProgressBar value={percent} />
      </div>

      <div className="mt-2.5 space-y-1">
        {tier.requirements.map((requirement) => (
          <div key={requirement.key} className="flex items-start gap-1.5 text-[0.72rem] leading-snug">
            {requirement.met ? (
              <Check size={13} className="mt-0.5 flex-none text-[#2f8b5e]" />
            ) : (
              <Circle size={13} className="mt-0.5 flex-none text-[var(--ink-muted)]" />
            )}
            <span className={cn('flex-1', requirement.met ? 'text-[var(--ink-soft)]' : 'text-[var(--ink-muted)]')}>
              {requirement.label}
            </span>
            <span className="flex-none text-[0.66rem] font-semibold text-[var(--ink-muted)]">
              {formatNumber(requirement.current)}/{formatNumber(requirement.target)}
            </span>
          </div>
        ))}
      </div>

      <div className="mt-2 flex flex-wrap gap-1">
        {tier.unlocks.map((unlock) => (
          <span key={unlock} className="rounded-full bg-white/40 px-2 py-0.5 text-[0.6rem] font-semibold">
            {unlock}
          </span>
        ))}
      </div>
    </GlassCard>
  );
}
