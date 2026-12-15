import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Briefcase,
  CheckCircle2,
  Clock,
  Coins,
  MapPin,
  MessageCircle,
  Pencil,
  PackageCheck,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import {
  Avatar,
  Button,
  EmptyState,
  Field,
  GlassCard,
  InfoBanner,
  Modal,
  PageHeader,
  PageLoader,
} from '../components/ui';
import {
  useBecomeFreelancer,
  useCreateGig,
  useDeleteGig,
  useDismissInquiry,
  useFreelancerMe,
  useGigInquiries,
  useGigOrders,
  useUpdateFreelancerProfile,
} from '../lib/queries';
import { cn, formatNumber, formatNpr, timeAgo } from '../lib/utils';
import { toast } from '../store/toast';
import { useAuthStore } from '../store/auth';

export default function FreelancerStudio() {
  const me = useAuthStore((state) => state.user);
  const navigate = useNavigate();
  const freelancer = useFreelancerMe();
  const apply = useBecomeFreelancer();
  const update = useUpdateFreelancerProfile();
  const createGig = useCreateGig();
  const deleteGig = useDeleteGig();
  const inquiries = useGigInquiries();
  const dismissInquiry = useDismissInquiry();
  const gigOrders = useGigOrders();
  const [gigOpen, setGigOpen] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({
    name: '',
    district: 'Kathmandu',
    specialization: '',
    experienceYears: '1',
    description: '',
    hourlyRate: '800',
    skills: '',
  });

  const data = freelancer.data;
  const isFreelancer = Boolean(data?.user.isFreelancer || data?.profile);

  useEffect(() => {
    if (!data) return;
    const profile = data.profile;
    setForm({
      name: data.user.name || '',
      district: profile?.district || 'Kathmandu',
      specialization: profile?.specialization || '',
      experienceYears: String(profile?.experienceYears || 1),
      description: profile?.description || '',
      hourlyRate: String(profile?.hourlyRate || 800),
      skills: (profile?.skills || []).join(', '),
    });
  }, [data]);

  const set = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));

  const payload = () => ({
    name: form.name.trim(),
    district: form.district.trim(),
    specialization: form.specialization.trim(),
    experienceYears: Number(form.experienceYears) || 0,
    description: form.description.trim(),
    hourlyRate: Number(form.hourlyRate) || 0,
    skills: form.skills.split(',').map((item) => item.trim()).filter(Boolean),
  });

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      if (isFreelancer) {
        await update.mutateAsync(payload());
        toast.success('Freelancer profile updated.');
        setEditing(false);
      } else {
        await apply.mutateAsync(payload());
        toast.success('Welcome to Sathi Freelance. Add your first gig!');
      }
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  if (freelancer.isLoading) return <PageLoader label="Loading freelancer studio" />;

  const gigs = data?.gigs || [];
  const clientInquiries = inquiries.data?.inquiries || [];
  const salesOrders = gigOrders.data?.sales || [];
  const activeSales = salesOrders.filter((order) => order.status === 'in_progress' || order.status === 'delivered');
  const showForm = !isFreelancer || editing;

  return (
    <div className="animate-fade-up">
      <PageHeader
        title={isFreelancer ? 'Freelancer studio' : 'Become a freelancer'}
        subtitle={
          isFreelancer
            ? 'Manage your profile, packages and client orders.'
            : 'Turn your skills into income with clients across Nepal.'
        }
        back
        onBack={() => navigate(-1)}
        action={
          isFreelancer && data ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <Link to="/freelancer/orders?tab=sales" className="btn btn-soft px-3 py-2 text-[0.72rem]">
                <PackageCheck size={13} /> Orders
                {activeSales.length > 0 && (
                  <span className="ml-1 rounded-full bg-[#d94c4c] px-1.5 py-0.5 text-[0.58rem] font-extrabold text-white">
                    {activeSales.length}
                  </span>
                )}
              </Link>
              <Link to={`/freelancers/${data.user.handle}`} className="btn btn-cream px-3 py-2 text-[0.72rem]">
                View public profile
              </Link>
            </div>
          ) : undefined
        }
      />

      {isFreelancer && data && !editing && (
        <>
          <GlassCard strong className="p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <span className="brand-chip inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[0.6rem] font-extrabold uppercase tracking-widest text-[#4c2a12]">
                  <Sparkles size={11} /> {data.profile?.specialization || 'Freelancer'}
                </span>
                <h2 className="mt-2 font-display text-[1.2rem] font-extrabold">{data.user.name}</h2>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.72rem] text-[var(--ink-soft)]">
                  <span className="flex items-center gap-1"><MapPin size={12} /> {data.profile?.district || 'Nepal'}</span>
                  <span className="flex items-center gap-1"><Clock size={12} /> {data.profile?.experienceYears || 1}+ years</span>
                  <span className="flex items-center gap-1">
                    <Coins size={12} /> {formatNumber(data.profile?.hourlyRate || 0)} coins/hr
                    <span className="text-[var(--ink-muted)]">
                      (≈ {formatNpr((data.profile?.hourlyRate || 0) * 3.4)})
                    </span>
                  </span>
                </p>
              </div>
              <Button variant="soft" size="sm" onClick={() => setEditing(true)}>
                <Pencil size={14} /> Edit profile
              </Button>
            </div>
            <p className="mt-2 text-[0.82rem] leading-relaxed">{data.profile?.description || 'Add a description so clients know what you do.'}</p>
            <div className="mt-2 flex flex-wrap gap-1">
              {(data.profile?.skills || []).map((skill) => (
                <span key={skill} className="chip chip-cream">{skill}</span>
              ))}
            </div>
          </GlassCard>

          <div className="mt-3 flex items-center justify-between">
            <h2 className="section-title text-[1.05rem] text-white">Your gigs</h2>
            <Button size="sm" variant="cream" onClick={() => setGigOpen(true)}>
              <Plus size={14} /> New gig
            </Button>
          </div>

          <div className="mt-2 space-y-2">
            {!gigs.length && (
              <EmptyState
                icon={<Briefcase size={22} />}
                title="No gigs yet"
                description="Package your service with a clear price and delivery time. Clients can order instantly."
                action={
                  <Button size="sm" onClick={() => setGigOpen(true)}>
                    <Plus size={13} /> Create your first gig
                  </Button>
                }
              />
            )}
            {gigs.map((gig) => (
              <GlassCard key={gig.id} className="p-3.5">
                <div className="flex items-start gap-2.5">
                  <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-[#0b2318]/8">
                    <Briefcase size={17} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[0.88rem] font-bold">{gig.title}</p>
                    <p className="mt-0.5 line-clamp-2 text-[0.72rem] leading-snug text-[var(--ink-muted)]">{gig.description}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5">
                      <span className="status-pill status-pending">{gig.status}</span>
                      <span className="text-[0.62rem] font-semibold text-[var(--ink-muted)]">{gig.deliveryDays} day delivery</span>
                      <span className="text-[0.62rem] font-semibold text-[var(--ink-muted)]">·</span>
                      <span className="text-[0.62rem] font-bold text-[#0f6b46]">
                        {formatNumber(gig.priceCoins || Math.max(1, Math.round(gig.price / 3.4)))} coins
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      if (window.confirm(`Delete “${gig.title}”?`)) deleteGig.mutate(gig.id);
                    }}
                    className="icon-btn h-8 w-8 flex-none bg-white/40 text-[var(--ink-muted)] hover:text-[#a52c2c]"
                    aria-label="Delete gig"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </GlassCard>
            ))}
          </div>

          {activeSales.length > 0 && (
            <>
              <div className="mt-3 flex items-center justify-between">
                <h2 className="section-title text-[1.05rem] text-white">Active orders</h2>
                <Link
                  to="/freelancer/orders?tab=sales"
                  className="text-[0.68rem] font-bold text-white/80 hover:text-white hover:underline"
                >
                  View all orders →
                </Link>
              </div>
              <div className="mt-2 space-y-2">
                {activeSales.map((order) => (
                  <Link key={order.id} to="/freelancer/orders?tab=sales" className="block">
                    <GlassCard className="p-3.5 transition hover:bg-white/45">
                      <div className="flex items-start gap-2.5">
                        <Avatar
                          src={order.buyer?.avatar}
                          name={order.buyer?.name || 'Client'}
                          size="sm"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[0.84rem] font-bold">{order.gig?.title || 'Gig order'}</p>
                          <p className="text-[0.64rem] text-[var(--ink-muted)]">
                            {order.buyer?.name || 'Client'} · {order.coins.toLocaleString()} coins ·{' '}
                            {timeAgo(order.createdAt)}
                          </p>
                        </div>
                        <span
                          className={cn(
                            'status-pill flex-none',
                            order.status === 'delivered' ? 'status-pending' : 'status-active',
                          )}
                        >
                          {order.status === 'delivered' ? 'Awaiting client review' : 'Deliver now'}
                        </span>
                      </div>
                    </GlassCard>
                  </Link>
                ))}
              </div>
            </>
          )}

          {clientInquiries.length > 0 && (
            <>
              <div className="mt-4 flex items-center justify-between">
                <h2 className="section-title text-[1.05rem] text-white">Client inquiries</h2>
                <span className="chip chip-cream">{clientInquiries.length}</span>
              </div>
              <div className="mt-2 space-y-2">
                {clientInquiries.map((inquiry) => (
                  <GlassCard key={inquiry.id} className="p-3.5">
                    <div className="flex items-start gap-2.5">
                      <Link to={`/u/${inquiry.buyer.handle}`}>
                        <Avatar src={inquiry.buyer.avatar} name={inquiry.buyer.name} size="sm" />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <Link to={`/u/${inquiry.buyer.handle}`} className="text-[0.82rem] font-bold hover:underline">
                          {inquiry.buyer.name}
                        </Link>
                        <p className="text-[0.64rem] text-[var(--ink-muted)]">
                          {inquiry.gig.title} · {timeAgo(inquiry.createdAt)}
                        </p>
                        {inquiry.message && (
                          <p className="mt-1 line-clamp-2 text-[0.72rem] leading-snug text-[var(--ink-soft)]">
                            {inquiry.message}
                          </p>
                        )}
                        <div className="mt-2 flex items-center gap-1.5">
                          {inquiry.conversationId && (
                            <Link
                              to={`/messages/${inquiry.conversationId}`}
                              className="btn btn-soft px-2.5 py-1.5 text-[0.66rem]"
                            >
                              <MessageCircle size={12} /> Open chat
                            </Link>
                          )}
                          <span className="text-[0.62rem] font-semibold text-[#0f6b46]">
                            {formatNumber(inquiry.gig.priceCoins || Math.max(1, Math.round(inquiry.gig.price / 3.4)))} coins
                          </span>
                        </div>
                      </div>
                      <button
                        onClick={() => dismissInquiry.mutate(inquiry.id)}
                        className="icon-btn h-8 w-8 flex-none bg-white/40 text-[var(--ink-muted)]"
                        aria-label="Dismiss inquiry"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  </GlassCard>
                ))}
              </div>
            </>
          )}

          <InfoBanner tone="info" className="mt-3">
            <span className="flex items-center gap-1.5 font-semibold">
              <CheckCircle2 size={14} /> Clients order your gigs with coins — protected by escrow.
            </span>
            <p className="mt-1 text-[0.68rem] opacity-90">
              When a client orders, their coins are held safely by Sathi. Deliver the work, the client accepts, and
              the full amount (0% fee) lands in your wallet. Manage every order from the Orders page.
            </p>
          </InfoBanner>
        </>
      )}

      {showForm && (
        <form onSubmit={submit}>
          <GlassCard strong className="p-4">
            <div className="mb-3 flex items-center gap-2">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-[#7ac943] to-[#2f8b5e] text-white">
                <Sparkles size={16} />
              </span>
              <div>
                <p className="text-[0.88rem] font-bold">
                  {isFreelancer ? 'Edit your freelancer profile' : 'Tell clients what you do'}
                </p>
                <p className="text-[0.66rem] text-[var(--ink-muted)]">
                  You can change this any time. Keep it clear and honest.
                </p>
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Display name">
                <input value={form.name} onChange={(event) => set('name', event.target.value)} className="field" required minLength={2} maxLength={60} />
              </Field>
              <Field label="District / city">
                <input value={form.district} onChange={(event) => set('district', event.target.value)} className="field" required minLength={2} maxLength={60} />
              </Field>
              <Field label="Specialisation">
                <input value={form.specialization} onChange={(event) => set('specialization', event.target.value)} className="field" placeholder="Video editing, design, development…" required minLength={2} maxLength={80} />
              </Field>
              <Field label="Years of experience">
                <input type="number" min={0} max={50} value={form.experienceYears} onChange={(event) => set('experienceYears', event.target.value)} className="field" required />
              </Field>
              <Field
                label="Hourly rate (coins)"
                hint={
                  Number(form.hourlyRate) > 0
                    ? `≈ ${formatNpr(Number(form.hourlyRate) * 3.4)} per hour (1 coin ≈ NPR 3.40)`
                    : 'Shown on your profile as coins per hour.'
                }
              >
                <input type="number" min={1} max={100000} value={form.hourlyRate} onChange={(event) => set('hourlyRate', event.target.value)} className="field" required />
              </Field>
              <Field label="Skills" hint="Separate with commas, e.g. Premiere Pro, Motion, Colour">
                <input value={form.skills} onChange={(event) => set('skills', event.target.value)} className="field" placeholder="Premiere Pro, Motion, Colour" />
              </Field>
            </div>

            <Field label="About your work" className="mt-3">
              <textarea
                value={form.description}
                onChange={(event) => set('description', event.target.value)}
                className="field min-h-[120px] resize-none"
                placeholder="What do you deliver, who do you work with, and what makes your work different?"
                required
                minLength={10}
                maxLength={1500}
              />
            </Field>

            <div className="mt-3 flex gap-2">
              <Button type="submit" full loading={apply.isPending || update.isPending}>
                {isFreelancer ? 'Save profile' : 'Join Sathi Freelance'}
              </Button>
              {isFreelancer && (
                <Button type="button" variant="soft" className="flex-none" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
              )}
            </div>
          </GlassCard>
        </form>
      )}

      {!isFreelancer && (
        <>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {[
              { title: 'Get discovered', text: 'Show up in Hire a freelancer and search results.' },
              { title: 'Get paid in coins', text: 'Clients order with coins held in escrow until you deliver.' },
              { title: 'Build reputation', text: 'Deliver great work, earn repeat clients.' },
            ].map((item) => (
              <GlassCard key={item.title} className="p-3">
                <p className="text-[0.8rem] font-bold">{item.title}</p>
                <p className="mt-0.5 text-[0.68rem] leading-snug text-[var(--ink-muted)]">{item.text}</p>
              </GlassCard>
            ))}
          </div>
          <Link to="/freelancers" className="mx-auto mt-4 flex items-center gap-1 text-[0.72rem] font-bold text-white/75 hover:text-white">
            <ArrowLeft size={13} /> See how other freelancers present themselves
          </Link>
        </>
      )}

      <CreateGigModal
        open={gigOpen}
        onClose={() => setGigOpen(false)}
        loading={createGig.isPending}
        onCreate={async (body) => {
          try {
            await createGig.mutateAsync(body);
            toast.success('Gig published.');
            setGigOpen(false);
          } catch (error) {
            toast.error((error as Error).message);
          }
        }}
      />
    </div>
  );
}

function CreateGigModal({
  open,
  onClose,
  onCreate,
  loading,
}: {
  open: boolean;
  onClose: () => void;
  onCreate: (body: Record<string, unknown>) => void;
  loading: boolean;
}) {
  const [form, setForm] = useState({
    title: '',
    description: '',
    priceCoins: '800',
    deliveryDays: '3',
    skills: '',
    status: 'published',
  });
  const set = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));
  const coins = Number(form.priceCoins) || 0;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create a gig"
      description="A clear package with a fixed price and delivery time works best."
      footer={
        <Button
          full
          loading={loading}
          disabled={form.title.trim().length < 3 || form.description.trim().length < 10 || coins < 1}
          onClick={() =>
            onCreate({
              title: form.title.trim(),
              description: form.description.trim(),
              priceCoins: coins,
              deliveryDays: Number(form.deliveryDays),
              skills: form.skills.split(',').map((item) => item.trim()).filter(Boolean),
              status: form.status,
            })
          }
        >
          <Plus size={15} /> {form.status === 'draft' ? 'Save draft' : 'Publish gig'}
        </Button>
      }
    >
      <div className="space-y-3">
        <Field label="Gig title">
          <input value={form.title} onChange={(event) => set('title', event.target.value)} className="field" placeholder="I will edit a 60-second reel" maxLength={100} />
        </Field>
        <Field label="What is included?">
          <textarea value={form.description} onChange={(event) => set('description', event.target.value)} className="field min-h-[110px] resize-none" placeholder="Deliverables, revisions, file formats, timeline…" maxLength={2000} />
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field
            label="Price (coins)"
            hint={coins > 0 ? `Client pays ${coins.toLocaleString()} coins ≈ ${formatNpr(coins * 3.4)}` : '1 coin ≈ NPR 3.40'}
          >
            <input type="number" min={1} value={form.priceCoins} onChange={(event) => set('priceCoins', event.target.value)} className="field" />
          </Field>
          <Field label="Delivery (days)">
            <input type="number" min={1} max={90} value={form.deliveryDays} onChange={(event) => set('deliveryDays', event.target.value)} className="field" />
          </Field>
        </div>
        <Field label="Skills" hint="Separate with commas.">
          <input value={form.skills} onChange={(event) => set('skills', event.target.value)} className="field" placeholder="Premiere Pro, Colour grading" />
        </Field>
        <div>
          <p className="field-label">Visibility</p>
          <div className="grid grid-cols-2 gap-2">
            {[
              { key: 'published', label: 'Publish now', hint: 'Clients can order' },
              { key: 'draft', label: 'Save as draft', hint: 'Only you can see it' },
            ].map((option) => (
              <button
                key={option.key}
                onClick={() => set('status', option.key)}
                className={`rounded-xl border px-3 py-2 text-left transition ${
                  form.status === option.key ? 'border-[#2f8b5e]/50 bg-white/60' : 'border-white/40 bg-white/25'
                }`}
              >
                <p className="text-[0.76rem] font-bold">{option.label}</p>
                <p className="text-[0.62rem] text-[var(--ink-muted)]">{option.hint}</p>
              </button>
            ))}
          </div>
        </div>
        <p className="text-[0.66rem] text-[var(--ink-muted)]">
          Clients order your gig with coins. The coins are held in escrow by Sathi and released to you when the
          client accepts your delivery. Sathi takes 0% fee.
        </p>
      </div>
    </Modal>
  );
}
