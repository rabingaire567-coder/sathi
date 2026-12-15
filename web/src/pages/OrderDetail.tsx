import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Coins,
  Download,
  FileText,
  Package,
  ShieldCheck,
  Truck,
  XCircle,
} from 'lucide-react';
import {
  Avatar,
  Button,
  EmptyState,
  GlassCard,
  InfoBanner,
  PageLoader,
} from '../components/ui';
import {
  useCancelOrder,
  useConfirmOrder,
  useDisputeOrder,
  useOrder,
  useReceiveOrder,
  useShipOrder,
} from '../lib/queries';
import type { MarketOrder } from '../lib/types';
import { cn, formatNpr, mediaUrl, timeAgo } from '../lib/utils';
import { toast } from '../store/toast';

const statusTone: Record<string, string> = {
  pending: 'status-pending',
  confirmed: 'status-active',
  shipped: 'status-active',
  delivered: 'status-completed',
  cancelled: 'status-muted',
  refunded: 'status-muted',
  disputed: 'status-rejected',
};

const statusCopy: Record<string, string> = {
  pending: 'Waiting for the seller to confirm.',
  confirmed: 'The seller confirmed your order and is preparing it.',
  shipped: 'On the way. Confirm when the item arrives.',
  delivered: 'Delivered and paid. Escrow has been released.',
  cancelled: 'Cancelled. The coins went back to the buyer.',
  refunded: 'Refunded by the Sathi team.',
  disputed: 'Under review. Escrow is on hold until support resolves it.',
};

function coinLabel(value: number) {
  return `${value.toLocaleString()} coins`;
}

export default function OrderDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const order = useOrder(id);
  const confirm = useConfirmOrder();
  const ship = useShipOrder();
  const receive = useReceiveOrder();
  const cancel = useCancelOrder();
  const dispute = useDisputeOrder();

  const busy =
    confirm.isPending || ship.isPending || receive.isPending || cancel.isPending || dispute.isPending;

  if (order.isLoading) return <PageLoader label="Loading order" />;

  if (order.isError || !order.data) {
    return (
      <EmptyState
        title="Order not found"
        description="You can only see orders you bought or sold."
        action={
          <Link to="/marketplace" className="btn btn-primary">
            Back to marketplace
          </Link>
        }
      />
    );
  }

  const data = order.data.order;
  const product = data.product;
  const digital = Boolean(data.digital);
  const canDownload = Boolean(data.canDownload && product?.fileUrl);
  const statusMessage = digital
    ? {
        pending: 'Waiting for the seller to confirm.',
        confirmed: 'Payment received. Your download is ready below.',
        shipped: data.role === 'buyer'
          ? 'Payment is in escrow. Download your file below, then confirm receipt to release the coins.'
          : 'The buyer has paid. Coins are held in escrow until they confirm receipt.',
        delivered: 'Receipt confirmed and completed. Escrow has been released.',
        cancelled: 'Cancelled. The coins went back to the buyer.',
        refunded: 'Refunded by the Sathi team.',
        disputed: 'Under review. Escrow is on hold until support resolves it.',
      }[data.status]
    : statusCopy[data.status];

  const run = async (
    action: () => Promise<{ order: MarketOrder; releasedCoins?: number; refundedCoins?: number }>,
    success: string,
  ) => {
    try {
      await action();
      toast.success(success);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <div className="animate-fade-up">
      <button
        onClick={() => navigate(-1)}
        className="mb-3 flex items-center gap-1 text-[0.72rem] font-bold text-white/80 hover:text-white"
      >
        <ArrowLeft size={14} /> Back to orders
      </button>

      <GlassCard strong className="p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[0.66rem] font-extrabold uppercase tracking-wide text-[var(--ink-muted)]">
              Order #{data.id.slice(-8)}
            </p>
            <h1 className="mt-0.5 font-display text-[1.25rem] font-extrabold leading-tight">
              {data.productTitle || product?.title || 'Marketplace order'}
            </h1>
            <p className="mt-1 text-[0.7rem] text-[var(--ink-muted)]">
              {data.role === 'buyer' ? 'You are buying' : 'You are selling'} · {timeAgo(data.createdAt)}
            </p>
          </div>
          <span className={cn('status-pill capitalize', statusTone[data.status] || 'status-muted')}>
            {data.status}
          </span>
        </div>

        <p className="mt-2 flex items-center gap-1.5 font-display text-[1.3rem] font-extrabold text-[#0f6b46]">
          <Coins size={20} /> {coinLabel(data.amountCoins)}
        </p>
        <p className="text-[0.68rem] text-[var(--ink-muted)]">
          {data.quantity} × {coinLabel(data.unitCoins)} ≈ {formatNpr(data.amountCoins * 3.4)}
          {digital ? ' · Digital download' : ''}
        </p>

        <p className="mt-2 rounded-xl bg-white/40 px-3 py-2 text-[0.74rem] font-medium">
          {statusMessage || ''}
        </p>

        <div className="mt-3 flex flex-wrap gap-2">
          {canDownload && (
            <a
              href={mediaUrl(product?.fileUrl || '')}
              download={product?.fileName || undefined}
              target="_blank"
              rel="noreferrer"
              className="btn btn-primary"
            >
              <Download size={15} /> {data.role === 'buyer' ? 'Download file' : 'Download product file'}
            </a>
          )}
          {data.canConfirm && (
            <Button
              disabled={busy}
              loading={confirm.isPending}
              onClick={() => run(() => confirm.mutateAsync(data.id), 'Order confirmed.')}
            >
              <CheckCircle2 size={15} /> Confirm order
            </Button>
          )}
          {data.canShip && (
            <Button
              disabled={busy}
              loading={ship.isPending}
              onClick={() => run(() => ship.mutateAsync(data.id), 'Marked as shipped.')}
            >
              <Truck size={15} /> Mark shipped
            </Button>
          )}
          {data.canReceive && (
            <Button
              disabled={busy}
              loading={receive.isPending}
              onClick={() =>
                run(
                  () => receive.mutateAsync(data.id),
                  digital
                    ? 'Receipt confirmed. Coins released to the seller.'
                    : 'Delivery confirmed. Coins released to the seller.',
                )
              }
            >
              <CheckCircle2 size={15} /> {digital ? 'Confirm receipt' : 'Confirm delivery'}
            </Button>
          )}
          {data.canDispute && (
            <Button
              variant="soft"
              disabled={busy}
              loading={dispute.isPending}
              onClick={() => {
                if (!window.confirm('Open a dispute? Escrow stays on hold until support reviews it.')) return;
                run(() => dispute.mutateAsync(data.id), 'Dispute opened. Support will review it.');
              }}
            >
              <AlertTriangle size={15} /> Open dispute
            </Button>
          )}
          {data.canCancel && (
            <Button
              variant="white"
              disabled={busy}
              loading={cancel.isPending}
              onClick={() => {
                if (!window.confirm('Cancel this order? The coins go back to the buyer.')) return;
                run(() => cancel.mutateAsync(data.id), 'Order cancelled and refunded.');
              }}
            >
              <XCircle size={15} /> Cancel
            </Button>
          )}
        </div>
      </GlassCard>

      <div className="mt-3 grid gap-3 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-3">
          <GlassCard className="p-4">
            <h2 className="section-title mb-2 text-[1.02rem]">Progress</h2>
            <ol className="space-y-2.5">
              <Step label={digital ? 'Order placed & paid' : 'Order placed'} time={data.createdAt} done />
              {digital ? (
                <>
                  <Step
                    label="File unlocked for download"
                    time={data.shippedAt}
                    done={Boolean(data.shippedAt && data.status !== 'pending' && data.status !== 'confirmed')}
                  />
                  <Step
                    label="Receipt confirmed & escrow released"
                    time={data.deliveredAt || data.escrowReleasedAt}
                    done={data.status === 'delivered' || Boolean(data.deliveredAt)}
                  />
                </>
              ) : (
                <>
                  <Step label="Seller confirmed" time={data.confirmedAt} done={Boolean(data.confirmedAt)} />
                  <Step label="Shipped" time={data.shippedAt} done={Boolean(data.shippedAt)} />
                  <Step
                    label="Delivered & escrow released"
                    time={data.deliveredAt}
                    done={Boolean(data.deliveredAt)}
                  />
                </>
              )}
              {data.cancelledAt && <Step label="Cancelled" time={data.cancelledAt} done />}
              {data.refundedAt && <Step label="Refunded" time={data.refundedAt} done />}
            </ol>
          </GlassCard>

          {(data.note || (data.address && !digital)) && (
            <GlassCard className="p-4">
              <h2 className="section-title mb-2 text-[1.02rem]">
                {digital ? 'Order note' : 'Delivery details'}
              </h2>
              {data.address && !digital && (
                <p className="whitespace-pre-wrap text-[0.8rem] leading-relaxed">{data.address}</p>
              )}
              {data.note && (
                <p className="mt-2 rounded-xl bg-white/40 px-3 py-2 text-[0.76rem]">{data.note}</p>
              )}
            </GlassCard>
          )}

          <InfoBanner tone="info">
            <span className="flex items-center gap-1.5 font-semibold">
              <ShieldCheck size={14} /> How escrow works
            </span>
            <p className="mt-1 text-[0.7rem] opacity-90">
              {digital
                ? "The buyer's coins are held by Sathi when the order is placed. The file unlocks immediately, and the seller is paid only after the buyer confirms receipt. A dispute freezes the coins for admin review."
                : "The buyer's coins are held by Sathi when the order is placed. The seller receives them only after the buyer confirms delivery. A dispute freezes the coins for admin review."}
            </p>
          </InfoBanner>
        </div>

        <div className="space-y-3">
          {product && (
            <GlassCard className="p-4">
              <h2 className="section-title mb-2 text-[1.02rem]">Item</h2>
              <Link to={`/marketplace/${product.id}`} className="flex items-center gap-2.5">
                {product.image ? (
                  <img src={mediaUrl(product.image)} alt="" className="h-14 w-14 flex-none rounded-xl object-cover" />
                ) : (
                  <span className="flex h-14 w-14 flex-none items-center justify-center rounded-xl bg-white/40">
                    <Package size={20} />
                  </span>
                )}
                <span className="min-w-0">
                  <span className="block truncate text-[0.84rem] font-bold">{product.title}</span>
                  <span className="block text-[0.68rem] text-[var(--ink-muted)]">
                    {product.digital ? (
                      <span className="inline-flex items-center gap-1">
                        <FileText size={11} /> Digital download · Instant
                      </span>
                    ) : (
                      <>
                        {product.condition} · {product.location || 'Nepal'}
                      </>
                    )}
                  </span>
                  <span className="mt-0.5 flex items-center gap-1 text-[0.74rem] font-extrabold text-[#0f6b46]">
                    <Coins size={11} /> {product.priceCoins.toLocaleString()}
                  </span>
                </span>
              </Link>
            </GlassCard>
          )}

          <GlassCard className="p-4">
            <h2 className="section-title mb-2 text-[1.02rem]">
              {data.role === 'buyer' ? 'Seller' : 'Buyer'}
            </h2>
            {data.role === 'buyer' && product ? (
              <div className="flex items-center gap-2.5">
                <Avatar src={product.seller.avatar} name={product.seller.name} size="sm" verified={product.seller.verified} />
                <div className="min-w-0">
                  <Link to={`/u/${product.seller.handle}`} className="block truncate text-[0.82rem] font-bold hover:underline">
                    {product.seller.name}
                  </Link>
                  <p className="truncate text-[0.66rem] text-[var(--ink-muted)]">@{product.seller.handle}</p>
                </div>
              </div>
            ) : data.buyer ? (
              <div className="flex items-center gap-2.5">
                <Avatar src={data.buyer.avatar} name={data.buyer.name} size="sm" verified={data.buyer.verified} />
                <div className="min-w-0">
                  <Link to={`/u/${data.buyer.handle}`} className="block truncate text-[0.82rem] font-bold hover:underline">
                    {data.buyer.name}
                  </Link>
                  <p className="truncate text-[0.66rem] text-[var(--ink-muted)]">@{data.buyer.handle}</p>
                </div>
              </div>
            ) : null}
          </GlassCard>

          <GlassCard className="p-4">
            <h2 className="section-title mb-2 text-[1.02rem]">Payment</h2>
            <dl className="space-y-1.5 text-[0.76rem]">
              <div className="flex justify-between gap-2"><dt className="text-[var(--ink-muted)]">Held in escrow</dt><dd className="font-semibold">{coinLabel(data.amountCoins)}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-[var(--ink-muted)]">Seller receives</dt><dd className="font-semibold">{coinLabel(data.sellerCoins)}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-[var(--ink-muted)]">Sathi fee</dt><dd className="font-semibold">{coinLabel(data.feeCoins)}</dd></div>
            </dl>
          </GlassCard>
        </div>
      </div>
    </div>
  );
}

function Step({ label, time, done }: { label: string; time?: string | null; done?: boolean }) {
  return (
    <li className="flex items-start gap-2.5">
      <span
        className={cn(
          'mt-0.5 flex h-5 w-5 flex-none items-center justify-center rounded-full border',
          done
            ? 'border-[#0f6b46] bg-[#0f6b46] text-white'
            : 'border-[#0b2318]/20 bg-white/40 text-transparent',
        )}
      >
        <CheckCircle2 size={12} />
      </span>
      <span className="min-w-0">
        <span className={cn('block text-[0.78rem] font-semibold', !done && 'text-[var(--ink-muted)]')}>
          {label}
        </span>
        {time && <span className="block text-[0.64rem] text-[var(--ink-muted)]">{timeAgo(time)}</span>}
      </span>
    </li>
  );
}
