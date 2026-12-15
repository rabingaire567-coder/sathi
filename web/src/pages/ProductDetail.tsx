import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Coins,
  Download,
  FileText,
  Flag,
  MapPin,
  MessageCircle,
  Package,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Truck,
} from 'lucide-react';
import {
  Avatar,
  Button,
  EmptyState,
  Field,
  GlassCard,
  InfoBanner,
  Modal,
  PageLoader,
  VerifiedBadge,
} from '../components/ui';
import {
  useCreateOrder,
  useFollow,
  useMe,
  useProduct,
  useReportProduct,
  useStartConversation,
} from '../lib/queries';
import { copyText, formatNpr, mediaUrl, timeAgo } from '../lib/utils';
import { toast } from '../store/toast';

function coinsLabel(value: number) {
  return `${value.toLocaleString()} coins`;
}

const reportReasons = [
  { value: 'scam', label: 'Scam or fraud' },
  { value: 'counterfeit', label: 'Counterfeit item' },
  { value: 'prohibited', label: 'Prohibited item' },
  { value: 'wrong_category', label: 'Wrong category' },
  { value: 'other', label: 'Something else' },
];

export default function ProductDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const product = useProduct(id);
  const follow = useFollow();
  const start = useStartConversation();
  const createOrder = useCreateOrder();
  const report = useReportProduct();
  const me = useMe();

  const [orderOpen, setOrderOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [quantity, setQuantity] = useState('1');
  const [address, setAddress] = useState('');
  const [note, setNote] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => crypto.randomUUID());
  const [reportReason, setReportReason] = useState('scam');
  const [reportDetails, setReportDetails] = useState('');

  if (product.isLoading) return <PageLoader label="Loading listing" />;

  if (product.isError || !product.data) {
    return (
      <EmptyState
        title="Listing not found"
        description="This item may have been sold or removed by the seller."
        action={
          <Link to="/marketplace" className="btn btn-primary">
            Back to marketplace
          </Link>
        }
      />
    );
  }

  const data = product.data.product;
  const similar = product.data.similar || [];
  const purchased = Boolean(product.data.purchased);
  const isDigital = Boolean(data.digital);
  const canDownload = Boolean(isDigital && data.canDownload && data.fileUrl);
  const sold = data.status !== 'active' || data.stock < 1;
  const isMine = Boolean(data.mine);
  const qty = isDigital ? 1 : Math.max(1, Math.min(data.stock || 1, Number(quantity) || 1));
  const totalCoins = data.priceCoins * qty;
  const myCoins = me.data?.user.coins ?? 0;
  const hasEnoughCoins = myCoins >= totalCoins;

  const message = async () => {
    try {
      const result = await start.mutateAsync(data.seller.id);
      navigate(`/messages/${result.conversationId}`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const share = async () => {
    const url = `${window.location.origin}/marketplace/${data.id}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: data.title,
          text: `${data.title} — ${coinsLabel(data.priceCoins)}`,
          url,
        });
        return;
      } catch {
        // cancelled
      }
    }
    const copied = await copyText(url);
    toast[copied ? 'success' : 'error'](copied ? 'Listing link copied.' : 'Could not copy the link.');
  };

  const buy = async () => {
    try {
      const result = await createOrder.mutateAsync({
        productId: data.id,
        quantity: isDigital ? 1 : qty,
        address: isDigital ? 'Digital download' : address.trim() || undefined,
        note: note.trim() || undefined,
        idempotencyKey,
      });
      toast.success(result.message || 'Coins are held in escrow until you receive the item.');
      setOrderOpen(false);
      setQuantity('1');
      setAddress('');
      setNote('');
      setIdempotencyKey(crypto.randomUUID());
      if (result.order?.id) navigate(`/marketplace/orders/${result.order.id}`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const sendReport = async () => {
    try {
      const result = await report.mutateAsync({
        id: data.id,
        reason: reportReason,
        details: reportDetails.trim() || undefined,
      });
      toast.success(result.message || 'Report sent to the Sathi trust & safety team.');
      setReportOpen(false);
      setReportDetails('');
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
        <ArrowLeft size={14} /> Back to marketplace
      </button>

      <GlassCard strong className="overflow-hidden p-0">
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-[#0b2318]/8 sm:aspect-[16/9]">
          {data.image ? (
            <img src={mediaUrl(data.image)} alt={data.title} className="h-full w-full object-cover" />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-[var(--ink-muted)]">
              <Package size={54} />
            </span>
          )}
          <div className="absolute left-3 top-3 flex gap-1.5">
            <span className="rounded-full bg-[#0b2318]/70 px-2.5 py-1 text-[0.62rem] font-extrabold uppercase tracking-wide text-white backdrop-blur">
              {isDigital ? 'Digital' : data.condition}
            </span>
            <span className="rounded-full bg-white/80 px-2.5 py-1 text-[0.62rem] font-extrabold uppercase tracking-wide text-[var(--ink)] backdrop-blur">
              {data.category}
            </span>
          </div>
          {sold && (
            <div className="absolute inset-0 flex items-center justify-center bg-[#0b2318]/55">
              <span className="rotate-[-6deg] rounded-2xl border-2 border-white/80 px-5 py-2 font-display text-xl font-extrabold uppercase tracking-widest text-white">
                {data.status === 'active' ? 'Sold out' : data.status}
              </span>
            </div>
          )}
        </div>

        <div className="p-4">
          <h1 className="font-display text-[1.35rem] font-extrabold leading-tight">{data.title}</h1>
          <p className="mt-1 flex items-center gap-1.5 font-display text-[1.5rem] font-extrabold text-[#0f6b46]">
            <Coins size={22} /> {coinsLabel(data.priceCoins)}
          </p>
          <p className="text-[0.7rem] font-semibold text-[var(--ink-muted)]">
            ≈ {formatNpr(data.priceNpr ?? data.price)} · paid in coins
          </p>
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.68rem] text-[var(--ink-muted)]">
            <span className="flex items-center gap-1"><MapPin size={11} /> {data.location || (isDigital ? 'Instant download' : 'Nepal')}</span>
            <span className="flex items-center gap-1"><Tag size={11} /> Listed {timeAgo(data.createdAt)}</span>
            <span className="flex items-center gap-1">
              <ShoppingBag size={11} /> {sold ? 'Sold out' : isDigital ? `${data.stock} copies available` : `${data.stock} in stock`}
            </span>
          </p>

          {isDigital && data.fileName && (
            <p className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#0b2318]/7 px-2.5 py-1 text-[0.68rem] font-semibold text-[var(--ink-soft)]">
              <FileText size={12} className="flex-none" />
              <span className="truncate">{data.fileName}</span>
              {data.fileSize ? (
                <span className="flex-none text-[var(--ink-muted)]">
                  · {(data.fileSize / (1024 * 1024)).toFixed(2)} MB
                </span>
              ) : null}
            </p>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            {canDownload ? (
              <a
                href={mediaUrl(data.fileUrl || '')}
                download={data.fileName || undefined}
                target="_blank"
                rel="noreferrer"
                className="btn btn-primary"
              >
                <Download size={15} /> {isMine ? 'Download your file' : 'Download your purchase'}
              </a>
            ) : isMine ? (
              <Link to="/marketplace" className="btn btn-soft">
                <Tag size={15} /> Manage your listings
              </Link>
            ) : sold ? (
              <Button variant="soft" disabled>
                <CheckCircle2 size={15} /> This item has been sold
              </Button>
            ) : purchased && isDigital ? (
              <Button variant="soft" onClick={() => navigate('/marketplace/orders')}>
                <ShoppingBag size={15} /> View your order
              </Button>
            ) : (
              <Button onClick={() => setOrderOpen(true)}>
                <Coins size={15} /> {isDigital ? 'Buy & download' : 'Buy with coins'}
              </Button>
            )}
            {!isMine && (
              <Button variant="soft" onClick={message}>
                <MessageCircle size={15} /> Message seller
              </Button>
            )}
            <Button variant="white" onClick={share}>
              <Share2 size={15} /> Share
            </Button>
          </div>

          {isDigital && purchased && (
            <p className="mt-2 flex items-center gap-1.5 text-[0.7rem] font-semibold text-[#145538]">
              <CheckCircle2 size={14} /> You own this product — confirm receipt in your order to release the
              coins to the seller.
            </p>
          )}

          {!isMine && !sold && !purchased && (
            <p className="mt-2 text-[0.68rem] font-semibold text-[var(--ink-muted)]">
              You have {me.isLoading ? '—' : myCoins.toLocaleString()} coins available.
              {!me.isLoading && !hasEnoughCoins && (
                <Link to="/gifts" className="ml-1 font-bold text-[#0f6b46] hover:underline">
                  Get more coins
                </Link>
              )}
            </p>
          )}
        </div>
      </GlassCard>

      <div className="mt-3 grid gap-3 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-3">
          <GlassCard className="p-4">
            <h2 className="section-title mb-2 text-[1.05rem]">Description</h2>
            <p className="whitespace-pre-wrap text-[0.86rem] leading-relaxed">{data.description}</p>
          </GlassCard>

          <GlassCard className="p-4">
            <h2 className="section-title mb-2 text-[1.05rem]">Item details</h2>
            <dl className="space-y-2 text-[0.8rem]">
              <div className="flex justify-between gap-2"><dt className="text-[var(--ink-muted)]">Category</dt><dd className="font-semibold">{data.category}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-[var(--ink-muted)]">Type</dt><dd className="font-semibold">{isDigital ? 'Digital download' : 'Physical item'}</dd></div>
              {!isDigital && (
                <div className="flex justify-between gap-2"><dt className="text-[var(--ink-muted)]">Condition</dt><dd className="font-semibold">{data.condition}</dd></div>
              )}
              <div className="flex justify-between gap-2"><dt className="text-[var(--ink-muted)]">Location</dt><dd className="font-semibold">{data.location || (isDigital ? 'Instant download' : 'Nepal')}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-[var(--ink-muted)]">{isDigital ? 'Copies left' : 'Stock'}</dt><dd className="font-semibold">{data.stock}</dd></div>
              {isDigital && data.fileName && (
                <div className="flex justify-between gap-2"><dt className="text-[var(--ink-muted)]">File</dt><dd className="max-w-[60%] truncate font-semibold">{data.fileName}</dd></div>
              )}
              <div className="flex justify-between gap-2"><dt className="text-[var(--ink-muted)]">Listed</dt><dd className="font-semibold">{timeAgo(data.createdAt)}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-[var(--ink-muted)]">Status</dt><dd className="font-semibold capitalize">{data.status}</dd></div>
            </dl>
          </GlassCard>

          <InfoBanner tone="info">
            <span className="flex items-center gap-1.5 font-semibold">
              <ShieldCheck size={14} /> Coin escrow protects both sides
            </span>
            <ul className="mt-1.5 space-y-1 text-[0.7rem] leading-snug opacity-90">
              <li>• Your coins leave your wallet when you order and are held by Sathi.</li>
              {isDigital ? (
                <>
                  <li>• The file unlocks for download immediately and stays in your orders.</li>
                  <li>• Confirm receipt in your order to release the coins to the seller.</li>
                  <li>• If the file is not what was described, open a dispute before confirming.</li>
                </>
              ) : (
                <>
                  <li>• The seller confirms and ships; you confirm when the item arrives.</li>
                  <li>• Only then are the coins released to the seller.</li>
                  <li>• If something is wrong, open a dispute before confirming delivery.</li>
                </>
              )}
            </ul>
          </InfoBanner>
        </div>

        <div className="space-y-3">
          <GlassCard className="p-4">
            <h2 className="section-title mb-2 text-[1.05rem]">Seller</h2>
            <div className="flex items-center gap-2.5">
              <Link to={`/u/${data.seller.handle}`}>
                <Avatar src={data.seller.avatar} name={data.seller.name} size="md" verified={data.seller.verified} />
              </Link>
              <div className="min-w-0 flex-1">
                <Link to={`/u/${data.seller.handle}`} className="flex items-center gap-1 truncate text-[0.86rem] font-bold hover:underline">
                  {data.seller.name} {data.seller.verified && <VerifiedBadge />}
                </Link>
                <p className="truncate text-[0.68rem] text-[var(--ink-muted)]">@{data.seller.handle}</p>
              </div>
            </div>
            <div className="mt-2.5 flex gap-1.5">
              <Button
                size="sm"
                variant="soft"
                className="flex-1 px-2 py-1.5 text-[0.7rem]"
                loading={follow.isPending}
                onClick={() => follow.mutate(data.seller.id)}
              >
                Follow
              </Button>
              <Button size="sm" variant="cream" className="flex-1 px-2 py-1.5 text-[0.7rem]" onClick={message}>
                Message
              </Button>
            </div>
          </GlassCard>

          <GlassCard className="p-4">
            <h2 className="section-title mb-2 text-[1.05rem]">How buying works</h2>
            <ol className="space-y-1.5 text-[0.74rem] leading-snug text-[var(--ink-soft)]">
              {isDigital ? (
                <>
                  <li className="flex gap-2"><span className="font-bold text-[#0f6b46]">1.</span> Buy with coins. They are held in escrow, not paid yet.</li>
                  <li className="flex gap-2"><span className="font-bold text-[#0f6b46]">2.</span> Download the file straight away from your order.</li>
                  <li className="flex gap-2"><span className="font-bold text-[#0f6b46]">3.</span> Confirm receipt to release the coins to the seller.</li>
                </>
              ) : (
                <>
                  <li className="flex gap-2"><span className="font-bold text-[#0f6b46]">1.</span> Place the order. Coins are held in escrow, not paid yet.</li>
                  <li className="flex gap-2"><span className="font-bold text-[#0f6b46]">2.</span> The seller confirms and ships the item.</li>
                  <li className="flex gap-2"><span className="font-bold text-[#0f6b46]">3.</span> Confirm delivery to release the coins to the seller.</li>
                </>
              )}
            </ol>
            <p className="mt-2 flex items-center gap-1 text-[0.66rem] text-[var(--ink-muted)]">
              {isDigital ? <FileText size={11} /> : <Truck size={11} />}{' '}
              {isDigital ? 'Delivered instantly after payment.' : 'Delivery is arranged directly with the seller.'}
            </p>
          </GlassCard>

          <button
            onClick={() => setReportOpen(true)}
            className="mx-auto flex items-center gap-1 text-[0.68rem] font-bold text-white/70 hover:text-white"
          >
            <Flag size={12} /> Report this listing
          </button>
        </div>
      </div>

      {similar.length > 0 && (
        <div className="mt-5">
          <h2 className="section-title mb-2 text-[1.05rem]">More in {data.category}</h2>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {similar.map((item) => (
              <Link
                key={item.id}
                to={`/marketplace/${item.id}`}
                className="glass card overflow-hidden p-0 transition hover:-translate-y-0.5 hover:bg-white/45"
              >
                <div className="aspect-square overflow-hidden bg-[#0b2318]/6">
                  {item.image ? (
                    <img src={mediaUrl(item.image)} alt={item.title} className="h-full w-full object-cover" loading="lazy" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center text-[var(--ink-muted)]">
                      <Package size={24} />
                    </span>
                  )}
                </div>
                <div className="p-2.5">
                  <p className="line-clamp-2 min-h-[2.2em] text-[0.78rem] font-bold leading-snug">{item.title}</p>
                  <p className="mt-1 flex items-center gap-1 text-[0.8rem] font-extrabold text-[#0f6b46]">
                    <Coins size={12} /> {item.priceCoins.toLocaleString()}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}

      <Modal
        open={orderOpen}
        onClose={() => setOrderOpen(false)}
        title="Buy with coins"
        description={`${data.title} · ${coinsLabel(data.priceCoins)} each`}
        footer={
          <Button
            full
            loading={createOrder.isPending}
            disabled={!me.isLoading && !hasEnoughCoins}
            onClick={buy}
          >
            <Coins size={15} /> {isDigital ? `Pay ${coinsLabel(totalCoins)} & download` : `Hold ${coinsLabel(totalCoins)} in escrow`}
          </Button>
        }
      >
        <div className="grid gap-3">
          {isDigital ? (
            <div className="rounded-2xl bg-[#2f8b5e]/10 p-3 text-[0.76rem] leading-snug text-[#134b36]">
              <p className="flex items-center gap-1.5 font-bold">
                <FileText size={14} /> Instant download after payment
              </p>
              <p className="mt-1">
                {coinsLabel(totalCoins)} will be held in escrow. As soon as payment is confirmed you can
                download {data.fileName || 'your file'} from this page and from your order. Confirm receipt in
                the order to release the coins to the seller.
              </p>
              {!me.isLoading && !hasEnoughCoins && (
                <p className="mt-1.5 font-bold text-[#8f2020]">
                  You need {(totalCoins - myCoins).toLocaleString()} more coins.{' '}
                  <Link to="/gifts" className="underline">
                    Buy coins
                  </Link>
                </p>
              )}
            </div>
          ) : (
            <>
              <Field label="Quantity" hint={`${data.stock} available`}>
                <input
                  type="number"
                  min={1}
                  max={data.stock}
                  value={quantity}
                  onChange={(event) => setQuantity(event.target.value)}
                  className="field"
                />
              </Field>
              <Field label="Delivery address" hint="The seller sees this to arrange handover.">
                <textarea
                  value={address}
                  onChange={(event) => setAddress(event.target.value)}
                  className="field min-h-[72px] resize-none"
                  placeholder="Street, area, city and a landmark"
                  maxLength={300}
                />
              </Field>
            </>
          )}
          <Field label="Note for the seller">
            <input
              value={note}
              onChange={(event) => setNote(event.target.value)}
              className="field"
              placeholder="Best time to call, colour preference…"
              maxLength={300}
            />
          </Field>
          <div className="rounded-2xl bg-white/40 p-3 text-[0.78rem]">
            <div className="flex justify-between"><span className="text-[var(--ink-muted)]">Item total</span><span className="font-semibold">{coinsLabel(totalCoins)}</span></div>
            <div className="mt-1 flex justify-between"><span className="text-[var(--ink-muted)]">Your balance</span><span className="font-semibold">{me.isLoading ? '—' : myCoins.toLocaleString()} coins</span></div>
            <p className="mt-2 text-[0.66rem] text-[var(--ink-muted)]">
              {isDigital
                ? 'Coins are held by Sathi and released only when you confirm receipt of the download.'
                : 'Coins are held by Sathi and released only when you confirm delivery.'}
            </p>
          </div>
        </div>
      </Modal>

      <Modal
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title="Report this listing"
        description="Our trust & safety team reviews every report."
        footer={
          <Button full variant="soft" loading={report.isPending} onClick={sendReport}>
            <Flag size={15} /> Send report
          </Button>
        }
      >
        <div className="grid gap-3">
          <Field label="Reason">
            <select value={reportReason} onChange={(event) => setReportReason(event.target.value)} className="field">
              {reportReasons.map((reason) => (
                <option key={reason.value} value={reason.value}>
                  {reason.label}
                </option>
              ))}
            </select>
          </Field>
          <Field label="What is wrong?" hint="Optional, but useful for the review.">
            <textarea
              value={reportDetails}
              onChange={(event) => setReportDetails(event.target.value)}
              className="field min-h-[90px] resize-none"
              placeholder="Describe the problem…"
              maxLength={500}
            />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
