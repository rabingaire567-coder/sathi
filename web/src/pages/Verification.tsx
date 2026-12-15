import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  BadgeCheck,
  Camera,
  CheckCircle2,
  Clock,
  CreditCard,
  Crown,
  FileCheck2,
  ImagePlus,
  Infinity as InfinityIcon,
  Loader2,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Star,
  XCircle,
  Zap,
} from 'lucide-react';
import {
  Button,
  CoinIcon,
  Field,
  GlassCard,
  InfoBanner,
  PageHeader,
  PageLoader,
} from '../components/ui';
import { useMe, useSubmitVerification, useUpload, useVerification } from '../lib/queries';
import { cn, formatDate, formatNumber, mediaUrl, timeAgo } from '../lib/utils';
import { useAuthStore } from '../store/auth';
import { toast } from '../store/toast';

const benefits = [
  { icon: BadgeCheck, title: 'Blue check badge', text: 'Shown on your profile, posts and comments.' },
  { icon: Crown, title: 'Creator monetization', text: 'Apply for Rising Creator tiers, gifts and tips.' },
  { icon: ShieldCheck, title: 'Trust & safety', text: 'Priority review on reports and support.' },
  { icon: Zap, title: 'Early features', text: 'Try new creator tools before everyone else.' },
  { icon: Star, title: 'Profile highlight', text: 'Stand out in search, explore and suggestions.' },
  { icon: InfinityIcon, title: 'Cancel anytime', text: 'No auto-renewal. Renew only when your plan ends.' },
];

function PlanCard({
  plan,
  active,
  onSelect,
  highlight,
}: {
  plan: { key: 'monthly' | 'annual'; label: string; coins: number; days: number };
  active: boolean;
  onSelect: () => void;
  highlight: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'relative flex-1 rounded-2xl border-2 p-3 text-left transition',
        active
          ? 'border-[#2a5fa8] bg-[#3a7bd5]/10 shadow-[0_10px_24px_-18px_rgba(42,95,168,.8)]'
          : 'border-white/50 bg-white/55 hover:border-[#3a7bd5]/50',
      )}
    >
      {highlight && (
        <span className="absolute -top-2 right-2 rounded-full bg-[#0f6b46] px-2 py-0.5 text-[0.55rem] font-extrabold uppercase tracking-wide text-white">
          Save 200 coins
        </span>
      )}
      <div className="flex items-center justify-between">
        <p className="text-[0.82rem] font-extrabold">{plan.label}</p>
        <span
          className={cn(
            'flex h-4 w-4 items-center justify-center rounded-full border-2',
            active ? 'border-[#2a5fa8]' : 'border-white/80',
          )}
        >
          {active && <span className="h-2 w-2 rounded-full bg-[#2a5fa8]" />}
        </span>
      </div>
      <p className="mt-1 flex items-center gap-1 font-display text-[1.25rem] font-extrabold leading-none">
        <CoinIcon size={18} /> {formatNumber(plan.coins)}
      </p>
      <p className="mt-1 text-[0.64rem] font-semibold text-[var(--ink-muted)]">
        {plan.days} days · NPR {formatNumber(Math.round((plan.coins / 100) * 340))} via eSewa
      </p>
    </button>
  );
}

function UploadBox({
  label,
  hint,
  value,
  uploading,
  onPick,
  onClear,
}: {
  label: string;
  hint: string;
  value: string;
  uploading: boolean;
  onPick: (file: File) => void;
  onClear: () => void;
}) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  return (
    <div>
      <p className="field-label">{label}</p>
      {value ? (
        <div className="relative overflow-hidden rounded-xl border border-[#0b2318]/10 bg-white/60">
          <img src={mediaUrl(value)} alt={label} className="max-h-44 w-full object-cover" />
          <button
            type="button"
            onClick={onClear}
            className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
            aria-label={`Remove ${label}`}
          >
            <XCircle size={16} />
          </button>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          className="flex w-full flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed border-[#0f6b46]/25 bg-white/50 px-3 py-5 text-center transition hover:border-[#0f6b46]/50 hover:bg-white/75 disabled:opacity-60"
        >
          {uploading ? (
            <Loader2 size={20} className="animate-spin text-[#0f6b46]" />
          ) : (
            <ImagePlus size={20} className="text-[#0f6b46]" />
          )}
          <span className="text-[0.76rem] font-bold">{uploading ? 'Uploading…' : 'Tap to upload photo'}</span>
          <span className="text-[0.64rem] text-[var(--ink-muted)]">{hint}</span>
        </button>
      )}
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) onPick(file);
        }}
      />
    </div>
  );
}

const STATUS_META: Record<string, { label: string; className: string }> = {
  pending: { label: 'Under review', className: 'bg-amber-100 text-amber-800' },
  approved: { label: 'Approved', className: 'bg-emerald-100 text-emerald-800' },
  rejected: { label: 'Not approved · coins refunded', className: 'bg-rose-100 text-rose-800' },
};

export default function Verification() {
  const navigate = useNavigate();
  const me = useMe();
  const user = useAuthStore((state) => state.user);
  const status = useVerification();
  const submit = useSubmitVerification();
  const upload = useUpload();

  const [plan, setPlan] = useState<'monthly' | 'annual'>('monthly');
  const [paymentRef, setPaymentRef] = useState('');
  const [paymentProof, setPaymentProof] = useState('');
  const [citizenshipImage, setCitizenshipImage] = useState('');
  const [note, setNote] = useState('');
  const [uploading, setUploading] = useState<'proof' | 'citizenship' | null>(null);

  const current = me.data?.user || user;
  const data = status.data;
  const verified = Boolean(data?.verified ?? current?.verified);
  const until = data?.verifiedUntil ?? current?.verifiedUntil;
  const coins = data?.coins ?? current?.coins ?? 0;
  const plans = data?.plans || [
    { key: 'monthly' as const, label: 'Monthly', coins: 100, days: 30 },
    { key: 'annual' as const, label: 'Annual', coins: 1100, days: 365 },
  ];
  const selectedPlan = plans.find((item) => item.key === plan) || plans[0];
  const pending = data?.pending || null;
  const payment = data?.payment;
  const history = data?.requests || [];
  const canAfford = coins >= selectedPlan.coins;

  useEffect(() => {
    if (!status.data?.plans) return;
    // Default to annual when the member can save coins and afford it.
    if (status.data.coins >= 1100) setPlan('annual');
  }, [status.data?.coins, status.data?.plans]);

  if (me.isLoading || status.isLoading) return <PageLoader label="Loading verification" />;

  const pickUpload = async (kind: 'proof' | 'citizenship', file: File) => {
    if (!file.type.startsWith('image/')) {
      toast.error('Choose a photo (JPG, PNG or WEBP).');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      toast.error('Photo is too large. Please choose one under 8 MB.');
      return;
    }
    setUploading(kind);
    try {
      const result = await upload.mutateAsync(file);
      if (kind === 'proof') setPaymentProof(result.url);
      else setCitizenshipImage(result.url);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setUploading(null);
    }
  };

  const handleSubmit = async () => {
    if (!paymentRef.trim()) {
      toast.error('Enter the eSewa transaction code.');
      return;
    }
    if (!paymentProof) {
      toast.error('Upload the eSewa payment screenshot.');
      return;
    }
    if (!citizenshipImage) {
      toast.error('Upload a photo of your citizenship card.');
      return;
    }
    try {
      const result = await submit.mutateAsync({
        plan: selectedPlan.key,
        paymentRef: paymentRef.trim(),
        paymentProof,
        citizenshipImage,
        note: note.trim() || undefined,
      });
      setPaymentRef('');
      setPaymentProof('');
      setCitizenshipImage('');
      setNote('');
      toast.success(
        `${selectedPlan.coins.toLocaleString()} coins were used. Your request is with the Sathi team.`,
      );
      void result;
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <div className="animate-fade-up pb-8">
      <PageHeader
        title="Blue check verification"
        subtitle="Paid plans in coins. eSewa payment + citizenship card required."
        back
        onBack={() => navigate(-1)}
        action={
          <Link to="/help" className="hidden text-[0.72rem] font-bold text-white/80 hover:text-white sm:block">
            Why verify?
          </Link>
        }
      />

      {/* Status hero */}
      <GlassCard strong className="overflow-hidden p-0">
        <div
          className={cn(
            'relative p-4 text-white',
            verified
              ? 'bg-[linear-gradient(120deg,#2a5fa8,#173f7a_55%,#0c2447)]'
              : pending
                ? 'bg-[linear-gradient(120deg,#b7791f,#8a5a00_60%,#4d3000)]'
                : 'bg-[linear-gradient(120deg,#1f7a53,#14563c_55%,#08301f)]',
          )}
        >
          <div className="absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_15%_20%,#ffd27d_0,transparent_35%),radial-gradient(circle_at_85%_80%,#9ed8ff_0,transparent_30%)]" />
          <div className="relative flex items-center gap-3">
            <span className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl border border-white/30 bg-white/15 backdrop-blur">
              {verified ? <BadgeCheck size={28} /> : pending ? <Clock size={28} /> : <Sparkles size={28} />}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[0.6rem] font-extrabold uppercase tracking-[0.18em] text-white/70">
                Sathi verification
              </p>
              <h2 className="font-display text-[1.3rem] font-extrabold leading-tight">
                {verified ? 'You are verified' : pending ? 'Verification under review' : 'Get your blue check'}
              </h2>
              <p className="mt-0.5 text-[0.72rem] text-white/85">
                {verified
                  ? until
                    ? `Active until ${formatDate(until)}. Renew after it expires.`
                    : 'Your verified status is active.'
                  : pending
                    ? `${pending.plan === 'annual' ? 'Annual' : 'Monthly'} plan · ${formatNumber(pending.coins)} coins paid · submitted ${timeAgo(pending.createdAt)}`
                    : 'Choose a plan, pay with eSewa and upload your documents.'}
              </p>
            </div>
            <span className="flex flex-none flex-col items-end gap-0.5 rounded-xl bg-white/15 px-2.5 py-1.5 text-right backdrop-blur">
              <span className="flex items-center gap-1 text-[0.78rem] font-extrabold">
                <CoinIcon size={15} /> {formatNumber(coins)}
              </span>
              <span className="text-[0.55rem] font-bold uppercase tracking-wide text-white/70">Your coins</span>
            </span>
          </div>
        </div>
      </GlassCard>

      {/* Pending state */}
      {!verified && pending && (
        <GlassCard className="mt-3 p-4">
          <div className="flex items-start gap-2.5">
            <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-amber-100 text-amber-800">
              <Clock size={18} />
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="text-[0.9rem] font-extrabold">We are checking your documents</h2>
              <p className="mt-0.5 text-[0.74rem] leading-snug text-[var(--ink-muted)]">
                Our team usually reviews requests within 1–3 working days. If we cannot approve it, the full{' '}
                {formatNumber(pending.coins)} coins are refunded to your balance automatically.
              </p>
              <div className="mt-2 grid gap-1.5 rounded-xl bg-white/55 p-2.5 text-[0.72rem]">
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--ink-muted)]">Plan</span>
                  <span className="font-bold">{pending.plan === 'annual' ? 'Annual (365 days)' : 'Monthly (30 days)'}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--ink-muted)]">Coins paid</span>
                  <span className="font-bold">{formatNumber(pending.coins)} coins</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--ink-muted)]">eSewa transaction</span>
                  <span className="font-bold">{pending.paymentRef}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[var(--ink-muted)]">Submitted</span>
                  <span className="font-bold">{formatDate(pending.createdAt)}</span>
                </div>
              </div>
              <div className="mt-2.5 grid grid-cols-2 gap-2">
                <a
                  href={mediaUrl(pending.paymentProof)}
                  target="_blank"
                  rel="noreferrer"
                  className="overflow-hidden rounded-lg border border-white/70 bg-white/60"
                >
                  <img src={mediaUrl(pending.paymentProof)} alt="eSewa payment" className="h-20 w-full object-cover" />
                  <p className="px-1.5 py-1 text-center text-[0.6rem] font-bold text-[var(--ink-muted)]">eSewa proof</p>
                </a>
                <a
                  href={mediaUrl(pending.citizenshipImage)}
                  target="_blank"
                  rel="noreferrer"
                  className="overflow-hidden rounded-lg border border-white/70 bg-white/60"
                >
                  <img
                    src={mediaUrl(pending.citizenshipImage)}
                    alt="Citizenship card"
                    className="h-20 w-full object-cover"
                  />
                  <p className="px-1.5 py-1 text-center text-[0.6rem] font-bold text-[var(--ink-muted)]">Citizenship card</p>
                </a>
              </div>
            </div>
          </div>
        </GlassCard>
      )}

      {/* Paid application form */}
      {!verified && !pending && (
        <>
          <GlassCard className="mt-3 p-4">
            <h2 className="section-title mb-2 text-[1.05rem]">1. Choose your plan</h2>
            <div className="flex gap-2.5">
              {plans.map((item) => (
                <PlanCard
                  key={item.key}
                  plan={item}
                  active={plan === item.key}
                  highlight={item.key === 'annual'}
                  onSelect={() => setPlan(item.key)}
                />
              ))}
            </div>
            <div
              className={cn(
                'mt-2.5 flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-[0.72rem] font-bold',
                canAfford ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-800',
              )}
            >
              <span>
                {canAfford
                  ? `${formatNumber(selectedPlan.coins)} coins will be deducted when you submit.`
                  : `You need ${formatNumber(selectedPlan.coins - coins)} more coins for this plan.`}
              </span>
              {!canAfford && (
                <Link to="/wallet" className="flex-none rounded-full bg-[#0f6b46] px-2.5 py-1 text-[0.66rem] text-white">
                  Buy coins
                </Link>
              )}
            </div>
          </GlassCard>

          <GlassCard className="mt-3 p-4">
            <h2 className="section-title mb-2 text-[1.05rem]">2. Pay with eSewa</h2>
            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="flex w-full flex-none flex-col items-center justify-center rounded-2xl border border-white/70 bg-white/70 p-3 sm:w-40">
                {payment?.qr ? (
                  <img
                    src={mediaUrl(payment.qr)}
                    alt="eSewa payment QR"
                    className="h-32 w-32 rounded-lg object-contain"
                  />
                ) : (
                  <span className="flex h-32 w-32 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-[#0f6b46]/25 text-[#0f6b46]">
                    <QrCode size={34} />
                    <span className="px-2 text-center text-[0.6rem] font-bold text-[var(--ink-muted)]">
                      eSewa QR will appear here once Sathi support adds it.
                    </span>
                  </span>
                )}
                <p className="mt-1.5 text-center text-[0.62rem] font-bold text-[var(--ink-muted)]">
                  NPR {formatNumber(Math.round((selectedPlan.coins / 100) * 340))} ·{' '}
                  {formatNumber(selectedPlan.coins)} coins
                </p>
              </div>
              <div className="min-w-0 flex-1 space-y-2.5">
                <div className="rounded-xl bg-white/55 p-2.5 text-[0.74rem] leading-relaxed">
                  <p className="font-extrabold text-[#0f6b46]">How to pay</p>
                  <p className="mt-0.5 text-[var(--ink-muted)]">
                    {payment?.note ||
                      'Scan the eSewa QR or send to the eSewa ID below, then upload the payment screenshot.'}
                  </p>
                  {payment?.esewaId && (
                    <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-lg bg-[#0f6b46]/10 px-2 py-1 font-mono text-[0.76rem] font-extrabold text-[#0f6b46]">
                      <CreditCard size={13} /> eSewa ID: {payment.esewaId}
                    </p>
                  )}
                </div>
                <UploadBox
                  label="eSewa payment screenshot *"
                  hint="Must show amount, date and transaction code"
                  value={paymentProof}
                  uploading={uploading === 'proof'}
                  onPick={(file) => pickUpload('proof', file)}
                  onClear={() => setPaymentProof('')}
                />
              </div>
            </div>
            <div className="mt-3">
              <Field label="eSewa transaction code *" hint="Find it in your eSewa payment receipt.">
                <input
                  className="input"
                  value={paymentRef}
                  onChange={(event) => setPaymentRef(event.target.value)}
                  placeholder="e.g. 0ABC123DEF"
                  maxLength={80}
                />
              </Field>
            </div>
          </GlassCard>

          <GlassCard className="mt-3 p-4">
            <h2 className="section-title mb-2 text-[1.05rem]">3. Citizenship card</h2>
            <UploadBox
              label="Citizenship card photo *"
              hint="Front side, clear photo, all details readable. Kept private for review only."
              value={citizenshipImage}
              uploading={uploading === 'citizenship'}
              onPick={(file) => pickUpload('citizenship', file)}
              onClear={() => setCitizenshipImage('')}
            />
            <div className="mt-3">
              <Field label="Note for the reviewer (optional)">
                <textarea
                  className="input min-h-20"
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Anything our team should know about your account"
                  maxLength={300}
                />
              </Field>
            </div>
            <Button
              full
              size="lg"
              className="mt-3"
              loading={submit.isPending}
              disabled={!canAfford || Boolean(uploading)}
              onClick={handleSubmit}
            >
              <FileCheck2 size={16} />
              Submit for review · {formatNumber(selectedPlan.coins)} coins
            </Button>
            <p className="mt-2 text-center text-[0.64rem] text-[var(--ink-muted)]">
              Coins are deducted only when you submit. If your request is rejected, they are refunded
              automatically.
            </p>
          </GlassCard>
        </>
      )}

      {/* History */}
      {history.length > 0 && (
        <GlassCard className="mt-3 p-4">
          <h2 className="section-title mb-2 flex items-center gap-1.5 text-[1.05rem]">
            <RefreshCw size={14} /> Verification history
          </h2>
          <div className="space-y-2">
            {history.map((item) => {
              const meta = STATUS_META[item.status] || { label: item.status, className: 'bg-white/70 text-[var(--ink)]' };
              return (
                <div key={item.id} className="flex items-center gap-2.5 rounded-xl bg-white/55 p-2.5">
                  <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-white/80 text-[#0f6b46]">
                    {item.status === 'approved' ? (
                      <CheckCircle2 size={16} />
                    ) : item.status === 'rejected' ? (
                      <XCircle size={16} />
                    ) : (
                      <Clock size={16} />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.76rem] font-bold">
                      {item.plan === 'annual' ? 'Annual' : 'Monthly'} plan · {formatNumber(item.coins)} coins
                    </p>
                    <p className="text-[0.64rem] text-[var(--ink-muted)]">
                      {formatDate(item.createdAt)}
                      {item.decisionNote ? ` · ${item.decisionNote}` : ''}
                    </p>
                  </div>
                  <span className={cn('flex-none rounded-full px-2 py-0.5 text-[0.58rem] font-extrabold', meta.className)}>
                    {meta.label}
                  </span>
                </div>
              );
            })}
          </div>
        </GlassCard>
      )}

      {/* Benefits */}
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
            'Pick Monthly (100 coins) or Annual (1,100 coins) and pay the NPR amount to Sathi eSewa.',
            'Upload your eSewa screenshot, transaction code plus a clear citizenship card photo.',
            'Your coins are held and the Sathi team reviews within 1–3 working days.',
            'Approved: blue check activates for your plan. Rejected: your coins are refunded automatically.',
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

      <InfoBanner tone="info" className="mt-3">
        <span className="flex items-center gap-1.5 font-semibold">
          <Camera size={14} /> Your citizenship card is private.
        </span>
        <p className="mt-1 text-[0.68rem] opacity-85">
          Documents are visible only to Sathi reviewers and are never shown on your profile. Sathi may remove a
          badge if an account violates community guidelines or impersonates someone.
        </p>
      </InfoBanner>

      <Link
        to="/settings"
        className="mx-auto mt-4 flex items-center justify-center gap-1 text-[0.72rem] font-bold text-white/75 hover:text-white"
      >
        <ArrowLeft size={13} /> Back to settings
      </Link>
    </div>
  );
}
