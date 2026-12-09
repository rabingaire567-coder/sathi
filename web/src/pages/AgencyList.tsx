import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Building2,
  Check,
  Crown,
  Plus,
  Search,
  Sparkles,
  Target,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Avatar,
  Button,
  EmptyState,
  GlassCard,
  InfoBanner,
  Modal,
  PageHeader,
  SearchInput,
  VerifiedBadge,
} from '../components/ui';
import { useAgencies, useApplyAgency, useJoinAgency, useMyAgency, useUpload } from '../lib/queries';
import { formatNumber, mediaUrl } from '../lib/utils';
import { toast } from '../store/toast';

export default function AgencyList() {
  const [query, setQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const agencies = useAgencies(query);
  const mine = useMyAgency();
  const join = useJoinAgency();

  const list = useMemo(() => agencies.data?.agencies || [], [agencies.data]);
  const myAgency = mine.data?.agency;

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Agencies"
        subtitle="Creator teams that grow together and share the rewards."
        action={
          myAgency ? (
            <Link to="/agency/mine" className="btn btn-cream px-3 py-2 text-[0.74rem]">
              <Building2 size={14} /> My agency
            </Link>
          ) : (
            <Button size="sm" variant="cream" onClick={() => setCreateOpen(true)}>
              <Plus size={14} /> Create agency
            </Button>
          )
        }
      />

      {myAgency && (
        <GlassCard strong className="mb-3 overflow-hidden p-0">
          <div className="relative bg-[linear-gradient(120deg,#3b9c6b,#1f6b4a_55%,#0b3d2a)] p-4 text-white">
            <div className="absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_15%_20%,#ffd27d_0,transparent_35%),radial-gradient(circle_at_85%_80%,#ff8f6b_0,transparent_30%)]" />
            <div className="relative flex items-center gap-3">
              <span className="flex h-12 w-12 flex-none items-center justify-center rounded-2xl border border-white/30 bg-white/15 backdrop-blur">
                {myAgency.logo ? (
                  <img src={mediaUrl(myAgency.logo)} alt="" className="h-full w-full rounded-2xl object-cover" />
                ) : (
                  <Building2 size={22} />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[0.6rem] font-extrabold uppercase tracking-[0.18em] text-white/70">Your agency</p>
                <p className="flex items-center gap-1 truncate font-display text-[1.1rem] font-extrabold">
                  {myAgency.name} {myAgency.verified && <VerifiedBadge />}
                </p>
                <p className="text-[0.66rem] text-white/80">
                  {formatNumber(myAgency.points)} points · {myAgency.membersCount} members
                </p>
              </div>
              <Link
                to="/agency/mine"
                className="flex flex-none items-center gap-1 rounded-full bg-white/20 px-3 py-2 text-[0.72rem] font-bold backdrop-blur hover:bg-white/30"
              >
                Open <ArrowUpRight size={13} />
              </Link>
            </div>
          </div>
        </GlassCard>
      )}

      <GlassCard strong className="p-3">
        <SearchInput value={query} onChange={setQuery} placeholder="Search agencies by name or focus" />
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {agencies.isLoading &&
            Array.from({ length: 4 }).map((_, index) => (
              <div key={index} className="rounded-2xl border border-white/30 bg-white/20 p-3">
                <div className="flex gap-2.5">
                  <div className="skeleton h-12 w-12 rounded-xl" />
                  <div className="flex-1 space-y-2">
                    <div className="skeleton h-3 w-32" />
                    <div className="skeleton h-2 w-full" />
                  </div>
                </div>
              </div>
            ))}

          {!agencies.isLoading && !list.length && (
            <div className="sm:col-span-2">
              <EmptyState
                icon={<Building2 size={24} />}
                title="No agencies found"
                description="Start your own creator team and invite the people you work with."
                action={
                  <Button size="sm" onClick={() => setCreateOpen(true)}>
                    <Plus size={13} /> Create an agency
                  </Button>
                }
              />
            </div>
          )}

          {list.map((agency) => {
            const isMine = myAgency?.id === agency.id;
            return (
              <GlassCard key={agency.id} className="p-3 transition hover:bg-white/45">
                <div className="flex items-start gap-2.5">
                  <Link to={`/agency/${agency.id}`} className="flex-none">
                    {agency.logo ? (
                      <img src={mediaUrl(agency.logo)} alt="" className="h-12 w-12 rounded-xl object-cover" />
                    ) : (
                      <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#79c496] to-[#276b4c] text-white">
                        <Building2 size={20} />
                      </span>
                    )}
                  </Link>
                  <div className="min-w-0 flex-1">
                    <Link
                      to={`/agency/${agency.id}`}
                      className="flex items-center gap-1 truncate text-[0.88rem] font-bold hover:underline"
                    >
                      {agency.name} {agency.verified && <VerifiedBadge />}
                    </Link>
                    <p className="mt-0.5 line-clamp-2 text-[0.68rem] leading-snug text-[var(--ink-muted)]">
                      {agency.description}
                    </p>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-[0.62rem] font-semibold text-[var(--ink-muted)]">
                      <span className="flex items-center gap-0.5"><Users size={10} /> {agency.membersCount}</span>
                      <span className="flex items-center gap-0.5"><Target size={10} /> {formatNumber(agency.points)} pts</span>
                      {agency.owner && (
                        <span className="flex items-center gap-1">
                          <Avatar src={agency.owner.avatar} name={agency.owner.name} size="xs" />
                          {agency.owner.name.split(' ')[0]}
                        </span>
                      )}
                    </p>
                  </div>
                </div>
                <div className="mt-2 flex items-center gap-1.5">
                  {isMine ? (
                    <Link to="/agency/mine" className="btn btn-soft flex-1 px-2 py-1.5 text-[0.7rem]">
                      <Check size={12} /> Your agency
                    </Link>
                  ) : (
                    <Button
                      size="sm"
                      className="flex-1 px-2 py-1.5 text-[0.7rem]"
                      loading={join.isPending && join.variables === agency.id}
                      onClick={() => join.mutate(agency.id)}
                    >
                      <Plus size={12} /> Request to join
                    </Button>
                  )}
                  <Link to={`/agency/${agency.id}`} className="btn btn-white px-2.5 py-1.5 text-[0.7rem]">
                    View
                  </Link>
                </div>
              </GlassCard>
            );
          })}
        </div>
      </GlassCard>

      <div className="mt-3 grid gap-2 sm:grid-cols-3">
        {[
          { icon: Target, title: 'Weekly targets', text: 'Complete simple creator tasks to earn agency points.' },
          { icon: Wallet, title: 'Shared wallet', text: 'At 2,800 points the owner can claim the agency wallet.' },
          { icon: Crown, title: 'Verified teams', text: 'Build a trusted team brand with a verified agency badge.' },
        ].map((item) => (
          <GlassCard key={item.title} className="p-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#0b2318]/8">
              <item.icon size={16} />
            </span>
            <p className="mt-1.5 text-[0.8rem] font-bold">{item.title}</p>
            <p className="mt-0.5 text-[0.66rem] leading-snug text-[var(--ink-muted)]">{item.text}</p>
          </GlassCard>
        ))}
      </div>

      <InfoBanner tone="info" className="mt-3">
        <span className="flex items-center gap-1.5 font-semibold">
          <Sparkles size={14} /> Agency points convert 1:1 to NPR when claimed.
        </span>
      </InfoBanner>

      <CreateAgencyModal open={createOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}

function CreateAgencyModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const create = useApplyAgency();
  const upload = useUpload();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [logo, setLogo] = useState('');

  const submit = async () => {
    try {
      await create.mutateAsync({ name: name.trim(), description: description.trim(), logo: logo || undefined });
      toast.success('Agency created. Invite your team!');
      setName('');
      setDescription('');
      setLogo('');
      onClose();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create an agency"
      description="Agency owners can invite members, run weekly tasks and claim team earnings."
      footer={
        <Button full loading={create.isPending} disabled={name.trim().length < 3 || description.trim().length < 10} onClick={submit}>
          <Plus size={15} /> Create agency
        </Button>
      }
    >
      <div className="space-y-3">
        <div>
          <p className="field-label">Agency logo</p>
          <div className="flex items-center gap-2">
            {logo ? (
              <img src={mediaUrl(logo)} alt="" className="h-14 w-14 rounded-xl object-cover" />
            ) : (
              <span className="flex h-14 w-14 items-center justify-center rounded-xl bg-white/40">
                <Building2 size={22} />
              </span>
            )}
            <label className="btn btn-soft cursor-pointer px-3 py-2 text-[0.72rem]">
              Upload logo
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  try {
                    const result = await upload.mutateAsync(file);
                    setLogo(result.url);
                  } catch (error) {
                    toast.error((error as Error).message);
                  }
                }}
              />
            </label>
            {logo && (
              <button onClick={() => setLogo('')} className="text-[0.7rem] font-bold text-[#a52c2c]">
                Remove
              </button>
            )}
          </div>
        </div>
        <div>
          <label className="field-label" htmlFor="agency-name">Agency name</label>
          <input
            id="agency-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="field"
            placeholder="Sathi Creators"
            maxLength={80}
          />
        </div>
        <div>
          <label className="field-label" htmlFor="agency-description">What does your agency do?</label>
          <textarea
            id="agency-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="field min-h-[110px] resize-none"
            placeholder="We are a team of editors and creators producing travel content across Nepal…"
            maxLength={600}
          />
        </div>
        <p className="text-[0.68rem] leading-snug text-[var(--ink-muted)]">
          You become the owner. Members join by request and you approve them from the agency dashboard.
        </p>
      </div>
    </Modal>
  );
}
