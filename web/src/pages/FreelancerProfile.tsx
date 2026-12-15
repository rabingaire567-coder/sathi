import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Briefcase,
  CalendarClock,
  CheckCircle2,
  Clock,
  Coins,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  ShieldCheck,
  Sparkles,
  Star,
  Wallet,
} from 'lucide-react';
import { Avatar, Button, EmptyState, Field, GlassCard, Modal, PageLoader, VerifiedBadge } from '../components/ui';
import { useCreateGigOrder, useFollow, useFreelancer, useStartConversation } from '../lib/queries';
import { formatDate, formatNumber, formatNpr } from '../lib/utils';
import { useAuthStore } from '../store/auth';
import { toast } from '../store/toast';
import type { Gig } from '../lib/types';

const COIN_NPR_RATE = 3.4;

export default function FreelancerProfile() {
  const { handle } = useParams();
  const navigate = useNavigate();
  const me = useAuthStore((state) => state.user);
  const freelancer = useFreelancer(handle);
  const follow = useFollow();
  const start = useStartConversation();
  const createOrder = useCreateGigOrder();
  const [orderGig, setOrderGig] = useState<Gig | null>(null);
  const [orderNote, setOrderNote] = useState('');

  if (freelancer.isLoading) return <PageLoader label="Loading freelancer" />;

  if (freelancer.isError || !freelancer.data) {
    return (
      <EmptyState
        title="Freelancer not found"
        description="This profile may have been removed or is not accepting work."
        action={
          <Link to="/freelancers" className="btn btn-primary">
            Browse freelancers
          </Link>
        }
      />
    );
  }

  const user = freelancer.data.user;
  const profile = freelancer.data.profile;
  const gigs = freelancer.data.gigs;
  const isSelf = user.id === me?.id;

  const message = async () => {
    try {
      const result = await start.mutateAsync(user.id);
      navigate(`/messages/${result.conversationId}`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const openOrder = (gig: Gig) => {
    setOrderNote('');
    setOrderGig(gig);
  };

  const submitOrder = async () => {
    if (!orderGig) return;
    try {
      const result = await createOrder.mutateAsync({
        gigId: orderGig.id,
        note: orderNote.trim() || undefined,
      });
      toast.success(
        result.message ||
          `${result.order.coins.toLocaleString()} coins are held in escrow until you accept the delivery.`,
      );
      setOrderGig(null);
      setOrderNote('');
      navigate('/freelancer/orders');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const orderCoins = orderGig ? orderGig.priceCoins || Math.max(1, Math.round(orderGig.price / COIN_NPR_RATE)) : 0;
  const myCoins = me?.coins ?? 0;

  return (
    <div className="animate-fade-up">
      <button
        onClick={() => navigate(-1)}
        className="mb-3 flex items-center gap-1 text-[0.72rem] font-bold text-white/80 hover:text-white"
      >
        <ArrowLeft size={14} /> Back to freelancers
      </button>

      <GlassCard strong className="overflow-hidden p-0">
        <div className="relative h-32 bg-[linear-gradient(135deg,#3b9c6b,#1f6b4a_50%,#0b3d2a)] sm:h-40">
          <div className="absolute inset-0 opacity-30 [background-image:radial-gradient(circle_at_18%_25%,#ffd27d_0,transparent_32%),radial-gradient(circle_at_82%_75%,#ff8f6b_0,transparent_30%)]" />
        </div>
        <div className="px-4 pb-4">
          <div className="-mt-10 flex flex-wrap items-end justify-between gap-2">
            <Avatar src={user.avatar} name={user.name} size="hero" verified={user.verified} className="ring-4 ring-[#e7f7ec]" />
            <div className="mb-1 flex flex-wrap gap-1.5">
              {isSelf ? (
                <>
                  <Link to="/settings/freelancer" className="btn btn-soft px-3 py-2 text-[0.74rem]">
                    <Pencil size={14} /> Edit profile
                  </Link>
                  <Link to="/settings/freelancer" className="btn btn-primary px-3 py-2 text-[0.74rem]">
                    <Plus size={14} /> New gig
                  </Link>
                </>
              ) : (
                <>
                  <Button variant="soft" size="sm" loading={follow.isPending} onClick={() => follow.mutate(user.id)}>
                    Follow
                  </Button>
                  <Button variant="cream" size="sm" loading={start.isPending} onClick={message}>
                    <MessageCircle size={14} /> Message
                  </Button>
                  {gigs[0] && (
                    <Button size="sm" onClick={() => openOrder(gigs[0])}>
                      <Sparkles size={14} /> Hire now
                    </Button>
                  )}
                </>
              )}
            </div>
          </div>

          <div className="mt-2">
            <h1 className="flex items-center gap-1.5 font-display text-[1.45rem] font-extrabold leading-tight">
              {user.name} {user.verified && <VerifiedBadge />}
            </h1>
            <p className="text-[0.78rem] text-[var(--ink-muted)]">@{user.handle}</p>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.7rem] text-[var(--ink-soft)]">
              <span className="flex items-center gap-1 font-semibold text-[#0f6b46]">
                <Sparkles size={12} /> {profile?.specialization || 'Freelancer'}
              </span>
              <span className="flex items-center gap-1"><MapPin size={12} /> {profile?.district || 'Nepal'}</span>
              <span className="flex items-center gap-1"><Star size={12} className="text-[#e8bd58]" /> {profile?.experienceYears || 1}+ years</span>
              <span className="flex items-center gap-1"><Clock size={12} /> Replies within a day</span>
            </p>
          </div>

          <p className="mt-2 max-w-2xl text-[0.86rem] leading-relaxed">
            {profile?.description || 'Available for freelance projects on Sathi.'}
          </p>

          <div className="mt-3 grid grid-cols-3 divide-x divide-[#0b2318]/10 rounded-2xl bg-[#0b2318]/6 py-2.5 text-center">
            <div>
              <p className="flex items-center justify-center gap-1 font-display text-lg font-extrabold leading-none">
                <Coins size={16} /> {formatNumber(profile?.hourlyRate || 0)}
              </p>
              <p className="mt-0.5 text-[0.6rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Coins / hour</p>
            </div>
            <div>
              <p className="font-display text-lg font-extrabold leading-none">{gigs.length}</p>
              <p className="mt-0.5 text-[0.6rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Active gigs</p>
            </div>
            <div>
              <p className="font-display text-lg font-extrabold leading-none">{formatNumber(user.followersCount)}</p>
              <p className="mt-0.5 text-[0.6rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Followers</p>
            </div>
          </div>

          {(profile?.skills?.length || 0) > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {profile?.skills?.map((skill) => (
                <span key={skill} className="chip chip-cream">
                  {skill}
                </span>
              ))}
            </div>
          )}
        </div>
      </GlassCard>

      <div className="mt-3 flex items-center justify-between">
        <h2 className="section-title text-[1.1rem] text-white">Gigs & packages</h2>
        <span className="text-[0.66rem] font-semibold text-white/70">{gigs.length} available</span>
      </div>

      <div className="mt-2 space-y-2">
        {!gigs.length && (
          <EmptyState
            icon={<Briefcase size={22} />}
            title={isSelf ? 'You have no gigs yet' : 'No gigs available'}
            description={
              isSelf
                ? 'Add a package so clients can order your work directly.'
                : 'Message this freelancer to discuss a custom project.'
            }
            action={
              isSelf ? (
                <Link to="/settings/freelancer" className="btn btn-primary">
                  <Plus size={14} /> Create a gig
                </Link>
              ) : (
                <Button onClick={message}>
                  <MessageCircle size={14} /> Message {user.name.split(' ')[0]}
                </Button>
              )
            }
          />
        )}

        {gigs.map((gig) => (
          <GlassCard key={gig.id} className="p-3.5">
            <div className="flex items-start gap-2.5">
              <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-gradient-to-br from-[#d9f0e1] to-[#a8d8ba] text-[#1f6b4a]">
                <Briefcase size={19} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="font-display text-[0.95rem] font-bold leading-tight">{gig.title}</p>
                <p className="mt-1 line-clamp-2 text-[0.76rem] leading-snug text-[var(--ink-soft)]">{gig.description}</p>
                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <span className="flex items-center gap-0.5 rounded-full bg-[#0b2318]/7 px-2 py-0.5 text-[0.62rem] font-semibold text-[var(--ink-soft)]">
                    <CalendarClock size={10} /> {gig.deliveryDays} day delivery
                  </span>
                  {gig.skills.split(',').filter(Boolean).slice(0, 3).map((skill) => (
                    <span key={skill} className="rounded-full bg-white/40 px-2 py-0.5 text-[0.6rem] font-semibold">
                      {skill}
                    </span>
                  ))}
                  {gig.status === 'draft' && <span className="status-pill status-pending">Draft</span>}
                </div>
              </div>
              <div className="flex-none text-right">
                <p className="flex items-center justify-end gap-1 font-display text-[1rem] font-extrabold text-[#0f6b46]">
                  <Coins size={13} /> {formatNumber(gig.priceCoins || Math.max(1, Math.round(gig.price / COIN_NPR_RATE)))}
                </p>
                <p className="text-[0.58rem] font-semibold text-[var(--ink-muted)]">
                  ≈ {formatNpr(gig.priceNpr ?? gig.price)} in coins
                </p>
                {isSelf ? (
                  <Link to="/settings/freelancer" className="btn btn-soft mt-1.5 px-2.5 py-1.5 text-[0.68rem]">
                    Manage
                  </Link>
                ) : (
                  <Button size="sm" className="mt-1.5 px-2.5 py-1.5 text-[0.68rem]" onClick={() => openOrder(gig)}>
                    Order
                  </Button>
                )}
              </div>
            </div>
          </GlassCard>
        ))}
      </div>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <GlassCard className="p-4">
          <h3 className="section-title mb-2 text-[0.98rem]">How ordering works</h3>
          <ol className="space-y-1.5 text-[0.74rem] leading-snug text-[var(--ink-soft)]">
            <li className="flex gap-2"><span className="font-bold text-[#0f6b46]">1.</span> Order the gig with coins. They are held in escrow, not paid yet.</li>
            <li className="flex gap-2"><span className="font-bold text-[#0f6b46]">2.</span> The freelancer delivers within the listed days.</li>
            <li className="flex gap-2"><span className="font-bold text-[#0f6b46]">3.</span> Accept the delivery to release the coins to the freelancer.</li>
          </ol>
        </GlassCard>
        <GlassCard className="p-4">
          <h3 className="section-title mb-2 text-[0.98rem]">Buyer protection</h3>
          <ul className="space-y-1.5 text-[0.74rem] leading-snug text-[var(--ink-soft)]">
            <li className="flex items-start gap-1.5"><ShieldCheck size={13} className="mt-0.5 flex-none text-[#0f6b46]" /> Coins stay in escrow until you accept the work.</li>
            <li className="flex items-start gap-1.5"><CheckCircle2 size={13} className="mt-0.5 flex-none text-[#0f6b46]" /> Cancel before delivery for a full refund.</li>
            <li className="flex items-start gap-1.5"><Wallet size={13} className="mt-0.5 flex-none text-[#0f6b46]" /> If something is wrong, open a dispute for Sathi review.</li>
          </ul>
        </GlassCard>
      </div>

      <Modal
        open={Boolean(orderGig)}
        onClose={() => {
          if (!createOrder.isPending) setOrderGig(null);
        }}
        title="Order this gig"
        description={orderGig ? `${orderGig.title} · ${orderGig.deliveryDays} day delivery` : undefined}
        footer={
          <div className="flex gap-2">
            <Button variant="soft" className="flex-1" disabled={createOrder.isPending} onClick={() => setOrderGig(null)}>
              Cancel
            </Button>
            <Button
              className="flex-1"
              loading={createOrder.isPending}
              disabled={myCoins < orderCoins}
              onClick={submitOrder}
            >
              <Coins size={15} /> Pay {orderCoins.toLocaleString()} coins
            </Button>
          </div>
        }
      >
        <div className="rounded-2xl bg-white/40 p-3 text-[0.78rem]">
          <div className="flex justify-between gap-2">
            <span className="text-[var(--ink-muted)]">Gig price</span>
            <span className="font-semibold">{orderCoins.toLocaleString()} coins</span>
          </div>
          <div className="mt-1 flex justify-between gap-2">
            <span className="text-[var(--ink-muted)]">Reference value</span>
            <span className="font-semibold">≈ {formatNpr(orderCoins * COIN_NPR_RATE)}</span>
          </div>
          <div className="mt-1 flex justify-between gap-2">
            <span className="text-[var(--ink-muted)]">Your balance</span>
            <span className="font-semibold">{myCoins.toLocaleString()} coins</span>
          </div>
          <p className="mt-2 text-[0.66rem] leading-snug text-[var(--ink-muted)]">
            Coins are held by Sathi and released to the freelancer only when you accept the delivery. You can
            cancel before delivery for a full refund.
          </p>
          {myCoins < orderCoins && (
            <p className="mt-2 rounded-xl bg-[#d94c4c]/10 px-2.5 py-2 text-[0.7rem] font-semibold text-[#8f2020]">
              You need {(orderCoins - myCoins).toLocaleString()} more coins.{' '}
              <Link to="/gifts" className="underline">
                Get coins
              </Link>
            </p>
          )}
        </div>
        <Field label="Brief for the freelancer" className="mt-3" hint="Optional. Share links, deadlines or files you already have.">
          <textarea
            value={orderNote}
            onChange={(event) => setOrderNote(event.target.value.slice(0, 500))}
            rows={3}
            className="field resize-none"
            placeholder="What do you need delivered? Any specific style, length or references?"
          />
        </Field>
      </Modal>

      <p className="mt-4 text-center text-[0.64rem] text-white/60">
        Member since {user.createdAt ? formatDate(user.createdAt) : '—'} · @{user.handle}
      </p>
    </div>
  );
}
