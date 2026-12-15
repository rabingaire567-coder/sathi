import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle,
  Briefcase,
  CheckCircle2,
  Clock,
  Coins,
  Package,
  ShieldCheck,
  Truck,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  Avatar,
  Button,
  EmptyState,
  Field,
  GlassCard,
  InfoBanner,
  Modal,
  PageHeader,
  PageLoader,
  Tabs,
} from '../components/ui';
import { useGigOrderAction, useGigOrders } from '../lib/queries';
import type { GigOrder } from '../lib/types';
import { cn, formatNpr, timeAgo } from '../lib/utils';
import { toast } from '../store/toast';

const statusTone: Record<string, string> = {
  in_progress: 'status-active',
  delivered: 'status-pending',
  completed: 'status-completed',
  cancelled: 'status-muted',
  disputed: 'status-rejected',
  refunded: 'status-muted',
};

const statusLabel: Record<string, string> = {
  in_progress: 'In progress',
  delivered: 'Delivered',
  completed: 'Completed',
  cancelled: 'Cancelled',
  disputed: 'Disputed',
  refunded: 'Refunded',
};

const statusCopy: Record<string, string> = {
  in_progress:
    'Coins are held in escrow. The freelancer is working on your order — you can cancel for a full refund before delivery.',
  delivered:
    'The freelancer marked this delivered. Review the work, then accept to release the coins — or open a dispute if something is wrong.',
  completed: 'Accepted and completed. The escrow coins were released to the freelancer.',
  cancelled: 'Cancelled. The escrow coins were refunded to the buyer.',
  disputed: 'Under review. Escrow is on hold until the Sathi team resolves the dispute.',
  refunded: 'Refunded by the Sathi team.',
};

export default function FreelancerOrders() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'sales' ? 'sales' : 'purchases';
  const orders = useGigOrders();
  const action = useGigOrderAction();
  const [deliverOrder, setDeliverOrder] = useState<GigOrder | null>(null);
  const [deliveryNote, setDeliveryNote] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);

  if (orders.isLoading) return <PageLoader label="Loading gig orders" />;
  if (orders.isError) {
    return (
      <EmptyState
        icon={<AlertTriangle size={22} />}
        title="Could not load your orders"
        description={(orders.error as Error).message}
        action={
          <Button onClick={() => orders.refetch()}>
            Try again
          </Button>
        }
      />
    );
  }

  const purchases = orders.data?.purchases || [];
  const sales = orders.data?.sales || [];
  const list = tab === 'sales' ? sales : purchases;

  const run = async (
    order: GigOrder,
    act: 'deliver' | 'complete' | 'cancel' | 'dispute',
    body?: Record<string, unknown>,
  ) => {
    setBusyId(order.id);
    try {
      const result = await action.mutateAsync({ id: order.id, action: act, body });
      if (act === 'deliver') {
        toast.success('Delivery submitted. The buyer has been asked to review and accept.');
        setDeliverOrder(null);
        setDeliveryNote('');
      } else if (act === 'complete') {
        toast.success(
          `${(result.releasedCoins ?? order.sellerCoins).toLocaleString()} coins were released to the freelancer.`,
        );
      } else if (act === 'cancel') {
        toast.success(
          `${(result.refundedCoins ?? order.coins).toLocaleString()} coins were refunded to the buyer.`,
        );
      } else if (act === 'dispute') {
        toast.success('Dispute opened. Escrow is on hold while Sathi reviews it.');
      }
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusyId(null);
    }
  };

  const submitDelivery = async () => {
    if (!deliverOrder) return;
    await run(deliverOrder, 'deliver', { note: deliveryNote.trim() || undefined });
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Gig orders"
        subtitle="Orders you placed as a client and orders clients placed with you — all paid in coins with escrow protection."
        back
        onBack={() => navigate(-1)}
        action={
          <Link to="/freelancer/studio" className="btn btn-cream px-3 py-2 text-[0.72rem]">
            <Briefcase size={14} /> Freelancer studio
          </Link>
        }
      />

      <Tabs
        className="mb-3"
        value={tab}
        onChange={(key) => setParams(key === 'purchases' ? {} : { tab: key })}
        items={[
          { key: 'purchases', label: 'My purchases', badge: purchases.length, icon: <Package size={14} /> },
          { key: 'sales', label: 'My sales', badge: sales.length, icon: <Wallet size={14} /> },
        ]}
      />

      {!list.length ? (
        <EmptyState
          icon={tab === 'sales' ? <Wallet size={22} /> : <Package size={22} />}
          title={tab === 'sales' ? 'No gig sales yet' : 'No gig orders yet'}
          description={
            tab === 'sales'
              ? 'Publish clear gig packages from your studio. When a client orders, their coins are held in escrow until you deliver and they accept.'
              : 'Find a freelancer, pick a gig and order with coins. Your coins stay in escrow until you accept the delivery.'
          }
          action={
            tab === 'sales' ? (
              <Link to="/freelancer/studio" className="btn btn-primary">
                <Briefcase size={15} /> Open freelancer studio
              </Link>
            ) : (
              <Link to="/freelancers" className="btn btn-primary">
                Browse freelancers
              </Link>
            )
          }
        />
      ) : (
        <div className="space-y-2.5">
          {list.map((order) => {
            const other = tab === 'sales' ? order.buyer : order.seller;
            const busy = busyId === order.id && action.isPending;
            return (
              <GlassCard key={order.id} className="p-4">
                <div className="flex items-start gap-3">
                  {other ? (
                    <Link to={`/u/${other.handle}`} className="flex-none">
                      <Avatar src={other.avatar} name={other.name} size="md" verified={other.verified} />
                    </Link>
                  ) : (
                    <span className="flex h-10 w-10 flex-none items-center justify-center rounded-full bg-[#0b2318]/8">
                      <Briefcase size={17} />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-[0.9rem] font-bold">
                          {order.gig?.title || 'Gig order'}
                        </p>
                        <p className="mt-0.5 text-[0.68rem] text-[var(--ink-muted)]">
                          {other ? (
                            <>
                              {tab === 'sales' ? 'Client' : 'Freelancer'}:{' '}
                              <Link to={`/u/${other.handle}`} className="font-semibold hover:underline">
                                {other.name}
                              </Link>{' '}
                              ·{' '}
                            </>
                          ) : null}
                          {timeAgo(order.createdAt)}
                        </p>
                      </div>
                      <span className={cn('status-pill flex-none', statusTone[order.status] || 'status-muted')}>
                        {statusLabel[order.status] || order.status}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.7rem]">
                      <span className="flex items-center gap-1 font-bold text-[#0f6b46]">
                        <Coins size={13} /> {order.coins.toLocaleString()} coins
                      </span>
                      <span className="text-[var(--ink-muted)]">≈ {formatNpr(order.priceNpr || order.coins * 3.4)}</span>
                      {tab === 'sales' && (
                        <span className="text-[var(--ink-muted)]">
                          You receive {(order.sellerCoins || order.coins).toLocaleString()} coins · 0% fee
                        </span>
                      )}
                      {order.gig?.deliveryDays ? (
                        <span className="flex items-center gap-1 text-[var(--ink-muted)]">
                          <Clock size={12} /> {order.gig.deliveryDays} day delivery
                        </span>
                      ) : null}
                    </div>

                    <p className="mt-2 rounded-xl bg-white/40 px-3 py-2 text-[0.72rem] leading-snug">
                      {statusCopy[order.status] || ''}
                    </p>

                    {order.note && (
                      <div className="mt-2 rounded-xl bg-[#0b2318]/4 px-3 py-2">
                        <p className="text-[0.6rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">
                          Brief from client
                        </p>
                        <p className="mt-0.5 whitespace-pre-wrap text-[0.74rem] leading-snug">{order.note}</p>
                      </div>
                    )}

                    {order.deliveryNote && (
                      <div className="mt-2 rounded-xl bg-[#2f8b5e]/10 px-3 py-2">
                        <p className="text-[0.6rem] font-bold uppercase tracking-wide text-[#1f6b4a]">
                          Delivery note
                        </p>
                        <p className="mt-0.5 whitespace-pre-wrap text-[0.74rem] leading-snug">{order.deliveryNote}</p>
                      </div>
                    )}

                    {(order.canDeliver || order.canComplete || order.canCancel || order.canDispute) && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {order.canDeliver && (
                          <Button
                            size="sm"
                            loading={busy}
                            onClick={() => {
                              setDeliveryNote('');
                              setDeliverOrder(order);
                            }}
                          >
                            <Truck size={14} /> Mark as delivered
                          </Button>
                        )}
                        {order.canComplete && (
                          <Button
                            size="sm"
                            loading={busy}
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Accept this delivery and release ${order.coins.toLocaleString()} coins to ${order.seller?.name || 'the freelancer'}?`,
                                )
                              ) {
                                void run(order, 'complete');
                              }
                            }}
                          >
                            <CheckCircle2 size={14} /> Accept & release coins
                          </Button>
                        )}
                        {order.canDispute && (
                          <Button
                            size="sm"
                            variant="soft"
                            loading={busy}
                            onClick={() => {
                              if (
                                window.confirm(
                                  'Open a dispute? The escrow coins stay on hold while the Sathi team reviews the order.',
                                )
                              ) {
                                void run(order, 'dispute');
                              }
                            }}
                          >
                            <ShieldCheck size={14} /> Open dispute
                          </Button>
                        )}
                        {order.canCancel && (
                          <Button
                            size="sm"
                            variant="soft"
                            loading={busy}
                            onClick={() => {
                              if (
                                window.confirm(
                                  `Cancel this order? ${order.coins.toLocaleString()} escrow coins will be refunded to the buyer.`,
                                )
                              ) {
                                void run(order, 'cancel');
                              }
                            }}
                          >
                            <XCircle size={14} /> Cancel order
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}

      <InfoBanner tone="info" className="mt-4">
        <span className="flex items-center gap-1.5 font-semibold">
          <ShieldCheck size={14} /> How gig escrow works
        </span>
        <p className="mt-1 text-[0.7rem] opacity-90">
          When a client orders, their coins leave their wallet and are held by Sathi. The freelancer delivers the
          work, the client accepts, and the full amount minus 0% fee (100% to the freelancer) is released. Cancel
          before delivery for a full refund, or open a dispute after delivery for admin review.
        </p>
      </InfoBanner>

      <Modal
        open={Boolean(deliverOrder)}
        onClose={() => {
          if (!action.isPending) setDeliverOrder(null);
        }}
        title="Submit delivery"
        description={
          deliverOrder
            ? `${deliverOrder.gig?.title || 'Gig order'} · ${deliverOrder.coins.toLocaleString()} coins in escrow`
            : undefined
        }
        footer={
          <div className="flex gap-2">
            <Button
              variant="soft"
              className="flex-1"
              disabled={action.isPending}
              onClick={() => setDeliverOrder(null)}
            >
              Cancel
            </Button>
            <Button
              className="flex-1"
              loading={action.isPending}
              disabled={deliveryNote.trim().length < 2}
              onClick={submitDelivery}
            >
              <CheckCircle2 size={15} /> Mark delivered
            </Button>
          </div>
        }
      >
        <Field
          label="Delivery note"
          hint="Tell the client what you delivered and where to find it. Links, file notes, revision details."
        >
          <textarea
            value={deliveryNote}
            onChange={(event) => setDeliveryNote(event.target.value.slice(0, 1000))}
            rows={4}
            className="field resize-none"
            placeholder="Finished the 60-second reel. Drive folder link: … Includes 2 revisions as agreed."
            maxLength={1000}
          />
        </Field>
        <p className="mt-2 text-[0.68rem] leading-snug text-[var(--ink-muted)]">
          After you submit delivery, the client reviews the work and accepts to release the escrow coins. If the
          client does nothing, you can message them from their profile.
        </p>
      </Modal>
    </div>
  );
}
