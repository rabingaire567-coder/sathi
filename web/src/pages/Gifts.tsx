import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  Coins,
  Gift as GiftIcon,
  Heart,
  Plus,
  Search,
  Sparkles,
  Trophy,
  Users,
} from 'lucide-react';
import {
  Avatar,
  Button,
  CoinIcon,
  EmptyState,
  GlassCard,
  InfoBanner,
  PageHeader,
  PageLoader,
  SearchInput,
  Tabs,
  VerifiedBadge,
} from '../components/ui';
import { GiftSheet } from '../components/GiftSheet';
import { MoneyLoaderSheet } from '../components/MoneyLoaderSheet';
import {
  useCoinTransactions,
  useGiftAnalytics,
  useGifts,
  useSuggestions,
  useUserSearch,
} from '../lib/queries';
import { useDebouncedValue } from '../lib/hooks';
import { cn, formatNumber, timeAgo } from '../lib/utils';
import { useAuthStore } from '../store/auth';
import type { UserSummary } from '../lib/types';

type GiftTab = 'send' | 'received';

export default function Gifts() {
  const navigate = useNavigate();
  const me = useAuthStore((state) => state.user);
  const gifts = useGifts();
  const analytics = useGiftAnalytics();
  const coins = useCoinTransactions();
  const suggestions = useSuggestions();
  const [tab, setTab] = useState<GiftTab>('send');
  const [query, setQuery] = useState('');
  const debounced = useDebouncedValue(query, 250);
  const search = useUserSearch(debounced);
  const [receiver, setReceiver] = useState<UserSummary | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [topUpOpen, setTopUpOpen] = useState(false);

  const coinBalance = gifts.data?.coins ?? me?.coins ?? 0;
  const people = useMemo(
    () => (debounced ? search.data?.users || [] : suggestions.data?.users || []),
    [debounced, search.data, suggestions.data],
  );

  const pick = (person: UserSummary) => {
    setReceiver(person);
    setSheetOpen(true);
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Gifts"
        subtitle="Support creators you love with coins."
        back
        onBack={() => navigate(-1)}
        action={
          <button onClick={() => setTopUpOpen(true)} className="btn btn-cream px-3 py-2 text-[0.72rem]">
            <Plus size={14} /> Buy coins
          </button>
        }
      />

      <GlassCard strong className="overflow-hidden p-0">
        <div className="relative bg-[linear-gradient(120deg,#b98524,#8a5a00_55%,#4c3510)] p-4 text-white">
          <div className="absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_15%_20%,#ffe9b0_0,transparent_35%),radial-gradient(circle_at_85%_80%,#ff8f6b_0,transparent_30%)]" />
          <div className="relative flex items-center gap-3">
            <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl border border-white/30 bg-white/15 backdrop-blur">
              <CoinIcon size={28} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[0.6rem] font-extrabold uppercase tracking-[0.18em] text-white/70">Your coin balance</p>
              <p className="font-display text-[1.7rem] font-extrabold leading-none">{formatNumber(coinBalance)}</p>
              <p className="mt-0.5 text-[0.66rem] text-white/80">
                {formatNumber(analytics.data?.totalReceivedCoins || 0)} coins received · {formatNumber(analytics.data?.totalSentCoins || 0)} sent
              </p>
            </div>
            <button
              onClick={() => setTopUpOpen(true)}
              className="flex flex-none items-center gap-1 rounded-full bg-white/20 px-3 py-2 text-[0.7rem] font-bold backdrop-blur hover:bg-white/30"
            >
              <Plus size={13} /> Recharge
            </button>
          </div>
        </div>
      </GlassCard>

      <Tabs
        className="mt-3"
        value={tab}
        onChange={(value) => setTab(value)}
        items={[
          { key: 'send', label: 'Send a gift', icon: <GiftIcon size={13} /> },
          { key: 'received', label: 'Received', badge: analytics.data?.receivedCount || 0 },
        ]}
      />

      {tab === 'send' && (
        <div className="mt-3 space-y-3">
          <GlassCard className="p-3">
            <SearchInput value={query} onChange={setQuery} placeholder="Search a creator to support" />
            <p className="mt-2 px-1 text-[0.62rem] font-extrabold uppercase tracking-widest text-[var(--ink-muted)]">
              {debounced ? 'Search results' : 'Suggested creators'}
            </p>
            <div className="mt-1 grid gap-1 sm:grid-cols-2">
              {search.isLoading && <p className="py-4 text-center text-xs text-[var(--ink-muted)] sm:col-span-2">Searching…</p>}
              {!search.isLoading && debounced && !people.length && (
                <p className="py-4 text-center text-xs text-[var(--ink-muted)] sm:col-span-2">No creators found for “{debounced}”.</p>
              )}
              {people.slice(0, 8).map((person) => (
                <button
                  key={person.id}
                  onClick={() => pick(person)}
                  className="flex items-center gap-2 rounded-xl px-2 py-2 text-left transition hover:bg-white/35"
                >
                  <Avatar src={person.avatar} name={person.name} size="sm" verified={person.verified} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1 truncate text-[0.8rem] font-bold">
                      {person.name} {person.verified && <VerifiedBadge />}
                    </span>
                    <span className="block truncate text-[0.62rem] text-[var(--ink-muted)]">
                      @{person.handle} · {formatNumber(person.followersCount || 0)} followers
                    </span>
                  </span>
                  <GiftIcon size={15} className="flex-none text-[#8a5a00]" />
                </button>
              ))}
            </div>
          </GlassCard>

          <div>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="section-title text-[1.05rem] text-white">Gift catalogue</h2>
              <span className="text-[0.64rem] font-semibold text-white/70">70% to creators</span>
            </div>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
              {(gifts.data?.gifts || []).map((gift) => (
                <GlassCard key={gift.id} className="p-2.5 text-center">
                  <span className="text-2xl leading-none">{gift.emoji}</span>
                  <p className="mt-1 truncate text-[0.7rem] font-bold">{gift.name}</p>
                  <p className="mt-0.5 flex items-center justify-center gap-0.5 text-[0.66rem] font-extrabold text-[#8a5a00]">
                    <Coins size={11} /> {gift.price}
                  </p>
                </GlassCard>
              ))}
              {gifts.isLoading &&
                Array.from({ length: 5 }).map((_, index) => (
                  <GlassCard key={index} className="p-2.5">
                    <div className="skeleton mx-auto h-7 w-7 rounded-full" />
                    <div className="skeleton mx-auto mt-1.5 h-2 w-12" />
                  </GlassCard>
                ))}
            </div>
          </div>

          <InfoBanner tone="info">
            <span className="flex items-center gap-1.5 font-semibold">
              <Sparkles size={14} /> Gifts are public on posts and private in messages.
            </span>
            <p className="mt-1 text-[0.68rem] opacity-85">
              Coins never expire. Buy more any time from an approved money loader.
            </p>
          </InfoBanner>
        </div>
      )}

      {tab === 'received' && (
        <div className="mt-3 space-y-3">
          {analytics.isLoading && <PageLoader label="Loading gift analytics" />}
          {!analytics.isLoading && (
            <>
              <div className="grid grid-cols-3 gap-2">
                <GlassCard className="p-2.5 text-center">
                  <p className="font-display text-[1.05rem] font-extrabold leading-none">{formatNumber(analytics.data?.totalReceivedCoins || 0)}</p>
                  <p className="mt-1 text-[0.58rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Coins received</p>
                </GlassCard>
                <GlassCard className="p-2.5 text-center">
                  <p className="font-display text-[1.05rem] font-extrabold leading-none">{formatNumber(analytics.data?.receivedCount || 0)}</p>
                  <p className="mt-1 text-[0.58rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Gifts received</p>
                </GlassCard>
                <GlassCard className="p-2.5 text-center">
                  <p className="font-display text-[1.05rem] font-extrabold leading-none">{formatNumber(analytics.data?.topSupporters.length || 0)}</p>
                  <p className="mt-1 text-[0.58rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Supporters</p>
                </GlassCard>
              </div>

              <GlassCard className="p-4">
                <h2 className="section-title mb-2 flex items-center gap-1.5 text-[1.02rem]">
                  <Trophy size={15} className="text-[#b07b00]" /> Top supporters
                </h2>
                {!analytics.data?.topSupporters.length && (
                  <p className="py-4 text-center text-xs text-[var(--ink-muted)]">
                    No gifts yet. Share your work and your community can support you.
                  </p>
                )}
                <div className="space-y-1.5">
                  {analytics.data?.topSupporters.map((supporter, index) => (
                    <Link key={supporter.id} to={`/u/${supporter.handle}`} className="flex items-center gap-2 rounded-xl px-1.5 py-1.5 hover:bg-white/30">
                      <span className="w-4 flex-none text-center text-[0.7rem] font-extrabold text-[var(--ink-muted)]">{index + 1}</span>
                      <Avatar src={supporter.avatar} name={supporter.name} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[0.78rem] font-bold">{supporter.name}</p>
                        <p className="text-[0.62rem] text-[var(--ink-muted)]">@{supporter.handle} · {supporter.count} gifts</p>
                      </div>
                      <span className="flex items-center gap-0.5 text-[0.76rem] font-extrabold text-[#8a5a00]">
                        <Coins size={12} /> {formatNumber(supporter.coins)}
                      </span>
                    </Link>
                  ))}
                </div>
              </GlassCard>

              <GlassCard className="p-4">
                <h2 className="section-title mb-2 flex items-center gap-1.5 text-[1.02rem]">
                  <GiftIcon size={15} /> Gift breakdown
                </h2>
                {!analytics.data?.giftBreakdown.length && (
                  <p className="py-3 text-center text-xs text-[var(--ink-muted)]">No gifts received yet.</p>
                )}
                <div className="grid grid-cols-2 gap-2">
                  {analytics.data?.giftBreakdown.map((item) => (
                    <div key={item.name} className="flex items-center gap-2 rounded-xl bg-white/30 px-2 py-1.5">
                      <span className="text-lg">{item.emoji}</span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[0.72rem] font-bold">{item.name}</p>
                        <p className="text-[0.6rem] text-[var(--ink-muted)]">{item.count} sent</p>
                      </div>
                      <span className="text-[0.68rem] font-extrabold text-[#8a5a00]">{formatNumber(item.coins)}</span>
                    </div>
                  ))}
                </div>
              </GlassCard>

              <GlassCard className="p-4">
                <h2 className="section-title mb-2 flex items-center gap-1.5 text-[1.02rem]">
                  <Heart size={15} className="text-[#c43d3d]" /> Recent gifts
                </h2>
                {!analytics.data?.recent.length && (
                  <p className="py-3 text-center text-xs text-[var(--ink-muted)]">Nothing yet.</p>
                )}
                <div className="space-y-1">
                  {analytics.data?.recent.slice(0, 10).map((item) => (
                    <div key={item.id} className="flex items-center gap-2 rounded-xl px-1.5 py-1.5">
                      <Avatar src={item.sender.avatar} name={item.sender.name} size="xs" verified={item.sender.verified} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[0.72rem] font-semibold">
                          <span className="font-bold">{item.sender.name}</span> sent {item.gift.emoji} {item.gift.name}
                        </p>
                        <p className="text-[0.6rem] text-[var(--ink-muted)]">{timeAgo(item.createdAt)}</p>
                      </div>
                      <span className="text-[0.68rem] font-extrabold text-[#8a5a00]">+{formatNumber(item.coins)}</span>
                    </div>
                  ))}
                </div>
              </GlassCard>

              <GlassCard className="p-4">
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="section-title text-[1.02rem]">Coin activity</h2>
                  <Link to="/earnings" className="flex items-center gap-0.5 text-[0.66rem] font-bold text-[#0f6b46]">
                    Wallet <ArrowUpRight size={11} />
                  </Link>
                </div>
                {!coins.data?.transactions.length && (
                  <p className="py-3 text-center text-xs text-[var(--ink-muted)]">No coin activity yet.</p>
                )}
                <div className="space-y-1">
                  {coins.data?.transactions.slice(0, 8).map((item) => (
                    <div key={item.id} className="flex items-center gap-2 px-1 py-1">
                      <CoinIcon size={16} />
                      <p className="min-w-0 flex-1 truncate text-[0.72rem] font-semibold">{item.note || item.type}</p>
                      <span className={cn('text-[0.7rem] font-extrabold', item.amount >= 0 ? 'text-[#8a5a00]' : 'text-[#8f2020]')}>
                        {item.amount >= 0 ? '+' : '−'}{Math.abs(item.amount).toLocaleString()}
                      </span>
                    </div>
                  ))}
                </div>
              </GlassCard>
            </>
          )}
        </div>
      )}

      <div className="mt-4 flex items-center justify-center gap-2 text-[0.64rem] text-white/60">
        <Users size={11} /> {formatNumber(analytics.data?.sentCount || 0)} gifts sent
        <span>·</span>
        <Search size={11} /> Find creators on Explore
      </div>

      <Link to="/earnings" className="mx-auto mt-3 flex items-center gap-1 text-[0.72rem] font-bold text-white/75 hover:text-white">
        <ArrowLeft size={13} /> Back to earnings
      </Link>

      <GiftSheet open={sheetOpen} onClose={() => setSheetOpen(false)} receiver={receiver} />
      <MoneyLoaderSheet open={topUpOpen} onClose={() => setTopUpOpen(false)} />
    </div>
  );
}
