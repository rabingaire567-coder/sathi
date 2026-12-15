import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowDownLeft,
  ArrowLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BadgeCheck,
  Banknote,
  CheckCircle2,
  Clock,
  Coins,
  Copy,
  Gift,
  ImagePlus,
  Landmark,
  Plus,
  ReceiptText,
  Send,
  ShieldCheck,
  Sparkles,
  Star,
  Store,
  TrendingUp,
  Wallet,
  XCircle,
} from 'lucide-react';
import {
  Button,
  CoinIcon,
  EmptyState,
  Field,
  GlassCard,
  InfoBanner,
  Modal,
  PageHeader,
  PageLoader,
  Tabs,
} from '../components/ui';
import { MoneyLoaderSheet } from '../components/MoneyLoaderSheet';
import { ZoomImage } from '../components/ZoomImage';
import {
  useAttachCoinProof,
  useCancelCoinRequest,
  useCoinHistory,
  useCoinRequests,
  useCoinTransactions,
  useCoinTransfers,
  useRateCoinSale,
  useTransferCoins,
  useUpload,
  useWallet,
  useWithdraw,
  useWithdrawalList,
} from '../lib/queries';
import { cn, copyText, formatDate, formatNpr, statusClass, timeAgo } from '../lib/utils';
import { toast } from '../store/toast';

type EarningsTab = 'overview' | 'history' | 'receipts';

const sourceMeta: Record<string, { label: string; icon: typeof Gift; tone: string }> = {
  gift: { label: 'Gifts', icon: Gift, tone: 'from-[#ffd27d] to-[#f0a41c]' },
  sale: { label: 'Sales', icon: TrendingUp, tone: 'from-[#9ed8ae] to-[#4b9a70]' },
  video: { label: 'Video rewards', icon: Sparkles, tone: 'from-[#8ec9ff] to-[#3a7bd5]' },
  membership: { label: 'Memberships', icon: BadgeCheck, tone: 'from-[#e6a6ff] to-[#a14fd0]' },
  tip: { label: 'Tips', icon: Coins, tone: 'from-[#ffb08a] to-[#ff6b6b]' },
  agency: { label: 'Agency', icon: Landmark, tone: 'from-[#f6d98f] to-[#d9a520]' },
};

export default function Earnings() {
  const navigate = useNavigate();
  const wallet = useWallet();
  const withdrawals = useWithdrawalList();
  const coins = useCoinTransactions();
  const history = useCoinHistory();
  const requests = useCoinRequests();
  const rate = useRateCoinSale();
  const cancelRequest = useCancelCoinRequest();
  const attachProof = useAttachCoinProof();
  const upload = useUpload();
  const withdraw = useWithdraw();
  const transfers = useCoinTransfers();
  const transferCoins = useTransferCoins();

  const [tab, setTab] = useState<EarningsTab>('overview');
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [amount, setAmount] = useState('');
  const [method, setMethod] = useState<'bank' | 'wallet'>('bank');
  const [account, setAccount] = useState('');
  const [withdrawKey, setWithdrawKey] = useState(() => crypto.randomUUID());
  const [recipient, setRecipient] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferNote, setTransferNote] = useState('');
  const [transferKey, setTransferKey] = useState(() => crypto.randomUUID());
  const [proofFor, setProofFor] = useState('');

  const data = wallet.data;

  useEffect(() => {
    if (!data) return;
    const last = withdrawals.data?.withdrawals.find((item) => item.account);
    if (last?.account) {
      setAccount(last.account);
      setMethod(last.method === 'wallet' ? 'wallet' : 'bank');
    }
  }, [data, withdrawals.data]);

  if (wallet.isLoading) return <PageLoader label="Loading your wallet" />;

  if (wallet.isError || !data) {
    return (
      <EmptyState
        icon={<Wallet size={24} />}
        title="Wallet unavailable"
        description="We could not load your earnings. Please try again."
        action={
          <Link to="/" className="btn btn-primary">
            Back home
          </Link>
        }
      />
    );
  }

  const sources = Object.entries(data.sources || {}).filter(([, value]) => value > 0);
  const totalEarned = sources.reduce((sum, [, value]) => sum + value, 0);
  const min = data.minimumWithdrawal;
  const approvedLoader = data.loaderStatus === 'approved';

  const submitWithdraw = async () => {
    try {
      const result = await withdraw.mutateAsync({
        amount: Number(amount),
        method,
        account: account.trim(),
        idempotencyKey: withdrawKey,
      });
      toast.success(
        result.duplicate
          ? 'That withdrawal was already submitted.'
          : `Withdrawal requested${result.withdrawal.reference ? ` · ${result.withdrawal.reference}` : ''}. Admin approval usually takes under 24 hours.`,
      );
      setWithdrawOpen(false);
      setAmount('');
      setWithdrawKey(crypto.randomUUID());
      setTab('history');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const submitTransfer = async () => {
    try {
      const result = await transferCoins.mutateAsync({
        recipient: recipient.trim(),
        coins: Number(transferAmount),
        note: transferNote.trim() || undefined,
        idempotencyKey: transferKey,
      });
      toast.success(
        result.duplicate
          ? 'That transfer was already sent.'
          : `Sent ${result.transfer.coins.toLocaleString()} coins to @${result.transfer.receiver.handle}.`,
      );
      setTransferOpen(false);
      setRecipient('');
      setTransferAmount('');
      setTransferNote('');
      setTransferKey(crypto.randomUUID());
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const cancelCoinRequest = async (id: string) => {
    if (!window.confirm('Cancel this coin request?')) return;
    try {
      await cancelRequest.mutateAsync(id);
      toast.success('Coin request cancelled.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const uploadCoinProof = async (id: string, file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Choose a screenshot image (JPG, PNG or WEBP).');
      return;
    }
    setProofFor(id);
    try {
      const saved = await upload.mutateAsync(file);
      await attachProof.mutateAsync({ id, proof: saved.url });
      toast.success('Screenshot sent. The loader will check it and send your coins.');
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setProofFor('');
    }
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Earnings"
        subtitle="Your wallet, coin top-ups and payout receipts."
        back
        onBack={() => navigate(-1)}
        action={
          <Button size="sm" variant="cream" onClick={() => setTopUpOpen(true)}>
            <Plus size={14} /> Buy coins
          </Button>
        }
      />

      <GlassCard strong className="overflow-hidden p-0">
        <div className="relative bg-[linear-gradient(120deg,#3b9c6b,#1f6b4a_55%,#0b3d2a)] p-4 text-white">
          <div className="absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_15%_20%,#ffd27d_0,transparent_35%),radial-gradient(circle_at_85%_80%,#ff8f6b_0,transparent_30%)]" />
          <div className="relative">
            <p className="text-[0.6rem] font-extrabold uppercase tracking-[0.18em] text-white/70">Available balance</p>
            <p className="mt-0.5 font-display text-[2rem] font-extrabold leading-none">{formatNpr(data.balance)}</p>
            <p className="mt-1 flex items-center gap-2 text-[0.68rem] text-white/80">
              <span className="flex items-center gap-1">
                <CoinIcon size={14} /> {data.coins.toLocaleString()} coins
              </span>
              {approvedLoader && (
                <>
                  <span>·</span>
                  <span className="flex items-center gap-1">
                    <Store size={12} /> Loader {data.loaderCode || ''}
                  </span>
                </>
              )}
            </p>
            {Boolean(data.pendingWithdrawals) && (
              <p className="mt-1 flex items-center gap-1 text-[0.64rem] font-semibold text-white/75">
                <Clock size={11} /> {formatNpr(data.pendingWithdrawals || 0)} reserved for{' '}
                {data.pendingWithdrawalCount || 1} pending payout
                {(data.pendingWithdrawalCount || 1) === 1 ? '' : 's'}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                variant="cream"
                size="sm"
                onClick={() => {
                  setWithdrawKey(crypto.randomUUID());
                  setWithdrawOpen(true);
                }}
                disabled={data.balance < min}
              >
                <ArrowUpRight size={14} /> Withdraw
              </Button>
              <Button variant="white" size="sm" onClick={() => setTopUpOpen(true)}>
                <Plus size={14} /> Add coins
              </Button>
              <Button
                variant="white"
                size="sm"
                onClick={() => {
                  setTransferKey(crypto.randomUUID());
                  setTransferOpen(true);
                }}
                disabled={data.coins < 1}
              >
                <Send size={14} /> Send coins
              </Button>
              <Button variant="soft" size="sm" onClick={() => navigate('/money-loader')}>
                <Store size={14} /> Money loader
              </Button>
            </div>
          </div>
        </div>
      </GlassCard>

      <div className="mt-3 grid grid-cols-3 gap-2">
        <GlassCard className="p-2.5 text-center">
          <p className="font-display text-[1.05rem] font-extrabold leading-none">
            {formatNpr(data.lifetimeEarned ?? totalEarned)}
          </p>
          <p className="mt-1 text-[0.58rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Lifetime earned</p>
        </GlassCard>
        <GlassCard className="p-2.5 text-center">
          <p className="font-display text-[1.05rem] font-extrabold leading-none">{withdrawals.data?.withdrawals.length || 0}</p>
          <p className="mt-1 text-[0.58rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Withdrawals</p>
        </GlassCard>
        <GlassCard className="p-2.5 text-center">
          <p className="font-display text-[1.05rem] font-extrabold leading-none">{formatNpr(min)}</p>
          <p className="mt-1 text-[0.58rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Minimum payout</p>
        </GlassCard>
      </div>

      <Tabs
        className="mt-3"
        value={tab}
        onChange={(value) => setTab(value)}
        items={[
          { key: 'overview', label: 'Overview' },
          { key: 'history', label: 'Transactions', badge: data.transactions.length },
          { key: 'receipts', label: 'Receipts', badge: (history.data?.purchases.length || 0) + (requests.data?.requests.length || 0) },
        ]}
      />

      {tab === 'overview' && (
        <div className="mt-3 space-y-3">
          <GlassCard className="p-4">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="section-title text-[1.02rem]">Income sources</h2>
              <span className="text-[0.64rem] font-semibold text-[var(--ink-muted)]">All time</span>
            </div>
            {!sources.length && (
              <p className="py-5 text-center text-xs text-[var(--ink-muted)]">
                No earnings yet. Share content, sell items or receive gifts to get started.
              </p>
            )}
            <div className="space-y-2">
              {sources.map(([key, value]) => {
                const meta = sourceMeta[key] || { label: key, icon: Wallet, tone: 'from-[#c9d6cf] to-[#8fa79a]' };
                const percent = totalEarned ? Math.round((value / totalEarned) * 100) : 0;
                return (
                  <div key={key} className="flex items-center gap-2">
                    <span className={cn('flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-gradient-to-br text-white', meta.tone)}>
                      <meta.icon size={14} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2 text-[0.76rem]">
                        <span className="font-semibold">{meta.label}</span>
                        <span className="font-bold">{formatNpr(value)}</span>
                      </div>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#0b2318]/8">
                        <div className="h-full rounded-full bg-gradient-to-r from-[#7ac943] to-[#2f8b5e]" style={{ width: `${percent}%` }} />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </GlassCard>

          <GlassCard className="p-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-gradient-to-br from-[#7ac943] to-[#2f8b5e] text-white">
                  <Store size={18} />
                </span>
                <div>
                  <p className="text-[0.82rem] font-bold">Money loader</p>
                  <p className="text-[0.66rem] text-[var(--ink-muted)]">
                    {approvedLoader
                      ? `Approved · code ${data.loaderCode || '—'}`
                      : 'Buy coin stock and sell coins for cash'}
                  </p>
                </div>
              </div>
              <Button size="sm" variant={approvedLoader ? 'soft' : 'primary'} onClick={() => navigate('/money-loader')}>
                {approvedLoader ? 'Dashboard' : 'Apply'}
              </Button>
            </div>
            {approvedLoader && (
              <p className="mt-2 flex items-center gap-1 rounded-lg bg-[#2f8b5e]/10 px-2 py-1.5 text-[0.66rem] font-semibold text-[#145538]">
                <CheckCircle2 size={12} /> Sell coins from stock and keep the margin between retail and wholesale.
              </p>
            )}
          </GlassCard>

          <GlassCard className="p-4">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-[0.82rem] font-bold">Payout account</p>
                <p className="text-[0.66rem] text-[var(--ink-muted)]">
                  {account ? `${method === 'bank' ? 'Bank' : 'Wallet'} · ${account}` : 'Add a bank or wallet account when you withdraw'}
                </p>
              </div>
              <Button
                size="sm"
                onClick={() => {
                  setWithdrawKey(crypto.randomUUID());
                  setWithdrawOpen(true);
                }}
                disabled={data.balance < min}
              >
                Withdraw
              </Button>
            </div>
          </GlassCard>

          <InfoBanner tone="info">
            <span className="flex items-center gap-1.5 font-semibold">
              <Banknote size={14} /> Withdrawals are reviewed by a human before payout.
            </span>
            <p className="mt-1 text-[0.68rem] opacity-85">
              This protects creators from fraud. Most requests are processed within 24 hours.
            </p>
          </InfoBanner>
        </div>
      )}

      {tab === 'history' && (
        <div className="mt-3 space-y-3">
          <GlassCard className="p-3">
            <h2 className="section-title mb-2 text-[1rem]">Withdrawals</h2>
            {withdrawals.isLoading && <p className="py-3 text-center text-xs text-[var(--ink-muted)]">Loading…</p>}
            {!withdrawals.isLoading && !withdrawals.data?.withdrawals.length && (
              <p className="py-4 text-center text-xs text-[var(--ink-muted)]">No withdrawals yet.</p>
            )}
            <div className="space-y-1.5">
              {withdrawals.data?.withdrawals.map((item) => (
                <div key={item.id} className="flex items-start gap-2 rounded-xl bg-white/30 px-2.5 py-2">
                  <span className="mt-0.5 flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-[#0b2318]/8">
                    {item.status === 'completed' ? (
                      <CheckCircle2 size={14} className="text-[#2f8b5e]" />
                    ) : item.status === 'rejected' ? (
                      <XCircle size={14} className="text-[#a52c2c]" />
                    ) : (
                      <Clock size={14} className="text-[#b07b00]" />
                    )}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="text-[0.78rem] font-bold">{formatNpr(item.amount)}</p>
                      <span className={statusClass(item.status)}>{item.status}</span>
                    </div>
                    <p className="truncate text-[0.62rem] text-[var(--ink-muted)]">
                      {item.method === 'bank' ? 'Bank' : 'Wallet'} · {item.account} · {timeAgo(item.createdAt)}
                    </p>
                    {item.reference && (
                      <button
                        onClick={async () => {
                          const copied = await copyText(item.reference!);
                          toast[copied ? 'success' : 'error'](
                            copied ? 'Reference copied.' : 'Could not copy the reference.',
                          );
                        }}
                        className="mt-0.5 flex items-center gap-1 text-[0.6rem] font-semibold text-[#0f6b46]"
                      >
                        <Copy size={10} /> {item.reference}
                      </button>
                    )}
                    {item.note && (
                      <p className="mt-0.5 text-[0.62rem] font-medium text-[#8a5a00]">{item.note}</p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </GlassCard>

          <GlassCard className="p-3">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="section-title text-[1rem]">Coin transfers</h2>
              <button
                onClick={() => {
                  setTransferKey(crypto.randomUUID());
                  setTransferOpen(true);
                }}
                className="flex items-center gap-1 text-[0.66rem] font-bold text-[#0f6b46]"
              >
                <Send size={12} /> Send coins
              </button>
            </div>
            {!transfers.data?.sent.length && !transfers.data?.received.length && (
              <p className="py-4 text-center text-xs text-[var(--ink-muted)]">
                No transfers yet. Send coins to another member with zero fees.
              </p>
            )}
            <div className="space-y-1">
              {[...(transfers.data?.sent || []).map((item) => ({ ...item, direction: 'sent' as const })),
                ...(transfers.data?.received || []).map((item) => ({ ...item, direction: 'received' as const }))]
                .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                .slice(0, 10)
                .map((item) => (
                  <div key={item.id} className="flex items-center gap-2 rounded-xl px-2 py-1.5">
                    <span
                      className={cn(
                        'flex h-8 w-8 flex-none items-center justify-center rounded-lg',
                        item.direction === 'received'
                          ? 'bg-[#2f8b5e]/12 text-[#1f6b4a]'
                          : 'bg-[#a52c2c]/10 text-[#a52c2c]',
                      )}
                    >
                      <ArrowLeftRight size={13} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.74rem] font-semibold">
                        {item.direction === 'sent'
                          ? `To @${item.receiver.handle}`
                          : `From @${item.sender.handle}`}
                      </p>
                      <p className="truncate text-[0.6rem] text-[var(--ink-muted)]">
                        {item.note || 'Coin transfer'} · {timeAgo(item.createdAt)}
                      </p>
                    </div>
                    <span
                      className={cn(
                        'text-[0.74rem] font-extrabold',
                        item.direction === 'received' ? 'text-[#145538]' : 'text-[#8f2020]',
                      )}
                    >
                      {item.direction === 'received' ? '+' : '−'}
                      {item.coins.toLocaleString()}
                    </span>
                  </div>
                ))}
            </div>
          </GlassCard>

          <GlassCard className="p-3">
            <h2 className="section-title mb-2 text-[1rem]">Wallet transactions</h2>
            {!data.transactions.length && (
              <p className="py-4 text-center text-xs text-[var(--ink-muted)]">No transactions yet.</p>
            )}
            <div className="space-y-1">
              {data.transactions.map((item) => (
                <div key={item.id} className="flex items-center gap-2 rounded-xl px-2 py-2 hover:bg-white/25">
                  <span
                    className={cn(
                      'flex h-8 w-8 flex-none items-center justify-center rounded-lg',
                      item.amount >= 0 ? 'bg-[#2f8b5e]/12 text-[#1f6b4a]' : 'bg-[#a52c2c]/10 text-[#a52c2c]',
                    )}
                  >
                    {item.amount >= 0 ? <ArrowDownLeft size={14} /> : <ArrowUpRight size={14} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.78rem] font-semibold">{item.title}</p>
                    <p className="text-[0.62rem] text-[var(--ink-muted)]">
                      {formatDate(item.createdAt)} · {item.status}
                    </p>
                  </div>
                  <p className={cn('text-[0.78rem] font-extrabold', item.amount >= 0 ? 'text-[#145538]' : 'text-[#8f2020]')}>
                    {item.amount >= 0 ? '+' : '−'} {formatNpr(Math.abs(item.amount))}
                  </p>
                </div>
              ))}
            </div>
          </GlassCard>

          <GlassCard className="p-3">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="section-title text-[1rem]">Coin activity</h2>
              <Link to="/gifts" className="text-[0.66rem] font-bold text-[#0f6b46]">
                Send a gift
              </Link>
            </div>
            {!coins.data?.transactions.length && (
              <p className="py-4 text-center text-xs text-[var(--ink-muted)]">No coin activity yet.</p>
            )}
            <div className="space-y-1">
              {coins.data?.transactions.slice(0, 12).map((item) => (
                <div key={item.id} className="flex items-center gap-2 rounded-xl px-2 py-1.5">
                  <CoinIcon size={18} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.76rem] font-semibold">{item.note || item.type}</p>
                    <p className="text-[0.62rem] text-[var(--ink-muted)]">{timeAgo(item.createdAt)}</p>
                  </div>
                  <span className={cn('text-[0.76rem] font-extrabold', item.amount >= 0 ? 'text-[#8a5a00]' : 'text-[#8f2020]')}>
                    {item.amount >= 0 ? '+' : '−'}{Math.abs(item.amount).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </GlassCard>
        </div>
      )}

      {tab === 'receipts' && (
        <div className="mt-3 space-y-3">
          <GlassCard className="p-3">
            <h2 className="section-title mb-2 flex items-center gap-1.5 text-[1rem]">
              <Clock size={15} /> Coin requests
            </h2>
            {!requests.data?.requests.length && (
              <p className="py-4 text-center text-xs text-[var(--ink-muted)]">No coin requests yet.</p>
            )}
            <div className="space-y-1.5">
              {requests.data?.requests.map((sale) => (
                <div key={sale.id} className="rounded-xl bg-white/30 px-2.5 py-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-[#0b2318]/8">
                      <CoinIcon size={15} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.78rem] font-bold">
                        {sale.coins.toLocaleString()} coins · {formatNpr(sale.amountNpr)}
                      </p>
                      <p className="truncate text-[0.62rem] text-[var(--ink-muted)]">
                        {sale.loader?.businessName || 'Money loader'} · {timeAgo(sale.createdAt)}
                      </p>
                    </div>
                    <span className={statusClass(sale.status)}>{sale.status}</span>
                  </div>
                  {sale.status === 'pending' && (
                    <div className="mt-2 rounded-xl bg-white/40 p-2.5">
                      <div className="flex items-start gap-2">
                        {sale.loader?.paymentQr && (
                          <ZoomImage
                            src={sale.loader.paymentQr}
                            alt={`Payment QR for ${sale.loader?.businessName || 'the loader'}`}
                            title={`Pay ${formatNpr(sale.amountNpr)} to ${
                              sale.loader?.businessName || 'the loader'
                            }`}
                            className="h-20 w-20 flex-none rounded-lg"
                            hint={false}
                          />
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="text-[0.64rem] font-bold">
                            Pay {formatNpr(sale.amountNpr)} to {sale.loader?.businessName || 'the loader'}
                          </p>
                          <p className="mt-0.5 text-[0.6rem] leading-snug text-[var(--ink-muted)]">
                            {sale.loader?.paymentQr
                              ? 'Tap the QR to zoom, pay outside the app, then upload your screenshot.'
                              : 'The loader has not added a QR yet. Pay them directly, then upload your screenshot.'}
                          </p>
                          {sale.loader?.paymentNote && (
                            <p className="mt-0.5 text-[0.6rem] text-[var(--ink-muted)]">{sale.loader.paymentNote}</p>
                          )}
                          {sale.loader?.phone && (
                            <a
                              href={`tel:${sale.loader.phone}`}
                              className="mt-0.5 inline-block text-[0.6rem] font-bold text-[#0f6b46] underline"
                            >
                              Call {sale.loader.phone}
                            </a>
                          )}
                        </div>
                      </div>

                      {sale.paymentProof ? (
                        <div className="mt-2 flex items-center gap-2">
                          <ZoomImage
                            src={sale.paymentProof}
                            alt="Your payment screenshot"
                            title="Your payment screenshot"
                            className="h-14 w-14 flex-none rounded-lg"
                            imgClassName="h-full w-full object-cover"
                            hint={false}
                          />
                          <p className="flex items-center gap-1 text-[0.62rem] font-bold text-[#0f6b46]">
                            <CheckCircle2 size={12} /> Screenshot sent. Waiting for the loader.
                          </p>
                          <label className="ml-auto cursor-pointer text-[0.6rem] font-bold text-[var(--ink-muted)] underline">
                            Replace
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(event) => {
                                void uploadCoinProof(sale.id, event.target.files?.[0]);
                                event.target.value = '';
                              }}
                            />
                          </label>
                        </div>
                      ) : (
                        <label
                          className={cn(
                            'btn btn-primary mt-2 flex w-full cursor-pointer items-center justify-center gap-1.5 py-2 text-[0.7rem]',
                            proofFor === sale.id && 'pointer-events-none opacity-60',
                          )}
                        >
                          <ImagePlus size={13} />
                          {proofFor === sale.id ? 'Uploading…' : 'Upload payment screenshot'}
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(event) => {
                              void uploadCoinProof(sale.id, event.target.files?.[0]);
                              event.target.value = '';
                            }}
                          />
                        </label>
                      )}

                      <button
                        onClick={() => cancelCoinRequest(sale.id)}
                        className="mt-1.5 block w-full text-center text-[0.62rem] font-bold text-[#8f2020] underline"
                      >
                        Cancel request
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </GlassCard>

          <GlassCard className="p-3">
            <h2 className="section-title mb-2 flex items-center gap-1.5 text-[1rem]">
              <ReceiptText size={15} /> Completed purchases
            </h2>
            {!history.data?.purchases.length && (
              <EmptyState
                icon={<ReceiptText size={22} />}
                title="No purchases yet"
                description="Coins you buy from a money loader will appear here with a receipt."
                action={
                  <Button size="sm" onClick={() => setTopUpOpen(true)}>
                    <Plus size={13} /> Buy coins
                  </Button>
                }
              />
            )}
            <div className="space-y-1.5">
              {history.data?.purchases.map((sale) => (
                <div key={sale.id} className="rounded-xl bg-white/30 px-2.5 py-2">
                  <div className="flex items-center gap-2">
                    <span className="flex h-8 w-8 flex-none items-center justify-center rounded-lg bg-[#0b2318]/8">
                      <CoinIcon size={15} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.78rem] font-bold">
                        {sale.coins.toLocaleString()} coins from {sale.loader?.businessName || 'a money loader'}
                      </p>
                      <p className="truncate text-[0.62rem] text-[var(--ink-muted)]">
                        {formatNpr(sale.amountNpr)} · {formatDate(sale.createdAt)}
                      </p>
                    </div>
                    <span className={statusClass(sale.status)}>{sale.status}</span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2 pl-10">
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          disabled={sale.status !== 'completed' || Boolean(sale.rating) || rate.isPending}
                          onClick={() =>
                            rate.mutate(
                              { id: sale.id, rating: star },
                              {
                                onSuccess: () => toast.success('Thanks! Your rating helps other buyers.'),
                                onError: (error) => toast.error((error as Error).message),
                              },
                            )
                          }
                          aria-label={`Rate ${star} star${star === 1 ? '' : 's'}`}
                          className="p-0.5 disabled:cursor-default"
                        >
                          <Star
                            size={13}
                            className={cn(
                              sale.rating && star <= sale.rating
                                ? 'fill-[#e8bd58] text-[#e8bd58]'
                                : 'text-[var(--ink-muted)]',
                            )}
                          />
                        </button>
                      ))}
                    </div>
                    <span className="text-[0.6rem] text-[var(--ink-muted)]">
                      {sale.rating
                        ? `You rated ${sale.rating}/5`
                        : sale.status === 'completed'
                          ? 'Rate this loader'
                          : 'Rating opens after coins arrive'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </GlassCard>

          <InfoBanner tone="info">
            <span className="flex items-center gap-1.5 font-semibold">
              <ShieldCheck size={14} /> Coins are paid in cash to an approved money loader.
            </span>
            <p className="mt-1 text-[0.68rem] opacity-85">
              Sathi never asks for a bank password, wallet PIN or OTP.
            </p>
          </InfoBanner>
        </div>
      )}

      <Link to="/gifts" className="mx-auto mt-4 flex items-center gap-1 text-[0.72rem] font-bold text-white/75 hover:text-white">
        <ArrowLeft size={13} /> Back to gifts
      </Link>

      {/* Withdraw */}
      <Modal
        open={withdrawOpen}
        onClose={() => setWithdrawOpen(false)}
        title="Withdraw earnings"
        description={`Minimum ${formatNpr(min)}. Funds arrive after admin approval.`}
        footer={
          <Button
            full
            loading={withdraw.isPending}
            disabled={!amount || Number(amount) < min || Number(amount) > data.balance || account.trim().length < 4}
            onClick={submitWithdraw}
          >
            <ArrowUpRight size={15} /> Request withdrawal
          </Button>
        }
      >
        <div className="space-y-3">
          <div className="rounded-2xl bg-white/35 p-3 text-center">
            <p className="text-[0.62rem] font-extrabold uppercase tracking-widest text-[var(--ink-muted)]">Available</p>
            <p className="font-display text-[1.5rem] font-extrabold">{formatNpr(data.balance)}</p>
          </div>
          <Field label="Amount (NPR)" hint={`You can withdraw up to ${formatNpr(data.balance)}.`}>
            <input
              type="number"
              min={min}
              max={data.balance}
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              className="field"
              placeholder={String(min)}
            />
          </Field>
          <div className="flex flex-wrap gap-1.5">
            {[min, 2000, 3000, data.balance].filter((value, index, list) => value >= min && value <= data.balance && list.indexOf(value) === index).map((value) => (
              <button key={value} onClick={() => setAmount(String(value))} className="chip">
                {formatNpr(value)}
              </button>
            ))}
          </div>
          <Field label="Payout method">
            <div className="flex gap-1.5">
              {(['bank', 'wallet'] as const).map((value) => (
                <button
                  key={value}
                  onClick={() => setMethod(value)}
                  className={cn('chip flex-1 justify-center capitalize', method === value && 'chip-active')}
                >
                  {value}
                </button>
              ))}
            </div>
          </Field>
          <Field
            label={method === 'bank' ? 'Bank account' : 'Wallet number'}
            hint="Bank name and account number, or the wallet number that should receive the money."
          >
            <input
              value={account}
              onChange={(event) => setAccount(event.target.value)}
              className="field"
              placeholder={method === 'bank' ? 'Nabil Bank · 0123456789012' : '98XXXXXXXX'}
              maxLength={120}
            />
          </Field>
          <p className="text-[0.66rem] leading-snug text-[var(--ink-muted)]">
            Your balance is reserved immediately. If the request is rejected, the amount is refunded to your wallet automatically.
          </p>
        </div>
      </Modal>

      {/* Transfer coins */}
      <Modal
        open={transferOpen}
        onClose={() => setTransferOpen(false)}
        title="Send coins"
        description="Transfer coins to any Sathi member. No fees, arrives instantly."
        footer={
          <Button
            full
            loading={transferCoins.isPending}
            disabled={
              !recipient.trim() ||
              !transferAmount ||
              Number(transferAmount) < 1 ||
              Number(transferAmount) > data.coins
            }
            onClick={submitTransfer}
          >
            <Send size={15} /> Send coins
          </Button>
        }
      >
        <div className="space-y-3">
          <div className="rounded-2xl bg-white/35 p-3 text-center">
            <p className="text-[0.62rem] font-extrabold uppercase tracking-widest text-[var(--ink-muted)]">
              Your coins
            </p>
            <p className="flex items-center justify-center gap-1.5 font-display text-[1.5rem] font-extrabold">
              <CoinIcon size={20} /> {data.coins.toLocaleString()}
            </p>
          </div>
          <Field label="Recipient" hint="Enter their handle, email or member id.">
            <input
              value={recipient}
              onChange={(event) => setRecipient(event.target.value)}
              className="field"
              placeholder="@sita or name@example.com"
              maxLength={120}
            />
          </Field>
          <Field label="Coins" hint={`You can send up to ${data.coins.toLocaleString()} coins.`}>
            <input
              type="number"
              min={1}
              max={data.coins}
              value={transferAmount}
              onChange={(event) => setTransferAmount(event.target.value)}
              className="field"
              placeholder="50"
            />
          </Field>
          <Field label="Note (optional)">
            <input
              value={transferNote}
              onChange={(event) => setTransferNote(event.target.value)}
              className="field"
              placeholder="Thanks for the help!"
              maxLength={200}
            />
          </Field>
          <p className="text-[0.66rem] leading-snug text-[var(--ink-muted)]">
            Coins move instantly and cannot be reversed. Double-check the recipient before sending.
          </p>
        </div>
      </Modal>

      <MoneyLoaderSheet open={topUpOpen} onClose={() => setTopUpOpen(false)} />
    </div>
  );
}
