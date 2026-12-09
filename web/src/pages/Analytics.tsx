import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Coins,
  Eye,
  Heart,
  MessageCircle,
  MousePointerClick,
  Share2,
  Sparkles,
  TrendingUp,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  EmptyState,
  GlassCard,
  InfoBanner,
  PageHeader,
  PageLoader,
  Tabs,
} from '../components/ui';
import { useAnalytics, useMyAgency } from '../lib/queries';
import { cn, formatNumber, mediaUrl, timeAgo } from '../lib/utils';

const ranges = [
  { key: '7', label: '7 days' },
  { key: '30', label: '30 days' },
  { key: '90', label: '90 days' },
];

const pieColors = ['#2f8b5e', '#f0c14b', '#ff8f6b', '#3a7bd5'];

export default function Analytics() {
  const navigate = useNavigate();
  const [range, setRange] = useState('7');
  const [scope, setScope] = useState<'self' | 'agency'>('self');
  const mine = useMyAgency();
  const canUseAgency = Boolean(
    mine.data?.agency && (mine.data.agency.canManageMembers || mine.data.agency.isOwner),
  );
  const effectiveScope = scope === 'agency' && canUseAgency ? 'agency' : 'self';
  const analytics = useAnalytics(range, undefined, effectiveScope);

  if (analytics.isLoading) return <PageLoader label="Loading analytics" />;

  if (analytics.isError || !analytics.data) {
    return (
      <EmptyState
        icon={<BarChart3 size={24} />}
        title="Analytics unavailable"
        description="We could not load your insights. Please try again."
        action={
          <Link to="/" className="btn btn-primary">
            Back home
          </Link>
        }
      />
    );
  }

  const data = analytics.data;
  const metrics = data.metrics;
  const change =
    data.deltas?.views ??
    (data.series.length > 1
      ? Math.round(
          ((data.series[data.series.length - 1].views || 0) /
            Math.max(1, data.series[0].views || 1) -
            1) *
            100,
        )
      : 0);

  const metricCards = [
    { label: 'Post views', value: metrics.postViews, icon: Eye, tone: 'bg-[#2f8b5e]/15 text-[#1f6b4a]' },
    { label: 'Profile views', value: metrics.profileViews, icon: Users, tone: 'bg-[#3a7bd5]/15 text-[#2a5fa8]' },
    { label: 'Likes', value: metrics.likes, icon: Heart, tone: 'bg-[#ff6b6b]/15 text-[#c43d3d]' },
    { label: 'Comments', value: metrics.comments, icon: MessageCircle, tone: 'bg-[#8e6bd5]/15 text-[#5a3fa8]' },
    { label: 'Shares', value: metrics.shares, icon: Share2, tone: 'bg-[#e8bd58]/25 text-[#8a5a00]' },
    { label: 'Unique viewers', value: metrics.uniqueViewers, icon: MousePointerClick, tone: 'bg-[#2f8b5e]/15 text-[#1f6b4a]' },
    { label: 'New followers', value: metrics.followersGained ?? 0, icon: UserPlus, tone: 'bg-[#3a7bd5]/15 text-[#2a5fa8]' },
    { label: 'Gift coins', value: metrics.earningsCoins ?? 0, icon: Coins, tone: 'bg-[#e8bd58]/25 text-[#8a5a00]' },
    { label: 'Engagement', value: metrics.engagementRate ?? 0, suffix: '%', icon: TrendingUp, tone: 'bg-[#8e6bd5]/15 text-[#5a3fa8]' },
  ];

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Creator analytics"
        subtitle={`${formatDateLabel(data.from)} — ${formatDateLabel(data.to)}${
          data.scope === 'agency' && data.scopeName ? ` · ${data.scopeName}` : ''
        }`}
        back
        onBack={() => navigate(-1)}
        action={
          <Link to="/monetization" className="btn btn-cream px-3 py-2 text-[0.72rem]">
            <Sparkles size={14} /> Monetize
          </Link>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs value={range} onChange={setRange} items={ranges.map((item) => ({ key: item.key, label: item.label }))} compact />
        <div className="flex items-center gap-2">
          {canUseAgency && (
            <button
              type="button"
              onClick={() => setScope(effectiveScope === 'agency' ? 'self' : 'agency')}
              className={cn(
                'rounded-full px-2.5 py-1 text-[0.66rem] font-extrabold transition',
                effectiveScope === 'agency'
                  ? 'bg-[#0f6b46] text-white'
                  : 'bg-white/45 text-[#0f6b46] hover:bg-white/65',
              )}
            >
              {effectiveScope === 'agency' ? 'Agency view' : 'My posts'}
            </button>
          )}
          <span className={cn('flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.66rem] font-extrabold', change >= 0 ? 'bg-[#2f8b5e]/15 text-[#145538]' : 'bg-[#a52c2c]/12 text-[#8f2020]')}>
            <TrendingUp size={12} className={change < 0 ? 'rotate-180' : ''} /> {change >= 0 ? '+' : ''}{change}% views
          </span>
        </div>
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
        {metricCards.map((card) => (
          <GlassCard key={card.label} className="p-3">
            <span className={cn('flex h-8 w-8 items-center justify-center rounded-lg', card.tone)}>
              <card.icon size={15} />
            </span>
            <p className="mt-1.5 font-display text-[1.25rem] font-extrabold leading-none">
              {formatNumber(card.value)}
              {'suffix' in card ? card.suffix : ''}
            </p>
            <p className="mt-0.5 text-[0.62rem] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">{card.label}</p>
          </GlassCard>
        ))}
      </div>

      <GlassCard className="mt-3 p-3.5">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="section-title text-[1.02rem]">Views over time</h2>
          <span className="text-[0.64rem] font-semibold text-[var(--ink-muted)]">{data.days} days</span>
        </div>
        <div className="h-56 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data.series} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="viewsFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#2f8b5e" stopOpacity={0.45} />
                  <stop offset="100%" stopColor="#2f8b5e" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(11,35,24,0.08)" vertical={false} />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: '#5d7167' }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={18} />
              <YAxis tick={{ fontSize: 10, fill: '#5d7167' }} tickLine={false} axisLine={false} width={44} />
              <Tooltip
                contentStyle={{ borderRadius: 12, border: '1px solid rgba(255,255,255,0.6)', background: '#f4fcf7', fontSize: 12 }}
                labelStyle={{ fontWeight: 700 }}
              />
              <Area type="monotone" dataKey="views" name="Views" stroke="#2f8b5e" strokeWidth={2.2} fill="url(#viewsFill)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </GlassCard>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <GlassCard className="p-3.5">
          <h2 className="section-title mb-2 text-[1.02rem]">Engagement</h2>
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.series} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(11,35,24,0.08)" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 9, fill: '#5d7167' }} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={22} />
                <YAxis tick={{ fontSize: 9, fill: '#5d7167' }} tickLine={false} axisLine={false} width={40} />
                <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid rgba(255,255,255,0.6)', background: '#f4fcf7', fontSize: 12 }} />
                <Bar dataKey="likes" name="Likes" fill="#f0c14b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="profileViews" name="Profile views" fill="#3a7bd5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        <GlassCard className="p-3.5">
          <h2 className="section-title mb-2 text-[1.02rem]">Content mix</h2>
          <div className="flex items-center gap-3">
            <div className="h-40 w-40 flex-none">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={data.contentTypes} dataKey="value" nameKey="name" innerRadius={38} outerRadius={62} paddingAngle={3}>
                    {data.contentTypes.map((entry, index) => (
                      <Cell key={entry.name} fill={pieColors[index % pieColors.length]} />
                    ))}
                  </Pie>
                  <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid rgba(255,255,255,0.6)', background: '#f4fcf7', fontSize: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-1.5">
              {data.contentTypes.map((entry, index) => (
                <div key={entry.name} className="flex items-center gap-1.5 text-[0.72rem]">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: pieColors[index % pieColors.length] }} />
                  <span className="font-semibold">{entry.name}</span>
                  <span className="text-[var(--ink-muted)]">{entry.value}</span>
                </div>
              ))}
            </div>
          </div>
        </GlassCard>
      </div>

      <GlassCard className="mt-3 p-3.5">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="section-title text-[1.02rem]">Top performing posts</h2>
          <Link to="/explore" className="text-[0.66rem] font-bold text-[#0f6b46]">
            Explore
          </Link>
        </div>
        {!data.topPosts.length && (
          <p className="py-6 text-center text-xs text-[var(--ink-muted)]">
            Publish a post in this period to see performance here.
          </p>
        )}
        <div className="space-y-1.5">
          {data.topPosts.map((post, index) => (
            <Link key={post.id} to={`/post/${post.id}`} className="flex items-center gap-2 rounded-xl px-1.5 py-1.5 hover:bg-white/30">
              <span className="w-4 flex-none text-center text-[0.7rem] font-extrabold text-[var(--ink-muted)]">{index + 1}</span>
              {post.image ? (
                <img src={mediaUrl(post.image)} alt="" className="h-11 w-11 flex-none rounded-lg object-cover" />
              ) : (
                <span className="flex h-11 w-11 flex-none items-center justify-center rounded-lg bg-white/40 text-[0.55rem] font-bold uppercase">
                  {post.type}
                </span>
              )}
              <div className="min-w-0 flex-1">
                <p className="truncate text-[0.78rem] font-semibold">{post.content || 'Media post'}</p>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[0.62rem] text-[var(--ink-muted)]">
                  <span className="flex items-center gap-0.5"><Eye size={10} /> {formatNumber(post.views)}</span>
                  <span className="flex items-center gap-0.5"><Heart size={10} /> {formatNumber(post.likes)}</span>
                  <span className="flex items-center gap-0.5"><MessageCircle size={10} /> {formatNumber(post.comments)}</span>
                  <span>{timeAgo(post.createdAt)}</span>
                </p>
              </div>
              <ArrowUpRight size={14} className="flex-none text-[var(--ink-muted)]" />
            </Link>
          ))}
        </div>
      </GlassCard>

      <GlassCard className="mt-3 p-3.5">
        <h2 className="section-title mb-2 text-[1.02rem]">Audience by district</h2>
        <div className="space-y-1.5">
          {data.audience.map((item) => (
            <div key={item.district} className="flex items-center gap-2">
              <span className="w-20 flex-none truncate text-[0.72rem] font-semibold">{item.district}</span>
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#0b2318]/8">
                <div className="h-full rounded-full bg-gradient-to-r from-[#7ac943] to-[#2f8b5e]" style={{ width: `${item.percent}%` }} />
              </div>
              <span className="w-8 flex-none text-right text-[0.64rem] font-bold text-[var(--ink-muted)]">{item.percent}%</span>
            </div>
          ))}
        </div>
      </GlassCard>

      <InfoBanner tone="info" className="mt-3">
        <span className="flex items-center gap-1.5 font-semibold">
          <BarChart3 size={14} /> {metrics.postsPublished ?? data.topPosts.length} posts published in this period
          {metrics.avgViewsPerPost ? ` · ${formatNumber(metrics.avgViewsPerPost)} avg views` : ''}.
        </span>
        <p className="mt-1 text-[0.68rem] opacity-85">
          Views are counted per post in the selected period. Audience is built from follower districts when available,
          otherwise a modelled estimate is shown.
        </p>
      </InfoBanner>

      <Link to="/earnings" className="mx-auto mt-4 flex items-center gap-1 text-[0.72rem] font-bold text-white/75 hover:text-white">
        <ArrowLeft size={13} /> Go to earnings
      </Link>
    </div>
  );
}

function formatDateLabel(value: string) {
  const date = new Date(value);
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}
