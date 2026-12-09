import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Crown,
  LogOut,
  Shield,
  Sparkles,
  Target,
  Trash2,
  UserCheck,
  UserMinus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  Avatar,
  Button,
  EmptyState,
  GlassCard,
  InfoBanner,
  PageHeader,
  PageLoader,
  ProgressBar,
  Tabs,
  VerifiedBadge,
} from '../components/ui';
import {
  useApproveAgencyMember,
  useClaimAgencyTask,
  useClaimAgencyWallet,
  useDisbandAgency,
  useLeaveAgency,
  useMyAgency,
  useRejectAgencyMember,
  useRemoveAgencyMember,
  useUpdateAgencyRole,
} from '../lib/queries';
import { cn, formatNumber, mediaUrl } from '../lib/utils';
import { toast } from '../store/toast';
import type { AgencyTask } from '../lib/types';

type AgencyTab = 'tasks' | 'members' | 'wallet';

export default function AgencyMine() {
  const navigate = useNavigate();
  const mine = useMyAgency();
  const claimTask = useClaimAgencyTask();
  const claimWallet = useClaimAgencyWallet();
  const approve = useApproveAgencyMember();
  const reject = useRejectAgencyMember();
  const updateRole = useUpdateAgencyRole();
  const removeMember = useRemoveAgencyMember();
  const leave = useLeaveAgency();
  const disband = useDisbandAgency();
  const [tab, setTab] = useState<AgencyTab>('tasks');

  if (mine.isLoading) return <PageLoader label="Loading your agency" />;

  const data = mine.data;
  if (!data?.agency) {
    return (
      <div className="animate-fade-up">
        <PageHeader title="My agency" subtitle="Build a creator team and earn together." back onBack={() => navigate(-1)} />
        <EmptyState
          icon={<Building2 size={24} />}
          title="You are not in an agency yet"
          description="Join an existing creator team or create your own agency to unlock weekly points and a shared wallet."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <Link to="/agency" className="btn btn-primary">
                <Building2 size={15} /> Browse agencies
              </Link>
              <Link to="/agency" className="btn btn-soft">
                <Sparkles size={15} /> Create your own
              </Link>
            </div>
          }
        />
      </div>
    );
  }

  const agency = data.agency;
  const tasks = data.tasks;
  const collected = data.collectedPoints ?? agency.points;
  const claimable = collected >= data.minimumClaim;
  const progress = Math.min(100, Math.round((collected / data.target) * 100));
  const pendingMembers = agency.pendingMembers || [];
  const canManage = Boolean(agency.canManageMembers || agency.isOwner);

  const claimPoints = async (task: AgencyTask) => {
    try {
      await claimTask.mutateAsync(task.key);
      toast.success(`+${task.points} agency points claimed.`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const claimAgencyWallet = async () => {
    try {
      const result = await claimWallet.mutateAsync(crypto.randomUUID());
      toast.success(`NPR ${formatNumber(result.claimed)} moved to your wallet.`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const reviewRequest = async (memberId: string, action: 'approve' | 'reject') => {
    try {
      if (action === 'approve') {
        await approve.mutateAsync({ agencyId: agency.id, memberId });
        toast.success('Member approved.');
      } else {
        await reject.mutateAsync({ agencyId: agency.id, memberId });
        toast.success('Request declined.');
      }
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const toggleRole = async (memberId: string, role: 'member' | 'manager') => {
    try {
      await updateRole.mutateAsync({ agencyId: agency.id, memberId, role });
      toast.success(role === 'manager' ? 'Member promoted to manager.' : 'Manager changed to member.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const remove = async (memberId: string, name: string) => {
    if (!window.confirm(`Remove ${name} from ${agency.name}?`)) return;
    try {
      await removeMember.mutateAsync({ agencyId: agency.id, memberId });
      toast.success('Member removed.');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const leaveAgency = async () => {
    if (!window.confirm(`Leave ${agency.name}? Your weekly claims stay with the agency.`)) return;
    try {
      await leave.mutateAsync();
      toast.success('You left the agency.');
      navigate('/agency');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  const disbandAgency = async () => {
    if (!window.confirm(`Disband ${agency.name}? Members are removed and the agency wallet closes.`)) return;
    try {
      await disband.mutateAsync();
      toast.success('Agency disbanded.');
      navigate('/agency');
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="My agency"
        subtitle="Weekly tasks, team members and your shared wallet."
        back
        onBack={() => navigate(-1)}
        action={
          <div className="flex items-center gap-1.5">
            <Link to={`/agency/${agency.id}`} className="btn btn-cream px-3 py-2 text-[0.72rem]">
              Public page
            </Link>
            {agency.isOwner ? (
              <Button
                variant="soft"
                size="sm"
                className="px-2.5 py-2 text-[0.72rem]"
                loading={disband.isPending}
                onClick={disbandAgency}
              >
                <Trash2 size={13} /> Disband
              </Button>
            ) : (
              <Button
                variant="soft"
                size="sm"
                className="px-2.5 py-2 text-[0.72rem]"
                loading={leave.isPending}
                onClick={leaveAgency}
              >
                <LogOut size={13} /> Leave
              </Button>
            )}
          </div>
        }
      />

      <GlassCard strong className="overflow-hidden p-0">
        <div className="relative bg-[linear-gradient(120deg,#3b9c6b,#1f6b4a_55%,#0b3d2a)] p-4 text-white">
          <div className="absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_15%_20%,#ffd27d_0,transparent_35%),radial-gradient(circle_at_85%_80%,#ff8f6b_0,transparent_30%)]" />
          <div className="relative flex items-start gap-3">
            <span className="flex h-14 w-14 flex-none items-center justify-center overflow-hidden rounded-2xl border border-white/30 bg-white/15 backdrop-blur">
              {agency.logo ? (
                <img src={mediaUrl(agency.logo)} alt="" className="h-full w-full object-cover" />
              ) : (
                <Building2 size={24} />
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[0.6rem] font-extrabold uppercase tracking-[0.18em] text-white/70">
                {agency.isOwner ? 'You own this agency' : 'Agency member'}
              </p>
              <p className="flex items-center gap-1 truncate font-display text-[1.2rem] font-extrabold">
                {agency.name} {agency.verified && <VerifiedBadge />}
              </p>
              <p className="mt-0.5 flex items-center gap-2 text-[0.68rem] text-white/80">
                <span className="flex items-center gap-0.5"><Users size={11} /> {agency.membersCount} members</span>
                <span className="flex items-center gap-0.5"><Target size={11} /> {formatNumber(collected)} / {formatNumber(data.target)} pts</span>
              </p>
            </div>
            {agency.verified && (
              <span className="flex flex-none items-center gap-1 rounded-full bg-white/20 px-2 py-1 text-[0.58rem] font-extrabold uppercase tracking-wide backdrop-blur">
                <CheckCircle2 size={11} /> Verified
              </span>
            )}
          </div>
          <div className="relative mt-3">
            <div className="h-2 overflow-hidden rounded-full bg-white/20">
              <div className="h-full rounded-full bg-gradient-to-r from-[#ffd27d] to-[#ffb347]" style={{ width: `${progress}%` }} />
            </div>
            <p className="mt-1 text-[0.62rem] font-semibold text-white/75">
              {claimable
                ? 'Wallet claim unlocked!'
                : `${formatNumber(Math.max(0, data.minimumClaim - collected))} points until you can claim the wallet`}
            </p>
          </div>
        </div>
      </GlassCard>

      <Tabs
        className="mt-3"
        value={tab}
        onChange={(value) => setTab(value)}
        items={[
          { key: 'tasks', label: 'Weekly tasks', badge: tasks.filter((task) => task.claimable).length },
          { key: 'members', label: 'Members', badge: agency.members?.length || 0 },
          { key: 'wallet', label: 'Wallet' },
        ]}
      />

      {tab === 'tasks' && (
        <div className="mt-3 space-y-2">
          {!tasks.length && (
            <EmptyState
              icon={<Target size={22} />}
              title="No tasks this week"
              description="Tasks refresh every week. Check back soon."
            />
          )}
          {tasks.map((task) => (
            <GlassCard key={task.key} className="p-3.5">
              <div className="flex items-start gap-2.5">
                <span
                  className={cn(
                    'flex h-10 w-10 flex-none items-center justify-center rounded-xl',
                    task.claimed
                      ? 'bg-[#2f8b5e]/15 text-[#1f6b4a]'
                      : task.claimable
                        ? 'bg-[#f0c14b]/25 text-[#8a5a00]'
                        : 'bg-[#0b2318]/8 text-[var(--ink-soft)]',
                  )}
                >
                  {task.claimed ? <Check size={18} /> : <Target size={18} />}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[0.86rem] font-bold leading-tight">{task.label}</p>
                      <p className="mt-0.5 text-[0.68rem] text-[var(--ink-muted)]">{task.description}</p>
                    </div>
                    <span className="flex flex-none items-center gap-0.5 rounded-full bg-[#0b2318]/7 px-2 py-0.5 text-[0.62rem] font-extrabold">
                      +{task.points} pts
                    </span>
                  </div>
                  <div className="mt-2 flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[#0b2318]/10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-[#7ac943] to-[#2f8b5e]"
                        style={{ width: `${Math.min(100, (task.progress / task.target) * 100)}%` }}
                      />
                    </div>
                    <span className="text-[0.62rem] font-bold text-[var(--ink-muted)]">
                      {formatNumber(task.progress)}/{formatNumber(task.target)}
                    </span>
                  </div>
                </div>
                <div className="flex-none self-center">
                  {task.claimed ? (
                    <span className="status-pill status-completed">Claimed</span>
                  ) : (
                    <Button
                      size="sm"
                      variant={task.claimable ? 'primary' : 'soft'}
                      className="px-2.5 py-1.5 text-[0.68rem]"
                      disabled={!task.claimable}
                      loading={claimTask.isPending && claimTask.variables === task.key}
                      onClick={() => claimPoints(task)}
                    >
                      Claim
                    </Button>
                  )}
                </div>
              </div>
            </GlassCard>
          ))}
        </div>
      )}

      {tab === 'members' && (
        <div className="mt-3 space-y-3">
          {pendingMembers.length > 0 && (
            <GlassCard className="p-3">
              <p className="mb-1.5 flex items-center gap-1.5 text-[0.62rem] font-extrabold uppercase tracking-widest text-[#8a5a00]">
                <Clock size={12} /> Pending requests
              </p>
              {pendingMembers.map((member) => (
                <div key={member.id} className="flex items-center gap-2 rounded-xl bg-white/30 px-2 py-2">
                  <Avatar src={member.user.avatar} name={member.user.name} size="sm" verified={member.user.verified} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[0.8rem] font-bold">{member.user.name}</p>
                    <p className="text-[0.64rem] text-[var(--ink-muted)]">@{member.user.handle}</p>
                  </div>
                  {canManage ? (
                    <div className="flex flex-none gap-1">
                      <Button
                        size="sm"
                        className="px-2.5 py-1.5 text-[0.68rem]"
                        loading={approve.isPending && approve.variables?.memberId === member.id}
                        onClick={() => reviewRequest(member.id, 'approve')}
                      >
                        <UserCheck size={13} /> Approve
                      </Button>
                      <Button
                        size="sm"
                        variant="soft"
                        className="px-2 py-1.5 text-[0.68rem]"
                        loading={reject.isPending && reject.variables?.memberId === member.id}
                        onClick={() => reviewRequest(member.id, 'reject')}
                      >
                        <X size={13} />
                      </Button>
                    </div>
                  ) : (
                    <span className="status-pill status-pending">Pending</span>
                  )}
                </div>
              ))}
            </GlassCard>
          )}

          <GlassCard className="p-3">
            <p className="mb-1.5 flex items-center gap-1.5 text-[0.62rem] font-extrabold uppercase tracking-widest text-[var(--ink-muted)]">
              <Users size={12} /> Team members
            </p>
            {(agency.members || []).filter((member) => member.status === 'completed').map((member) => (
              <div key={member.id} className="flex items-center gap-2 rounded-xl px-2 py-2 hover:bg-white/30">
                <Link to={`/u/${member.user.handle}`} className="flex min-w-0 flex-1 items-center gap-2">
                  <Avatar src={member.user.avatar} name={member.user.name} size="sm" verified={member.user.verified} />
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1 truncate text-[0.8rem] font-bold">
                      {member.user.name} {member.user.verified && <VerifiedBadge />}
                    </p>
                    <p className="text-[0.64rem] text-[var(--ink-muted)]">@{member.user.handle}</p>
                  </div>
                </Link>
                {member.role === 'owner' && (
                  <span className="flex flex-none items-center gap-0.5 rounded-full bg-[#f6d98f]/80 px-1.5 py-0.5 text-[0.55rem] font-extrabold uppercase text-[#4c3510]">
                    <Crown size={9} /> Owner
                  </span>
                )}
                {member.role === 'manager' && (
                  <span className="flex flex-none items-center gap-0.5 rounded-full bg-[#2f8b5e]/15 px-1.5 py-0.5 text-[0.55rem] font-extrabold uppercase text-[#1f6b4a]">
                    <Shield size={9} /> Manager
                  </span>
                )}
                {agency.isOwner && member.role !== 'owner' && (
                  <div className="flex flex-none gap-1">
                    <Button
                      size="sm"
                      variant="soft"
                      className="px-1.5 py-1"
                      title={member.role === 'manager' ? 'Change to member' : 'Promote to manager'}
                      loading={updateRole.isPending && updateRole.variables?.memberId === member.id}
                      onClick={() => toggleRole(member.id, member.role === 'manager' ? 'member' : 'manager')}
                    >
                      <Shield size={13} />
                    </Button>
                    <Button
                      size="sm"
                      variant="soft"
                      className="px-1.5 py-1"
                      title="Remove member"
                      loading={removeMember.isPending && removeMember.variables?.memberId === member.id}
                      onClick={() => remove(member.id, member.user.name)}
                    >
                      <UserMinus size={13} />
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </GlassCard>
        </div>
      )}

      {tab === 'wallet' && (
        <div className="mt-3 space-y-3">
          <GlassCard strong className="p-4 text-center">
            <p className="text-[0.62rem] font-extrabold uppercase tracking-widest text-[var(--ink-muted)]">Agency wallet</p>
            <p className="mt-1 font-display text-[2rem] font-extrabold leading-none">
              {formatNumber(collected)} <span className="text-[0.9rem] font-bold text-[var(--ink-muted)]">points</span>
            </p>
            <p className="mt-1 text-[0.72rem] text-[var(--ink-muted)]">
              1 point = NPR 1 · Minimum claim {formatNumber(data.minimumClaim)} points
            </p>
            <div className="mx-auto mt-3 max-w-sm">
              <ProgressBar value={progress} />
            </div>
            {agency.isOwner ? (
              <Button
                className="mt-3"
                full
                variant="cream"
                disabled={!claimable}
                loading={claimWallet.isPending}
                onClick={claimAgencyWallet}
              >
                <Wallet size={15} /> {claimable ? `Claim NPR ${formatNumber(collected)}` : `Reach ${formatNumber(data.minimumClaim)} points to claim`}
              </Button>
            ) : (
              <InfoBanner tone="info" className="mt-3 text-left">
                Only the agency owner can claim the shared wallet. Your weekly task points still count towards the team.
              </InfoBanner>
            )}
          </GlassCard>

          <div className="grid gap-2 sm:grid-cols-3">
            {[
              { icon: Target, label: 'Weekly target', value: `${formatNumber(data.target)} pts` },
              { icon: Award, label: 'Collected', value: `${formatNumber(collected)} pts` },
              { icon: Wallet, label: 'Claim threshold', value: `${formatNumber(data.minimumClaim)} pts` },
            ].map((item) => (
              <GlassCard key={item.label} className="p-3 text-center">
                <item.icon size={16} className="mx-auto text-[#0f6b46]" />
                <p className="mt-1 font-display text-[1rem] font-extrabold">{item.value}</p>
                <p className="text-[0.6rem] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">{item.label}</p>
              </GlassCard>
            ))}
          </div>

          <InfoBanner tone="info">
            <span className="flex items-center gap-1.5 font-semibold">
              <Sparkles size={14} /> Points are awarded per member task and pooled into the agency wallet.
            </span>
          </InfoBanner>
        </div>
      )}

      <Link to="/agency" className="mx-auto mt-4 flex items-center gap-1 text-[0.72rem] font-bold text-white/75 hover:text-white">
        <ArrowLeft size={13} /> Browse other agencies
      </Link>
    </div>
  );
}
