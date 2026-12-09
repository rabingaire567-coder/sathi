import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  Check,
  Crown,
  MessageCircle,
  Plus,
  ShieldCheck,
  Target,
  Users,
} from 'lucide-react';
import { Avatar, Button, EmptyState, GlassCard, PageLoader, VerifiedBadge } from '../components/ui';
import { useAgency, useJoinAgency, useStartConversation } from '../lib/queries';
import { formatNumber, mediaUrl } from '../lib/utils';
import { toast } from '../store/toast';

export default function AgencyDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const agency = useAgency(id);
  const join = useJoinAgency();
  const start = useStartConversation();

  if (agency.isLoading) return <PageLoader label="Loading agency" />;

  if (agency.isError || !agency.data) {
    return (
      <EmptyState
        title="Agency not found"
        description="This agency may have been removed or the link is incorrect."
        action={
          <Link to="/agency" className="btn btn-primary">
            Browse agencies
          </Link>
        }
      />
    );
  }

  const data = agency.data.agency;
  const owner = data.owner;

  const messageOwner = async () => {
    if (!owner) return;
    try {
      const result = await start.mutateAsync(owner.id);
      navigate(`/messages/${result.conversationId}`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <div className="animate-fade-up">
      <button
        onClick={() => navigate(-1)}
        className="mb-3 flex items-center gap-1 text-[0.72rem] font-bold text-white/80 hover:text-white"
      >
        <ArrowLeft size={14} /> Back to agencies
      </button>

      <GlassCard strong className="overflow-hidden p-0">
        <div className="relative h-36 bg-[linear-gradient(120deg,#3b9c6b,#1f6b4a_55%,#0b3d2a)] sm:h-44">
          <div className="absolute inset-0 opacity-30 [background-image:radial-gradient(circle_at_18%_25%,#ffd27d_0,transparent_32%),radial-gradient(circle_at_82%_75%,#ff8f6b_0,transparent_30%)]" />
          <div className="absolute inset-x-4 bottom-3 flex items-end gap-3">
            <span className="flex h-16 w-16 flex-none items-center justify-center overflow-hidden rounded-2xl border-2 border-white/60 bg-white/15 text-white shadow-lg backdrop-blur">
              {data.logo ? (
                <img src={mediaUrl(data.logo)} alt="" className="h-full w-full object-cover" />
              ) : (
                <Building2 size={28} />
              )}
            </span>
            <div className="min-w-0 flex-1 pb-0.5">
              <h1 className="flex items-center gap-1.5 truncate font-display text-[1.4rem] font-extrabold text-white drop-shadow">
                {data.name} {data.verified && <VerifiedBadge />}
              </h1>
              <p className="flex items-center gap-2 text-[0.68rem] font-semibold text-white/85">
                <span className="flex items-center gap-0.5"><Users size={11} /> {formatNumber(data.membersCount)} members</span>
                <span className="flex items-center gap-0.5"><Target size={11} /> {formatNumber(data.points)} points</span>
              </p>
            </div>
          </div>
        </div>

        <div className="p-4">
          <div className="flex flex-wrap items-center gap-2">
            {data.isOwner ? (
              <Link to="/agency/mine" className="btn btn-primary">
                <Check size={15} /> Manage your agency
              </Link>
            ) : (
              <Button loading={join.isPending} onClick={() => join.mutate(data.id)}>
                <Plus size={15} /> Request to join
              </Button>
            )}
            {owner && (
              <Button variant="soft" onClick={messageOwner}>
                <MessageCircle size={15} /> Message owner
              </Button>
            )}
            {data.verified && (
              <span className="chip chip-cream">
                <ShieldCheck size={12} /> Verified agency
              </span>
            )}
          </div>

          <p className="mt-3 text-[0.86rem] leading-relaxed">{data.description}</p>

          {owner && (
            <div className="mt-3 flex items-center gap-2 rounded-2xl bg-white/25 px-3 py-2">
              <Avatar src={owner.avatar} name={owner.name} size="sm" verified={owner.verified} />
              <div className="min-w-0 flex-1">
                <Link to={`/u/${owner.handle}`} className="flex items-center gap-1 text-[0.78rem] font-bold hover:underline">
                  {owner.name} {owner.verified && <VerifiedBadge />}
                </Link>
                <p className="text-[0.64rem] text-[var(--ink-muted)]">Agency owner · @{owner.handle}</p>
              </div>
              <Crown size={16} className="text-[#b07b00]" />
            </div>
          )}
        </div>
      </GlassCard>

      <GlassCard className="mt-3 p-4">
        <div className="mb-2 flex items-center justify-between">
          <h2 className="section-title text-[1.05rem]">Members</h2>
          <span className="text-[0.64rem] font-semibold text-[var(--ink-muted)]">{data.members?.length || 0} shown</span>
        </div>
        {!data.members?.length && (
          <p className="py-4 text-center text-xs text-[var(--ink-muted)]">No members yet.</p>
        )}
        <div className="space-y-1">
          {(data.members || []).map((member) => (
            <Link
              key={member.id}
              to={`/u/${member.user.handle}`}
              className="flex items-center gap-2 rounded-xl px-1.5 py-1.5 hover:bg-white/30"
            >
              <Avatar src={member.user.avatar} name={member.user.name} size="sm" verified={member.user.verified} />
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1 truncate text-[0.8rem] font-semibold">
                  {member.user.name} {member.user.verified && <VerifiedBadge />}
                </p>
                <p className="text-[0.62rem] text-[var(--ink-muted)]">@{member.user.handle}</p>
              </div>
              {member.role === 'owner' && <span className="status-pill status-approved">Owner</span>}
              {member.status !== 'completed' && <span className="status-pill status-pending">Pending</span>}
            </Link>
          ))}
        </div>
      </GlassCard>

      <p className="mt-4 flex items-center justify-center gap-1.5 text-[0.64rem] text-white/60">
        <ShieldCheck size={11} /> Agency members earn points through weekly creator tasks.
      </p>
    </div>
  );
}
