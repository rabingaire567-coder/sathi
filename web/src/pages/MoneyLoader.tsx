import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  Clock,
  Coins,
  ImagePlus,
  MapPin,
  Package,
  Phone,
  QrCode,
  Send,
  Star,
  Store,
  TrendingUp,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  Avatar,
  Button,
  CoinIcon,
  EmptyState,
  Field,
  GlassCard,
  InfoBanner,
  PageHeader,
  PageLoader,
  Tabs,
} from '../components/ui';
import { ZoomImage } from '../components/ZoomImage';
import {
  useApplyLoader,
  useCancelLoaderStock,
  useCancelSale,
  useCompleteSale,
  useLoaderMe,
  useLoaderOrders,
  useLoaderRequests,
  useLoaderSales,
  useLoaderSettlements,
  useLoaderStockPayment,
  useRequestLoaderStock,
  useSellCoins,
  useUpdateLoaderProfile,
  useUpload,
} from '../lib/queries';
import { cn, formatDate, formatNpr, statusClass, timeAgo } from '../lib/utils';
import { toast } from '../store/toast';

type LoaderTab = 'requests' | 'sales' | 'stock';

export default function MoneyLoader() {
  const navigate = useNavigate();
  const me = useLoaderMe();
  const profile = me.data?.profile || null;
  const status = me.data?.status || 'none';
  const approved = status === 'approved';
  const apply = useApplyLoader();
  const requests = useLoaderRequests(approved);
  const sales = useLoaderSales(approved);
  const orders = useLoaderOrders(approved);
  const settlements = useLoaderSettlements(approved);
  const sell = useSellCoins();
  const complete = useCompleteSale();
  const cancel = useCancelSale();
  const upload = useUpload();
  const updateProfile = useUpdateLoaderProfile();
  const stockPayment = useLoaderStockPayment(approved);
  const requestStock = useRequestLoaderStock();
  const cancelStock = useCancelLoaderStock();

  const [tab, setTab] = useState<LoaderTab>('requests');
  const [businessName, setBusinessName] = useState('');
  const [phone, setPhone] = useState('');
  const [area, setArea] = useState('');
  const [buyer, setBuyer] = useState('');
  const [coins, setCoins] = useState('500');
  const [note, setNote] = useState('');
  const [stockCoins, setStockCoins] = useState('1000');
  const [stockNote, setStockNote] = useState('');
  const [stockProof, setStockProof] = useState('');
  const [qrNote, setQrNote] = useState('');

  useEffect(() => {
    if (!profile) return;
    setBusinessName(profile.businessName || '');
    setPhone(profile.phone || '');
    setArea(profile.area || '');
    setQrNote(profile.paymentNote || '');
  }, [profile]);

  if (me.isLoading) return <PageLoader label="Loading money loader" />;

  const stockAmountNpr = stockPayment.data
    ? Math.round((Number(stockCoins) / 100) * stockPayment.data.wholesaleRate * 100) / 100
    : 0;

  const submitApplication = async () => {
    try {
      await apply.mutateAsync({
        businessName: businessName.trim(),
        phone: phone.trim(),
        area: area.trim() || undefined,
      });
      toast.success(
        status === 'pending'
          ? 'Application updated. The Sathi team will review it.'
          : 'Application sent. The Sathi team will review it soon.',
      );
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const submitSale = async () => {
    try {
      const result = await sell.mutateAsync({
        buyer: buyer.trim(),
        coins: Number(coins),
        note: note.trim() || undefined,
      });
      toast.success(
        `${Number(coins).toLocaleString()} points sent to ${result.buyer.name}. You now have ${formatNpr(
          result.sale.amountNpr,
        )} in cash from this sale.`,
      );
      setBuyer('');
      setNote('');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const completeRequest = async (id: string) => {
    try {
      await complete.mutateAsync(id);
      toast.success('Points sent. The buyer now has the coins.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const cancelRequest = async (id: string) => {
    if (!window.confirm('Cancel this coin request?')) return;
    try {
      await cancel.mutateAsync(id);
      toast.success('Request cancelled.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const uploadQr = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Choose a QR image (JPG, PNG or WEBP).');
      return;
    }
    try {
      const saved = await upload.mutateAsync(file);
      await updateProfile.mutateAsync({ paymentQr: saved.url });
      toast.success('Payment QR saved. Buyers can scan it now.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const saveQrNote = async () => {
    try {
      await updateProfile.mutateAsync({ paymentNote: qrNote.trim() });
      toast.success('Payment note saved.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const removeQr = async () => {
    if (!window.confirm('Remove your payment QR? Buyers will no longer see it.')) return;
    try {
      await updateProfile.mutateAsync({ paymentQr: '' });
      toast.success('Payment QR removed.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const uploadStockProof = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Choose a screenshot image (JPG, PNG or WEBP).');
      return;
    }
    try {
      const saved = await upload.mutateAsync(file);
      setStockProof(saved.url);
      toast.success('Payment screenshot added.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const submitStockRequest = async () => {
    const amount = Number(stockCoins);
    const min = stockPayment.data?.minCoins || 100;
    const max = stockPayment.data?.maxCoins || 5000;
    if (!Number.isFinite(amount) || amount < min || amount > max || amount % 100 !== 0) {
      toast.error(`Enter points between ${min} and ${max.toLocaleString()}, in steps of 100.`);
      return;
    }
    if ((me.data?.pendingStockRequests || 0) > 0) {
      toast.error('You already have a pending point request. Wait for Sathi or cancel it first.');
      return;
    }
    if (!stockProof) {
      toast.error('Upload your payment screenshot before sending the request.');
      return;
    }
    try {
      await requestStock.mutateAsync({
        coins: amount,
        note: stockNote.trim() || undefined,
        paymentProof: stockProof,
      });
      toast.success(
        `Request sent for ${amount.toLocaleString()} points. Sathi will check your screenshot and send them.`,
      );
      setStockNote('');
      setStockProof('');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const cancelStockOrder = async (id: string) => {
    if (!window.confirm('Cancel this point request?')) return;
    try {
      await cancelStock.mutateAsync(id);
      toast.success('Point request cancelled.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Money loader"
        subtitle="Buy coin stock from Sathi, sell coins to members for cash, and keep the margin."
        back
        onBack={() => navigate(-1)}
        action={
          <Link to="/earnings" className="btn btn-cream px-3 py-2 text-[0.72rem]">
            <Wallet size={14} /> Earnings
          </Link>
        }
      />

      {!approved && (
        <>
          <GlassCard strong className="overflow-hidden p-0">
            <div className="relative bg-[linear-gradient(120deg,#2f6b8b,#1f4c6b_55%,#0b2d3d)] p-4 text-white">
              <div className="absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_15%_20%,#9ed8ff_0,transparent_35%),radial-gradient(circle_at_85%_80%,#ffd27d_0,transparent_30%)]" />
              <div className="relative flex items-center gap-3">
                <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl border border-white/30 bg-white/15 backdrop-blur">
                  <Store size={24} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[0.6rem] font-extrabold uppercase tracking-[0.18em] text-white/70">Money loader</p>
                  <p className="font-display text-[1.2rem] font-extrabold leading-tight">
                    {status === 'pending'
                      ? 'Application under review'
                      : status === 'suspended'
                        ? 'Loader account suspended'
                        : 'Sell coins in your community'}
                  </p>
                  <p className="mt-0.5 text-[0.7rem] text-white/80">
                    {status === 'pending'
                      ? 'You can update your details below while you wait.'
                      : 'Apply once. After approval, Sathi gives you coin stock to sell.'}
                  </p>
                </div>
              </div>
            </div>
          </GlassCard>

          <GlassCard className="mt-3 p-4">
            <h2 className="section-title mb-2 text-[1rem]">
              {status === 'pending' ? 'Update your application' : 'Apply to become a money loader'}
            </h2>
            <div className="space-y-3">
              <Field label="Shop or business name">
                <input
                  value={businessName}
                  onChange={(event) => setBusinessName(event.target.value)}
                  className="field"
                  placeholder="e.g. Rabin Digital Store"
                  maxLength={80}
                />
              </Field>
              <Field label="Phone customers can call">
                <input
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  className="field"
                  placeholder="98XXXXXXXX"
                  maxLength={30}
                />
              </Field>
              <Field label="Area or district">
                <input
                  value={area}
                  onChange={(event) => setArea(event.target.value)}
                  className="field"
                  placeholder="e.g. Kathmandu, Baneshwor"
                  maxLength={80}
                />
              </Field>
              <Button
                full
                loading={apply.isPending}
                disabled={businessName.trim().length < 2 || phone.trim().length < 7}
                onClick={submitApplication}
              >
                <Store size={15} /> {status === 'pending' ? 'Save changes' : 'Send application'}
              </Button>
            </div>
          </GlassCard>

          <InfoBanner tone="info" className="mt-3">
            <p className="font-semibold">How money loaders work</p>
            <ol className="mt-1 space-y-1 text-[0.7rem] leading-snug opacity-90">
              <li>1. Sathi approves your shop and sets wholesale and retail rates per 100 points.</li>
              <li>2. Scan Sathi's QR, pay, then request up to 5,000 points at a time.</li>
              <li>3. Add your own payment QR so buyers can scan and pay you.</li>
              <li>4. When you confirm the payment, tap Send. The buyer gets the coins instantly.</li>
            </ol>
          </InfoBanner>
        </>
      )}

      {approved && me.data && (
        <>
          <GlassCard strong className="overflow-hidden p-0">
            <div className="relative bg-[linear-gradient(120deg,#3b9c6b,#1f6b4a_55%,#0b3d2a)] p-4 text-white">
              <div className="absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_15%_20%,#ffd27d_0,transparent_35%),radial-gradient(circle_at_85%_80%,#9ed8ff_0,transparent_30%)]" />
              <div className="relative">
                <p className="text-[0.6rem] font-extrabold uppercase tracking-[0.18em] text-white/70">
                  {profile?.businessName || 'Approved money loader'}
                </p>
                <p className="mt-0.5 flex items-center gap-1.5 font-display text-[0.8rem] font-bold">
                  <CheckCircle2 size={14} /> Loader code {me.data.loaderCode || '—'}
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-white/12 px-1 py-2 backdrop-blur">
                    <p className="font-display text-[1.05rem] font-extrabold leading-none">
                      {(profile?.stockCoins || 0).toLocaleString()}
                    </p>
                    <p className="mt-0.5 text-[0.55rem] font-bold uppercase tracking-wide text-white/70">Points</p>
                  </div>
                  <div className="rounded-xl bg-white/12 px-1 py-2 backdrop-blur">
                    <p className="font-display text-[1.05rem] font-extrabold leading-none">
                      {(profile?.soldCoins || 0).toLocaleString()}
                    </p>
                    <p className="mt-0.5 text-[0.55rem] font-bold uppercase tracking-wide text-white/70">Sold</p>
                  </div>
                  <div className="rounded-xl bg-white/12 px-1 py-2 backdrop-blur">
                    <p className="font-display text-[1.05rem] font-extrabold leading-none">
                      {formatNpr(profile?.earnedNpr || 0)}
                    </p>
                    <p className="mt-0.5 text-[0.55rem] font-bold uppercase tracking-wide text-white/70">Earned</p>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.64rem] text-white/80">
                  <span className="flex items-center gap-1 font-bold">
                    <Star size={11} className="fill-[#ffe08a] text-[#ffe08a]" />
                    {me.data.stats.rating ? me.data.stats.rating.toFixed(1) : 'New'}
                    <span className="font-normal text-white/65">({me.data.stats.ratingCount} ratings)</span>
                  </span>
                  <span>·</span>
                  <span>{me.data.stats.salesCount} sales</span>
                  {profile?.paymentQr ? (
                    <span className="flex items-center gap-1 text-[#c8f7d9]">
                      <QrCode size={11} /> QR added
                    </span>
                  ) : (
                    <span className="flex items-center gap-1 text-[#ffe08a]">
                      <QrCode size={11} /> Add your payment QR below
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[0.6rem] text-white/55">
                  Buyers only see your rating and sales. Your points stay private.
                </p>
                <p className="mt-1 text-[0.64rem] text-white/80">
                  Wholesale {formatNpr(profile?.wholesaleRate || 0)} / 100 · Retail{' '}
                  {formatNpr(profile?.retailRate || 0)} / 100
                </p>
              </div>
            </div>
          </GlassCard>

          <GlassCard className="mt-3 p-4">
            <h2 className="section-title mb-1 flex items-center gap-1.5 text-[1rem]">
              <QrCode size={15} /> Buy points from Sathi
            </h2>
            <p className="text-[0.66rem] leading-snug text-[var(--ink-muted)]">
              Scan Sathi's QR and pay outside the app. Then request up to{' '}
              {(stockPayment.data?.maxCoins || 5000).toLocaleString()} points at a time. Sathi verifies the payment
              and sends the points to you.
            </p>

            {stockPayment.data?.qr ? (
              <div className="mt-2 rounded-2xl border border-[#c59a2c]/25 bg-white/40 p-3 text-center">
                <ZoomImage
                  src={stockPayment.data.qr}
                  alt="Sathi payment QR"
                  title={`Pay ${formatNpr(stockAmountNpr)} to Sathi`}
                  className="mx-auto h-44 w-44 rounded-xl"
                  hint
                  hintText="Tap the QR to zoom for scanning or a screenshot"
                />
                {stockPayment.data.note && (
                  <p className="mt-1.5 text-[0.64rem] text-[var(--ink-muted)]">{stockPayment.data.note}</p>
                )}
              </div>
            ) : (
              <p className="mt-2 rounded-xl bg-white/40 px-2 py-2 text-center text-[0.66rem] text-[var(--ink-muted)]">
                Sathi has not added the payment QR yet. Ask the team before paying.
              </p>
            )}

            <div className="mt-2 grid grid-cols-2 gap-2">
              <Field label={`Points (max ${(stockPayment.data?.maxCoins || 5000).toLocaleString()})`}>
                <input
                  type="number"
                  min={stockPayment.data?.minCoins || 100}
                  max={stockPayment.data?.maxCoins || 5000}
                  step={100}
                  value={stockCoins}
                  onChange={(event) => setStockCoins(event.target.value)}
                  className="field"
                />
              </Field>
              <Field label="Amount to pay">
                <div className="field flex items-center font-display text-[0.95rem] font-extrabold text-[#0f6b46]">
                  {formatNpr(stockAmountNpr)}
                </div>
              </Field>
            </div>
            <Field label="Payment reference (optional)">
              <input
                value={stockNote}
                onChange={(event) => setStockNote(event.target.value)}
                className="field"
                placeholder="eSewa / bank transaction ID"
                maxLength={200}
              />
            </Field>

            <p className="text-[0.7rem] font-bold text-[var(--ink-soft)]">Payment screenshot (required)</p>
            {stockProof ? (
              <div className="flex items-center gap-2 rounded-2xl bg-white/35 p-2">
                <ZoomImage
                  src={stockProof}
                  alt="Your payment screenshot"
                  title="Your payment screenshot"
                  className="h-16 w-16 flex-none rounded-lg"
                  imgClassName="h-full w-full object-cover"
                  hint={false}
                />
                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-1 text-[0.66rem] font-bold text-[#0f6b46]">
                    <CheckCircle2 size={12} /> Screenshot ready
                  </p>
                  <p className="text-[0.6rem] text-[var(--ink-muted)]">Sathi will check it before sending points.</p>
                </div>
                <label className="flex-none cursor-pointer text-[0.62rem] font-bold text-[var(--ink-muted)] underline">
                  Replace
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(event) => {
                      void uploadStockProof(event.target.files?.[0]);
                      event.target.value = '';
                    }}
                  />
                </label>
              </div>
            ) : (
              <label className="btn btn-soft flex w-full cursor-pointer items-center justify-center gap-1.5 py-2 text-[0.72rem]">
                <ImagePlus size={14} />
                {upload.isPending ? 'Uploading…' : 'Upload payment screenshot'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(event) => {
                    void uploadStockProof(event.target.files?.[0]);
                    event.target.value = '';
                  }}
                />
              </label>
            )}

            <Button
              full
              loading={requestStock.isPending}
              disabled={!stockProof || (me.data.pendingStockRequests || 0) > 0}
              onClick={submitStockRequest}
            >
              <Send size={15} /> I paid — request points
            </Button>
            {(me.data.pendingStockRequests || 0) > 0 && (
              <p className="mt-1.5 text-center text-[0.64rem] font-semibold text-[#8a5a00]">
                {me.data.pendingStockRequests} point request waiting for Sathi verification. Finish or cancel it
                before sending another.
              </p>
            )}
          </GlassCard>

          <GlassCard className="mt-3 p-4">
            <h2 className="section-title mb-1 flex items-center gap-1.5 text-[1rem]">
              <ImagePlus size={15} /> My payment QR
            </h2>
            <p className="text-[0.66rem] leading-snug text-[var(--ink-muted)]">
              Buyers scan this QR to pay you before you send points. Your public profile shows only your rating and
              sales, never your point balance.
            </p>

            <div className="mt-2 flex items-center gap-3">
              {profile?.paymentQr ? (
                <ZoomImage
                  src={profile.paymentQr}
                  alt="My payment QR"
                  title="My payment QR"
                  className="h-28 w-28 flex-none rounded-xl"
                  hint={false}
                  caption="Tap to view large or take a screenshot to share."
                />
              ) : (
                <span className="flex h-28 w-28 flex-none items-center justify-center rounded-xl border border-dashed border-white/70 bg-white/30">
                  <QrCode size={30} className="text-[var(--ink-muted)]" />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <label className="btn btn-soft cursor-pointer px-3 py-2 text-[0.72rem]">
                  <ImagePlus size={14} /> {profile?.paymentQr ? 'Replace QR' : 'Upload QR'}
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(event) => {
                      void uploadQr(event.target.files?.[0]);
                      event.target.value = '';
                    }}
                  />
                </label>
                {profile?.paymentQr && (
                  <button
                    type="button"
                    onClick={() => void removeQr()}
                    className="mt-1.5 block text-[0.64rem] font-bold text-[#8f2020] underline"
                  >
                    Remove QR
                  </button>
                )}
                <p className="mt-1.5 text-[0.6rem] leading-snug text-[var(--ink-muted)]">
                  Use the QR from eSewa, Khalti or your bank app. Keep it clear and square.
                </p>
              </div>
            </div>

            <Field label="Payment note shown to buyers">
              <input
                value={qrNote}
                onChange={(event) => setQrNote(event.target.value)}
                className="field"
                placeholder="e.g. eSewa 98XXXXXXXX (Rabin Store)"
                maxLength={200}
              />
            </Field>
            <Button full variant="white" loading={updateProfile.isPending} onClick={saveQrNote}>
              Save payment note
            </Button>
          </GlassCard>

          <GlassCard className="mt-3 p-4">
            <h2 className="section-title mb-2 text-[1rem]">Sell points to a member</h2>
            <div className="space-y-2.5">
              <Field label="Buyer handle, email or ID">
                <input
                  value={buyer}
                  onChange={(event) => setBuyer(event.target.value)}
                  className="field"
                  placeholder="@sita or name@example.com"
                />
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Points">
                  <input
                    type="number"
                    min={100}
                    step={100}
                    value={coins}
                    onChange={(event) => setCoins(event.target.value)}
                    className="field"
                  />
                </Field>
                <Field label="Payment received">
                  <div className="field flex items-center font-display text-[0.95rem] font-extrabold text-[#0f6b46]">
                    {formatNpr(
                      profile ? Math.round((Number(coins) / 100) * profile.retailRate * 100) / 100 : 0,
                    )}
                  </div>
                </Field>
              </div>
              <Field label="Note (optional)">
                <input
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  className="field"
                  placeholder="e.g. Paid via eSewa"
                  maxLength={200}
                />
              </Field>
              <Button
                full
                loading={sell.isPending}
                disabled={buyer.trim().length < 2 || Number(coins) < 100 || Number(coins) % 100 !== 0}
                onClick={submitSale}
              >
                <Banknote size={15} /> Confirm payment & send points
              </Button>
              <p className="text-center text-[0.64rem] text-[var(--ink-muted)]">
                Points come out of your Sathi points balance immediately. Only confirm after you have the payment.
              </p>
            </div>
          </GlassCard>

          <Tabs
            className="mt-3"
            value={tab}
            onChange={(value) => setTab(value)}
            items={[
              { key: 'requests', label: 'Requests', badge: me.data.pendingRequests },
              { key: 'sales', label: 'Sales', badge: sales.data?.sales.length || 0 },
              { key: 'stock', label: 'Points & cash', badge: me.data.pendingStockRequests || 0 },
            ]}
          />

          {tab === 'requests' && (
            <div className="mt-3 space-y-2">
              {!requests.data?.requests.length && (
                <EmptyState
                  icon={<Clock size={22} />}
                  title="No pending requests"
                  description="Members who ask you for coins will appear here. You can also sell directly above."
                />
              )}
              {requests.data?.requests.map((sale) => (
                <GlassCard key={sale.id} className="p-3">
                  <div className="flex items-center gap-2.5">
                    <Avatar src={sale.buyer?.avatar} name={sale.buyer?.name || 'Member'} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.82rem] font-bold">{sale.buyer?.name || 'Member'}</p>
                      <p className="truncate text-[0.64rem] text-[var(--ink-muted)]">
                        @{sale.buyer?.handle} · {timeAgo(sale.createdAt)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-[0.8rem] font-extrabold">{sale.coins.toLocaleString()} pts</p>
                      <p className="text-[0.66rem] font-bold text-[#0f6b46]">{formatNpr(sale.amountNpr)}</p>
                    </div>
                  </div>
                  {sale.note && (
                    <p className="mt-1.5 rounded-lg bg-white/30 px-2 py-1.5 text-[0.68rem] text-[var(--ink-soft)]">
                      {sale.note}
                    </p>
                  )}

                  {sale.paymentProof ? (
                    <div className="mt-2 flex items-center gap-2 rounded-xl bg-white/40 p-2">
                      <ZoomImage
                        src={sale.paymentProof}
                        alt={`Payment screenshot from ${sale.buyer?.name || 'the buyer'}`}
                        title={`Payment screenshot from ${sale.buyer?.name || 'the buyer'}`}
                        className="h-16 w-16 flex-none rounded-lg"
                        imgClassName="h-full w-full object-cover"
                        hint={false}
                        caption="Check this matches the amount and your QR before sending points."
                      />
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1 text-[0.66rem] font-bold text-[#0f6b46]">
                          <CheckCircle2 size={12} /> Payment screenshot
                        </p>
                        <p className="text-[0.6rem] leading-snug text-[var(--ink-muted)]">
                          Tap to zoom. Check {formatNpr(sale.amountNpr)} was received, then tap Send.
                        </p>
                      </div>
                    </div>
                  ) : (
                    <p className="mt-2 rounded-lg bg-[#f4e3b8]/60 px-2 py-1.5 text-[0.62rem] font-semibold text-[#6b4d0b]">
                      Waiting for the buyer to upload the payment screenshot. You can’t send the points until it
                      arrives.
                    </p>
                  )}

                  <div className="mt-2 flex gap-1.5">
                    <Button
                      size="sm"
                      className="flex-1 px-2 py-1.5 text-[0.7rem]"
                      loading={complete.isPending}
                      disabled={!sale.paymentProof}
                      onClick={() => completeRequest(sale.id)}
                    >
                      <Send size={13} /> Send {sale.coins.toLocaleString()} points
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      className="flex-1 px-2 py-1.5 text-[0.7rem]"
                      loading={cancel.isPending}
                      onClick={() => cancelRequest(sale.id)}
                    >
                      <XCircle size={13} /> Cancel
                    </Button>
                  </div>
                </GlassCard>
              ))}
            </div>
          )}

          {tab === 'sales' && (
            <div className="mt-3 space-y-2">
              {!sales.data?.sales.length && (
                <EmptyState icon={<Coins size={22} />} title="No sales yet" description="Your completed and pending sales will appear here." />
              )}
              {sales.data?.sales.map((sale) => (
                <GlassCard key={sale.id} className="flex items-center gap-2.5 p-3">
                  <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-[#0b2318]/8">
                    <CoinIcon size={15} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.78rem] font-bold">
                      {sale.buyer?.name || 'Member'} · {sale.coins.toLocaleString()} points
                    </p>
                    <p className="text-[0.62rem] text-[var(--ink-muted)]">
                      {formatNpr(sale.amountNpr)} · {formatDate(sale.createdAt)}
                    </p>
                  </div>
                  <span className={statusClass(sale.status)}>{sale.status}</span>
                </GlassCard>
              ))}
            </div>
          )}

          {tab === 'stock' && (
            <div className="mt-3 space-y-3">
              <GlassCard className="p-3">
                <h2 className="section-title mb-2 flex items-center gap-1.5 text-[1rem]">
                  <Package size={15} /> Point requests with Sathi
                </h2>
                {!orders.data?.orders.length && (
                  <p className="py-4 text-center text-xs text-[var(--ink-muted)]">
                    No point requests yet. Scan Sathi's QR above, pay, then request points.
                  </p>
                )}
                <div className="space-y-1.5">
                  {orders.data?.orders.map((order) => (
                    <div key={order.id} className="rounded-xl bg-white/30 px-2.5 py-2">
                      <div className="flex items-center gap-2">
                        {order.paymentProof && (
                          <ZoomImage
                            src={order.paymentProof}
                            alt="Your payment screenshot"
                            title="Your payment screenshot"
                            className="h-11 w-11 flex-none rounded-lg"
                            imgClassName="h-full w-full object-cover"
                            hint={false}
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-[0.76rem] font-bold">{order.coins.toLocaleString()} points</p>
                          <p className="text-[0.6rem] text-[var(--ink-muted)]">
                            {formatNpr(order.amountNpr)} · {formatDate(order.createdAt)}
                          </p>
                          {order.note && (
                            <p className="mt-0.5 truncate text-[0.6rem] text-[var(--ink-muted)]">{order.note}</p>
                          )}
                        </div>
                        <span className={statusClass(order.status)}>{order.status}</span>
                      </div>
                      {order.status === 'pending' && (
                        <div className="mt-1.5 flex items-center justify-between gap-2">
                          <p className="text-[0.62rem] text-[var(--ink-muted)]">
                            Waiting for Sathi to check your payment.
                          </p>
                          <button
                            type="button"
                            onClick={() => void cancelStockOrder(order.id)}
                            className="text-[0.64rem] font-bold text-[#8f2020] underline"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </GlassCard>

              <GlassCard className="p-3">
                <h2 className="section-title mb-2 flex items-center gap-1.5 text-[1rem]">
                  <TrendingUp size={15} /> Cash settlements
                </h2>
                {!settlements.data?.settlements.length && (
                  <p className="py-4 text-center text-xs text-[var(--ink-muted)]">No settlements recorded yet.</p>
                )}
                <div className="space-y-1.5">
                  {settlements.data?.settlements.map((settlement) => (
                    <div key={settlement.id} className="flex items-center gap-2 rounded-xl bg-white/30 px-2.5 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-[0.76rem] font-bold">
                          {settlement.direction === 'loader_to_owner' ? 'You paid Sathi' : 'Sathi paid you'}
                        </p>
                        <p className="text-[0.6rem] text-[var(--ink-muted)]">
                          {settlement.note || 'Settlement'} · {formatDate(settlement.createdAt)}
                        </p>
                      </div>
                      <p className="text-[0.76rem] font-extrabold">{formatNpr(settlement.amountNpr)}</p>
                    </div>
                  ))}
                </div>
              </GlassCard>

              <InfoBanner tone="info">
                <p className="flex items-center gap-1.5 font-semibold">
                  <MapPin size={13} /> {profile?.area || 'Nepal'}
                  {profile?.phone && (
                    <>
                      <span>·</span>
                      <Phone size={12} /> {profile.phone}
                    </>
                  )}
                </p>
                <p className="mt-1 text-[0.68rem] opacity-85">
                  Keep your points topped up from Sathi. Your points are separate from your own coins — if you want
                  coins for yourself, buy them from another money loader.
                </p>
              </InfoBanner>
            </div>
          )}
        </>
      )}

      <Link to="/earnings" className="mx-auto mt-4 flex items-center gap-1 text-[0.72rem] font-bold text-white/75 hover:text-white">
        <ArrowLeft size={13} /> Back to earnings
      </Link>
    </div>
  );
}
