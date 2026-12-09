import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Briefcase,
  Building2,
  CalendarDays,
  CheckCircle2,
  Clock,
  MapPin,
  MessageCircle,
  Send,
  Share2,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { Avatar, Button, EmptyState, GlassCard, Modal, PageLoader, VerifiedBadge } from '../components/ui';
import { useApplyJob, useFollow, useJob, useJobs, useStartConversation, useWithdrawApplication } from '../lib/queries';
import { cn, copyText, formatNumber, timeAgo } from '../lib/utils';
import { toast } from '../store/toast';

export default function JobDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const job = useJob(id);
  const jobs = useJobs();
  const apply = useApplyJob();
  const withdraw = useWithdrawApplication();
  const follow = useFollow();
  const start = useStartConversation();
  const [applyOpen, setApplyOpen] = useState(false);
  const [coverLetter, setCoverLetter] = useState('');

  if (job.isLoading) return <PageLoader label="Loading job" />;

  if (job.isError || !job.data) {
    return (
      <EmptyState
        title="Job not found"
        description="This role may have been filled or removed."
        action={
          <Link to="/jobs" className="btn btn-primary">
            Browse jobs
          </Link>
        }
      />
    );
  }

  const data = job.data.job;
  const poster = data.poster;
  const related = (jobs.data?.jobs || []).filter((item) => item.id !== data.id).slice(0, 3);

  const submit = async () => {
    try {
      await apply.mutateAsync({ id: data.id, coverLetter: coverLetter.trim() });
      toast.success('Application sent. The poster has been notified.');
      setApplyOpen(false);
      setCoverLetter('');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const messagePoster = async () => {
    try {
      const result = await start.mutateAsync(poster.id);
      navigate(`/messages/${result.conversationId}`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const withdrawApplication = async () => {
    if (!window.confirm('Withdraw your application?')) return;
    try {
      await withdraw.mutateAsync(data.id);
      toast.success('Application withdrawn.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const share = async () => {
    const url = `${window.location.origin}/jobs/${data.id}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: data.title, text: `${data.title} at ${data.company}`, url });
        return;
      } catch {
        // cancelled
      }
    }
    const copied = await copyText(url);
    toast[copied ? 'success' : 'error'](copied ? 'Job link copied.' : 'Could not copy the link.');
  };

  return (
    <div className="animate-fade-up">
      <button
        onClick={() => navigate(-1)}
        className="mb-3 flex items-center gap-1 text-[0.72rem] font-bold text-white/80 hover:text-white"
      >
        <ArrowLeft size={14} /> Back to jobs
      </button>

      <GlassCard strong className="overflow-hidden p-0">
        <div className="relative bg-[linear-gradient(135deg,#3b9c6b,#1f6b4a_55%,#0b3d2a)] p-4 text-white">
          <div className="absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_15%_20%,#ffd27d_0,transparent_35%),radial-gradient(circle_at_85%_80%,#ff8f6b_0,transparent_30%)]" />
          <div className="relative flex items-start gap-3">
            <span className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl border border-white/30 bg-white/15 backdrop-blur">
              <Building2 size={24} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[0.62rem] font-extrabold uppercase tracking-[0.16em] text-white/70">
                {data.type} · {data.company}
              </p>
              <h1 className="mt-0.5 font-display text-[1.4rem] font-extrabold leading-tight">{data.title}</h1>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.7rem] text-white/85">
                <span className="flex items-center gap-1"><MapPin size={12} /> {data.location}</span>
                <span className="flex items-center gap-1"><Wallet size={12} /> {data.salary}</span>
                <span className="flex items-center gap-1"><Clock size={12} /> {timeAgo(data.createdAt)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="p-4">
          <div className="flex flex-wrap items-center gap-2">
            {data.mine ? (
              <span className="flex items-center gap-1 rounded-full bg-[#0b2318]/10 px-3 py-2 text-[0.76rem] font-bold text-[var(--ink-soft)]">
                <Briefcase size={15} /> You posted this job
              </span>
            ) : data.applied ? (
              <>
                <span className="flex items-center gap-1 rounded-full bg-[#2f8b5e]/15 px-3 py-2 text-[0.76rem] font-bold text-[#145538]">
                  <CheckCircle2 size={15} /> Application {data.myApplicationStatus || 'submitted'}
                </span>
                {data.myApplicationStatus === 'pending' && (
                  <Button variant="white" loading={withdraw.isPending} onClick={withdrawApplication}>
                    Withdraw
                  </Button>
                )}
              </>
            ) : data.active === false ? (
              <span className="flex items-center gap-1 rounded-full bg-[#a52c2c]/10 px-3 py-2 text-[0.76rem] font-bold text-[#a52c2c]">
                <Clock size={15} /> This job is closed
              </span>
            ) : (
              <Button onClick={() => setApplyOpen(true)}>
                <Send size={15} /> Apply now
              </Button>
            )}
            <Button variant="soft" onClick={messagePoster}>
              <MessageCircle size={15} /> Message poster
            </Button>
            <Button variant="white" onClick={share}>
              <Share2 size={15} /> Share
            </Button>
          </div>

          <div className="mt-3 grid grid-cols-3 divide-x divide-[#0b2318]/10 rounded-2xl bg-[#0b2318]/6 py-2.5 text-center">
            <div>
              <p className="font-display text-lg font-extrabold leading-none">{formatNumber(data.applicantsCount)}</p>
              <p className="mt-0.5 text-[0.6rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Applicants</p>
            </div>
            <div>
              <p className="font-display text-sm font-extrabold leading-none">{data.type}</p>
              <p className="mt-0.5 text-[0.6rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Job type</p>
            </div>
            <div>
              <p className="font-display text-sm font-extrabold leading-none">{timeAgo(data.createdAt)}</p>
              <p className="mt-0.5 text-[0.6rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Posted</p>
            </div>
          </div>
        </div>
      </GlassCard>

      <div className="mt-3 grid gap-3 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-3">
          <GlassCard className="p-4">
            <h2 className="section-title mb-2 text-[1.05rem]">About the role</h2>
            <p className="whitespace-pre-wrap text-[0.86rem] leading-relaxed">{data.description}</p>
          </GlassCard>

          {data.requirements && (
            <GlassCard className="p-4">
              <h2 className="section-title mb-2 text-[1.05rem]">What we are looking for</h2>
              <ul className="space-y-1.5">
                {data.requirements.split(/\n+/).filter(Boolean).map((line, index) => (
                  <li key={index} className="flex items-start gap-2 text-[0.84rem] leading-snug">
                    <CheckCircle2 size={15} className="mt-0.5 flex-none text-[#2f8b5e]" />
                    <span>{line.replace(/^[-•]\s*/, '')}</span>
                  </li>
                ))}
              </ul>
            </GlassCard>
          )}

          <GlassCard className="p-4">
            <h2 className="section-title mb-2 text-[1.05rem]">How to apply</h2>
            <ol className="space-y-1.5 text-[0.82rem] leading-snug text-[var(--ink-soft)]">
              <li>1. Tap <b>Apply now</b> and write a short cover note.</li>
              <li>2. Mention relevant work and share a portfolio link if you have one.</li>
              <li>3. The poster is notified instantly and can message you on Sathi.</li>
            </ol>
            <div className="mt-3 flex items-start gap-2 rounded-xl bg-[#0e6b4a]/10 px-3 py-2 text-[0.7rem] font-semibold text-[#134b36]">
              <ShieldCheck size={14} className="mt-0.5 flex-none" /> Never pay a fee to apply for a job. Report suspicious listings.
            </div>
          </GlassCard>
        </div>

        <div className="space-y-3">
          <GlassCard className="p-4">
            <h2 className="section-title mb-2 text-[1.05rem]">Posted by</h2>
            <div className="flex items-center gap-2.5">
              <Link to={`/u/${poster.handle}`}>
                <Avatar src={poster.avatar} name={poster.name} size="md" verified={poster.verified} />
              </Link>
              <div className="min-w-0 flex-1">
                <Link to={`/u/${poster.handle}`} className="flex items-center gap-1 truncate text-[0.86rem] font-bold hover:underline">
                  {poster.name} {poster.verified && <VerifiedBadge />}
                </Link>
                <p className="truncate text-[0.68rem] text-[var(--ink-muted)]">@{poster.handle}</p>
              </div>
            </div>
            <div className="mt-2.5 flex gap-1.5">
              <Button
                size="sm"
                variant="soft"
                className="flex-1 px-2 py-1.5 text-[0.7rem]"
                loading={follow.isPending}
                onClick={() => follow.mutate(poster.id)}
              >
                Follow
              </Button>
              <Button size="sm" variant="cream" className="flex-1 px-2 py-1.5 text-[0.7rem]" onClick={messagePoster}>
                Message
              </Button>
            </div>
          </GlassCard>

          <GlassCard className="p-4">
            <h2 className="section-title mb-2 text-[1.05rem]">Job overview</h2>
            <dl className="space-y-2 text-[0.78rem]">
              <div className="flex justify-between gap-2"><dt className="text-[var(--ink-muted)]">Company</dt><dd className="font-semibold">{data.company}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-[var(--ink-muted)]">Location</dt><dd className="font-semibold">{data.location}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-[var(--ink-muted)]">Type</dt><dd className="font-semibold">{data.type}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-[var(--ink-muted)]">Salary</dt><dd className="font-semibold">{data.salary}</dd></div>
              <div className="flex justify-between gap-2"><dt className="text-[var(--ink-muted)]">Applicants</dt><dd className="font-semibold">{formatNumber(data.applicantsCount)}</dd></div>
            </dl>
          </GlassCard>

          {related.length > 0 && (
            <GlassCard className="p-4">
              <h2 className="section-title mb-2 text-[1.05rem]">Similar roles</h2>
              <div className="space-y-1">
                {related.map((item) => (
                  <Link key={item.id} to={`/jobs/${item.id}`} className="flex items-start gap-2 rounded-xl px-1.5 py-2 hover:bg-white/30">
                    <Briefcase size={15} className="mt-0.5 flex-none text-[var(--ink-muted)]" />
                    <span className="min-w-0">
                      <span className="block truncate text-[0.78rem] font-semibold">{item.title}</span>
                      <span className="block truncate text-[0.64rem] text-[var(--ink-muted)]">{item.company} · {item.location}</span>
                    </span>
                  </Link>
                ))}
              </div>
            </GlassCard>
          )}
        </div>
      </div>

      <Modal
        open={applyOpen}
        onClose={() => setApplyOpen(false)}
        title="Apply for this role"
        description={`${data.title} at ${data.company}`}
        footer={
          <Button full loading={apply.isPending} onClick={submit}>
            <Send size={15} /> Send application
          </Button>
        }
      >
        <div className="space-y-3">
          <div className="flex items-center gap-2.5 rounded-2xl bg-white/35 p-3">
            <Avatar src={poster.avatar} name={poster.name} size="sm" verified={poster.verified} />
            <div className="min-w-0 flex-1">
              <p className="text-[0.78rem] font-bold">{poster.name}</p>
              <p className="text-[0.66rem] text-[var(--ink-muted)]">Hiring for {data.title}</p>
            </div>
          </div>
          <div>
            <label className="field-label" htmlFor="cover-letter">Cover note</label>
            <textarea
              id="cover-letter"
              value={coverLetter}
              onChange={(event) => setCoverLetter(event.target.value.slice(0, 1500))}
              className="field min-h-[130px] resize-none"
              placeholder="Introduce yourself, share relevant work, and say why you are a good fit…"
            />
            <p className="mt-1 text-right text-[0.64rem] text-[var(--ink-muted)]">{coverLetter.length}/1500</p>
          </div>
          <p className="flex items-center gap-1.5 text-[0.68rem] text-[var(--ink-muted)]">
            <CalendarDays size={12} /> Your profile and portfolio link are shared with the poster.
          </p>
        </div>
      </Modal>
    </div>
  );
}
