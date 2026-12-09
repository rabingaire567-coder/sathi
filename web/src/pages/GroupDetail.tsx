import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Globe2,
  Lock,
  MessageCircle,
  ShieldCheck,
  Users,
  UsersRound,
} from 'lucide-react';
import { Avatar, Button, EmptyState, GlassCard, PageLoader, VerifiedBadge } from '../components/ui';
import { useGroup, useJoinGroup, useStartConversation } from '../lib/queries';
import { formatDate, formatNumber, mediaUrl } from '../lib/utils';
import { useAuthStore } from '../store/auth';
import { toast } from '../store/toast';

export default function GroupDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const me = useAuthStore((state) => state.user);
  const group = useGroup(id);
  const join = useJoinGroup();
  const start = useStartConversation();

  if (group.isLoading) return <PageLoader label="Loading group" />;

  if (group.isError || !group.data) {
    return (
      <EmptyState
        title="Group not found"
        description="This group may have been removed or you may not have access."
        action={
          <Link to="/groups" className="btn btn-primary">
            Browse groups
          </Link>
        }
      />
    );
  }

  const data = group.data.group;
  const owner = data.owner;

  const messageOwner = async () => {
    try {
      const result = await start.mutateAsync(owner.id);
      navigate(`/messages/${result.conversationId}`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <div className="animate-fade-up">
      <div className="glass card overflow-hidden p-0">
        <div className="relative h-40 bg-[linear-gradient(135deg,#4b9a70,#1f6b4a_55%,#0b3d2a)] sm:h-52">
          {data.cover && (
            <img src={mediaUrl(data.cover)} alt="" className="h-full w-full object-cover" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-black/25" />
          <button
            onClick={() => navigate(-1)}
            className="absolute left-3 top-3 flex h-9 items-center gap-1 rounded-full bg-black/35 px-3 text-[0.72rem] font-bold text-white backdrop-blur hover:bg-black/50"
          >
            <ArrowLeft size={14} /> Back
          </button>
          <div className="absolute inset-x-3 bottom-3">
            <div className="flex items-end gap-2.5">
              <span className="flex h-14 w-14 flex-none items-center justify-center rounded-2xl border-2 border-white/60 bg-gradient-to-br from-[#9ed8ae] to-[#4b9a70] text-white shadow-lg">
                <UsersRound size={26} />
              </span>
              <div className="min-w-0 flex-1 pb-0.5">
                <h1 className="truncate font-display text-[1.4rem] font-extrabold text-white drop-shadow">
                  {data.name}
                </h1>
                <p className="flex items-center gap-1.5 text-[0.7rem] font-semibold text-white/85">
                  {data.privacy === 'private' ? <Lock size={12} /> : <Globe2 size={12} />}
                  {data.privacy === 'private' ? 'Private group' : 'Public group'}
                  <span>·</span>
                  <Users size={12} /> {formatNumber(data.membersCount)} members
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="p-4">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant={data.joined ? 'soft' : 'primary'}
              loading={join.isPending}
              onClick={() => join.mutate(data.id)}
            >
              {data.joined ? <Check size={15} /> : <Users size={15} />}
              {data.joined ? 'Joined' : 'Join group'}
            </Button>
            {data.joined && (
              <Link to="/messages" className="btn btn-soft">
                <MessageCircle size={15} /> Group chat
              </Link>
            )}
            {!data.isOwner && (
              <Button variant="cream" onClick={messageOwner}>
                <MessageCircle size={15} /> Message owner
              </Button>
            )}
            {data.isOwner && (
              <span className="chip chip-cream">
                <ShieldCheck size={12} /> You are the owner
              </span>
            )}
          </div>

          <p className="mt-3 text-[0.86rem] leading-relaxed">
            {data.description || 'This group has no description yet.'}
          </p>

          <div className="mt-3 flex items-center gap-2 rounded-2xl bg-white/25 px-3 py-2">
            <Avatar src={owner.avatar} name={owner.name} size="sm" verified={owner.verified} />
            <div className="min-w-0 flex-1">
              <Link to={`/u/${owner.handle}`} className="flex items-center gap-1 text-[0.78rem] font-bold hover:underline">
                {owner.name} {owner.verified && <VerifiedBadge />}
              </Link>
              <p className="text-[0.64rem] text-[var(--ink-muted)]">Group owner · @{owner.handle}</p>
            </div>
            <Link to={`/u/${owner.handle}`} className="text-[0.68rem] font-bold text-[#0f6b46] hover:underline">
              View
            </Link>
          </div>
        </div>
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <GlassCard className="p-4">
          <h2 className="section-title mb-2 text-[1rem]">About this group</h2>
          <dl className="space-y-2 text-[0.78rem]">
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--ink-muted)]">Privacy</dt>
              <dd className="font-semibold capitalize">{data.privacy}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--ink-muted)]">Members</dt>
              <dd className="font-semibold">{formatNumber(data.membersCount)}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--ink-muted)]">Owner</dt>
              <dd className="font-semibold">@{owner.handle}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--ink-muted)]">Created</dt>
              <dd className="font-semibold">{formatDate(data.owner.id ? new Date() : new Date())}</dd>
            </div>
          </dl>
        </GlassCard>

        <GlassCard className="p-4">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="section-title text-[1rem]">Members</h2>
            <span className="text-[0.64rem] font-semibold text-[var(--ink-muted)]">
              {formatNumber(data.membersCount)} total
            </span>
          </div>
          <div className="thin-scroll max-h-64 space-y-1 overflow-y-auto pr-1">
            {(data.members || []).map((member) => (
              <Link
                key={member.id}
                to={`/u/${member.handle}`}
                className="flex items-center gap-2 rounded-xl px-1.5 py-1.5 hover:bg-white/30"
              >
                <Avatar src={member.avatar} name={member.name} size="sm" verified={member.verified} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1 truncate text-[0.78rem] font-semibold">
                    {member.name} {member.verified && <VerifiedBadge />}
                  </span>
                  <span className="block truncate text-[0.62rem] text-[var(--ink-muted)]">@{member.handle}</span>
                </span>
                {member.role === 'owner' && (
                  <span className="rounded-full bg-[#f6d98f]/80 px-1.5 py-0.5 text-[0.55rem] font-extrabold uppercase text-[#4c3510]">
                    Owner
                  </span>
                )}
                {member.id === me?.id && (
                  <span className="rounded-full bg-[#2f8b5e]/15 px-1.5 py-0.5 text-[0.55rem] font-extrabold uppercase text-[#145538]">
                    You
                  </span>
                )}
              </Link>
            ))}
            {!data.members?.length && (
              <p className="py-4 text-center text-xs text-[var(--ink-muted)]">No members to show.</p>
            )}
          </div>
        </GlassCard>
      </div>

      <p className="mt-4 flex items-center justify-center gap-1.5 text-[0.64rem] text-white/60">
        <ShieldCheck size={11} /> Sathi community guidelines apply to every group.
      </p>
    </div>
  );
}
