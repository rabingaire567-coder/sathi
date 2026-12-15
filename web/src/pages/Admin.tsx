import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BadgeCheck,
  Banknote,
  Bell,
  Building2,
  Check,
  Clock,
  Coins,
  Flag,
  ImagePlus,
  Landmark,
  Package,
  Plus,
  QrCode,
  Radio,
  Search,
  Send,
  Settings,
  ShieldBan,
  ShieldCheck,
  Sparkles,
  Store,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import {
  Avatar,
  Button,
  EmptyState,
  Field,
  GlassCard,
  PageHeader,
  PageLoader,
  Tabs,
} from '../components/ui';
import { ZoomImage } from '../components/ZoomImage';
import {
  useAdminAction,
  useAdminAgencies,
  useAdminAudit,
  useAdminDisputes,
  useAdminGifts,
  useAdminLoaderOrders,
  useAdminLoaderSettings,
  useAdminLoaders,
  useAdminLoaderSettlements,
  useAdminMembers,
  useAdminMonetization,
  useAdminOverview,
  useAdminLiveRooms,
  useAdminPlatformSettings,
  useAdminProductReports,
  useAdminVerifications,
  useAdminWithdrawals,
  useUpload,
} from '../lib/queries';
import type { AdminMember, AdminVerificationRequest, LoaderOrder } from '../lib/types';
import { cn, formatDate, formatNpr, mediaUrl, statusClass, timeAgo } from '../lib/utils';
import { useAuthStore } from '../store/auth';
import { toast } from '../store/toast';

type AdminTab =
  | 'overview'
  | 'withdrawals'
  | 'monetization'
  | 'agencies'
  | 'loaders'
  | 'moderation'
  | 'live'
  | 'verification'
  | 'notify'
  | 'ledger';

export default function Admin() {
  const user = useAuthStore((state) => state.user);

  if (!user) return <PageLoader label="Checking access" />;

  if (user.role !== 'admin' && user.role !== 'moderator') {
    return (
      <EmptyState
        icon={<ShieldCheck size={24} />}
        title="Staff only"
        description="This console is limited to Sathi admins and moderators."
        action={
          <Link to="/" className="btn btn-primary">
            Back home
          </Link>
        }
      />
    );
  }

  return user.role === 'admin' ? <AdminConsole /> : <ModeratorConsole />;
}

function AdminConsole() {
  const [tab, setTab] = useState<AdminTab>('overview');
  const overview = useAdminOverview();
  const withdrawals = useAdminWithdrawals();
  const monetization = useAdminMonetization();
  const agencies = useAdminAgencies();
  const loaders = useAdminLoaders();
  const loaderOrders = useAdminLoaderOrders();
  const settlements = useAdminLoaderSettlements();
  const reports = useAdminProductReports();
  const disputes = useAdminDisputes();
  const verifications = useAdminVerifications();
  const action = useAdminAction();

  const pendingWithdrawals = (withdrawals.data?.withdrawals || []).filter((item) => item.status === 'pending');
  const pendingMonetization = (monetization.data?.applications || []).filter((item) => item.status === 'pending');
  const pendingLoaders = (loaders.data?.loaders || []).filter((item) => item.status === 'pending');
  const pendingVerifications = (verifications.data?.requests || []).filter(
    (item) => item.status === 'pending' || !item.status,
  ).length;
  const moderationCount =
    (reports.data?.reports.length || 0) +
    (disputes.data?.disputes.length || 0) +
    (disputes.data?.gigDisputes?.length || 0);

  const reviewWithdrawal = async (id: string, status: 'approved' | 'rejected') => {
    if (!window.confirm(`${status === 'approved' ? 'Approve' : 'Reject'} this withdrawal?`)) return;
    let note: string | undefined;
    if (status === 'rejected') {
      const input = window.prompt('Reason for rejection (shared with the member, and the money is refunded):');
      if (input === null) return;
      note = input.trim() || undefined;
    }
    try {
      await action.mutateAsync({ path: `/admin/withdrawals/${id}`, body: { status, note } });
      toast.success(`Withdrawal ${status}.`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const reviewMonetization = async (
    id: string,
    status: 'approved' | 'rejected',
    currentTier: string,
  ) => {
    const note = window.prompt(
      status === 'rejected'
        ? 'Reason for rejection (shown to the creator):'
        : 'Approval note for the creator (optional):',
    );
    if (note === null) return;
    if (status === 'rejected' && !note.trim()) {
      toast.error('Add a short reason so the creator knows what to improve.');
      return;
    }
    let tier: string | undefined;
    if (status === 'approved') {
      const input = window.prompt('Approve at which tier? rising, active or professional', currentTier);
      if (input === null) return;
      tier = input.trim().toLowerCase();
      if (!['rising', 'active', 'professional'].includes(tier)) {
        toast.error('Tier must be rising, active or professional.');
        return;
      }
    }
    try {
      await action.mutateAsync({
        path: `/admin/monetization/${id}`,
        body: { status, note: note.trim(), tier },
      });
      toast.success(`Application ${status}.`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const verifyAgency = async (id: string, verified: boolean) => {
    try {
      await action.mutateAsync({ path: `/admin/agencies/${id}`, body: { verified } });
      toast.success(verified ? 'Agency verified.' : 'Agency verification removed.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const setLoaderStatus = async (id: string, status: 'approved' | 'suspended' | 'pending') => {
    try {
      await action.mutateAsync({ path: `/admin/loaders/${id}`, body: { status } });
      toast.success(`Loader ${status}.`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const giveStock = async (id: string, name: string) => {
    const input = window.prompt(`How many coins of stock for ${name}? (steps of 100)`);
    if (!input) return;
    const coins = Number(input);
    if (!Number.isFinite(coins) || coins < 100 || coins % 100 !== 0) {
      toast.error('Enter a whole number of coins in steps of 100.');
      return;
    }
    try {
      await action.mutateAsync({
        path: `/admin/loaders/${id}/stock`,
        method: 'post',
        body: { coins, note: 'Admin stock delivery' },
      });
      toast.success(`${coins.toLocaleString()} coins added to ${name}'s stock.`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const settle = async (id: string, direction: 'loader_to_owner' | 'owner_to_loader') => {
    const input = window.prompt(
      direction === 'loader_to_owner' ? 'Cash the loader paid Sathi (NPR):' : 'Cash Sathi paid the loader (NPR):',
    );
    if (!input) return;
    const amountNpr = Number(input);
    if (!Number.isFinite(amountNpr) || amountNpr <= 0) {
      toast.error('Enter a valid amount.');
      return;
    }
    try {
      await action.mutateAsync({
        path: '/admin/loader-settlements',
        method: 'post',
        body: { loaderId: id, direction, amountNpr },
      });
      toast.success('Settlement recorded.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const deliverOrder = async (order: LoaderOrder) => {
    const name = order.loader?.name || 'this loader';
    if (!order.paymentProof) {
      toast.error('The loader has not uploaded a payment screenshot yet.');
      return;
    }
    if (
      !window.confirm(
        `Send ${order.coins.toLocaleString()} points to ${name}? Only do this after checking the ${formatNpr(order.amountNpr)} payment screenshot.`,
      )
    ) {
      return;
    }
    try {
      await action.mutateAsync({ path: `/admin/loader-orders/${order.id}`, body: { status: 'delivered' } });
      toast.success(`${order.coins.toLocaleString()} points sent to ${name}.`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const cancelOrder = async (order: LoaderOrder) => {
    if (!window.confirm('Cancel this point request?')) return;
    try {
      await action.mutateAsync({ path: `/admin/loader-orders/${order.id}`, body: { status: 'cancelled' } });
      toast.success('Point request cancelled.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Admin console"
        subtitle="Payouts, creators, agencies and money loaders."
        action={
          <Link to="/settings" className="btn btn-cream px-3 py-2 text-[0.72rem]">
            Settings
          </Link>
        }
      />

      <Tabs
        value={tab}
        onChange={(value) => setTab(value)}
        items={[
          { key: 'overview', label: 'Overview' },
          { key: 'withdrawals', label: 'Payouts', badge: pendingWithdrawals.length },
          { key: 'monetization', label: 'Creators', badge: pendingMonetization.length },
          { key: 'agencies', label: 'Agencies' },
          { key: 'loaders', label: 'Loaders', badge: pendingLoaders.length },
          { key: 'moderation', label: 'Moderation', badge: moderationCount },
          { key: 'live', label: 'Live' },
          { key: 'verification', label: 'Verification', badge: pendingVerifications },
          { key: 'notify', label: 'Notify' },
          { key: 'ledger', label: 'Ledger' },
        ]}
      />

      {tab === 'overview' && (
        <div className="mt-3 space-y-3">
          {overview.isLoading && <PageLoader label="Loading overview" />}
          {overview.data && (
            <>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { label: 'Members', value: overview.data.users.toLocaleString(), icon: Users, tone: 'bg-[#2f8b5e]/15 text-[#1f6b4a]' },
                  { label: 'Posts', value: overview.data.posts.toLocaleString(), icon: Sparkles, tone: 'bg-[#3a7bd5]/15 text-[#2a5fa8]' },
                  { label: 'Revenue', value: formatNpr(overview.data.revenue), icon: Banknote, tone: 'bg-[#e8bd58]/22 text-[#8a5a00]' },
                  { label: 'Coins sold', value: overview.data.coinsSold.toLocaleString(), icon: Coins, tone: 'bg-[#8e6bd5]/12 text-[#5a3fa8]' },
                ].map((card) => (
                  <GlassCard key={card.label} className="p-3">
                    <span className={cn('flex h-8 w-8 items-center justify-center rounded-lg', card.tone)}>
                      <card.icon size={15} />
                    </span>
                    <p className="mt-1.5 truncate font-display text-[1.05rem] font-extrabold leading-none">{card.value}</p>
                    <p className="mt-0.5 text-[0.6rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">{card.label}</p>
                  </GlassCard>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {[
                  { label: 'Pending payouts', value: overview.data.pendingWithdrawals, icon: Landmark, tab: 'withdrawals' as AdminTab },
                  { label: 'Creator reviews', value: overview.data.pendingMonetization, icon: BadgeCheck, tab: 'monetization' as AdminTab },
                  { label: 'Pending loaders', value: overview.data.pendingLoaders, icon: Store, tab: 'loaders' as AdminTab },
                  { label: 'Agencies', value: overview.data.agencies, icon: Building2, tab: 'agencies' as AdminTab },
                ].map((card) => (
                  <button
                    key={card.label}
                    onClick={() => setTab(card.tab)}
                    className="glass card p-3 text-left transition hover:bg-white/45"
                  >
                    <card.icon size={15} className="text-[var(--ink-soft)]" />
                    <p className="mt-1.5 font-display text-[1.1rem] font-extrabold leading-none">{card.value}</p>
                    <p className="mt-0.5 text-[0.6rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">{card.label}</p>
                  </button>
                ))}
              </div>

              <GlassCard className="p-4">
                <h2 className="section-title mb-2 text-[1.02rem]">Revenue by type</h2>
                {!Object.keys(overview.data.revenueByKind).length && (
                  <p className="py-3 text-center text-xs text-[var(--ink-muted)]">No completed coin orders yet.</p>
                )}
                <div className="space-y-2">
                  {Object.entries(overview.data.revenueByKind).map(([kind, value]) => {
                    const total = Math.max(1, overview.data!.revenue);
                    return (
                      <div key={kind} className="flex items-center gap-2">
                        <span className="w-20 flex-none text-[0.7rem] font-semibold capitalize">{kind}</span>
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#0b2318]/8">
                          <div className="h-full rounded-full bg-gradient-to-r from-[#7ac943] to-[#2f8b5e]" style={{ width: `${Math.round((value / total) * 100)}%` }} />
                        </div>
                        <span className="w-24 flex-none text-right text-[0.68rem] font-bold">{formatNpr(value)}</span>
                      </div>
                    );
                  })}
                </div>
              </GlassCard>
            </>
          )}
        </div>
      )}

      {tab === 'withdrawals' && (
        <div className="mt-3 space-y-2">
          {withdrawals.isLoading && <PageLoader label="Loading payouts" />}
          {!withdrawals.isLoading && !withdrawals.data?.withdrawals.length && (
            <EmptyState icon={<Landmark size={22} />} title="No withdrawal requests" description="Creator payout requests will appear here." />
          )}
          {withdrawals.data?.withdrawals.map((item) => (
            <GlassCard key={item.id} className="p-3">
              <div className="flex items-center gap-2.5">
                <Avatar src={item.user.avatar} name={item.user.name} size="sm" verified={item.user.verified} />
                <div className="min-w-0 flex-1">
                  <Link to={`/u/${item.user.handle}`} className="truncate text-[0.82rem] font-bold hover:underline">
                    {item.user.name}
                  </Link>
                  <p className="text-[0.64rem] text-[var(--ink-muted)]">
                    @{item.user.handle} · {item.method === 'bank' ? 'Bank' : 'Wallet'} {item.account} · {timeAgo(item.createdAt)}
                  </p>
                  {item.reference && (
                    <p className="mt-0.5 text-[0.62rem] font-semibold text-[#0f6b46]">
                      Ref {item.reference}
                      {item.reviewedBy ? ` · reviewed by @${item.reviewedBy.handle}` : ''}
                    </p>
                  )}
                  {item.note && (
                    <p className="mt-0.5 rounded-md bg-white/30 px-1.5 py-0.5 text-[0.62rem] text-[#8a5a00]">{item.note}</p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-[0.86rem] font-extrabold">{formatNpr(item.amount)}</p>
                  <span className={statusClass(item.status)}>{item.status}</span>
                </div>
              </div>
              {item.status === 'pending' && (
                <div className="mt-2 flex gap-1.5">
                  <Button
                    size="sm"
                    className="flex-1 px-2 py-1.5 text-[0.7rem]"
                    loading={action.isPending}
                    onClick={() => reviewWithdrawal(item.id, 'approved')}
                  >
                    <Check size={13} /> Approve & pay
                  </Button>
                  <Button
                    size="sm"
                    variant="danger"
                    className="flex-1 px-2 py-1.5 text-[0.7rem]"
                    loading={action.isPending}
                    onClick={() => reviewWithdrawal(item.id, 'rejected')}
                  >
                    <X size={13} /> Reject & refund
                  </Button>
                </div>
              )}
            </GlassCard>
          ))}
        </div>
      )}

      {tab === 'monetization' && (
        <div className="mt-3 space-y-2">
          {monetization.isLoading && <PageLoader label="Loading applications" />}
          {!monetization.isLoading && !monetization.data?.applications.length && (
            <EmptyState icon={<BadgeCheck size={22} />} title="No applications" description="Creator monetization applications will appear here." />
          )}
          {monetization.data?.applications.map((application) => (
            <GlassCard key={application.id} className="p-3">
              <div className="flex items-center gap-2.5">
                <Avatar src={application.user.avatar} name={application.user.name} size="sm" verified={application.user.verified} />
                <div className="min-w-0 flex-1">
                  <Link to={`/u/${application.user.handle}`} className="truncate text-[0.82rem] font-bold hover:underline">
                    {application.user.name}
                  </Link>
                  <p className="text-[0.64rem] text-[var(--ink-muted)]">
                    @{application.user.handle} · {application.tier} · {formatDate(application.createdAt)}
                  </p>
                </div>
                <span className={statusClass(application.status)}>{application.status}</span>
              </div>
              {application.note && (
                <p className="mt-1.5 rounded-lg bg-white/30 px-2 py-1.5 text-[0.68rem] leading-snug text-[var(--ink-soft)]">
                  {application.note}
                </p>
              )}
              {application.decisionNote && (
                <p className="mt-1.5 rounded-lg bg-[#0f6b46]/8 px-2 py-1.5 text-[0.66rem] leading-snug text-[var(--ink-soft)]">
                  Decision: {application.decisionNote}
                  {application.reviewedBy ? ` · ${application.reviewedBy.name}` : ''}
                </p>
              )}
              {application.status === 'pending' && (
                <div className="mt-2 flex gap-1.5">
                  <Button size="sm" className="flex-1 px-2 py-1.5 text-[0.7rem]" loading={action.isPending} onClick={() => reviewMonetization(application.id, 'approved', application.tier)}>
                    <Check size={13} /> Approve
                  </Button>
                  <Button size="sm" variant="danger" className="flex-1 px-2 py-1.5 text-[0.7rem]" loading={action.isPending} onClick={() => reviewMonetization(application.id, 'rejected', application.tier)}>
                    <X size={13} /> Reject
                  </Button>
                </div>
              )}
            </GlassCard>
          ))}
        </div>
      )}

      {tab === 'agencies' && (
        <div className="mt-3 space-y-2">
          {agencies.isLoading && <PageLoader label="Loading agencies" />}
          {agencies.data?.agencies.map((agency) => (
            <GlassCard key={agency.id} className="flex items-center gap-2.5 p-3">
              {agency.logo ? (
                <img src={mediaUrl(agency.logo)} alt="" className="h-10 w-10 flex-none rounded-xl object-cover" />
              ) : (
                <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-white/40">
                  <Building2 size={17} />
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 truncate text-[0.82rem] font-bold">
                  {agency.name} {agency.verified && <BadgeCheck size={13} className="text-[#2a5fa8]" />}
                </p>
                <p className="truncate text-[0.64rem] text-[var(--ink-muted)]">
                  Owner {agency.owner.name} · {agency.points.toLocaleString()} pts · {agency.membersCount} members
                </p>
              </div>
              <Button
                size="sm"
                variant={agency.verified ? 'soft' : 'primary'}
                className="px-2.5 py-1.5 text-[0.68rem]"
                loading={action.isPending}
                onClick={() => verifyAgency(agency.id, !agency.verified)}
              >
                {agency.verified ? 'Unverify' : 'Verify'}
              </Button>
            </GlassCard>
          ))}
          {!agencies.isLoading && !agencies.data?.agencies.length && (
            <EmptyState icon={<Building2 size={22} />} title="No agencies yet" description="Creator teams will appear here." />
          )}
        </div>
      )}

      {tab === 'loaders' && (
        <div className="mt-3 space-y-3">
          <LoaderPaymentSettingsCard />

          {loaders.isLoading && <PageLoader label="Loading money loaders" />}
          {!loaders.isLoading && !loaders.data?.loaders.length && (
            <EmptyState
              icon={<Store size={22} />}
              title="No money loaders yet"
              description="Members who apply to sell coins will appear here for approval."
            />
          )}

          {loaders.data?.loaders.map((loader) => (
            <GlassCard key={loader.id} className="p-3">
              <div className="flex items-center gap-2.5">
                <Avatar src={loader.avatar} name={loader.name} size="sm" verified={false} />
                <div className="min-w-0 flex-1">
                  <Link to={`/u/${loader.handle}`} className="truncate text-[0.82rem] font-bold hover:underline">
                    {loader.profile?.businessName || loader.name}
                  </Link>
                  <p className="truncate text-[0.64rem] text-[var(--ink-muted)]">
                    @{loader.handle} · {loader.profile?.area || 'Nepal'} · {loader.profile?.phone || loader.email}
                  </p>
                </div>
                <span className={statusClass(loader.status)}>{loader.status}</span>
              </div>

              <div className="mt-2 grid grid-cols-4 gap-1.5 text-center">
                {[
                  { label: 'Points', value: (loader.profile?.stockCoins || 0).toLocaleString() },
                  { label: 'Sold', value: (loader.profile?.soldCoins || 0).toLocaleString() },
                  { label: 'Wholesale', value: formatNpr(loader.profile?.wholesaleRate || 0) },
                  { label: 'Retail', value: formatNpr(loader.profile?.retailRate || 0) },
                ].map((stat) => (
                  <div key={stat.label} className="rounded-lg bg-white/30 px-1 py-1.5">
                    <p className="font-display text-[0.8rem] font-extrabold leading-none">{stat.value}</p>
                    <p className="mt-0.5 text-[0.52rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">
                      {stat.label}
                    </p>
                  </div>
                ))}
              </div>

              <div className="mt-2 flex flex-wrap gap-1.5">
                {loader.status !== 'approved' ? (
                  <Button
                    size="sm"
                    className="px-2 py-1.5 text-[0.68rem]"
                    loading={action.isPending}
                    onClick={() => setLoaderStatus(loader.id, 'approved')}
                  >
                    <Check size={12} /> Approve
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="danger"
                    className="px-2 py-1.5 text-[0.68rem]"
                    loading={action.isPending}
                    onClick={() => setLoaderStatus(loader.id, 'suspended')}
                  >
                    <X size={12} /> Suspend
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="soft"
                  className="px-2 py-1.5 text-[0.68rem]"
                  disabled={loader.status !== 'approved'}
                  onClick={() => giveStock(loader.id, loader.profile?.businessName || loader.name)}
                >
                  <Package size={12} /> Give points
                </Button>
                <Button
                  size="sm"
                  variant="white"
                  className="px-2 py-1.5 text-[0.68rem]"
                  onClick={() => settle(loader.id, 'loader_to_owner')}
                >
                  <Banknote size={12} /> Loader paid
                </Button>
                <Button
                  size="sm"
                  variant="white"
                  className="px-2 py-1.5 text-[0.68rem]"
                  onClick={() => settle(loader.id, 'owner_to_loader')}
                >
                  <Coins size={12} /> Sathi paid
                </Button>
              </div>
            </GlassCard>
          ))}

          <GlassCard className="p-3">
            <h2 className="section-title mb-2 flex items-center gap-1.5 text-[1rem]">
              <Package size={15} /> Loader point requests
            </h2>
            {!loaderOrders.data?.orders.length && (
              <p className="py-4 text-center text-xs text-[var(--ink-muted)]">No stock orders yet.</p>
            )}
            <div className="space-y-1.5">
              {loaderOrders.data?.orders.map((order) => (
                <div
                  key={order.id}
                  className={cn(
                    'rounded-xl bg-white/30 px-2.5 py-2',
                    order.status === 'pending' && 'ring-1 ring-[#e8bd58]/60',
                  )}
                >
                  <div className="flex items-center gap-2">
                    {order.paymentProof && (
                      <ZoomImage
                        src={order.paymentProof}
                        alt={`Payment screenshot from ${order.loader?.name || 'loader'}`}
                        title={`Payment screenshot from ${order.loader?.name || 'loader'}`}
                        className="h-12 w-12 flex-none rounded-lg"
                        imgClassName="h-full w-full object-cover"
                        hint={false}
                        caption={`Check this matches ${formatNpr(order.amountNpr)} before sending points.`}
                      />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[0.76rem] font-bold">
                        {order.loader?.name || 'Loader'} · {order.coins.toLocaleString()} points
                      </p>
                      <p className="text-[0.6rem] text-[var(--ink-muted)]">
                        {formatNpr(order.amountNpr)} · {formatDate(order.createdAt)}
                      </p>
                      {order.note && (
                        <p className="mt-0.5 truncate text-[0.6rem] text-[var(--ink-muted)]">{order.note}</p>
                      )}
                    </div>
                    <span className={statusClass(order.status)}>{order.status}</span>
                  </div>
                  {order.status === 'pending' && !order.paymentProof && (
                    <p className="mt-1.5 rounded-lg bg-[#f4e3b8]/60 px-2 py-1.5 text-[0.62rem] font-semibold text-[#6b4d0b]">
                      Waiting for the loader to upload the payment screenshot.
                    </p>
                  )}
                  {order.status === 'pending' && (
                    <div className="mt-1.5 flex gap-1.5">
                      <Button
                        size="sm"
                        className="flex-1 px-2 py-1.5 text-[0.68rem]"
                        loading={action.isPending}
                        disabled={!order.paymentProof}
                        onClick={() => deliverOrder(order)}
                      >
                        <Send size={12} /> Payment received · send points
                      </Button>
                      <Button
                        size="sm"
                        variant="white"
                        className="px-2 py-1.5 text-[0.68rem]"
                        loading={action.isPending}
                        onClick={() => cancelOrder(order)}
                      >
                        Cancel
                      </Button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </GlassCard>

          <GlassCard className="p-3">
            <h2 className="section-title mb-2 flex items-center gap-1.5 text-[1rem]">
              <Banknote size={15} /> Cash settlements
            </h2>
            {!settlements.data?.settlements.length && (
              <p className="py-4 text-center text-xs text-[var(--ink-muted)]">No settlements yet.</p>
            )}
            <div className="space-y-1.5">
              {settlements.data?.settlements.map((settlement) => (
                <div key={settlement.id} className="flex items-center gap-2 rounded-xl bg-white/30 px-2.5 py-2">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.76rem] font-bold">
                      {settlement.loader?.name || 'Loader'} ·{' '}
                      {settlement.direction === 'loader_to_owner' ? 'paid Sathi' : 'was paid by Sathi'}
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
        </div>
      )}

      {tab === 'moderation' && <ModerationPanel canManage />}

      {tab === 'live' && <LiveControlPanel />}

      {tab === 'verification' && <VerificationPanel />}

      {tab === 'notify' && <NotifyPanel />}

      {tab === 'ledger' && <LedgerPanel />}

      <p className="mt-4 flex items-center justify-center gap-1.5 text-[0.64rem] text-white/60">
        <ShieldCheck size={11} /> Admin actions are logged and notify the member.
      </p>
    </div>
  );
}

function LoaderPaymentSettingsCard() {
  const settings = useAdminLoaderSettings();
  const action = useAdminAction();
  const upload = useUpload();
  const [qr, setQr] = useState('');
  const [note, setNote] = useState('');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (loaded || !settings.data) return;
    setQr(settings.data.qr);
    setNote(settings.data.note);
    setLoaded(true);
  }, [loaded, settings.data]);

  const save = async (nextQr: string, nextNote: string) => {
    try {
      await action.mutateAsync({
        path: '/admin/loader-settings',
        body: { qr: nextQr, note: nextNote.trim() },
      });
      toast.success('Loader payment QR saved.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const onFile = async (file?: File) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Choose a QR image (JPG, PNG or WEBP).');
      return;
    }
    try {
      const saved = await upload.mutateAsync(file);
      setQr(saved.url);
      await save(saved.url, note);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const remove = async () => {
    if (!window.confirm('Remove the loader payment QR?')) return;
    setQr('');
    await save('', note);
  };

  return (
    <GlassCard className="p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="section-title flex items-center gap-1.5 text-[1rem]">
            <QrCode size={15} /> Loader payment QR
          </h2>
          <p className="mt-0.5 text-[0.66rem] text-[var(--ink-muted)]">
            Loaders scan this QR, pay you outside the app, then request points here. Verify the payment before
            sending points.
          </p>
        </div>
        <span className="rounded-full bg-[#2f8b5e]/12 px-2 py-1 text-[0.58rem] font-extrabold uppercase tracking-wide text-[#145538]">
          Admin only
        </span>
      </div>

      <div className="mt-2 flex items-center gap-3">
        {qr ? (
          <img
            src={mediaUrl(qr)}
            alt="Loader payment QR"
            className="h-28 w-28 flex-none rounded-xl border border-white/70 bg-white object-contain p-1"
          />
        ) : (
          <span className="flex h-28 w-28 flex-none items-center justify-center rounded-xl border border-dashed border-white/70 bg-white/30">
            <QrCode size={30} className="text-[var(--ink-muted)]" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <label className="btn btn-soft cursor-pointer px-3 py-2 text-[0.72rem]">
            <ImagePlus size={14} /> {qr ? 'Replace QR' : 'Upload QR'}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(event) => {
                void onFile(event.target.files?.[0]);
                event.target.value = '';
              }}
            />
          </label>
          {qr && (
            <button
              type="button"
              onClick={() => void remove()}
              className="mt-1.5 block text-[0.64rem] font-bold text-[#8f2020] underline"
            >
              Remove QR
            </button>
          )}
          <p className="mt-1.5 text-[0.6rem] leading-snug text-[var(--ink-muted)]">
            Upload the QR from your bank, eSewa or Khalti app. Loaders see this on their Money loader page.
          </p>
        </div>
      </div>

      <Field label="Note shown to loaders">
        <input
          value={note}
          onChange={(event) => setNote(event.target.value)}
          className="field"
          placeholder="e.g. eSewa 98XXXXXXXX (Sathi Support)"
          maxLength={200}
        />
      </Field>
      <Button full loading={action.isPending || upload.isPending} onClick={() => void save(qr, note)}>
        Save loader payment QR
      </Button>
    </GlassCard>
  );
}

function ModeratorConsole() {
  const [tab, setTab] = useState<'moderation' | 'verification'>('moderation');
  const reports = useAdminProductReports();
  const disputes = useAdminDisputes();
  const verifications = useAdminVerifications();
  const moderationCount =
    (reports.data?.reports.length || 0) +
    (disputes.data?.disputes.length || 0) +
    (disputes.data?.gigDisputes?.length || 0);

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Moderator console"
        subtitle="Review reports, listings and verification requests."
        action={
          <Link to="/settings" className="btn btn-cream px-3 py-2 text-[0.72rem]">
            Settings
          </Link>
        }
      />

      <Tabs
        value={tab}
        onChange={(value) => setTab(value)}
        items={[
          { key: 'moderation', label: 'Moderation', badge: moderationCount },
          { key: 'verification', label: 'Verification', badge: (verifications.data?.requests || []).filter((item) => item.status === 'pending' || !item.status).length },
        ]}
      />

      {tab === 'moderation' && <ModerationPanel />}
      {tab === 'verification' && <VerificationPanel />}

      <p className="mt-4 flex items-center justify-center gap-1.5 text-[0.64rem] text-white/60">
        <ShieldCheck size={11} /> Moderator actions are logged for the Sathi team.
      </p>
    </div>
  );
}

function ModerationPanel({ canManage = false }: { canManage?: boolean }) {
  const reports = useAdminProductReports();
  const disputes = useAdminDisputes();
  const action = useAdminAction();

  const resolveReport = async (id: string, decision: 'dismiss' | 'remove') => {
    if (!window.confirm(decision === 'remove' ? 'Remove this listing?' : 'Dismiss this report?')) return;
    try {
      await action.mutateAsync({ path: `/admin/product-reports/${id}`, body: { action: decision } });
      toast.success(decision === 'remove' ? 'Listing removed.' : 'Report dismissed.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const resolveDispute = async (id: string, decision: 'refund' | 'release') => {
    if (!window.confirm(decision === 'refund' ? 'Refund the buyer and close this dispute?' : 'Release escrow to the seller?')) return;
    try {
      await action.mutateAsync({ path: `/orders/${id}/resolve`, method: 'post', body: { action: decision } });
      toast.success(decision === 'refund' ? 'Buyer refunded.' : 'Escrow released to the seller.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const resolveGigDispute = async (id: string, decision: 'refund' | 'release') => {
    if (
      !window.confirm(
        decision === 'refund'
          ? 'Refund the buyer and close this freelancer dispute?'
          : 'Release escrow coins to the freelancer?',
      )
    ) {
      return;
    }
    try {
      await action.mutateAsync({ path: `/admin/gig-disputes/${id}/resolve`, method: 'post', body: { action: decision } });
      toast.success(decision === 'refund' ? 'Buyer refunded.' : 'Escrow released to the freelancer.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <div className="mt-3 space-y-3">
      <MembersAndRoles canManage={canManage} />

      <GlassCard className="p-3">
        <h2 className="section-title mb-2 flex items-center gap-1.5 text-[1rem]">
          <Flag size={15} /> Reported listings
        </h2>
        {reports.isLoading && <PageLoader label="Loading reports" />}
        {!reports.isLoading && !reports.data?.reports.length && (
          <p className="py-4 text-center text-xs text-[var(--ink-muted)]">No open listing reports.</p>
        )}
        <div className="space-y-2">
          {reports.data?.reports.map((report) => (
            <div key={report.id} className="rounded-xl bg-white/30 p-2.5">
              <div className="flex items-center gap-2">
                {report.product.image ? (
                  <img src={mediaUrl(report.product.image)} alt="" className="h-10 w-10 flex-none rounded-lg object-cover" />
                ) : (
                  <span className="flex h-10 w-10 flex-none items-center justify-center rounded-lg bg-white/40">
                    <Package size={16} />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <Link to={`/marketplace/${report.product.id}`} className="block truncate text-[0.78rem] font-bold hover:underline">
                    {report.product.title}
                  </Link>
                  <p className="truncate text-[0.62rem] text-[var(--ink-muted)]">
                    @{report.product.seller.handle} · reported by @{report.reporter.handle} · {timeAgo(report.createdAt)}
                  </p>
                </div>
                <span className="status-pill status-pending capitalize">{report.reason.replace('_', ' ')}</span>
              </div>
              {report.details && (
                <p className="mt-1.5 rounded-lg bg-white/35 px-2 py-1 text-[0.68rem]">{report.details}</p>
              )}
              <div className="mt-2 flex gap-1.5">
                <Button
                  size="sm"
                  variant="soft"
                  className="px-2 py-1 text-[0.66rem]"
                  onClick={() => resolveReport(report.id, 'remove')}
                >
                  <X size={12} /> Remove listing
                </Button>
                <Button
                  size="sm"
                  variant="white"
                  className="px-2 py-1 text-[0.66rem]"
                  onClick={() => resolveReport(report.id, 'dismiss')}
                >
                  <Check size={12} /> Dismiss
                </Button>
              </div>
            </div>
          ))}
        </div>
      </GlassCard>

      <GlassCard className="p-3">
        <h2 className="section-title mb-2 flex items-center gap-1.5 text-[1rem]">
          <ShieldCheck size={15} /> Escrow disputes
        </h2>
        {!disputes.data?.disputes.length && (
          <p className="py-4 text-center text-xs text-[var(--ink-muted)]">No disputed orders.</p>
        )}
        <div className="space-y-2">
          {disputes.data?.disputes.map((dispute) => (
            <div key={dispute.id} className="rounded-xl bg-white/30 p-2.5">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <Link to={`/marketplace/orders/${dispute.id}`} className="block truncate text-[0.78rem] font-bold hover:underline">
                    {dispute.productTitle || 'Marketplace order'}
                  </Link>
                  <p className="truncate text-[0.62rem] text-[var(--ink-muted)]">
                    buyer @{dispute.buyer.handle} · seller {dispute.seller ? `@${dispute.seller.handle}` : 'unknown'} · {timeAgo(dispute.createdAt)}
                  </p>
                </div>
                <span className="flex items-center gap-1 text-[0.72rem] font-extrabold text-[#0f6b46]">
                  <Coins size={12} /> {dispute.amountCoins.toLocaleString()}
                </span>
              </div>
              {canManage ? (
                <div className="mt-2 flex gap-1.5">
                  <Button
                    size="sm"
                    variant="soft"
                    className="px-2 py-1 text-[0.66rem]"
                    onClick={() => resolveDispute(dispute.id, 'refund')}
                  >
                    <X size={12} /> Refund buyer
                  </Button>
                  <Button
                    size="sm"
                    variant="white"
                    className="px-2 py-1 text-[0.66rem]"
                    onClick={() => resolveDispute(dispute.id, 'release')}
                  >
                    <Check size={12} /> Release to seller
                  </Button>
                </div>
              ) : (
                <p className="mt-2 rounded-lg bg-white/35 px-2 py-1 text-[0.64rem] text-[var(--ink-muted)]">
                  Admin decision required for escrow money.
                </p>
              )}
            </div>
          ))}
        </div>
      </GlassCard>

      <GlassCard className="p-3">
        <h2 className="section-title mb-2 flex items-center gap-1.5 text-[1rem]">
          <ShieldCheck size={15} /> Freelancer escrow disputes
        </h2>
        {!disputes.data?.gigDisputes?.length && (
          <p className="py-4 text-center text-xs text-[var(--ink-muted)]">No disputed freelancer orders.</p>
        )}
        <div className="space-y-2">
          {(disputes.data?.gigDisputes || []).map((dispute) => (
            <div key={dispute.id} className="rounded-xl bg-white/30 p-2.5">
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[0.78rem] font-bold">{dispute.gigTitle || 'Gig order'}</p>
                  <p className="truncate text-[0.62rem] text-[var(--ink-muted)]">
                    buyer @{dispute.buyer.handle} · freelancer @{dispute.seller.handle} · {timeAgo(dispute.createdAt)}
                  </p>
                  {dispute.deliveryNote && (
                    <p className="mt-1 rounded-lg bg-white/40 px-2 py-1 text-[0.66rem]">{dispute.deliveryNote}</p>
                  )}
                </div>
                <span className="flex items-center gap-1 text-[0.72rem] font-extrabold text-[#0f6b46]">
                  <Coins size={12} /> {dispute.coins.toLocaleString()}
                </span>
              </div>
              {canManage ? (
                <div className="mt-2 flex gap-1.5">
                  <Button
                    size="sm"
                    variant="soft"
                    className="px-2 py-1 text-[0.66rem]"
                    onClick={() => resolveGigDispute(dispute.id, 'refund')}
                  >
                    <X size={12} /> Refund buyer
                  </Button>
                  <Button
                    size="sm"
                    variant="white"
                    className="px-2 py-1 text-[0.66rem]"
                    onClick={() => resolveGigDispute(dispute.id, 'release')}
                  >
                    <Check size={12} /> Release to freelancer
                  </Button>
                </div>
              ) : (
                <p className="mt-2 rounded-lg bg-white/35 px-2 py-1 text-[0.64rem] text-[var(--ink-muted)]">
                  Admin decision required for escrow coins.
                </p>
              )}
            </div>
          ))}
        </div>
      </GlassCard>
    </div>
  );
}

function MembersAndRoles({ canManage }: { canManage: boolean }) {
  const me = useAuthStore((state) => state.user);
  const membersQuery = useAdminMembers('');
  const action = useAdminAction();
  const [query, setQuery] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | 'moderator' | 'admin'>('all');

  const all = membersQuery.data?.members || [];
  const moderatorCount = all.filter((member) => member.role === 'moderator').length;
  const adminCount = all.filter((member) => member.role === 'admin').length;
  const needle = query.trim().toLowerCase();
  const filtered = all.filter((member) => {
    if (roleFilter === 'moderator' && member.role !== 'moderator') return false;
    if (roleFilter === 'admin' && member.role !== 'admin') return false;
    if (!needle) return true;
    return (
      member.name.toLowerCase().includes(needle) ||
      member.handle.toLowerCase().includes(needle) ||
      (member.email || '').toLowerCase().includes(needle)
    );
  });

  const notifyMember = async (member: AdminMember) => {
    const text = window.prompt(
      `Send a notification to @${member.handle}:`,
      `Hi ${member.name.split(' ')[0]}, `,
    );
    if (!text?.trim()) return;
    try {
      await action.mutateAsync({
        path: '/admin/notifications',
        method: 'post',
        body: { text: text.trim(), userIds: [member.id], link: '/notifications' },
      });
      toast.success(`Notification sent to @${member.handle}.`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const toggleRestriction = async (member: AdminMember) => {
    if (member.restricted) {
      if (!window.confirm(`Lift the restriction on @${member.handle}?`)) return;
      try {
        await action.mutateAsync({
          path: `/admin/members/${member.id}/restriction`,
          body: { restricted: false },
        });
        toast.success(`@${member.handle} can post and message again.`);
      } catch (error) {
        toast.error((error as Error).message);
      }
      return;
    }

    const reason = window.prompt(
      `Why is @${member.handle} being restricted? This reason is shown to them.`,
      'Inappropriate activity',
    );
    if (!reason?.trim()) return;
    try {
      await action.mutateAsync({
        path: `/admin/members/${member.id}/restriction`,
        body: { restricted: true, reason: reason.trim() },
      });
      toast.success(`@${member.handle} is now restricted.`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const changeRole = async (member: AdminMember, role: 'user' | 'moderator' | 'admin') => {
    if (role === member.role) return;
    const description =
      role === 'admin'
        ? 'full admin access'
        : role === 'moderator'
          ? 'moderator access (reports and verification only)'
          : 'remove their staff role';
    if (!window.confirm(`Change @${member.handle} to ${description}?`)) return;
    try {
      await action.mutateAsync({ path: `/admin/members/${member.id}/role`, body: { role } });
      toast.success(
        role === 'user'
          ? 'Staff role removed.'
          : role === 'moderator'
            ? `@${member.handle} is now a moderator.`
            : `@${member.handle} is now an admin.`,
      );
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const editContact = async (member: AdminMember) => {
    const email = window.prompt(`Email for @${member.handle}`, member.email || '');
    if (email === null) return;
    const phone = window.prompt(`Phone number for @${member.handle}`, member.phone || '');
    if (phone === null) return;
    if (!email.trim()) {
      toast.error('Email cannot be empty.');
      return;
    }
    try {
      await action.mutateAsync({
        path: `/admin/members/${member.id}`,
        body: { email: email.trim(), phone: phone.trim() },
      });
      toast.success(`Contact details updated for @${member.handle}.`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const toggleLive = async (member: AdminMember) => {
    const next = !member.liveUnlocked;
    if (
      !window.confirm(
        next
          ? `Unlock Live for @${member.handle}? They can go live without a Rising Creator subscription.`
          : `Lock Live for @${member.handle}?`,
      )
    ) {
      return;
    }
    try {
      await action.mutateAsync({
        path: `/admin/members/${member.id}/live-unlock`,
        body: { unlocked: next },
      });
      toast.success(next ? `Live unlocked for @${member.handle}.` : `Live locked for @${member.handle}.`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <GlassCard className="p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="section-title flex items-center gap-1.5 text-[1rem]">
            <Users size={15} /> Members & roles
          </h2>
          <p className="mt-0.5 text-[0.66rem] text-[var(--ink-muted)]">
            {all.length} members · {moderatorCount} moderator{moderatorCount === 1 ? '' : 's'} · {adminCount} admin{adminCount === 1 ? '' : 's'}
          </p>
        </div>
        {canManage && (
          <span className="rounded-full bg-[#2f8b5e]/12 px-2 py-1 text-[0.58rem] font-extrabold uppercase tracking-wide text-[#145538]">
            You can change roles
          </span>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {(
          [
            { key: 'all', label: 'All members', count: all.length },
            { key: 'moderator', label: 'Moderators', count: moderatorCount },
            { key: 'admin', label: 'Admins', count: adminCount },
          ] as const
        ).map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setRoleFilter(item.key)}
            className={cn('chip px-2.5 py-1.5 text-[0.66rem]', roleFilter === item.key && 'chip-active')}
          >
            {item.label} <span className="opacity-70">{item.count}</span>
          </button>
        ))}
      </div>

      <div className="relative mt-2">
        <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search all members by name, @handle or email"
          className="field pl-8"
        />
      </div>

      {membersQuery.isLoading && <p className="py-4 text-center text-xs text-[var(--ink-muted)]">Loading members…</p>}
      {!membersQuery.isLoading && !filtered.length && (
        <p className="py-4 text-center text-xs text-[var(--ink-muted)]">
          {all.length ? 'No member matches this filter.' : 'No members yet.'}
        </p>
      )}

      <div className="mt-2 space-y-1.5">
        {filtered.map((member) => {
          const roleLabel = member.role === 'admin' ? 'Admin' : member.role === 'moderator' ? 'Moderator' : 'Member';
          const roleClass =
            member.role === 'admin'
              ? 'bg-[#0b2318]/12 text-[#145538]'
              : member.role === 'moderator'
                ? 'bg-[#3a7bd5]/15 text-[#2a5fa8]'
                : 'bg-white/50 text-[var(--ink-muted)]';
          return (
            <div key={member.id} className="flex items-center gap-2 rounded-xl bg-white/30 px-2 py-2">
              <Avatar src={member.avatar} name={member.name} size="sm" verified={member.verified} />
              <div className="min-w-0 flex-1">
                <Link to={`/u/${member.handle}`} className="flex items-center gap-1 truncate text-[0.78rem] font-bold hover:underline">
                  {member.name}
                  {member.verified && <BadgeCheck size={12} className="flex-none text-[#2a5fa8]" />}
                  {member.restricted && (
                    <span className="flex-none rounded-full bg-[#d94c4c]/15 px-1.5 py-0.5 text-[0.5rem] font-extrabold uppercase tracking-wide text-[#8f2020]">
                      Restricted
                    </span>
                  )}
                </Link>
                <p className="truncate text-[0.62rem] text-[var(--ink-muted)]">
                  @{member.handle}
                  {member.email ? ` · ${member.email}` : ''}
                  {member.phone ? ` · ${member.phone}` : ''}
                  {member.createdAt ? ` · joined ${formatDate(member.createdAt)}` : ''}
                  {member.liveUnlocked ? ' · Live unlocked' : ''}
                  {member.restricted && member.restrictedReason ? ` · ${member.restrictedReason}` : ''}
                </p>
              </div>

              <div className="flex flex-none items-center gap-1">
                {canManage && member.id !== me?.id && (
                  <>
                    <button
                      type="button"
                      onClick={() => editContact(member)}
                      disabled={action.isPending}
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-white/55 text-[var(--ink-soft)] hover:bg-white/80"
                      aria-label={`Edit contact details for ${member.name}`}
                      title="Edit email & phone"
                    >
                      <UserCog size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleLive(member)}
                      disabled={action.isPending || member.role === 'admin'}
                      className={cn(
                        'flex h-7 w-7 items-center justify-center rounded-full',
                        member.liveUnlocked
                          ? 'bg-[#2f8b5e]/18 text-[#145538] hover:bg-[#2f8b5e]/28'
                          : 'bg-white/55 text-[var(--ink-soft)] hover:bg-white/80',
                      )}
                      aria-label={member.liveUnlocked ? `Lock Live for ${member.name}` : `Unlock Live for ${member.name}`}
                      title={member.liveUnlocked ? 'Lock Live' : 'Unlock Live'}
                    >
                      <Radio size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => notifyMember(member)}
                      disabled={action.isPending}
                      className="flex h-7 w-7 items-center justify-center rounded-full bg-white/55 text-[var(--ink-soft)] hover:bg-white/80"
                      aria-label={`Send a notification to ${member.name}`}
                      title="Send notification"
                    >
                      <Bell size={13} />
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleRestriction(member)}
                      disabled={action.isPending || member.role === 'admin'}
                      className={cn(
                        'flex h-7 w-7 items-center justify-center rounded-full',
                        member.restricted
                          ? 'bg-[#2f8b5e]/15 text-[#145538] hover:bg-[#2f8b5e]/25'
                          : 'bg-[#d94c4c]/12 text-[#8f2020] hover:bg-[#d94c4c]/20',
                      )}
                      aria-label={member.restricted ? `Unrestrict ${member.name}` : `Restrict ${member.name}`}
                      title={member.restricted ? 'Lift restriction' : 'Restrict account'}
                    >
                      <ShieldBan size={13} />
                    </button>
                  </>
                )}

                {canManage && member.id !== me?.id ? (
                  <select
                    value={member.role}
                    disabled={action.isPending}
                    onChange={(event) => changeRole(member, event.target.value as 'user' | 'moderator' | 'admin')}
                    className="rounded-lg border border-white/60 bg-white/70 px-1.5 py-1 text-[0.66rem] font-bold text-[var(--ink)]"
                    aria-label={`Role for ${member.name}`}
                  >
                    <option value="user">Member</option>
                    <option value="moderator">Moderator</option>
                    <option value="admin">Admin</option>
                  </select>
                ) : (
                  <span className={cn('flex-none rounded-full px-2 py-1 text-[0.58rem] font-extrabold uppercase tracking-wide', roleClass)}>
                    {member.id === me?.id ? 'You · ' : ''}
                    {roleLabel}
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </GlassCard>
  );
}

function LiveControlPanel() {
  const rooms = useAdminLiveRooms();
  const action = useAdminAction();

  const endRoom = async (id: string, hostName: string) => {
    if (!window.confirm(`End the live broadcast by ${hostName}?`)) return;
    try {
      await action.mutateAsync({ path: `/admin/live-rooms/${id}/end`, method: 'post' });
      toast.success('Live broadcast ended.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <div className="mt-3 space-y-3">
      <GlassCard className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="section-title flex items-center gap-1.5 text-[1rem]">
              <Radio size={15} /> Live broadcasts
            </h2>
            <p className="mt-0.5 text-[0.66rem] text-[var(--ink-muted)]">
              Monitor active lives and end any broadcast instantly. Unlock or lock a member's Live access from
              Moderation → Members & roles (radio icon).
            </p>
          </div>
          <span className="flex-none rounded-full bg-[#d94c4c]/12 px-2 py-1 text-[0.62rem] font-extrabold text-[#8f2020]">
            {(rooms.data?.rooms || []).filter((room) => room.status === 'live').length} live
          </span>
        </div>
        {rooms.isLoading && <PageLoader label="Loading live rooms" />}
        {!rooms.isLoading && !(rooms.data?.rooms || []).length && (
          <p className="py-4 text-center text-xs text-[var(--ink-muted)]">No live broadcasts yet.</p>
        )}
        <div className="mt-2 space-y-2">
          {(rooms.data?.rooms || []).map((room) => (
            <div key={room.id} className="flex items-center gap-2 rounded-xl bg-white/35 p-2.5">
              <Avatar src={room.host.avatar} name={room.host.name} size="sm" verified={room.host.verified} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[0.78rem] font-bold">{room.title}</p>
                <p className="truncate text-[0.62rem] text-[var(--ink-muted)]">
                  @{room.host.handle}
                  {room.host.email ? ` · ${room.host.email}` : ''} · started {timeAgo(room.startedAt)}
                  {room.status === 'live' ? ` · ${room.viewerCount} watching` : ''}
                </p>
              </div>
              {room.status === 'live' ? (
                <Button
                  size="sm"
                  variant="danger"
                  className="flex-none px-2 py-1 text-[0.66rem]"
                  disabled={action.isPending}
                  onClick={() => endRoom(room.id, room.host.name)}
                >
                  End live
                </Button>
              ) : (
                <span className="status-pill flex-none capitalize">{room.status}</span>
              )}
            </div>
          ))}
        </div>
      </GlassCard>
    </div>
  );
}

function PlatformSettingsCard() {
  const settings = useAdminPlatformSettings();
  const action = useAdminAction();
  const upload = useUpload();
  const [form, setForm] = useState({
    supportHours: '',
    supportPhone: '',
    supportEmail: '',
    esewaId: '',
    verificationQr: '',
    verificationNote: '',
  });
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (loaded || !settings.data) return;
    setForm({
      supportHours: settings.data.supportHours || '',
      supportPhone: settings.data.supportPhone || '',
      supportEmail: settings.data.supportEmail || '',
      esewaId: settings.data.esewaId || '',
      verificationQr: settings.data.verificationQr || '',
      verificationNote: settings.data.verificationNote || '',
    });
    setLoaded(true);
  }, [loaded, settings.data]);

  const setField = (key: keyof typeof form, value: string) =>
    setForm((current) => ({ ...current, [key]: value }));

  const save = async () => {
    try {
      await action.mutateAsync({
        path: '/admin/platform-settings',
        body: {
          supportHours: form.supportHours.trim(),
          supportPhone: form.supportPhone.trim(),
          supportEmail: form.supportEmail.trim(),
          esewaId: form.esewaId.trim(),
          verificationQr: form.verificationQr,
          verificationNote: form.verificationNote.trim(),
        },
      });
      toast.success('Support hours and verification payment settings saved.');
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
      setField('verificationQr', saved.url);
      toast.success('eSewa QR uploaded. Press Save to publish.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <GlassCard className="p-3">
      <h2 className="section-title mb-1 flex items-center gap-1.5 text-[1rem]">
        <Settings size={15} /> Support hours & verification payment
      </h2>
      <p className="mb-2 text-[0.66rem] text-[var(--ink-muted)]">
        Shown on the Help page and on the Blue check verification page. eSewa QR is used for the paid blue check
        (Monthly 100 coins / NPR 340, Annual 1,100 coins / NPR 3,740).
      </p>
      {settings.isLoading && <PageLoader label="Loading settings" />}
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="Support hours">
          <input
            className="field"
            value={form.supportHours}
            onChange={(event) => setField('supportHours', event.target.value)}
            placeholder="Sunday–Friday, 9:00 AM – 6:00 PM (NPT)"
            maxLength={120}
          />
        </Field>
        <Field label="Support phone">
          <input
            className="field"
            value={form.supportPhone}
            onChange={(event) => setField('supportPhone', event.target.value)}
            placeholder="98XXXXXXXX"
            maxLength={40}
          />
        </Field>
        <Field label="Support email">
          <input
            className="field"
            value={form.supportEmail}
            onChange={(event) => setField('supportEmail', event.target.value)}
            placeholder="support@sathi.app"
            maxLength={120}
          />
        </Field>
        <Field label="eSewa ID (for paid verification)">
          <input
            className="field"
            value={form.esewaId}
            onChange={(event) => setField('esewaId', event.target.value)}
            placeholder="98XXXXXXXX"
            maxLength={80}
          />
        </Field>
      </div>
      <div className="mt-2 flex items-center gap-3">
        {form.verificationQr ? (
          <img
            src={mediaUrl(form.verificationQr)}
            alt="Verification eSewa QR"
            className="h-24 w-24 flex-none rounded-xl border border-white/70 bg-white object-contain p-1"
          />
        ) : (
          <span className="flex h-24 w-24 flex-none items-center justify-center rounded-xl border border-dashed border-white/70 bg-white/30">
            <QrCode size={26} className="text-[var(--ink-muted)]" />
          </span>
        )}
        <div className="min-w-0 flex-1">
          <label className="btn btn-soft cursor-pointer px-3 py-2 text-[0.72rem]">
            <ImagePlus size={14} /> {form.verificationQr ? 'Replace eSewa QR' : 'Upload eSewa QR'}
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
          {form.verificationQr && (
            <button
              type="button"
              onClick={() => setField('verificationQr', '')}
              className="mt-1.5 block text-[0.64rem] font-bold text-[#8f2020] underline"
            >
              Remove QR
            </button>
          )}
          <Field label="Note shown on the verification page" className="mt-2">
            <input
              className="field"
              value={form.verificationNote}
              onChange={(event) => setField('verificationNote', event.target.value)}
              placeholder="Scan the eSewa QR, pay the verification fee, then upload the screenshot."
              maxLength={300}
            />
          </Field>
        </div>
      </div>
      <Button full className="mt-2" loading={action.isPending} onClick={() => void save()}>
        Save settings
      </Button>
    </GlassCard>
  );
}

function VerificationPanel() {
  const requests = useAdminVerifications();
  const action = useAdminAction();

  const rows = requests.data?.requests || [];
  const pending = rows.filter((item) => item.status === 'pending' || !item.status);
  const history = rows.filter((item) => item.status && item.status !== 'pending');

  const review = async (request: AdminVerificationRequest, decision: 'approve' | 'reject') => {
    let note: string | undefined;
    if (decision === 'reject') {
      const input = window.prompt(
        `Why is @${request.user.handle}'s verification not approved? (shown to them, optional — ${request.coins} coins are refunded automatically)`,
      );
      if (input === null) return;
      note = input.trim() || undefined;
    } else if (
      !window.confirm(
        `Approve ${request.planLabel || request.plan} verification for @${request.user.handle}? The blue check activates for the paid plan period.`,
      )
    ) {
      return;
    }

    try {
      await action.mutateAsync({
        path: `/admin/verifications/${request.id}`,
        method: 'post',
        body: { action: decision, note },
      });
      toast.success(
        decision === 'approve'
          ? 'Member verified. Blue check activated.'
          : `Request rejected. ${request.coins.toLocaleString()} coins refunded.`,
      );
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <div className="mt-3 space-y-3">
      <GlassCard className="p-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="section-title flex items-center gap-1.5 text-[1rem]">
              <BadgeCheck size={15} /> Paid verification queue
            </h2>
            <p className="mt-0.5 text-[0.66rem] text-[var(--ink-muted)]">
              Monthly: 100 coins · Annual: 1,100 coins. Check the eSewa proof and citizenship card before approving.
            </p>
          </div>
          <span className="flex-none rounded-full bg-[#e8bd58]/25 px-2 py-1 text-[0.62rem] font-extrabold text-[#8a5a00]">
            {pending.length} pending
          </span>
        </div>

        {requests.isLoading && <PageLoader label="Loading verification requests" />}

        {!requests.isLoading && !pending.length && (
          <EmptyState
            icon={<BadgeCheck size={22} />}
            title="No pending verification requests"
            description="When a member pays with coins and uploads their eSewa proof and citizenship card, it appears here."
          />
        )}

        <div className="mt-3 space-y-2">
          {pending.map((request) => (
            <div key={request.id} className="rounded-xl bg-white/35 p-2.5">
              <div className="flex items-start gap-2.5">
                <Avatar
                  src={request.user.avatar}
                  name={request.user.name}
                  size="md"
                  verified={request.user.verified}
                />
                <div className="min-w-0 flex-1">
                  <Link
                    to={`/u/${request.user.handle}`}
                    className="block truncate text-[0.82rem] font-bold hover:underline"
                  >
                    {request.user.name}
                  </Link>
                  <p className="truncate text-[0.64rem] text-[var(--ink-muted)]">
                    @{request.user.handle}
                    {request.user.email ? ` · ${request.user.email}` : ''}
                    {request.user.phone ? ` · ${request.user.phone}` : ''}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[0.64rem] text-[var(--ink-soft)]">
                    <span className="rounded-full bg-[#3a7bd5]/12 px-1.5 py-0.5 font-extrabold text-[#2a5fa8]">
                      {request.planLabel || request.plan} plan · {request.coins.toLocaleString()} coins
                    </span>
                    <span>eSewa ref: {request.paymentRef || '—'}</span>
                    <span className="flex items-center gap-1">
                      <Clock size={10} /> {timeAgo(request.createdAt || request.requestedAt)}
                    </span>
                  </p>
                  {request.note && (
                    <p className="mt-1 rounded-lg bg-white/45 px-2 py-1 text-[0.66rem]">{request.note}</p>
                  )}
                </div>
                <span className="status-pill status-pending flex-none">Pending</span>
              </div>
              <div className="mt-2 grid grid-cols-2 gap-2">
                <a
                  href={mediaUrl(request.paymentProof)}
                  target="_blank"
                  rel="noreferrer"
                  className="overflow-hidden rounded-lg border border-white/70 bg-white/60"
                >
                  <img
                    src={mediaUrl(request.paymentProof)}
                    alt="eSewa payment proof"
                    className="h-24 w-full object-cover"
                  />
                  <p className="px-1.5 py-1 text-center text-[0.6rem] font-bold text-[var(--ink-muted)]">
                    eSewa payment proof
                  </p>
                </a>
                <a
                  href={mediaUrl(request.citizenshipImage)}
                  target="_blank"
                  rel="noreferrer"
                  className="overflow-hidden rounded-lg border border-white/70 bg-white/60"
                >
                  <img
                    src={mediaUrl(request.citizenshipImage)}
                    alt="Citizenship card"
                    className="h-24 w-full object-cover"
                  />
                  <p className="px-1.5 py-1 text-center text-[0.6rem] font-bold text-[var(--ink-muted)]">
                    Citizenship card
                  </p>
                </a>
              </div>
              <div className="mt-2 flex gap-1.5">
                <Button
                  size="sm"
                  className="flex-1 px-2 py-1.5 text-[0.7rem]"
                  loading={action.isPending}
                  onClick={() => review(request, 'approve')}
                >
                  <Check size={13} /> Approve & activate
                </Button>
                <Button
                  size="sm"
                  variant="danger"
                  className="flex-1 px-2 py-1.5 text-[0.7rem]"
                  loading={action.isPending}
                  onClick={() => review(request, 'reject')}
                >
                  <X size={13} /> Reject & refund
                </Button>
              </div>
            </div>
          ))}
        </div>
      </GlassCard>

      {history.length > 0 && (
        <GlassCard className="p-3">
          <h2 className="section-title mb-2 text-[0.95rem]">Recent decisions</h2>
          <div className="space-y-1.5">
            {history.slice(0, 30).map((item) => (
              <div key={item.id} className="flex items-center gap-2 rounded-xl bg-white/30 px-2.5 py-2">
                <Avatar src={item.user.avatar} name={item.user.name} size="sm" verified={item.user.verified} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[0.74rem] font-bold">
                    {item.user.name} <span className="font-normal text-[var(--ink-muted)]">@{item.user.handle}</span>
                  </p>
                  <p className="truncate text-[0.6rem] text-[var(--ink-muted)]">
                    {item.planLabel || item.plan} · {item.coins.toLocaleString()} coins · {formatDate(item.createdAt)}
                    {item.reviewedBy ? ` · by @${item.reviewedBy.handle}` : ''}
                    {item.decisionNote ? ` · ${item.decisionNote}` : ''}
                  </p>
                </div>
                <span className={cn('status-pill flex-none capitalize', statusClass(item.status))}>{item.status}</span>
              </div>
            ))}
          </div>
        </GlassCard>
      )}

      <PlatformSettingsCard />
    </div>
  );
}

function NotifyPanel() {
  const action = useAdminAction();
  const [text, setText] = useState('');
  const [link, setLink] = useState('');
  const [audience, setAudience] = useState<'all' | 'creators' | 'restricted'>('all');
  const [sent, setSent] = useState<number | null>(null);

  const send = async () => {
    if (!text.trim()) return;
    try {
      const result = await action.mutateAsync({
        path: '/admin/notifications',
        method: 'post',
        body: {
          text: text.trim(),
          link: link.trim() || undefined,
          audience,
        },
      });
      const count = Number((result as { sent?: number }).sent || 0);
      setSent(count);
      setText('');
      toast.success(count ? `Notification sent to ${count} member${count === 1 ? '' : 's'}.` : 'Notification sent.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <div className="mt-3 space-y-3">
      <GlassCard className="p-3">
        <h2 className="section-title flex items-center gap-1.5 text-[1rem]">
          <Bell size={15} /> Send a notification
        </h2>
        <p className="mt-0.5 text-[0.66rem] text-[var(--ink-muted)]">
          The message appears in the member&apos;s Sathi notifications and as a popup while the app is
          open. Use the bell button beside a member in Ledger to message one person.
        </p>

        <Field label="Message" hint={`${text.length}/280 characters`} className="mt-3">
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value.slice(0, 280))}
            placeholder="For example: We have verified your account. Thanks for keeping Sathi safe."
            className="field min-h-[104px] resize-y"
            maxLength={280}
          />
        </Field>

        <div className="mt-2 grid gap-2 sm:grid-cols-2">
          <Field label="Audience">
            <select
              value={audience}
              onChange={(event) =>
                setAudience(event.target.value as 'all' | 'creators' | 'restricted')
              }
              className="field"
            >
              <option value="all">All members</option>
              <option value="creators">Creators &amp; freelancers</option>
              <option value="restricted">Restricted accounts</option>
            </select>
          </Field>
          <Field label="Link (optional)" hint="Use an in-app path such as /jobs">
            <input
              value={link}
              onChange={(event) => setLink(event.target.value)}
              placeholder="/jobs"
              className="field"
              maxLength={300}
            />
          </Field>
        </div>

        <Button
          className="mt-3"
          full
          onClick={send}
          loading={action.isPending}
          disabled={!text.trim()}
        >
          <Send size={15} /> Send notification
        </Button>

        {sent !== null && (
          <p className="mt-2 rounded-xl bg-[#2f8b5e]/12 px-3 py-2 text-[0.7rem] font-semibold text-[#145538]">
            Last broadcast reached {sent} member{sent === 1 ? '' : 's'}.
          </p>
        )}
      </GlassCard>

      <GlassCard className="p-3">
        <h3 className="text-[0.8rem] font-bold">Restricting an account</h3>
        <p className="mt-1 text-[0.68rem] leading-relaxed text-[var(--ink-muted)]">
          Open Ledger, find the member, and tap the shield button. Restricted accounts can still
          browse Sathi and read notifications, but posting, messaging, following and uploading are
          blocked until you lift the restriction. Every action is written to the audit log.
        </p>
      </GlassCard>
    </div>
  );
}

function LedgerPanel() {
  const audit = useAdminAudit(150);
  const gifts = useAdminGifts();
  const action = useAdminAction();

  const [query, setQuery] = useState('');
  const members = useAdminMembers(query);
  const [selected, setSelected] = useState<AdminMember | null>(null);
  const [coinAmount, setCoinAmount] = useState('');
  const [coinNote, setCoinNote] = useState('');
  const [nprAmount, setNprAmount] = useState('');
  const [nprNote, setNprNote] = useState('');

  const [giftName, setGiftName] = useState('');
  const [giftEmoji, setGiftEmoji] = useState('🎁');
  const [giftPrice, setGiftPrice] = useState('50');

  const notifySelected = async () => {
    if (!selected) return;
    const text = window.prompt(
      `Send a notification to @${selected.handle}:`,
      `Hi ${selected.name.split(' ')[0]}, `,
    );
    if (!text?.trim()) return;
    try {
      await action.mutateAsync({
        path: '/admin/notifications',
        method: 'post',
        body: { text: text.trim(), userIds: [selected.id], link: '/notifications' },
      });
      toast.success(`Notification sent to @${selected.handle}.`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const toggleSelectedRestriction = async () => {
    if (!selected) return;
    if (selected.restricted) {
      if (!window.confirm(`Lift the restriction on @${selected.handle}?`)) return;
      try {
        await action.mutateAsync({
          path: `/admin/members/${selected.id}/restriction`,
          body: { restricted: false },
        });
        setSelected({ ...selected, restricted: false, restrictedReason: null });
        toast.success(`@${selected.handle} can post and message again.`);
      } catch (error) {
        toast.error((error as Error).message);
      }
      return;
    }

    const reason = window.prompt(
      `Why is @${selected.handle} being restricted? This reason is shown to them.`,
      'Inappropriate activity',
    );
    if (!reason?.trim()) return;
    try {
      await action.mutateAsync({
        path: `/admin/members/${selected.id}/restriction`,
        body: { restricted: true, reason: reason.trim() },
      });
      setSelected({ ...selected, restricted: true, restrictedReason: reason.trim() });
      toast.success(`@${selected.handle} is now restricted.`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const adjustCoins = async () => {
    if (!selected) return;
    try {
      const result = await action.mutateAsync({
        path: `/admin/members/${selected.id}/coins`,
        method: 'post',
        body: { amount: Number(coinAmount), note: coinNote.trim() },
      });
      toast.success('Coin balance updated.');
      setSelected({ ...selected, coins: (result as unknown as { coins: number }).coins });
      setCoinAmount('');
      setCoinNote('');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const adjustNpr = async () => {
    if (!selected) return;
    try {
      const result = await action.mutateAsync({
        path: `/admin/members/${selected.id}/balance`,
        method: 'post',
        body: { amount: Number(nprAmount), note: nprNote.trim() },
      });
      toast.success('NPR balance updated.');
      setSelected({ ...selected, balance: (result as unknown as { balance: number }).balance });
      setNprAmount('');
      setNprNote('');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const createGift = async () => {
    try {
      await action.mutateAsync({
        path: '/admin/gifts',
        method: 'post',
        body: { name: giftName.trim(), emoji: giftEmoji.trim(), price: Number(giftPrice) },
      });
      toast.success('Gift added to the catalogue.');
      setGiftName('');
      setGiftEmoji('🎁');
      setGiftPrice('50');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const toggleGift = async (id: string, active: boolean) => {
    try {
      await action.mutateAsync({ path: `/admin/gifts/${id}`, body: { active } });
      toast.success(active ? 'Gift enabled.' : 'Gift disabled.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <div className="mt-3 space-y-3">
      <GlassCard className="p-3">
        <h2 className="section-title mb-2 flex items-center gap-1.5 text-[1rem]">
          <Users size={15} /> Member balances
        </h2>
        <div className="relative">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name, @handle or email"
            className="field pl-8"
          />
        </div>
        {query.trim().length > 0 && (
          <div className="mt-2 space-y-1.5">
            {members.isLoading && <p className="py-2 text-center text-xs text-[var(--ink-muted)]">Searching…</p>}
            {!members.isLoading && !members.data?.members.length && (
              <p className="py-2 text-center text-xs text-[var(--ink-muted)]">No member matches that search.</p>
            )}
            {members.data?.members.map((member) => (
              <button
                key={member.id}
                onClick={() => setSelected(member)}
                className={cn(
                  'flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left transition',
                  selected?.id === member.id ? 'bg-[#2f8b5e]/15' : 'bg-white/30 hover:bg-white/50',
                )}
              >
                <Avatar src={member.avatar} name={member.name} size="sm" verified={member.verified} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[0.78rem] font-bold">{member.name}</p>
                  <p className="truncate text-[0.62rem] text-[var(--ink-muted)]">@{member.handle}</p>
                </div>
                <div className="text-right text-[0.66rem] font-semibold">
                  <p className="flex items-center justify-end gap-1">
                    <Coins size={11} /> {member.coins.toLocaleString()}
                  </p>
                  <p className="text-[var(--ink-muted)]">{formatNpr(member.balance)}</p>
                </div>
              </button>
            ))}
          </div>
        )}

        {selected && (
          <div className="mt-3 space-y-3 rounded-xl bg-white/40 p-3">
            <div className="flex items-center justify-between">
              <p className="text-[0.8rem] font-bold">
                Adjusting @{selected.handle}
              </p>
              <button onClick={() => setSelected(null)} className="text-[var(--ink-muted)]">
                <X size={15} />
              </button>
            </div>
            <p className="text-[0.64rem] text-[var(--ink-muted)]">
              Coins {selected.coins.toLocaleString()} · Wallet {formatNpr(selected.balance)}
              {selected.restricted ? ' · Restricted account' : ''}
            </p>

            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="soft" onClick={notifySelected} disabled={action.isPending}>
                <Bell size={13} /> Send notification
              </Button>
              <Button
                size="sm"
                variant={selected.restricted ? 'soft' : 'cream'}
                onClick={toggleSelectedRestriction}
                disabled={action.isPending || selected.role === 'admin'}
              >
                <ShieldBan size={13} />
                {selected.restricted ? 'Lift restriction' : 'Restrict account'}
              </Button>
            </div>
            {selected.restricted && selected.restrictedReason && (
              <p className="rounded-lg bg-[#d94c4c]/10 px-2.5 py-1.5 text-[0.66rem] font-semibold text-[#8f2020]">
                Restriction reason: {selected.restrictedReason}
              </p>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-[0.62rem] font-extrabold uppercase tracking-widest text-[var(--ink-muted)]">Coins (+ / −)</label>
                <input
                  type="number"
                  value={coinAmount}
                  onChange={(event) => setCoinAmount(event.target.value)}
                  className="field"
                  placeholder="e.g. 100 or -50"
                />
                <input
                  value={coinNote}
                  onChange={(event) => setCoinNote(event.target.value)}
                  className="field"
                  placeholder="Reason for the ledger"
                  maxLength={300}
                />
                <Button
                  size="sm"
                  full
                  loading={action.isPending}
                  disabled={!coinAmount || Number(coinAmount) === 0 || coinNote.trim().length < 3}
                  onClick={adjustCoins}
                >
                  Adjust coins
                </Button>
              </div>
              <div className="space-y-1.5">
                <label className="text-[0.62rem] font-extrabold uppercase tracking-widest text-[var(--ink-muted)]">NPR balance (+ / −)</label>
                <input
                  type="number"
                  value={nprAmount}
                  onChange={(event) => setNprAmount(event.target.value)}
                  className="field"
                  placeholder="e.g. 500 or -200"
                />
                <input
                  value={nprNote}
                  onChange={(event) => setNprNote(event.target.value)}
                  className="field"
                  placeholder="Reason for the ledger"
                  maxLength={300}
                />
                <Button
                  size="sm"
                  full
                  variant="soft"
                  loading={action.isPending}
                  disabled={!nprAmount || Number(nprAmount) === 0 || nprNote.trim().length < 3}
                  onClick={adjustNpr}
                >
                  Adjust NPR
                </Button>
              </div>
            </div>
          </div>
        )}
      </GlassCard>

      <GlassCard className="p-3">
        <h2 className="section-title mb-2 flex items-center gap-1.5 text-[1rem]">
          <Sparkles size={15} /> Gift catalogue
        </h2>
        <div className="grid grid-cols-[1fr_4rem_5rem] gap-1.5">
          <input
            value={giftName}
            onChange={(event) => setGiftName(event.target.value)}
            className="field"
            placeholder="Gift name"
            maxLength={40}
          />
          <input
            value={giftEmoji}
            onChange={(event) => setGiftEmoji(event.target.value)}
            className="field text-center"
            placeholder="🎁"
            maxLength={16}
          />
          <input
            type="number"
            min={10}
            value={giftPrice}
            onChange={(event) => setGiftPrice(event.target.value)}
            className="field"
            placeholder="Coins"
          />
        </div>
        <Button
          size="sm"
          className="mt-1.5"
          loading={action.isPending}
          disabled={giftName.trim().length < 2 || !giftEmoji.trim() || Number(giftPrice) < 10}
          onClick={createGift}
        >
          <Plus size={13} /> Add gift
        </Button>
        <div className="mt-2 space-y-1">
          {gifts.data?.gifts.map((gift) => (
            <div key={gift.id} className="flex items-center gap-2 rounded-lg bg-white/30 px-2 py-1.5">
              <span className="text-[1.1rem]">{gift.emoji}</span>
              <div className="min-w-0 flex-1">
                <p className={cn('truncate text-[0.76rem] font-bold', !gift.active && 'opacity-50')}>{gift.name}</p>
                <p className="text-[0.6rem] text-[var(--ink-muted)]">
                  {gift.price.toLocaleString()} coins · {gift._count?.transactions || 0} sent
                  {!gift.active ? ' · disabled' : ''}
                </p>
              </div>
              {gift.key !== 'custom' && (
                <Button
                  size="sm"
                  variant={gift.active ? 'white' : 'soft'}
                  className="px-2 py-1 text-[0.64rem]"
                  onClick={() => toggleGift(gift.id, !gift.active)}
                >
                  {gift.active ? 'Disable' : 'Enable'}
                </Button>
              )}
            </div>
          ))}
        </div>
      </GlassCard>

      <GlassCard className="p-3">
        <h2 className="section-title mb-2 flex items-center gap-1.5 text-[1rem]">
          <ShieldCheck size={15} /> Audit trail
        </h2>
        {audit.isLoading && <PageLoader label="Loading audit trail" />}
        {!audit.isLoading && !audit.data?.entries.length && (
          <p className="py-4 text-center text-xs text-[var(--ink-muted)]">No admin actions logged yet.</p>
        )}
        <div className="space-y-1">
          {audit.data?.entries.map((entry) => (
            <div key={entry.id} className="rounded-lg bg-white/30 px-2 py-1.5">
              <div className="flex items-center gap-2">
                <span className="rounded-md bg-[#0b2318]/8 px-1.5 py-0.5 text-[0.56rem] font-extrabold uppercase tracking-wide text-[#145538]">
                  {entry.action}
                </span>
                <span className="min-w-0 flex-1 truncate text-[0.62rem] text-[var(--ink-muted)]">
                  {entry.actor ? `@${entry.actor.handle}` : 'system'}
                  {entry.target ? ` → @${entry.target.handle}` : ''} · {timeAgo(entry.createdAt)}
                </span>
                {entry.amountCoins ? (
                  <span className="flex items-center gap-0.5 text-[0.66rem] font-bold text-[#0f6b46]">
                    <Coins size={10} /> {entry.amountCoins}
                  </span>
                ) : entry.amountNpr ? (
                  <span className="text-[0.66rem] font-bold text-[#0f6b46]">{formatNpr(entry.amountNpr)}</span>
                ) : null}
              </div>
              {entry.note && <p className="mt-0.5 text-[0.62rem] text-[var(--ink-soft)]">{entry.note}</p>}
            </div>
          ))}
        </div>
      </GlassCard>
    </div>
  );
}
