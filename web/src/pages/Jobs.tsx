import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpRight,
  Briefcase,
  Building2,
  CheckCircle2,
  Clock,
  MapPin,
  Plus,
  Search,
  Trash2,
  Users,
  Wallet,
} from 'lucide-react';
import {
  Avatar,
  Button,
  EmptyState,
  GlassCard,
  Modal,
  PageHeader,
  SearchInput,
  Tabs,
} from '../components/ui';
import { useCreateJob, useJobs, useMyApplications, useMyPostedJobs, useUpdateApplicationStatus, useUpdateJob } from '../lib/queries';
import { api } from '../lib/api';
import { cn, formatNumber, timeAgo } from '../lib/utils';
import { toast } from '../store/toast';
import type { Job } from '../lib/types';

type JobsTab = 'all' | 'applied' | 'posted';

const jobTypes = ['All', 'Full-time', 'Part-time', 'Contract', 'Freelance', 'Internship'];

export default function Jobs() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<JobsTab>('all');
  const [query, setQuery] = useState('');
  const [location, setLocation] = useState('');
  const [type, setType] = useState('All');
  const [createOpen, setCreateOpen] = useState(false);
  const jobs = useJobs({
    q: query || undefined,
    location: location || undefined,
    type: type === 'All' ? undefined : type,
  });
  const applications = useMyApplications();
  const posted = useMyPostedJobs();

  const list = jobs.data?.jobs || [];

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Jobs"
        subtitle="Real work from real people across Nepal."
        action={
          <Button size="sm" variant="cream" onClick={() => setCreateOpen(true)}>
            <Plus size={14} /> Post a job
          </Button>
        }
      />

      <GlassCard strong className="p-3">
        <div className="grid gap-2 sm:grid-cols-2">
          <SearchInput value={query} onChange={setQuery} placeholder="Role, company or keyword" />
          <div className="relative">
            <MapPin size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
            <input
              value={location}
              onChange={(event) => setLocation(event.target.value)}
              placeholder="Location (e.g. Kathmandu, Remote)"
              className="field pl-10!"
            />
          </div>
        </div>

        <div className="mt-2 flex flex-wrap gap-1.5">
          {jobTypes.map((item) => (
            <button
              key={item}
              onClick={() => setType(item)}
              className={cn('chip', type === item && 'chip-active')}
            >
              {item}
            </button>
          ))}
        </div>

        <Tabs
          className="mt-3"
          value={tab}
          onChange={(value) => setTab(value)}
          items={[
            { key: 'all', label: 'Open roles', badge: list.length },
            { key: 'applied', label: 'My applications', badge: applications.data?.applications.length || 0 },
            { key: 'posted', label: 'Posted by me', badge: posted.data?.jobs.length || 0 },
          ]}
        />
      </GlassCard>

      <div className="mt-3 space-y-2">
        {tab === 'all' && (
          <>
            {jobs.isLoading && <JobSkeletons />}
            {!jobs.isLoading && !list.length && (
              <EmptyState
                icon={<Briefcase size={24} />}
                title="No jobs match your filters"
                description="Try a broader search, or post a role for the community."
                action={
                  <Button size="sm" onClick={() => setCreateOpen(true)}>
                    <Plus size={13} /> Post a job
                  </Button>
                }
              />
            )}
            {list.map((job) => (
              <JobRow key={job.id} job={job} onOpen={() => navigate(`/jobs/${job.id}`)} />
            ))}
          </>
        )}

        {tab === 'applied' && (
          <>
            {applications.isLoading && <JobSkeletons />}
            {!applications.isLoading && !applications.data?.applications.length && (
              <EmptyState
                icon={<CheckCircle2 size={24} />}
                title="No applications yet"
                description="Find a role that fits your skills and apply with a short, honest note."
                action={
                  <Button size="sm" onClick={() => setTab('all')}>
                    Browse open roles
                  </Button>
                }
              />
            )}
            {applications.data?.applications.map((application) => (
              <GlassCard key={application.id} className="p-3.5">
                <div className="flex items-start gap-2.5">
                  <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-[#0b2318]/8">
                    <Briefcase size={17} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link to={`/jobs/${application.job.id}`} className="block truncate text-[0.88rem] font-bold hover:underline">
                      {application.job.title}
                    </Link>
                    <p className="text-[0.7rem] text-[var(--ink-muted)]">
                      {application.job.company} · {application.job.location}
                    </p>
                    <p className="mt-1 text-[0.64rem] text-[var(--ink-muted)]">
                      Applied {timeAgo(application.createdAt)}
                    </p>
                  </div>
                  <span className="status-pill status-pending">{application.status}</span>
                </div>
              </GlassCard>
            ))}
          </>
        )}

        {tab === 'posted' && (
          <>
            {posted.isLoading && <JobSkeletons />}
            {!posted.isLoading && !posted.data?.jobs.length && (
              <EmptyState
                icon={<Users size={24} />}
                title="You have not posted a role"
                description="Hire a designer, editor, developer or community manager from Sathi."
                action={
                  <Button size="sm" onClick={() => setCreateOpen(true)}>
                    <Plus size={13} /> Post your first job
                  </Button>
                }
              />
            )}
            {posted.data?.jobs.map((job) => (
              <PostedJob key={job.id} job={job} />
            ))}
          </>
        )}
      </div>

      <CreateJobModal open={createOpen} onClose={() => setCreateOpen(false)} />
    </div>
  );
}

function JobRow({ job, onOpen }: { job: Job; onOpen: () => void }) {
  return (
    <button
      onClick={onOpen}
      className="glass card w-full p-3.5 text-left transition hover:bg-white/45"
    >
      <div className="flex items-start gap-2.5">
        <span className="flex h-11 w-11 flex-none items-center justify-center rounded-2xl bg-gradient-to-br from-[#d9f0e1] to-[#a8d8ba] text-[#1f6b4a]">
          <Building2 size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-start gap-1.5">
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-[0.98rem] font-bold leading-tight">{job.title}</p>
              <p className="mt-0.5 truncate text-[0.72rem] text-[var(--ink-muted)]">
                {job.company} · {job.location}
              </p>
            </div>
            <ArrowUpRight size={16} className="flex-none text-[var(--ink-muted)]" />
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <span className="chip chip-cream px-2 py-0.5 text-[0.62rem]">{job.type}</span>
            <span className="flex items-center gap-0.5 rounded-full bg-[#0b2318]/7 px-2 py-0.5 text-[0.62rem] font-semibold text-[var(--ink-soft)]">
              <Wallet size={10} /> {job.salary}
            </span>
            <span className="flex items-center gap-0.5 rounded-full bg-[#0b2318]/7 px-2 py-0.5 text-[0.62rem] font-semibold text-[var(--ink-soft)]">
              <Users size={10} /> {formatNumber(job.applicantsCount)} applied
            </span>
            <span className="ml-auto text-[0.62rem] text-[var(--ink-muted)]">{timeAgo(job.createdAt)}</span>
          </div>
        </div>
      </div>
      {job.applied && (
        <p className="mt-2 flex items-center gap-1 rounded-lg bg-[#2f8b5e]/12 px-2 py-1 text-[0.64rem] font-bold text-[#145538]">
          <CheckCircle2 size={11} /> You applied for this role
        </p>
      )}
    </button>
  );
}

function PostedJob({
  job,
}: {
  job: Job & {
    applications: { id: string; status: string; coverLetter: string; createdAt: string; user: { id: string; name: string; handle: string; avatar?: string | null } }[];
  };
}) {
  const queryClient = useQueryClient();
  const updateStatus = useUpdateApplicationStatus();
  const updateJob = useUpdateJob();
  const [open, setOpen] = useState(false);

  const review = (applicationId: string, status: string) => {
    updateStatus.mutate(
      { jobId: job.id, applicationId, status },
      {
        onSuccess: () => toast.success(`Applicant marked ${status}.`),
        onError: (error) => toast.error((error as Error).message),
      },
    );
  };

  const toggleActive = () => {
    updateJob.mutate(
      { id: job.id, active: !job.active },
      {
        onSuccess: () => toast.success(job.active ? 'Job closed.' : 'Job reopened.'),
        onError: (error) => toast.error((error as Error).message),
      },
    );
  };

  const remove = async () => {
    if (!window.confirm(`Remove “${job.title}”?`)) return;
    try {
      await api.del(`/jobs/${job.id}`);
      toast.success('Job removed.');
      queryClient.invalidateQueries({ queryKey: ['my-posted-jobs'] });
      queryClient.invalidateQueries({ queryKey: ['jobs'] });
    } catch (error) {
      toast.error((error as Error).message);
    }
  };
  return (
    <GlassCard className="p-3.5">
      <div className="flex items-start gap-2.5">
        <span className="flex h-10 w-10 flex-none items-center justify-center rounded-xl bg-[#0b2318]/8">
          <Briefcase size={17} />
        </span>
        <div className="min-w-0 flex-1">
          <Link to={`/jobs/${job.id}`} className="block truncate text-[0.88rem] font-bold hover:underline">
            {job.title}
          </Link>
          <p className="text-[0.7rem] text-[var(--ink-muted)]">
            {job.company} · {job.type} · {job.applications.length} applicants
            {job.active === false && <span className="ml-1 font-bold text-[#a52c2c]">· Closed</span>}
          </p>
        </div>
        <button onClick={remove} aria-label="Delete job" className="icon-btn h-8 w-8 bg-white/40 text-[var(--ink-muted)] hover:text-[#a52c2c]">
          <Trash2 size={14} />
        </button>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <Button size="sm" variant="soft" className="px-2.5 py-1.5 text-[0.7rem]" onClick={() => setOpen((value) => !value)}>
          <Users size={12} /> {open ? 'Hide applicants' : 'View applicants'}
        </Button>
        <Link to={`/jobs/${job.id}`} className="btn btn-white px-2.5 py-1.5 text-[0.7rem]">
          Open role
        </Link>
        <Button
          size="sm"
          variant="white"
          className="px-2.5 py-1.5 text-[0.7rem]"
          loading={updateJob.isPending}
          onClick={toggleActive}
        >
          {job.active === false ? 'Reopen' : 'Close'}
        </Button>
      </div>
      {open && (
        <div className="mt-2 space-y-1.5">
          {!job.applications.length && (
            <p className="py-2 text-center text-[0.7rem] text-[var(--ink-muted)]">No applicants yet.</p>
          )}
          {job.applications.map((application) => (
            <div key={application.id} className="flex items-start gap-2 rounded-xl bg-white/30 px-2 py-2">
              <Link to={`/u/${application.user.handle}`}>
                <Avatar src={application.user.avatar} name={application.user.name} size="sm" />
              </Link>
              <div className="min-w-0 flex-1">
                <Link to={`/u/${application.user.handle}`} className="text-[0.76rem] font-bold hover:underline">
                  {application.user.name}
                </Link>
                <p className="text-[0.62rem] text-[var(--ink-muted)]">@{application.user.handle} · {timeAgo(application.createdAt)}</p>
                {application.coverLetter && (
                  <p className="mt-0.5 line-clamp-2 text-[0.68rem] leading-snug text-[var(--ink-soft)]">
                    {application.coverLetter}
                  </p>
                )}
              </div>
              <select
                aria-label={`Status for ${application.user.name}`}
                value={application.status}
                disabled={updateStatus.isPending}
                onChange={(event) => review(application.id, event.target.value)}
                className="rounded-lg border border-white/60 bg-white/75 px-1.5 py-1 text-[0.62rem] font-bold text-[var(--ink)] outline-none"
              >
                <option value="pending">pending</option>
                <option value="shortlisted">shortlisted</option>
                <option value="accepted">accepted</option>
                <option value="rejected">rejected</option>
              </select>
            </div>
          ))}
        </div>
      )}
    </GlassCard>
  );
}

function JobSkeletons() {
  return (
    <>
      {Array.from({ length: 3 }).map((_, index) => (
        <div key={index} className="glass card p-3.5">
          <div className="flex gap-2.5">
            <div className="skeleton h-11 w-11 rounded-2xl" />
            <div className="flex-1 space-y-2">
              <div className="skeleton h-3 w-40" />
              <div className="skeleton h-2 w-28" />
              <div className="skeleton h-2 w-52" />
            </div>
          </div>
        </div>
      ))}
    </>
  );
}

function CreateJobModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const create = useCreateJob();
  const [form, setForm] = useState({
    title: '',
    company: '',
    location: 'Kathmandu',
    type: 'Full-time',
    salary: 'Negotiable',
    description: '',
    requirements: '',
  });
  const set = (key: keyof typeof form, value: string) => setForm((current) => ({ ...current, [key]: value }));

  const submit = async () => {
    try {
      await create.mutateAsync(form);
      toast.success('Job posted.');
      setForm({ title: '', company: '', location: 'Kathmandu', type: 'Full-time', salary: 'Negotiable', description: '', requirements: '' });
      onClose();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Post a job"
      description="Describe the role clearly. Good listings get better applicants."
      size="lg"
      footer={
        <Button full loading={create.isPending} disabled={form.title.trim().length < 3 || form.description.trim().length < 10} onClick={submit}>
          <Plus size={15} /> Publish job
        </Button>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="field-label">Job title</label>
          <input value={form.title} onChange={(event) => set('title', event.target.value)} className="field" placeholder="Senior Video Editor" maxLength={100} />
        </div>
        <div>
          <label className="field-label">Company / brand</label>
          <input value={form.company} onChange={(event) => set('company', event.target.value)} className="field" placeholder="Sathi Creators" maxLength={80} />
        </div>
        <div>
          <label className="field-label">Location</label>
          <input value={form.location} onChange={(event) => set('location', event.target.value)} className="field" placeholder="Kathmandu or Remote" maxLength={80} />
        </div>
        <div>
          <label className="field-label">Job type</label>
          <select value={form.type} onChange={(event) => set('type', event.target.value)} className="field">
            {jobTypes.filter((item) => item !== 'All').map((item) => (
              <option key={item} value={item}>
                {item}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="field-label">Salary / budget</label>
          <input value={form.salary} onChange={(event) => set('salary', event.target.value)} className="field" placeholder="NPR 40,000–60,000 / month" maxLength={60} />
        </div>
        <div className="sm:col-span-2">
          <label className="field-label">Description</label>
          <textarea value={form.description} onChange={(event) => set('description', event.target.value)} className="field min-h-[100px] resize-none" placeholder="What will this person do? What does success look like?" maxLength={2000} />
        </div>
        <div className="sm:col-span-2">
          <label className="field-label">Requirements</label>
          <textarea value={form.requirements} onChange={(event) => set('requirements', event.target.value)} className="field min-h-[80px] resize-none" placeholder="Skills, experience, tools, portfolio links…" maxLength={2000} />
        </div>
      </div>
    </Modal>
  );
}
