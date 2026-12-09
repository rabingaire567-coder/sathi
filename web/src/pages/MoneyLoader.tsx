import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Banknote,
  CheckCircle2,
  Clock,
  Coins,
  MapPin,
  Package,
  Phone,
  Plus,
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
import {
  useApplyLoader,
  useCancelSale,
  useCompleteSale,
  useLoaderMe,
  useLoaderOrders,
  useLoaderRequests,
  useLoaderSales,
  useLoaderSettlements,
  useSellCoins,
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

  const [tab, setTab] = useState<LoaderTab>('requests');
  const [businessName, setBusinessName] = useState('');
  const [phone, setPhone] = useState('');
  const [area, setArea] = useState('');
  const [buyer, setBuyer] = useState('');
  const [coins, setCoins] = useState('500');
  const [note, setNote] = useState('');

  useEffect(() => {
    if (!profile) return;
    setBusinessName(profile.businessName || '');
    setPhone(profile.phone || '');
    setArea(profile.area || '');
  }, [profile]);

  if (me.isLoading) return <PageLoader label="Loading money loader" />;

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
        `${Number(coins).toLocaleString()} coins sent to ${result.buyer.name}. Collect ${formatNpr(
          result.sale.amountNpr,
        )} in cash.`,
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
      toast.success('Cash received and coins credited to the buyer.');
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
              <li>1. Sathi approves your shop and sets wholesale and retail rates per 100 coins.</li>
              <li>2. You buy coin stock from Sathi at the wholesale rate.</li>
              <li>3. Members pay you cash and you credit coins from your stock.</li>
              <li>4. You keep the difference between the retail and wholesale price.</li>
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
                    <p className="mt-0.5 text-[0.55rem] font-bold uppercase tracking-wide text-white/70">Stock</p>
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
                <p className="mt-2 text-[0.64rem] text-white/80">
                  Wholesale {formatNpr(profile?.wholesaleRate || 0)} / 100 · Retail{' '}
                  {formatNpr(profile?.retailRate || 0)} / 100
                </p>
              </div>
            </div>
          </GlassCard>

          <GlassCard className="mt-3 p-4">
            <h2 className="section-title mb-2 text-[1rem]">Sell coins to a member</h2>
            <div className="space-y-2.5">
              <Field label="Buyer handle, email or ID">
                <input
                  value={buyer}
                  onChange={(event) => setBuyer(event.target.value)}
                  className="field"
                  placeholder="@sita or sita@sathi.app"
                />
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Coins">
                  <input
                    type="number"
                    min={100}
                    step={100}
                    value={coins}
                    onChange={(event) => setCoins(event.target.value)}
                    className="field"
                  />
                </Field>
                <Field label="Cash to collect">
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
                  placeholder="e.g. Cash at shop"
                  maxLength={200}
                />
              </Field>
              <Button
                full
                loading={sell.isPending}
                disabled={buyer.trim().length < 2 || Number(coins) < 100 || Number(coins) % 100 !== 0}
                onClick={submitSale}
              >
                <Banknote size={15} /> Confirm cash received
              </Button>
              <p className="text-center text-[0.64rem] text-[var(--ink-muted)]">
                Coins come out of your stock immediately. Only confirm after you have the cash.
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
              { key: 'stock', label: 'Stock & cash' },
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
                      <p className="text-[0.8rem] font-extrabold">{sale.coins.toLocaleString()} coins</p>
                      <p className="text-[0.66rem] font-bold text-[#0f6b46]">{formatNpr(sale.amountNpr)}</p>
                    </div>
                  </div>
                  {sale.note && (
                    <p className="mt-1.5 rounded-lg bg-white/30 px-2 py-1.5 text-[0.68rem] text-[var(--ink-soft)]">
                      {sale.note}
                    </p>
                  )}
                  <div className="mt-2 flex gap-1.5">
                    <Button
                      size="sm"
                      className="flex-1 px-2 py-1.5 text-[0.7rem]"
                      loading={complete.isPending}
                      onClick={() => completeRequest(sale.id)}
                    >
                      <CheckCircle2 size={13} /> Cash received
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
                      {sale.buyer?.name || 'Member'} · {sale.coins.toLocaleString()} coins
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
                  <Package size={15} /> Stock orders from Sathi
                </h2>
                {!orders.data?.orders.length && (
                  <p className="py-4 text-center text-xs text-[var(--ink-muted)]">
                    No stock orders yet. Sathi will credit stock after you pay the owner.
                  </p>
                )}
                <div className="space-y-1.5">
                  {orders.data?.orders.map((order) => (
                    <div key={order.id} className="flex items-center gap-2 rounded-xl bg-white/30 px-2.5 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="text-[0.76rem] font-bold">{order.coins.toLocaleString()} coins</p>
                        <p className="text-[0.6rem] text-[var(--ink-muted)]">
                          {formatNpr(order.amountNpr)} · {formatDate(order.createdAt)}
                        </p>
                      </div>
                      <span className={statusClass(order.status)}>{order.status}</span>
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
                  Keep your stock topped up. If a sale fails because stock is low, ask Sathi for a new stock order.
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
