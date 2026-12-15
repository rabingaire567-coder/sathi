import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  Clapperboard,
  Eye,
  FileText,
  ImagePlus,
  Lock,
  Radio,
  Save,
  ShieldAlert,
  Sparkles,
  Trash2,
  UploadCloud,
  Users,
  Video,
  X,
} from 'lucide-react';
import { Avatar, Button, Field, GlassCard, InfoBanner, PageHeader, Toggle } from '../components/ui';
import { getUploadConfig } from '../lib/api';
import { compressVideoFile } from '../lib/media';
import { useCreatePost, useCreateStory, useLiveEligibility, useStartLive, useUploadWithProgress } from '../lib/queries';
import { useAuthStore } from '../store/auth';
import { toast } from '../store/toast';
import { cn, formatBytes, formatDuration, getVideoDuration, isVideoUrl, mediaUrl } from '../lib/utils';

type CreateType = 'post' | 'reel' | 'video' | 'story' | 'live';

const typeMeta: Record<CreateType, { label: string; icon: typeof FileText; hint: string }> = {
  post: { label: 'Post', icon: FileText, hint: 'Share a photo, video, thought or update.' },
  reel: { label: 'Reel', icon: Clapperboard, hint: 'Short vertical video up to 1 minute.' },
  video: { label: 'Video', icon: Video, hint: 'Long-form video up to 10 minutes.' },
  story: { label: 'Story', icon: Sparkles, hint: 'A photo or video that disappears in 24 hours.' },
  live: { label: 'Live', icon: Radio, hint: 'Go live with your community.' },
};

interface Draft {
  id: string;
  type: CreateType;
  content: string;
  image?: string;
  savedAt: string;
}

export default function Create() {
  const [params, setParams] = useSearchParams();
  const type = (params.get('type') || 'post') as CreateType;
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const upload = useUploadWithProgress();
  const createPost = useCreatePost();
  const createStory = useCreateStory();
  const fileRef = useRef<HTMLInputElement>(null);
  const [content, setContent] = useState('');
  const [media, setMedia] = useState<string>('');
  const [mediaKind, setMediaKind] = useState<'image' | 'video' | ''>('');
  const [uploadPercent, setUploadPercent] = useState<number | null>(null);
  const [compressPercent, setCompressPercent] = useState<number | null>(null);
  const [visibility, setVisibility] = useState<'public' | 'private'>('public');
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [busy, setBusy] = useState(false);

  const storageKey = `sathi-drafts-${user?.id || 'guest'}`;

  useEffect(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      setDrafts(raw ? JSON.parse(raw) : []);
    } catch {
      setDrafts([]);
    }
  }, [storageKey]);

  useEffect(() => {
    setContent('');
    setMedia('');
    setMediaKind('');
    setVisibility('public');
  }, [type]);

  const persistDrafts = (next: Draft[]) => {
    setDrafts(next);
    localStorage.setItem(storageKey, JSON.stringify(next));
  };

  const handleFile = async (file?: File | null) => {
    if (!file) return;

    const isVideo =
      file.type.startsWith('video/') || /\.(mp4|webm|mov|m4v)$/i.test(file.name);

    let config: Awaited<ReturnType<typeof getUploadConfig>> | null = null;
    try {
      config = await getUploadConfig();
    } catch {
      // Older server: keep working, the upload request will report the cap.
    }

    const maxBytes = config?.maxUploadBytes ?? 512 * 1024 * 1024;
    if (file.size > maxBytes) {
      toast.error(`File is too large. Maximum size is ${formatBytes(maxBytes)}.`);
      return;
    }

    let uploadFile = file;

    if (isVideo) {
      const maxSeconds =
        type === 'reel'
          ? (config?.reelMaxSeconds ?? 60)
          : type === 'story'
            ? (config?.storyMaxSeconds ?? 60)
            : (config?.videoMaxSeconds ?? 600);
      try {
        const duration = await getVideoDuration(file);
        if (duration > maxSeconds + 0.5) {
          toast.error(
            type === 'video' || type === 'post'
              ? `Videos can be up to ${Math.round(maxSeconds / 60)} minutes. This one is ${formatDuration(duration)}.`
              : `${type === 'reel' ? 'Reels' : 'Story videos'} can be up to ${formatDuration(maxSeconds)}. This one is ${formatDuration(duration)}.`,
          );
          return;
        }
      } catch (error) {
        toast.error((error as Error).message);
        return;
      }

      // Compress locally before uploading: smaller files, faster uploads for
      // viewers on mobile data. Falls back to the original automatically.
      const vertical = type === 'reel' || type === 'story';
      setCompressPercent(0);
      try {
        const result = await compressVideoFile(file, {
          maxWidth: vertical ? 720 : 1280,
          maxHeight: vertical ? 1280 : 720,
          videoBitsPerSecond: vertical ? 1_500_000 : 1_800_000,
          onProgress: (percent) => setCompressPercent(percent),
        });
        if (result.compressed) {
          uploadFile = result.file;
          toast.success(
            `Video compressed from ${formatBytes(result.bytesBefore)} to ${formatBytes(result.bytesAfter)}.`,
          );
        }
      } catch {
        // Keep the original file if compression is not supported here.
      } finally {
        setCompressPercent(null);
      }
    }

    setUploadPercent(0);
    try {
      const result = await upload.mutateAsync({ file: uploadFile, onProgress: setUploadPercent });
      setMedia(result.url);
      setMediaKind(result.kind === 'video' ? 'video' : 'image');
      toast.success('Media uploaded.');
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setUploadPercent(null);
    }
  };

  const saveDraft = () => {
    if (!content.trim() && !media) {
      toast.error('Write something before saving a draft.');
      return;
    }
    const draft: Draft = {
      id: `draft-${Date.now()}`,
      type,
      content,
      image: media,
      savedAt: new Date().toISOString(),
    };
    persistDrafts([draft, ...drafts].slice(0, 12));
    toast.success('Saved to drafts.');
  };

  const publish = async () => {
    if (type === 'live') return;
    if (type === 'story') {
      if (!content.trim() && !media) {
        toast.error('Add a photo, video, or some text to your story.');
        return;
      }
      setBusy(true);
      try {
        await createStory.mutateAsync({
          text: content.trim() || undefined,
          ...(media
            ? mediaKind === 'video'
              ? { video: media }
              : { image: media }
            : {}),
        });
        toast.success('Story published. It will be live for 24 hours.');
        navigate('/');
      } catch (error) {
        toast.error((error as Error).message);
      } finally {
        setBusy(false);
      }
      return;
    }
    if (!content.trim() && !media) {
      toast.error('Write something or add media to publish.');
      return;
    }
    setBusy(true);
    try {
      const data = await createPost.mutateAsync({
        type,
        content: content.trim(),
        image: media || undefined,
        visibility,
      });
      toast.success(type === 'post' ? 'Post published.' : `${typeMeta[type].label} published.`);
      navigate(`/post/${data.post.id}`);
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const meta = typeMeta[type] || typeMeta.post;
  const TypeIcon = meta.icon;

  return (
    <div className="animate-fade-up">
      <PageHeader
        title={`Create ${meta.label.toLowerCase()}`}
        subtitle={meta.hint}
        back
        onBack={() => navigate(-1)}
      />

      <div className="mb-3 flex gap-1.5 overflow-x-auto no-scrollbar">
        {(Object.keys(typeMeta) as CreateType[]).map((key) => {
          const item = typeMeta[key];
          return (
            <button
              key={key}
              onClick={() => setParams({ type: key })}
              className={cn('chip', type === key && 'chip-active')}
            >
              <item.icon size={13} /> {item.label}
            </button>
          );
        })}
      </div>

      {type === 'live' ? (
        <LiveStudio />
      ) : (
        <GlassCard strong className="p-3.5 sm:p-4">
          <div className="flex items-center gap-2.5">
            <Avatar src={user?.avatar} name={user?.name} size="md" ring />
            <div>
              <p className="text-[0.86rem] font-bold">{user?.name}</p>
              <p className="flex items-center gap-1 text-[0.68rem] text-[var(--ink-muted)]">
                <TypeIcon size={12} /> Publishing a {meta.label.toLowerCase()}
              </p>
            </div>
            <span className="ml-auto rounded-full bg-[#0b2318]/7 px-2 py-1 text-[0.6rem] font-extrabold uppercase tracking-wide text-[var(--ink-muted)]">
              {type === 'story' ? '24h' : visibility}
            </span>
          </div>

          <textarea
            value={content}
            onChange={(event) => setContent(event.target.value.slice(0, type === 'story' ? 200 : 3000))}
            placeholder={
              type === 'story'
                ? 'Add a caption for your story…'
                : type === 'reel'
                  ? 'Describe your reel and add #hashtags…'
                  : type === 'video'
                    ? 'What is your video about?'
                    : 'What are you doing?'
            }
            rows={type === 'story' ? 3 : 6}
            className="field mt-3 min-h-[96px] resize-none border-transparent bg-white/45 text-[0.92rem] leading-relaxed focus:bg-white/65"
          />

          <div className="mt-2 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <button
                onClick={() => fileRef.current?.click()}
                className="flex items-center gap-1.5 rounded-full bg-[#0b2318]/7 px-3 py-1.5 text-[0.7rem] font-bold text-[var(--ink-soft)] transition hover:bg-[#0b2318]/12"
              >
                <ImagePlus size={14} /> Photo / video
              </button>
              <button
                onClick={() => fileRef.current?.click()}
                className="hidden items-center gap-1.5 rounded-full bg-[#0b2318]/7 px-3 py-1.5 text-[0.7rem] font-bold text-[var(--ink-soft)] transition hover:bg-[#0b2318]/12 sm:flex"
              >
                <UploadCloud size={14} /> Upload
              </button>
            </div>
            <span className="text-[0.62rem] font-semibold text-[var(--ink-muted)]">
              {content.length}/{type === 'story' ? 200 : 3000}
            </span>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/*,video/mp4,video/webm,video/quicktime"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = '';
              handleFile(file);
            }}
          />

          {compressPercent !== null && (
            <div className="mt-3 rounded-2xl border border-white/40 bg-white/30 px-3 py-3 text-[0.76rem] font-semibold text-[var(--ink-soft)]">
              <div className="flex items-center gap-2">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#2f8b5e] border-t-transparent" />
                Compressing video on your device… {compressPercent}%
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#0b2318]/10">
                <div
                  className="h-full rounded-full bg-[#2f8b5e] transition-[width]"
                  style={{ width: `${compressPercent}%` }}
                />
              </div>
              <p className="mt-1.5 text-[0.64rem] font-medium text-[var(--ink-muted)]">
                This uploads a smaller file so it loads faster for everyone. Keep this screen open until it
                finishes.
              </p>
            </div>
          )}

          {upload.isPending && (
            <div className="mt-3 rounded-2xl border border-white/40 bg-white/30 px-3 py-3 text-[0.76rem] font-semibold text-[var(--ink-soft)]">
              <div className="flex items-center gap-2">
                <span className="h-4 w-4 animate-spin rounded-full border-2 border-[#2f8b5e] border-t-transparent" />
                Uploading your media… {uploadPercent ?? 0}%
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#0b2318]/10">
                <div
                  className="h-full rounded-full bg-[#2f8b5e] transition-[width]"
                  style={{ width: `${uploadPercent ?? 0}%` }}
                />
              </div>
              {(uploadPercent ?? 0) > 0 && (
                <p className="mt-1.5 text-[0.64rem] font-medium text-[var(--ink-muted)]">
                  Large videos upload in 4 MB pieces, so a dropped connection only retries one piece.
                </p>
              )}
            </div>
          )}

          {media && (
            <div className="relative mt-3 overflow-hidden rounded-2xl border border-white/40 bg-[#0b2318]">
              {mediaKind === 'video' ? (
                <div>
                  <video
                    src={mediaUrl(media)}
                    controls
                    playsInline
                    preload="metadata"
                    className="max-h-[340px] w-full bg-black object-contain"
                  />
                  <span className="absolute left-2 top-2 rounded-full bg-black/55 px-2 py-1 text-[0.6rem] font-extrabold uppercase tracking-wide text-white backdrop-blur">
                    Video ready
                  </span>
                </div>
              ) : (
                <img src={mediaUrl(media)} alt="Selected media" className="max-h-[340px] w-full object-cover" />
              )}
              <button
                onClick={() => {
                  setMedia('');
                  setMediaKind('');
                }}
                className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur"
                aria-label="Remove media"
              >
                <X size={15} />
              </button>
            </div>
          )}

          <div className="mt-3 space-y-2">
            <div className="flex items-center justify-between rounded-2xl bg-white/30 px-3 py-2.5">
              <div className="flex items-center gap-2">
                {visibility === 'public' ? <Eye size={16} /> : <Lock size={16} />}
                <div>
                  <p className="text-[0.78rem] font-bold">Visibility</p>
                  <p className="text-[0.64rem] text-[var(--ink-muted)]">
                    {visibility === 'public' ? 'Anyone on Sathi can see this' : 'Only your friends can see this'}
                  </p>
                </div>
              </div>
              <Toggle
                checked={visibility === 'public'}
                onChange={(value) => setVisibility(value ? 'public' : 'private')}
                label="Public visibility"
              />
            </div>
          </div>

          <div className="mt-3 flex items-center gap-2">
            {type !== 'story' && (
              <Button variant="soft" onClick={saveDraft} disabled={busy}>
                <Save size={15} /> Save draft
              </Button>
            )}
            <Button full variant="primary" loading={busy || createPost.isPending || createStory.isPending} onClick={publish}>
              <TypeIcon size={16} />
              {type === 'story' ? 'Share story' : `Publish ${meta.label.toLowerCase()}`}
            </Button>
          </div>
        </GlassCard>
      )}

      {type === 'post' && (
        <InfoBanner className="mt-3" tone="info">
          <span className="flex items-center gap-1.5 font-semibold">
            <Users size={14} /> Your post is shared with your followers and the Explore feed.
          </span>
        </InfoBanner>
      )}

      {type === 'reel' && (
        <InfoBanner className="mt-3" tone="info">
          <span className="flex items-center gap-1.5 font-semibold">
            <Clapperboard size={14} /> Reels can be up to 1 minute. Large files upload in pieces, so you
            are not limited to a small MB size.
          </span>
        </InfoBanner>
      )}

      {type === 'video' && (
        <InfoBanner className="mt-3" tone="info">
          <span className="flex items-center gap-1.5 font-semibold">
            <Video size={14} /> Videos can be up to 10 minutes. Uploads resume piece by piece if your
            connection drops.
          </span>
        </InfoBanner>
      )}

      {type === 'story' && (
        <InfoBanner className="mt-3" tone="info">
          <span className="flex items-center gap-1.5 font-semibold">
            <Sparkles size={14} /> Stories can be a photo or a video up to 1 minute and disappear after 24
            hours.
          </span>
        </InfoBanner>
      )}

      {type !== 'live' && drafts.length > 0 && (
        <div className="mt-5">
          <div className="mb-2 flex items-center justify-between">
            <h2 className="section-title text-[1rem] text-white">Draft posts</h2>
            <button
              onClick={() => persistDrafts([])}
              className="text-[0.68rem] font-bold text-white/70 hover:text-white"
            >
              Clear all
            </button>
          </div>
          <div className="space-y-2">
            {drafts.map((draft) => (
              <GlassCard key={draft.id} className="flex items-center gap-3 p-3">
                {draft.image ? (
                  isVideoUrl(draft.image) ? (
                    <video
                      src={mediaUrl(draft.image)}
                      muted
                      playsInline
                      preload="metadata"
                      className="h-12 w-12 flex-none rounded-xl object-cover"
                    />
                  ) : (
                    <img
                      src={mediaUrl(draft.image)}
                      alt=""
                      className="h-12 w-12 flex-none rounded-xl object-cover"
                    />
                  )
                ) : (
                  <span className="flex h-12 w-12 flex-none items-center justify-center rounded-xl bg-[#0b2318]/8">
                    <FileText size={18} />
                  </span>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[0.8rem] font-semibold">{draft.content || 'Media draft'}</p>
                  <p className="text-[0.64rem] text-[var(--ink-muted)]">
                    {typeMeta[draft.type]?.label || 'Post'} · saved {new Date(draft.savedAt).toLocaleDateString()}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="soft"
                  onClick={() => {
                    setParams({ type: draft.type });
                    setContent(draft.content);
                    setMedia(draft.image || '');
                    setMediaKind(draft.image ? (draft.image.match(/\.(mp4|webm|mov)/i) ? 'video' : 'image') : '');
                    persistDrafts(drafts.filter((item) => item.id !== draft.id));
                    toast.success('Draft loaded.');
                  }}
                >
                  Open
                </Button>
                <button
                  onClick={() => persistDrafts(drafts.filter((item) => item.id !== draft.id))}
                  className="rounded-full p-1.5 text-[var(--ink-muted)] hover:bg-[#a52c2c]/10 hover:text-[#a52c2c]"
                  aria-label="Delete draft"
                >
                  <Trash2 size={15} />
                </button>
              </GlassCard>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function LiveStudio() {
  const navigate = useNavigate();
  const user = useAuthStore((state) => state.user);
  const startLive = useStartLive();
  const eligibility = useLiveEligibility();
  const [title, setTitle] = useState(`${user?.name?.split(' ')[0] || 'My'} live`);

  const info = eligibility.data;
  const allowed = Boolean(info?.allowed);
  const blocked = Boolean(info && !info.allowed);
  const ready = Boolean(info?.livekitConfigured);

  const goLive = async () => {
    if (!allowed) {
      toast.error(info?.reason || 'Live is available for Rising Creator members.');
      return;
    }
    const trimmed = title.trim();
    if (trimmed.length < 3) {
      toast.error('Give your live a short title first.');
      return;
    }
    try {
      const result = await startLive.mutateAsync(trimmed);
      navigate(`/live/${result.room.id}`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  return (
    <div className="space-y-3">
      <GlassCard strong className="overflow-hidden">
        <div className="relative flex h-44 items-center justify-center bg-gradient-to-br from-[#3e916a] via-[#1f6b4a] to-[#0b2318] sm:h-52">
          <div className="absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_25%_20%,#ffd27d_0,transparent_35%),radial-gradient(circle_at_75%_70%,#ff6b6b_0,transparent_30%)]" />
          <div className="relative text-center">
            <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full border border-white/30 bg-white/15 text-white backdrop-blur">
              <Radio size={28} />
            </span>
            <p className="mt-3 font-display text-xl font-extrabold text-white">Sathi Live Studio</p>
            <p className="mt-1 text-[0.74rem] text-white/75">
              Broadcast from your camera and chat with everyone watching.
            </p>
          </div>
          <span className="absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-black/35 px-2 py-1 text-[0.58rem] font-extrabold uppercase tracking-widest text-white backdrop-blur">
            <span className={cn('h-1.5 w-1.5 rounded-full', allowed ? 'live-dot' : 'bg-white/50')} />
            {eligibility.isLoading ? 'Checking' : allowed ? 'Ready' : 'Rising Creator'}
          </span>
        </div>
        <div className="p-4">
          {blocked ? (
            <div className="rounded-2xl border border-[#e0a51c]/35 bg-[#f0c14b]/14 p-3.5">
              <div className="flex items-start gap-2.5">
                <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-[#e0a51c]/20 text-[#8a5a00]">
                  <ShieldAlert size={17} />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[0.84rem] font-bold">Live is for Rising Creator members</p>
                  <p className="mt-0.5 text-[0.72rem] leading-snug text-[var(--ink-muted)]">
                    {info?.reason ||
                      'Apply for creator monetization, or ask Sathi support to unlock your Live.'}
                  </p>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <Link to="/monetization" className="btn btn-primary !px-3 !py-1.5 !text-[0.7rem]">
                      Apply for Rising Creator
                    </Link>
                    <Link to="/help" className="btn btn-soft !px-3 !py-1.5 !text-[0.7rem]">
                      Contact support
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <>
              {info?.liveUnlocked && !eligibility.isLoading && (
                <InfoBanner tone="success" className="mb-3">
                  <span className="font-semibold">Live has been unlocked for your account by Sathi.</span>
                </InfoBanner>
              )}
              <Field label="Live title" hint="This is what people see in the Live list.">
                <input
                  className="input"
                  value={title}
                  maxLength={80}
                  placeholder="Evening chai chat from Pokhara"
                  onChange={(event) => setTitle(event.target.value)}
                  disabled={!allowed}
                />
              </Field>
              <div className="mt-3 space-y-2">
                {[
                  'Your camera and microphone stream live from this device.',
                  'Viewers can join, watch and chat while you are on air.',
                  'You can mute, turn the camera off or flip it any time.',
                ].map((item) => (
                  <div key={item} className="flex items-start gap-2 text-[0.78rem] leading-snug text-[var(--ink-soft)]">
                    <CheckCircle2 size={15} className="mt-0.5 flex-none text-[#2f8b5e]" /> {item}
                  </div>
                ))}
              </div>
              <Button
                full
                className="mt-4"
                icon={eligibility.isLoading ? undefined : <Radio size={15} />}
                loading={startLive.isPending}
                disabled={!allowed || !ready}
                onClick={goLive}
              >
                {eligibility.isLoading ? (
                  'Checking Live access…'
                ) : !ready ? (
                  'Live is not switched on yet'
                ) : (
                  'Go live now'
                )}
              </Button>
            </>
          )}
        </div>
      </GlassCard>

      {!eligibility.isLoading && info && !info.livekitConfigured && (
        <InfoBanner tone="warning">
          Live video is not configured on this server yet. Add the LiveKit keys to enable broadcasts.
        </InfoBanner>
      )}

      <InfoBanner tone="info">
        Sathi will ask for camera and microphone permission when the room opens. If you deny it, you can
        still join, but nothing will be broadcast — allow it from your browser or Android app settings.
      </InfoBanner>

      <Link to="/live" className="btn btn-ghost w-full">
        <Users size={15} /> Browse live rooms
      </Link>
    </div>
  );
}
