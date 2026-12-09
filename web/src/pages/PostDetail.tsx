import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, MessageCircle, Send, Sparkles } from 'lucide-react';
import { Avatar, Button, EmptyState, GlassCard, PageHeader, PageLoader, PostSkeleton, VerifiedBadge } from '../components/ui';
import { PostCard } from '../components/PostCard';
import { api } from '../lib/api';
import { useComments, usePost } from '../lib/queries';
import { timeAgo } from '../lib/utils';
import { useAuthStore } from '../store/auth';
import { toast } from '../store/toast';

export default function PostDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const post = usePost(id);
  const comments = useComments(id);
  const queryClient = useQueryClient();
  const [value, setValue] = useState('');

  useEffect(() => {
    if (!id) return;
    api.post(`/posts/${id}/view`).catch(() => undefined);
  }, [id]);

  const addComment = useMutation({
    mutationFn: (content: string) => api.post<{ comment: unknown }>(`/posts/${id}/comments`, { content }),
    onSuccess: () => {
      setValue('');
      queryClient.invalidateQueries({ queryKey: ['comments', id] });
      queryClient.invalidateQueries({ queryKey: ['post', id] });
      queryClient.invalidateQueries({ queryKey: ['feed'] });
    },
    onError: (error: Error) => toast.error(error.message),
  });

  const submit = () => {
    const content = value.trim();
    if (!content) return;
    addComment.mutate(content);
  };

  if (post.isLoading) return <PageLoader label="Loading post" />;

  if (post.isError || !post.data) {
    return (
      <div className="animate-fade-up">
        <PageHeader title="Post" back onBack={() => navigate(-1)} />
        <EmptyState
          icon={<Sparkles size={24} />}
          title="Post unavailable"
          description="This post may have been removed or is only visible to friends."
          action={
            <Link to="/" className="btn btn-primary">
              Back to feed
            </Link>
          }
        />
      </div>
    );
  }

  const data = post.data.post;

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Post"
        subtitle={`@${data.author.handle} · ${timeAgo(data.createdAt)}`}
        back
        onBack={() => navigate(-1)}
        action={
          <Link to={`/u/${data.author.handle}`} className="hidden items-center gap-2 rounded-full bg-white/25 px-3 py-1.5 text-[0.72rem] font-bold sm:flex">
            <Avatar src={data.author.avatar} name={data.author.name} size="xs" verified={data.author.verified} />
            View profile
          </Link>
        }
      />

      <PostCard post={data} />

      <GlassCard strong className="mt-4 p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="section-title text-[1.05rem]">
            Comments <span className="text-[var(--ink-muted)]">({data.commentsCount})</span>
          </h2>
          <span className="flex items-center gap-1 text-[0.66rem] font-semibold text-[var(--ink-muted)]">
            <MessageCircle size={12} /> Be kind
          </span>
        </div>

        <div className="flex items-center gap-2">
          <Avatar src={user?.avatar} name={user?.name} size="sm" />
          <input
            value={value}
            onChange={(event) => setValue(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && !event.shiftKey) {
                event.preventDefault();
                submit();
              }
            }}
            placeholder="Add a thoughtful comment…"
            className="field flex-1"
            maxLength={800}
          />
          <Button
            className="h-10 w-10 flex-none !p-0"
            loading={addComment.isPending}
            disabled={!value.trim()}
            onClick={submit}
            aria-label="Send comment"
          >
            <Send size={16} />
          </Button>
        </div>

        <div className="mt-4 space-y-3">
          {comments.isLoading && <PostSkeleton />}
          {!comments.isLoading && !comments.data?.comments.length && (
            <p className="py-6 text-center text-sm text-[var(--ink-muted)]">
              No comments yet. Start the conversation.
            </p>
          )}
          {comments.data?.comments.map((comment) => (
            <div key={comment.id} className="flex items-start gap-2.5">
              <Link to={`/u/${comment.user.handle}`} className="flex-none">
                <Avatar src={comment.user.avatar} name={comment.user.name} size="sm" />
              </Link>
              <div className="min-w-0 flex-1 rounded-2xl bg-white/35 px-3 py-2">
                <div className="flex items-center gap-1">
                  <Link to={`/u/${comment.user.handle}`} className="text-[0.8rem] font-bold hover:underline">
                    {comment.user.name}
                  </Link>
                  {comment.user.verified && <VerifiedBadge />}
                  <span className="ml-auto text-[0.62rem] text-[var(--ink-muted)]">
                    {timeAgo(comment.createdAt)}
                  </span>
                </div>
                <p className="mt-0.5 whitespace-pre-wrap text-[0.84rem] leading-snug">{comment.content}</p>
              </div>
            </div>
          ))}
        </div>
      </GlassCard>

      <button
        onClick={() => navigate(-1)}
        className="mx-auto mt-4 flex items-center gap-1 text-[0.72rem] font-bold text-white/75 hover:text-white"
      >
        <ArrowLeft size={13} /> Back
      </button>
    </div>
  );
}
