import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  BadgeCheck,
  Briefcase,
  Clock,
  MapPin,
  MessageCircle,
  Search,
  Sparkles,
  Star,
  Wallet,
} from 'lucide-react';
import {
  Avatar,
  Button,
  EmptyState,
  GlassCard,
  InfoBanner,
  PageHeader,
  SearchInput,
  VerifiedBadge,
} from '../components/ui';
import { useFreelancers } from '../lib/queries';
import { formatNumber } from '../lib/utils';

export default function Freelancers() {
  const [query, setQuery] = useState('');
  const [skill, setSkill] = useState('All');
  const freelancers = useFreelancers(query);
  const list = freelancers.data?.freelancers || [];

  const skills = useMemo(() => {
    const set = new Set<string>();
    list.forEach((freelancer) => {
      freelancer.profile?.skills?.forEach((item) => set.add(item));
    });
    return ['All', ...Array.from(set).slice(0, 8)];
  }, [list]);

  const filtered = useMemo(() => {
    if (skill === 'All') return list;
    return list.filter((freelancer) => freelancer.profile?.skills?.includes(skill));
  }, [list, skill]);

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Hire a freelancer"
        subtitle="Editors, designers, developers and writers from across Nepal."
        action={
          <Link to="/become-freelancer" className="btn btn-cream px-3 py-2 text-[0.74rem]">
            <Sparkles size={14} /> Offer your skills
          </Link>
        }
      />

      <GlassCard strong className="p-3">
        <SearchInput value={query} onChange={setQuery} placeholder="Search by name, skill or service" />
        <div className="mt-2 flex flex-wrap gap-1.5">
          {skills.map((item) => (
            <button
              key={item}
              onClick={() => setSkill(item)}
              className={`chip ${skill === item ? 'chip-active' : ''}`}
            >
              {item}
            </button>
          ))}
        </div>
      </GlassCard>

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {freelancers.isLoading &&
          Array.from({ length: 4 }).map((_, index) => (
            <div key={index} className="glass card p-3.5">
              <div className="flex gap-2.5">
                <div className="skeleton h-12 w-12 rounded-full" />
                <div className="flex-1 space-y-2">
                  <div className="skeleton h-3 w-32" />
                  <div className="skeleton h-2 w-24" />
                  <div className="skeleton h-2 w-40" />
                </div>
              </div>
            </div>
          ))}

        {!freelancers.isLoading && !filtered.length && (
          <div className="sm:col-span-2">
            <EmptyState
              icon={<Briefcase size={24} />}
              title="No freelancers found"
              description="Try a different skill or search term. New talent joins every week."
              action={
                <Link to="/become-freelancer" className="btn btn-primary">
                  Become the first
                </Link>
              }
            />
          </div>
        )}

        {filtered.map((freelancer) => {
          const profile = freelancer.profile;
          return (
            <GlassCard key={freelancer.id} className="p-3.5 transition hover:bg-white/45">
              <div className="flex items-start gap-2.5">
                <Link to={`/freelancers/${freelancer.handle}`}>
                  <Avatar src={freelancer.avatar} name={freelancer.name} size="lg" verified={freelancer.verified} ring />
                </Link>
                <div className="min-w-0 flex-1">
                  <Link
                    to={`/freelancers/${freelancer.handle}`}
                    className="flex items-center gap-1 truncate font-display text-[0.95rem] font-bold hover:underline"
                  >
                    {freelancer.name} {freelancer.verified && <VerifiedBadge />}
                  </Link>
                  <p className="truncate text-[0.7rem] font-semibold text-[#0f6b46]">
                    {profile?.specialization || 'Freelancer'}
                  </p>
                  <p className="mt-0.5 flex items-center gap-2 text-[0.64rem] text-[var(--ink-muted)]">
                    <span className="flex items-center gap-0.5"><MapPin size={10} /> {profile?.district || 'Nepal'}</span>
                    <span className="flex items-center gap-0.5"><Star size={10} className="text-[#e8bd58]" /> {profile?.experienceYears || 1}+ yrs</span>
                  </p>
                </div>
                <span className="flex flex-none items-center gap-0.5 rounded-full bg-[#0b2318]/7 px-2 py-1 text-[0.62rem] font-bold text-[var(--ink-soft)]">
                  <Wallet size={10} /> {formatNumber(profile?.hourlyRate || 0)} coins/hr
                </span>
              </div>

              <p className="mt-2 line-clamp-2 text-[0.74rem] leading-snug text-[var(--ink-soft)]">
                {profile?.description || 'Available for freelance projects.'}
              </p>

              <div className="mt-2 flex flex-wrap gap-1">
                {(profile?.skills || []).slice(0, 4).map((item) => (
                  <span key={item} className="rounded-full bg-white/40 px-2 py-0.5 text-[0.6rem] font-semibold">
                    {item}
                  </span>
                ))}
                {(profile?.skills?.length || 0) > 4 && (
                  <span className="rounded-full bg-white/40 px-2 py-0.5 text-[0.6rem] font-semibold">
                    +{(profile?.skills?.length || 0) - 4}
                  </span>
                )}
              </div>

              <div className="mt-2.5 flex items-center gap-1.5">
                <span className="flex items-center gap-1 text-[0.64rem] font-semibold text-[var(--ink-muted)]">
                  <Briefcase size={11} /> {freelancer.gigs.length} gig{freelancer.gigs.length === 1 ? '' : 's'}
                </span>
                <Link
                  to={`/freelancers/${freelancer.handle}`}
                  className="btn btn-primary ml-auto px-2.5 py-1.5 text-[0.7rem]"
                >
                  View profile <ArrowUpRight size={12} />
                </Link>
                <Link
                  to={`/messages?to=${freelancer.id}`}
                  className="icon-btn h-8 w-8 bg-white/40"
                  aria-label={`Message ${freelancer.name}`}
                >
                  <MessageCircle size={14} />
                </Link>
              </div>
            </GlassCard>
          );
        })}
      </div>

      <InfoBanner tone="info" className="mt-4">
        <span className="flex items-center gap-1.5 font-semibold">
          <BadgeCheck size={14} /> Hire with coins — protected by escrow.
        </span>
        <p className="mt-1 text-[0.68rem] opacity-85">
          Order a gig with coins. Your coins are held safely until the freelancer delivers and you accept the
          work. Freelancers keep 100% of what they earn.
        </p>
      </InfoBanner>

      <div className="mt-4 flex items-center justify-center gap-2 text-[0.64rem] text-white/60">
        <Clock size={11} /> Most freelancers reply within a day
        <span>·</span>
        <Search size={11} /> {filtered.length} available
      </div>
    </div>
  );
}
