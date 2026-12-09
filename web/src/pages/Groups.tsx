import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Globe2, Lock, Plus, Search, Users, UsersRound } from 'lucide-react';
import {
  Avatar,
  Button,
  EmptyState,
  GlassCard,
  Modal,
  PageHeader,
  SearchInput,
  Tabs,
  VerifiedBadge,
} from '../components/ui';
import { useCreateGroup, useGroups, useJoinGroup, useUpload } from '../lib/queries';
import { formatNumber, mediaUrl } from '../lib/utils';
import { toast } from '../store/toast';
import { useAuthStore } from '../store/auth';

type GroupsTab = 'discover' | 'mine';

export default function Groups() {
  const user = useAuthStore((state) => state.user);
  const [tab, setTab] = useState<GroupsTab>('discover');
  const [query, setQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const discover = useGroups(false);
  const mine = useGroups(true);
  const join = useJoinGroup();

  const list = tab === 'mine' ? mine.data?.groups || [] : discover.data?.groups || [];
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return list;
    return list.filter(
      (group) =>
        group.name.toLowerCase().includes(q) || group.description.toLowerCase().includes(q),
    );
  }, [list, query]);

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Groups"
        subtitle="Find your people, learn together and build in public."
        action={
          <Button size="sm" variant="cream" onClick={() => setCreateOpen(true)}>
            <Plus size={14} /> New group
          </Button>
        }
      />

      <GlassCard strong className="p-3">
        <SearchInput value={query} onChange={setQuery} placeholder="Search groups by name or topic" />
        <Tabs
          className="mt-3"
          value={tab}
          onChange={(value) => setTab(value)}
          items={[
            { key: 'discover', label: 'Discover', icon: <Globe2 size={13} /> },
            { key: 'mine', label: 'My groups', badge: mine.data?.groups.length || 0 },
          ]}
        />

        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {tab === 'discover' && discover.isLoading && <GroupSkeletons />}
          {tab === 'mine' && mine.isLoading && <GroupSkeletons />}

          {filtered.map((group) => (
            <div
              key={group.id}
              className="group relative overflow-hidden rounded-2xl border border-white/40 bg-white/30 p-3 transition hover:bg-white/45"
            >
              <div className="flex items-start gap-2.5">
                <Link to={`/groups/${group.id}`} className="flex-none">
                  {group.cover ? (
                    <img
                      src={mediaUrl(group.cover)}
                      alt=""
                      className="h-12 w-12 rounded-xl object-cover"
                    />
                  ) : (
                    <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#79c496] to-[#276b4c] text-white">
                      <UsersRound size={20} />
                    </span>
                  )}
                </Link>
                <div className="min-w-0 flex-1">
                  <Link
                    to={`/groups/${group.id}`}
                    className="flex items-center gap-1 truncate text-[0.86rem] font-bold hover:underline"
                  >
                    {group.name}
                    {group.privacy === 'private' ? <Lock size={11} /> : <Globe2 size={11} className="text-[var(--ink-muted)]" />}
                  </Link>
                  <p className="mt-0.5 line-clamp-2 text-[0.68rem] leading-snug text-[var(--ink-muted)]">
                    {group.description || 'A Sathi community.'}
                  </p>
                  <p className="mt-1 flex items-center gap-2 text-[0.64rem] font-semibold text-[var(--ink-muted)]">
                    <span className="flex items-center gap-0.5">
                      <Users size={11} /> {formatNumber(group.membersCount)} members
                    </span>
                    <span>·</span>
                    <span className="truncate">by {group.owner.name.split(' ')[0]}</span>
                  </p>
                </div>
              </div>
              <div className="mt-2 flex items-center gap-1.5">
                <Button
                  size="sm"
                  variant={group.joined ? 'soft' : 'primary'}
                  className="flex-1 px-2 py-1.5 text-[0.7rem]"
                  loading={join.isPending && join.variables === group.id}
                  onClick={() => join.mutate(group.id)}
                >
                  {group.joined ? <Check size={12} /> : <Plus size={12} />}
                  {group.joined ? 'Joined' : 'Join group'}
                </Button>
                <Link
                  to={`/groups/${group.id}`}
                  className="btn btn-white px-2.5 py-1.5 text-[0.7rem]"
                >
                  View
                </Link>
              </div>
            </div>
          ))}
        </div>

        {!filtered.length && !discover.isLoading && !mine.isLoading && (
          <div className="mt-3">
            <EmptyState
              icon={<UsersRound size={22} />}
              title={query ? 'No groups match your search' : tab === 'mine' ? 'You have not joined any groups' : 'No groups yet'}
              description={
                query
                  ? 'Try a different topic or create the group yourself.'
                  : tab === 'mine'
                    ? 'Discover communities of creators, freelancers and fans across Nepal.'
                    : 'Be the first to create a community on Sathi.'
              }
              action={
                <div className="flex gap-2">
                  {tab === 'mine' && (
                    <Button size="sm" variant="soft" onClick={() => setTab('discover')}>
                      <Search size={13} /> Discover
                    </Button>
                  )}
                  <Button size="sm" onClick={() => setCreateOpen(true)}>
                    <Plus size={13} /> Create group
                  </Button>
                </div>
              }
            />
          </div>
        )}
      </GlassCard>

      <CreateGroupModal open={createOpen} onClose={() => setCreateOpen(false)} />

      <p className="mt-4 flex items-center justify-center gap-1.5 text-[0.64rem] text-white/60">
        <Lock size={11} /> Group admins moderate members and content.
      </p>
    </div>
  );
}

function GroupSkeletons() {
  return (
    <>
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="rounded-2xl border border-white/30 bg-white/20 p-3">
          <div className="flex gap-2.5">
            <div className="skeleton h-12 w-12 rounded-xl" />
            <div className="flex-1 space-y-2">
              <div className="skeleton h-3 w-32" />
              <div className="skeleton h-2 w-full" />
              <div className="skeleton h-2 w-20" />
            </div>
          </div>
        </div>
      ))}
    </>
  );
}

function CreateGroupModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const create = useCreateGroup();
  const upload = useUpload();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [privacy, setPrivacy] = useState<'public' | 'private'>('public');
  const [cover, setCover] = useState('');

  const submit = async () => {
    try {
      await create.mutateAsync({ name, description, privacy, cover: cover || undefined });
      toast.success('Group created. Invite your friends!');
      setName('');
      setDescription('');
      setCover('');
      onClose();
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Create a group"
      description="Bring people together around a topic, place or craft."
      footer={
        <Button full loading={create.isPending} disabled={name.trim().length < 3} onClick={submit}>
          <Plus size={15} /> Create group
        </Button>
      }
    >
      <div className="space-y-3">
        <div>
          <label className="field-label" htmlFor="group-name">Group name</label>
          <input
            id="group-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="field"
            placeholder="Kathmandu Creators"
            maxLength={80}
          />
        </div>
        <div>
          <label className="field-label" htmlFor="group-description">Description</label>
          <textarea
            id="group-description"
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className="field min-h-[90px] resize-none"
            placeholder="What is this group about? Who should join?"
            maxLength={500}
          />
        </div>
        <div>
          <p className="field-label">Cover photo (optional)</p>
          <div className="flex items-center gap-2">
            {cover ? (
              <img src={mediaUrl(cover)} alt="" className="h-12 w-12 rounded-xl object-cover" />
            ) : (
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/40">
                <UsersRound size={18} />
              </span>
            )}
            <label className="btn btn-soft cursor-pointer px-3 py-2 text-[0.72rem]">
              Upload cover
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (event) => {
                  const file = event.target.files?.[0];
                  if (!file) return;
                  try {
                    const result = await upload.mutateAsync(file);
                    setCover(result.url);
                  } catch (error) {
                    toast.error((error as Error).message);
                  }
                }}
              />
            </label>
            {cover && (
              <button onClick={() => setCover('')} className="text-[0.7rem] font-bold text-[#a52c2c]">
                Remove
              </button>
            )}
          </div>
        </div>
        <div>
          <p className="field-label">Privacy</p>
          <div className="grid grid-cols-2 gap-2">
            {[
              { key: 'public' as const, label: 'Public', hint: 'Anyone can join', icon: Globe2 },
              { key: 'private' as const, label: 'Private', hint: 'Members only', icon: Lock },
            ].map((option) => (
              <button
                key={option.key}
                onClick={() => setPrivacy(option.key)}
                className={`rounded-xl border px-3 py-2.5 text-left transition ${
                  privacy === option.key
                    ? 'border-[#2f8b5e]/50 bg-white/60'
                    : 'border-white/40 bg-white/25 hover:bg-white/40'
                }`}
              >
                <p className="flex items-center gap-1 text-[0.78rem] font-bold">
                  <option.icon size={13} /> {option.label}
                </p>
                <p className="text-[0.64rem] text-[var(--ink-muted)]">{option.hint}</p>
              </button>
            ))}
          </div>
        </div>
        <p className="text-[0.68rem] text-[var(--ink-muted)]">
          You become the group owner and can moderate members.
        </p>
      </div>
    </Modal>
  );
}
