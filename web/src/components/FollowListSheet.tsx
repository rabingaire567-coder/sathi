import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Check, UserPlus, Users } from 'lucide-react';
import { Avatar, EmptyState, Modal, Tabs, VerifiedBadge } from './ui';
import { api } from '../lib/api';
import { useFollow } from '../lib/queries';
import { formatNumber } from '../lib/utils';
import { toast } from '../store/toast';
import type { UserSummary } from '../lib/types';

type FollowKind = 'followers' | 'following';

type FollowUser = UserSummary & {
  bio?: string;
  isFollowing?: boolean;
  isSelf?: boolean;
  followersCount?: number;
};

export function FollowListSheet({
  open,
  onClose,
  userId,
  handle,
  initial = 'followers',
}: {
  open: boolean;
  onClose: () => void;
  userId?: string;
  handle?: string;
  initial?: FollowKind;
}) {
  const [kind, setKind] = useState<FollowKind>(initial);
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const follow = useFollow();

  useEffect(() => {
    if (open) {
      setKind(initial);
      setOverrides({});
    }
  }, [open, initial]);

  const list = useQuery({
    queryKey: ['follow-list', userId, kind],
    queryFn: () =>
      api.get<{ users: FollowUser[]; total: number }>(`/users/${userId}/${kind}`),
    enabled: open && Boolean(userId),
  });

  const toggle = async (person: FollowUser) => {
    try {
      const result = await follow.mutateAsync(person.id);
      setOverrides((prev) => ({ ...prev, [person.id]: result.following }));
      toast.success(
        result.following ? `Following @${person.handle}.` : `Unfollowed @${person.handle}.`,
      );
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={`@${handle || 'profile'}`}
      description="People connected to this profile. Tap a name to open it."
      size="md"
      sheet
    >
      <Tabs
        value={kind}
        onChange={(value) => setKind(value as FollowKind)}
        items={[
          { key: 'followers', label: 'Followers', badge: kind === 'followers' ? list.data?.total : undefined },
          { key: 'following', label: 'Following', badge: kind === 'following' ? list.data?.total : undefined },
        ]}
      />

      <div className="mt-2">
        {list.isLoading && <p className="py-6 text-center text-xs text-[var(--ink-muted)]">Loading…</p>}

        {!list.isLoading && !list.data?.users.length && (
          <EmptyState
            icon={<Users size={22} />}
            title={kind === 'followers' ? 'No followers yet' : 'Not following anyone yet'}
            description={
              kind === 'followers'
                ? 'When people follow this profile, they will appear here.'
                : 'Profiles this account follows will appear here.'
            }
            className="py-4"
          />
        )}

        <div className="space-y-1">
          {list.data?.users.map((person) => {
            const isFollowing = overrides[person.id] ?? Boolean(person.isFollowing);
            return (
              <div
                key={person.id}
                className="flex items-center gap-2.5 rounded-xl px-1.5 py-1.5 transition hover:bg-white/35"
              >
                <Link
                  to={`/u/${person.handle}`}
                  onClick={onClose}
                  className="flex min-w-0 flex-1 items-center gap-2.5"
                >
                  <Avatar src={person.avatar} name={person.name} size="sm" verified={person.verified} />
                  <span className="min-w-0">
                    <span className="flex items-center gap-1 truncate text-[0.8rem] font-bold">
                      {person.name}
                      {person.verified && <VerifiedBadge />}
                    </span>
                    <span className="block truncate text-[0.66rem] text-[var(--ink-muted)]">
                      @{person.handle}
                      {person.followersCount ? ` · ${formatNumber(person.followersCount)} followers` : ''}
                    </span>
                  </span>
                </Link>

                {person.isSelf ? (
                  <span className="flex-none rounded-full bg-[#0b2318]/8 px-2 py-1 text-[0.6rem] font-extrabold uppercase tracking-wide text-[var(--ink-muted)]">
                    You
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => toggle(person)}
                    disabled={follow.isPending && follow.variables === person.id}
                    className={
                      isFollowing
                        ? 'flex flex-none items-center gap-1 rounded-full bg-[#0b2318]/8 px-2.5 py-1 text-[0.66rem] font-bold text-[var(--ink-soft)]'
                        : 'flex flex-none items-center gap-1 rounded-full bg-[#1f6b4a] px-2.5 py-1 text-[0.66rem] font-bold text-white'
                    }
                  >
                    {isFollowing ? <Check size={12} /> : <UserPlus size={12} />}
                    {isFollowing ? 'Following' : 'Follow'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
