import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Check,
  CheckCheck,
  Image as ImageIcon,
  MessageCircle,
  Mic,
  Plus,
  Search,
  Send,
  Users,
  UsersRound,
  X,
} from 'lucide-react';
import { Avatar, Button, EmptyState, GlassCard, Modal, PageHeader, Tabs } from '../components/ui';
import { useConversations, useFriends, useStartConversation, useUserSearch } from '../lib/queries';
import { useDebouncedValue } from '../lib/hooks';
import { cn, formatNumber, mediaUrl, timeAgo } from '../lib/utils';
import { useAuthStore } from '../store/auth';
import { toast } from '../store/toast';

type ChatTab = 'chats' | 'groups' | 'community';

export default function Messages() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const conversations = useConversations();
  const [tab, setTab] = useState<ChatTab>('chats');
  const [query, setQuery] = useState('');
  const [composeOpen, setComposeOpen] = useState(false);
  const { mutateAsync: startConversation } = useStartConversation();
  const to = params.get('to');

  useEffect(() => {
    if (!to) return;
    let cancelled = false;
    startConversation(to)
      .then((data) => {
        if (!cancelled) navigate(`/messages/${data.conversationId}`, { replace: true });
      })
      .catch((error: Error) => toast.error(error.message));
    return () => {
      cancelled = true;
    };
  }, [to, navigate, startConversation]);

  const filtered = useMemo(() => {
    const list = conversations.data?.conversations || [];
    return list.filter((conversation) => {
      if (tab === 'groups' && conversation.type !== 'group') return false;
      if (tab === 'community' && conversation.type !== 'community') return false;
      if (tab === 'chats' && conversation.type === 'community') return false;
      if (query.trim()) {
        const q = query.toLowerCase();
        return (
          conversation.title.toLowerCase().includes(q) ||
          conversation.lastMessage.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [conversations.data, tab, query]);

  const unreadTotal = conversations.data?.conversations.reduce((sum, item) => sum + item.unread, 0) || 0;

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Messages"
        subtitle={unreadTotal ? `${unreadTotal} unread message${unreadTotal === 1 ? '' : 's'}` : 'Your conversations in one place.'}
        action={
          <Button size="sm" variant="cream" onClick={() => setComposeOpen(true)}>
            <Plus size={14} /> New
          </Button>
        }
      />

      <GlassCard strong className="p-3">
        <div className="relative">
          <Search size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search messages"
            className="field pl-10!"
          />
          {query && (
            <button
              onClick={() => setQuery('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--ink-muted)] hover:bg-black/5"
              aria-label="Clear search"
            >
              <X size={14} />
            </button>
          )}
        </div>

        <Tabs
          className="mt-3"
          value={tab}
          onChange={(value) => setTab(value)}
          items={[
            { key: 'chats', label: 'Chats' },
            { key: 'groups', label: 'Groups' },
            { key: 'community', label: 'Community' },
          ]}
        />

        <div className="mt-2 divide-y divide-[#0b2318]/8">
          {conversations.isLoading &&
            Array.from({ length: 5 }).map((_, index) => (
              <div key={index} className="flex items-center gap-3 py-3">
                <div className="skeleton h-11 w-11 rounded-full" />
                <div className="flex-1 space-y-2">
                  <div className="skeleton h-2.5 w-32" />
                  <div className="skeleton h-2 w-48" />
                </div>
              </div>
            ))}

          {!conversations.isLoading && filtered.length === 0 && (
            <div className="py-6">
              <EmptyState
                icon={tab === 'community' ? <UsersRound size={22} /> : <MessageCircle size={22} />}
                title={tab === 'community' ? 'Community chat' : tab === 'groups' ? 'No group chats yet' : 'No conversations yet'}
                description={
                  tab === 'community'
                    ? 'The Sathi Community is where creators meet, share wins and ask questions.'
                    : 'Start a conversation with a friend or creator you follow.'
                }
                action={
                  tab === 'community' ? (
                    <Link to="/explore" className="btn btn-soft">
                      Explore creators
                    </Link>
                  ) : (
                    <Button size="sm" onClick={() => setComposeOpen(true)}>
                      <Plus size={14} /> New message
                    </Button>
                  )
                }
              />
            </div>
          )}

          {filtered.map((conversation) => {
            const mine =
              conversation.lastMessageMine !== undefined
                ? conversation.lastMessageMine
                : conversation.lastSenderId === user?.id;
            const read = Boolean(conversation.lastMessageRead);
            const kind = conversation.lastMessageKind || 'text';
            const preview =
              kind === 'image'
                ? 'Photo'
                : kind === 'voice'
                  ? 'Voice message'
                  : conversation.lastMessage || 'No messages yet';
            return (
            <Link
              key={conversation.id}
              to={`/messages/${conversation.id}`}
              className="flex items-center gap-3 py-2.5 transition hover:bg-white/20"
            >
              <div className="relative flex-none">
                {conversation.type === 'community' ? (
                  <span className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full bg-gradient-to-br from-[#f6d98f] to-[#e0a51c]">
                    {conversation.avatar ? (
                      <img src={mediaUrl(conversation.avatar)} alt="" className="h-full w-full object-cover" />
                    ) : (
                      <UsersRound size={19} className="text-[#5c4110]" />
                    )}
                  </span>
                ) : (
                  <Avatar src={conversation.avatar} name={conversation.title} size="md" verified={conversation.verified} />
                )}
                {conversation.online && conversation.type === 'direct' && (
                  <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-[#e7f7ec] bg-[#2fbb70]" />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1">
                  <p className="truncate text-[0.86rem] font-bold">{conversation.title}</p>
                  {conversation.type === 'community' && (
                    <span className="rounded bg-[#0b2318]/8 px-1 py-0.5 text-[0.55rem] font-extrabold uppercase tracking-wide text-[var(--ink-muted)]">
                      Community
                    </span>
                  )}
                  {conversation.type === 'group' && (
                    <span className="rounded bg-[#0b2318]/8 px-1 py-0.5 text-[0.55rem] font-extrabold uppercase tracking-wide text-[var(--ink-muted)]">
                      {formatNumber(conversation.membersCount || 0)}
                    </span>
                  )}
                  <span className="ml-auto flex-none text-[0.62rem] text-[var(--ink-muted)]">
                    {timeAgo(conversation.lastMessageAt)}
                  </span>
                </div>
                <div className="mt-0.5 flex items-center gap-1">
                  {mine &&
                    (read ? (
                      <CheckCheck size={13} className="flex-none text-[#2f8b5e]" aria-label="Seen" />
                    ) : (
                      <Check size={13} className="flex-none text-[var(--ink-muted)]" aria-label="Sent" />
                    ))}
                  {kind === 'image' && (
                    <ImageIcon size={12} className="flex-none text-[var(--ink-muted)]" />
                  )}
                  {kind === 'voice' && <Mic size={12} className="flex-none text-[var(--ink-muted)]" />}
                  <p
                    className={cn(
                      'truncate text-[0.72rem]',
                      conversation.unread ? 'font-semibold text-[var(--ink)]' : 'text-[var(--ink-muted)]',
                      kind !== 'text' && 'italic',
                    )}
                  >
                    {mine ? 'You: ' : ''}
                    {preview}
                  </p>
                  {conversation.unread > 0 && (
                    <span className="ml-auto flex h-5 min-w-5 flex-none items-center justify-center rounded-full bg-[var(--coral)] px-1.5 text-[0.58rem] font-extrabold text-white">
                      {conversation.unread > 9 ? '9+' : conversation.unread}
                    </span>
                  )}
                </div>
              </div>
            </Link>
            );
          })}
        </div>
      </GlassCard>

      <ComposeModal open={composeOpen} onClose={() => setComposeOpen(false)} />
    </div>
  );
}

function ComposeModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const navigate = useNavigate();
  const friends = useFriends();
  const [query, setQuery] = useState('');
  const debounced = useDebouncedValue(query, 250);
  const search = useUserSearch(debounced);
  const start = useStartConversation();

  useEffect(() => {
    if (!open) setQuery('');
  }, [open]);

  const people = query.trim() ? search.data?.users || [] : friends.data?.friends || [];

  const startWith = async (userId: string) => {
    try {
      const data = await start.mutateAsync(userId);
      onClose();
      navigate(`/messages/${data.conversationId}`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="New message" description="Choose a friend or search for someone on Sathi.">
      <div className="relative mb-3">
        <Search size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
        <input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by name or @handle"
          className="field pl-10!"
          autoFocus
        />
      </div>
      <div className="space-y-1">
        {people.map((person) => (
          <button
            key={person.id}
            onClick={() => startWith(person.id)}
            disabled={start.isPending}
            className="flex w-full items-center gap-2.5 rounded-xl px-2 py-2 text-left transition hover:bg-white/35"
          >
            <Avatar src={person.avatar} name={person.name} size="sm" verified={person.verified} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.82rem] font-semibold">{person.name}</span>
              <span className="block truncate text-[0.66rem] text-[var(--ink-muted)]">@{person.handle}</span>
            </span>
            <Send size={15} className="text-[var(--ink-muted)]" />
          </button>
        ))}
        {!people.length && (
          <p className="py-6 text-center text-xs text-[var(--ink-muted)]">
            {query ? 'No one found. Try another name.' : 'Add friends to start chatting.'}
          </p>
        )}
      </div>
      {!query && (
        <Link to="/friends" onClick={onClose} className="mt-3 flex items-center justify-center gap-1 text-[0.72rem] font-bold text-[#0f6b46]">
          <Users size={13} /> Find more people
        </Link>
      )}
    </Modal>
  );
}
