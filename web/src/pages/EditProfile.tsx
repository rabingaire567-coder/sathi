import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  AtSign,
  Camera,
  Image as ImageIcon,
  ImagePlus,
  Link2,
  MapPin,
  Save,
  ShieldCheck,
  Trash2,
  UserRound,
} from 'lucide-react';
import { Avatar, Button, Field, GlassCard, InfoBanner, PageHeader, PageLoader } from '../components/ui';
import { useMe, useUpdateProfile, useUpload } from '../lib/queries';
import { useAuthStore } from '../store/auth';
import { toast } from '../store/toast';
import { mediaUrl } from '../lib/utils';

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export default function EditProfile() {
  const navigate = useNavigate();
  const me = useMe();
  const user = useAuthStore((state) => state.user);
  const upload = useUpload();
  const update = useUpdateProfile();
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const coverInputRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({
    name: '',
    handle: '',
    bio: '',
    links: '',
    district: '',
    avatar: '',
    cover: '',
  });
  const [uploadingField, setUploadingField] = useState<'avatar' | 'cover' | null>(null);
  const [initialised, setInitialised] = useState(false);

  useEffect(() => {
    if (!user || initialised) return;
    setForm({
      name: user.name || '',
      handle: user.handle || '',
      bio: user.bio || '',
      links: user.links || '',
      district: user.district || '',
      avatar: user.avatar || '',
      cover: user.cover || '',
    });
    setInitialised(true);
  }, [user, initialised]);

  useEffect(() => {
    if (!me.data || initialised) return;
    const current = me.data.user;
    setForm({
      name: current.name || '',
      handle: current.handle || '',
      bio: current.bio || '',
      links: current.links || '',
      district: current.district || '',
      avatar: current.avatar || '',
      cover: current.cover || '',
    });
    setInitialised(true);
  }, [me.data, initialised]);

  const set = (key: keyof typeof form, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const uploadImage = async (file: File | null | undefined, field: 'avatar' | 'cover') => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Choose a JPG, PNG or WEBP image.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error(`${field === 'avatar' ? 'Profile photo' : 'Cover photo'} must be smaller than 8MB.`);
      return;
    }
    setUploadingField(field);
    try {
      const result = await upload.mutateAsync(file);
      set(field, result.url);
      toast.success(
        field === 'avatar'
          ? 'Profile photo ready. Save to apply it.'
          : 'Cover photo ready. Save to apply it.',
      );
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setUploadingField(null);
    }
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      await update.mutateAsync({
        name: form.name.trim(),
        handle: form.handle.trim().toLowerCase(),
        bio: form.bio.trim(),
        links: form.links.trim(),
        district: form.district.trim(),
        avatar: form.avatar,
        cover: form.cover,
      });
      toast.success('Profile updated.');
      navigate(`/u/${form.handle.trim().toLowerCase()}`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  if (!user) return <PageLoader label="Loading your profile" />;

  const bioLeft = 600 - form.bio.length;
  const avatarChanged = form.avatar !== (user.avatar || '');
  const coverChanged = form.cover !== (user.cover || '');

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Edit profile"
        subtitle="Your public identity on Sathi."
        back
        onBack={() => navigate(-1)}
        action={
          <Link to={`/u/${user.handle}`} className="hidden text-[0.72rem] font-bold text-white/85 hover:text-white sm:block">
            View profile
          </Link>
        }
      />

      <form onSubmit={submit}>
        <GlassCard strong className="overflow-hidden p-0">
          <div className="relative h-32 bg-[linear-gradient(135deg,#4b9a70,#1f6b4a_50%,#0b3d2a)] sm:h-40">
            {form.cover ? (
              <img
                src={mediaUrl(form.cover)}
                alt="Cover preview"
                className="absolute inset-0 h-full w-full object-cover"
              />
            ) : (
              <div className="absolute inset-0 opacity-30 [background-image:radial-gradient(circle_at_20%_20%,#ffd27d_0,transparent_35%),radial-gradient(circle_at_80%_80%,#ff8f6b_0,transparent_30%)]" />
            )}
            <div className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/35 to-transparent" />
            <div className="absolute bottom-2 right-2 flex items-center gap-1.5">
              {form.cover && (
                <button
                  type="button"
                  onClick={() => set('cover', '')}
                  className="flex h-8 w-8 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur hover:bg-[#a52c2c]"
                  aria-label="Remove cover photo"
                  title="Remove cover photo"
                >
                  <Trash2 size={13} />
                </button>
              )}
              <button
                type="button"
                onClick={() => coverInputRef.current?.click()}
                disabled={uploadingField === 'cover'}
                className="flex items-center gap-1.5 rounded-full bg-black/45 px-3 py-1.5 text-[0.68rem] font-bold text-white backdrop-blur hover:bg-black/60 disabled:opacity-60"
              >
                {uploadingField === 'cover' ? (
                  <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                ) : (
                  <ImagePlus size={13} />
                )}
                {form.cover ? 'Change cover' : 'Upload cover'}
              </button>
            </div>
            {coverChanged && (
              <span className="absolute left-2 top-2 rounded-full bg-black/45 px-2 py-1 text-[0.58rem] font-bold text-white backdrop-blur">
                Cover preview · save to apply
              </span>
            )}
          </div>

          <div className="px-4 pb-4">
            <div className="-mt-10 flex items-end gap-3">
              <button
                type="button"
                onClick={() => avatarInputRef.current?.click()}
                className="relative rounded-full"
                aria-label="Change profile photo"
                disabled={uploadingField === 'avatar'}
              >
                <Avatar
                  src={form.avatar}
                  name={form.name}
                  size="xl"
                  className="ring-4 ring-[#e7f7ec] shadow-lg"
                />
                <span className="absolute bottom-0 right-0 flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#e7f7ec] bg-[#2f8b5e] text-white">
                  {uploadingField === 'avatar' ? (
                    <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  ) : (
                    <Camera size={13} />
                  )}
                </span>
              </button>
              <div className="min-w-0 flex-1 pb-1">
                <p className="text-[0.7rem] font-semibold text-[var(--ink-muted)]">
                  Profile photo · JPG, PNG or WEBP · max 8MB
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => avatarInputRef.current?.click()}
                    disabled={uploadingField === 'avatar'}
                    className="flex items-center gap-1 rounded-full bg-[#0b2318]/7 px-2.5 py-1 text-[0.66rem] font-bold text-[var(--ink-soft)] transition hover:bg-[#0b2318]/12 disabled:opacity-60"
                  >
                    <ImageIcon size={11} /> Select photo
                  </button>
                  {form.avatar && (
                    <button
                      type="button"
                      onClick={() => set('avatar', '')}
                      className="flex items-center gap-1 rounded-full bg-[#a52c2c]/8 px-2.5 py-1 text-[0.66rem] font-bold text-[#a52c2c] transition hover:bg-[#a52c2c]/15"
                    >
                      <Trash2 size={11} /> Remove
                    </button>
                  )}
                  {avatarChanged && user.avatar && (
                    <button
                      type="button"
                      onClick={() => set('avatar', user.avatar || '')}
                      className="text-[0.66rem] font-bold text-[#0f6b46] hover:underline"
                    >
                      Undo photo change
                    </button>
                  )}
                </div>
                {avatarChanged && (
                  <p className="mt-1 text-[0.62rem] font-semibold text-[#0f6b46]">
                    Preview shown above — tap Save changes to apply.
                  </p>
                )}
              </div>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Field label="Full name">
                <div className="relative">
                  <UserRound size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
                  <input
                    value={form.name}
                    onChange={(event) => set('name', event.target.value)}
                    className="field pl-10!"
                    required
                    minLength={2}
                    maxLength={60}
                  />
                </div>
              </Field>

              <Field label="Handle" hint="Letters, numbers, dots and underscores only.">
                <div className="relative">
                  <AtSign size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
                  <input
                    value={form.handle}
                    onChange={(event) => set('handle', event.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ''))}
                    className="field pl-10!"
                    required
                    minLength={3}
                    maxLength={20}
                  />
                </div>
              </Field>

              <Field label="District / city">
                <div className="relative">
                  <MapPin size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
                  <input
                    value={form.district}
                    onChange={(event) => set('district', event.target.value)}
                    className="field pl-10!"
                    placeholder="Kathmandu"
                    maxLength={60}
                  />
                </div>
              </Field>

              <Field label="Link" hint="Your website, portfolio or shop.">
                <div className="relative">
                  <Link2 size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
                  <input
                    value={form.links}
                    onChange={(event) => set('links', event.target.value)}
                    className="field pl-10!"
                    placeholder="yourwebsite.com"
                    maxLength={300}
                  />
                </div>
              </Field>
            </div>

            <Field label="Bio" className="mt-3" hint={`${bioLeft} characters left`}>
              <textarea
                value={form.bio}
                onChange={(event) => set('bio', event.target.value.slice(0, 600))}
                className="field min-h-[110px] resize-none"
                placeholder="Tell Nepal who you are and what you create."
              />
            </Field>

            <div className="mt-3 flex flex-wrap gap-2">
              {['Kathmandu', 'Pokhara', 'Lalitpur', 'Chitwan', 'Biratnagar', 'Butwal'].map((district) => (
                <button
                  key={district}
                  type="button"
                  onClick={() => set('district', district)}
                  className="chip"
                >
                  <MapPin size={11} /> {district}
                </button>
              ))}
            </div>

            <input
              ref={avatarInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                void uploadImage(file, 'avatar');
              }}
            />
            <input
              ref={coverInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = '';
                void uploadImage(file, 'cover');
              }}
            />

            <div className="mt-4 flex items-center gap-2">
              <Button
                type="submit"
                full
                loading={update.isPending}
                disabled={!form.name.trim() || !form.handle.trim() || uploadingField !== null}
              >
                <Save size={16} /> Save changes
              </Button>
              <Button type="button" variant="soft" className="flex-none" onClick={() => navigate(-1)}>
                Cancel
              </Button>
            </div>
          </div>
        </GlassCard>
      </form>

      <InfoBanner tone="info" className="mt-3">
        <span className="flex items-center gap-1.5 font-semibold">
          <ShieldCheck size={14} /> Your email and phone number are never shown on your profile.
        </span>
      </InfoBanner>

      <GlassCard className="mt-3 p-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 flex-none items-center justify-center rounded-xl bg-[#0b2318]/8">
            <ImagePlus size={16} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[0.82rem] font-bold">Photo tips</p>
            <p className="text-[0.7rem] text-[var(--ink-muted)]">
              Use a clear, friendly face photo. Square images look best for your profile photo, and a wide
              landscape image (16:9) works best for your cover.
            </p>
          </div>
        </div>
      </GlassCard>

      <Link
        to="/settings"
        className="mx-auto mt-4 flex items-center gap-1 text-[0.72rem] font-bold text-white/75 hover:text-white"
      >
        <ArrowLeft size={13} /> Back to settings
      </Link>
    </div>
  );
}
