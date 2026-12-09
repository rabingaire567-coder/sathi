import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Check, MessageCircle, Search, UserCheck, UserPlus, Users, X } from 'lucide-react';
import {
  Avatar,
  Button,
  EmptyState,
  GlassCard,
  PageHeader,
  SearchInput,
  Tabs,
  VerifiedBadge,
} from '../components/ui';
import {
  useFriendAction,
  useFriendRequests,
  useFriends,
  useSuggestions,
  useUserSearch,
} from '../lib/queries';
import { useDebouncedValue } from '../lib/hooks';
import { formatNumber, timeAgo } from '../lib/utils';
import { useAuthStore } from '../store/auth';
import { toast } from '../store/toast';
import { useStartConversation } from '../lib/queries';

type FriendsTab = 'friends' | 'requests' | 'discover';

export default function Friends() {
  const badges = useAuthStore((state) => state.badges);
  const friends = useFriends();
  const requests = useFriendRequests();
  const suggestions = useSuggestions();
  const action = useFriendAction();
  const startConversation = useStartConversation();
  const navigate = useNavigate();
  const [tab, setTab] = useState<FriendsTab>(badges.friendRequests ? 'requests' : 'friends');
  const [query, setQuery] = useState('');
  const debounced = useDebouncedValue(query, 250);
  const search = useUserSearch(debounced);

  const incoming = requests.data?.incoming || [];
  const outgoing = requests.data?.outgoing || [];
  const friendList = friends.data?.friends || [];
  const suggestionList = suggestions.data?.users || [];

  const people = useMemo(() => {
    if (debounced) return search.data?.users || [];
    return suggestionList;
  }, [debounced, search.data, suggestionList]);

  const openChat = async (userId: string) => {
    try {
      const data = await startConversation.mutateAsync(userId);
      navigate(`/messages/${data.conversationId}`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Friends"
        subtitle="The people you trust, and the ones you are about to meet."
        action={
          <Link to="/explore" className="btn btn-cream px-3 py-2 text-[0.76rem]">
            <UserPlus size={14} /> Find people
          </Link>
        }
      />

      <div className="mb-3 grid grid-cols-3 gap-2">
        <GlassCard className="p-2.5 text-center">
          <p className="font-display text-xl font-extrabold leading-none">{friendList.length}</p>
          <p className="mt-1 text-[0.6rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Friends</p>
        </GlassCard>
        <GlassCard className="p-2.5 text-center">
          <p className="font-display text-xl font-extrabold leading-none text-[#b07b00]">{incoming.length}</p>
          <p className="mt-1 text-[0.6rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Requests</p>
        </GlassCard>
        <GlassCard className="p-2.5 text-center">
          <p className="font-display text-xl font-extrabold leading-none">{outgoing.length}</p>
          <p className="mt-1 text-[0.6rem] font-bold uppercase tracking-wide text-[var(--ink-muted)]">Sent</p>
        </GlassCard>
      </div>

      <Tabs
        value={tab}
        onChange={(value) => setTab(value)}
        items={[
          { key: 'friends', label: 'Friends', badge: friendList.length },
          { key: 'requests', label: 'Requests', badge: incoming.length },
          { key: 'discover', label: 'Discover' },
        ]}
      />

      {tab === 'friends' && (
        <GlassCard className="mt-3 p-2">
          {friends.isLoading && <RowsSkeleton />}
          {!friends.isLoading && !friendList.length && (
            <EmptyState
              icon={<Users size={22} />}
              title="No friends yet"
              description="Add people you know. Friends can message you and see your private posts."
              action={
                <Button size="sm" onClick={() => setTab('discover')}>
                  <UserPlus size={14} /> Find friends
                </Button>
              }
            />
          )}
          {friendList.map((person) => (
            <div key={person.id} className="flex items-center gap-2.5 rounded-2xl px-2 py-2.5 hover:bg-white/25">
              <Link to={`/u/${person.handle}`}>
                <Avatar src={person.avatar} name={person.name} size="md" verified={person.verified} />
              </Link>
              <div className="min-w-0 flex-1">
                <Link to={`/u/${person.handle}`} className="flex items-center gap-1 truncate text-[0.86rem] font-bold hover:underline">
                  {person.name} {person.verified && <VerifiedBadge />}
                </Link>
                <p className="truncate text-[0.68rem] text-[var(--ink-muted)]">
                  @{person.handle} · {formatNumber(person.followersCount || 0)} followers
                </p>
              </div>
              <button
                onClick={() => openChat(person.id)}
                aria-label={`Message ${person.name}`}
                className="icon-btn h-8 w-8 bg-white/40 hover:bg-white/60"
              >
                <MessageCircle size={15} />
              </button>
              <button
                onClick={() => {
                  if (window.confirm(`Remove ${person.name} from your friends?`)) {
                    action.mutate({ action: 'remove', userId: person.id });
                  }
                }}
                aria-label={`Remove ${person.name}`}
                className="icon-btn h-8 w-8 bg-white/40 text-[var(--ink-muted)] hover:bg-[#a52c2c]/10 hover:text-[#a52c2c]"
              >
                <X size={15} />
              </button>
            </div>
          ))}
        </GlassCard>
      )}

      {tab === 'requests' && (
        <div className="mt-3 space-y-3">
          <GlassCard className="p-2">
            <p className="px-2 pb-1 pt-1.5 text-[0.62rem] font-extrabold uppercase tracking-widest text-[var(--ink-muted)]">
              Incoming requests
            </p>
            {requests.isLoading && <RowsSkeleton />}
            {!requests.isLoading && !incoming.length && (
              <p className="px-3 py-5 text-center text-xs text-[var(--ink-muted)]">No pending requests right now.</p>
            )}
            {incoming.map((request) => (
              <div key={request.id} className="flex items-center gap-2.5 rounded-2xl px-2 py-2.5 hover:bg-white/25">
                <Link to={`/u/${request.user.handle}`}>
                  <Avatar src={request.user.avatar} name={request.user.name} size="md" verified={request.user.verified} />
                </Link>
                <div className="min-w-0 flex-1">
                  <Link to={`/u/${request.user.handle}`} className="truncate text-[0.86rem] font-bold hover:underline">
                    {request.user.name}
                  </Link>
                  <p className="text-[0.68rem] text-[var(--ink-muted)]">
                    @{request.user.handle} · {timeAgo(request.createdAt)}
                  </p>
                </div>
                <Button
                  size="sm"
                  className="px-2.5 py-1.5 text-[0.7rem]"
                  loading={action.isPending && action.variables?.requestId === request.id}
                  onClick={() => action.mutate({ action: 'accept', requestId: request.id })}
                >
                  <Check size={13} /> Accept
                </Button>
                <button
                  onClick={() => action.mutate({ action: 'decline', requestId: request.id })}
                  className="icon-btn h-8 w-8 bg-white/40 text-[var(--ink-muted)] hover:bg-[#a52c2c]/10 hover:text-[#a52c2c]"
                  aria-label="Decline request"
                >
                  <X size={15} />
                </button>
              </div>
            ))}
          </GlassCard>

          <GlassCard className="p-2">
            <p className="px-2 pb-1 pt-1.5 text-[0.62rem] font-extrabold uppercase tracking-widest text-[var(--ink-muted)]">
              Sent requests
            </p>
            {!outgoing.length && (
              <p className="px-3 py-5 text-center text-xs text-[var(--ink-muted)]">
                You have no outgoing requests. Add someone from Discover.
              </p>
            )}
            {outgoing.map((request) => (
              <div key={request.id} className="flex items-center gap-2.5 rounded-2xl px-2 py-2.5">
                <Avatar src={request.user.avatar} name={request.user.name} size="sm" verified={request.user.verified} />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[0.82rem] font-semibold">{request.user.name}</p>
                  <p className="text-[0.66rem] text-[var(--ink-muted)]">Waiting for response · {timeAgo(request.createdAt)}</p>
                </div>
                <span className="status-pill status-pending">Pending</span>
              </div>
            ))}
          </GlassCard>
        </div>
      )}

      {tab === 'discover' && (
        <GlassCard className="mt-3 p-3">
          <SearchInput value={query} onChange={setQuery} placeholder="Search by name or @handle" />

          <div className="mt-2 space-y-0.5">
            {!debounced && (
              <p className="px-2 pb-1 pt-2 text-[0.62rem] font-extrabold uppercase tracking-widest text-[var(--ink-muted)]">
                Suggested for you
              </p>
            )}
            {search.isLoading && <RowsSkeleton />}
            {people.map((person) => (
              <div key={person.id} className="flex items-center gap-2.5 rounded-2xl px-2 py-2.5 hover:bg-white/25">
                <Link to={`/u/${person.handle}`}>
                  <Avatar src={person.avatar} name={person.name} size="md" verified={person.verified} />
                </Link>
                <div className="min-w-0 flex-1">
                  <Link to={`/u/${person.handle}`} className="flex items-center gap-1 truncate text-[0.86rem] font-bold hover:underline">
                    {person.name} {person.verified && <VerifiedBadge />}
                  </Link>
                  <p className="truncate text-[0.68rem] text-[var(--ink-muted)]">
                    @{person.handle} · {formatNumber(person.followersCount || 0)} followers
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="soft"
                  className="px-2.5 py-1.5 text-[0.7rem]"
                  onClick={() => action.mutate({ action: 'request', userId: person.id })}
                  loading={action.isPending && action.variables?.userId === person.id}
                >
                  <UserPlus size={13} /> Add
                </Button>
              </div>
            ))}
            {debounced && !search.isLoading && !people.length && (
              <p className="py-6 text-center text-xs text-[var(--ink-muted)]">No people found for “{debounced}”.</p>
            )}
            {!debounced && !suggestions.isLoading && !people.length && (
              <p className="py-6 text-center text-xs text-[var(--ink-muted)]">You have connected with everyone here.</p>
            )}
          </div>
        </GlassCard>
      )}

      <div className="mt-4 flex items-center justify-center gap-2 text-[0.66rem] text-white/65">
        <UserCheck size={13} /> Friendships are mutual. We never send requests automatically.
      </div>
    </div>
  );
}

function RowsSkeleton() {
  return (
    <>
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="flex items-center gap-2.5 px-2 py-3">
          <div className="skeleton h-11 w-11 rounded-full" />
          <div className="flex-1 space-y-2">
            <div className="skeleton h-2.5 w-32" />
            <div className="skeleton h-2 w-24" />
          </div>
        </div>
      ))}
    </>
  );
}
