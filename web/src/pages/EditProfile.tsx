import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, AtSign, Camera, Check, ImagePlus, Link2, MapPin, Save, ShieldCheck, Trash2, UserRound } from 'lucide-react';
import { Avatar, Button, Field, GlassCard, InfoBanner, PageHeader, PageLoader } from '../components/ui';
import { useMe, useUpdateProfile, useUpload } from '../lib/queries';
import { useAuthStore } from '../store/auth';
import { toast } from '../store/toast';
import { mediaUrl } from '../lib/utils';

export default function EditProfile() {
  const navigate = useNavigate();
  const me = useMe();
  const user = useAuthStore((state) => state.user);
  const upload = useUpload();
  const update = useUpdateProfile();
  const fileRef = useRef<HTMLInputElement>(null);
  const [form, setForm] = useState({ name: '', handle: '', bio: '', links: '', district: '', avatar: '' });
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
    });
    setInitialised(true);
  }, [me.data, initialised]);

  const set = (key: keyof typeof form, value: string) => {
    setForm((current) => ({ ...current, [key]: value }));
  };

  const handleFile = async (file?: File | null) => {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      toast.error('Profile photo must be smaller than 8MB.');
      return;
    }
    try {
      const result = await upload.mutateAsync(file);
      set('avatar', result.url);
      toast.success('Photo uploaded. Save to apply it.');
    } catch (error) {
      toast.error((error as Error).message);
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
      });
      toast.success('Profile updated.');
      navigate(`/u/${form.handle.trim().toLowerCase()}`);
    } catch (error) {
      toast.error((error as Error).message);
    }
  };

  if (!user) return <PageLoader label="Loading your profile" />;

  const bioLeft = 600 - form.bio.length;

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
          <div className="relative h-28 bg-[linear-gradient(135deg,#4b9a70,#1f6b4a_50%,#0b3d2a)] sm:h-32">
            <div className="absolute inset-0 opacity-30 [background-image:radial-gradient(circle_at_20%_20%,#ffd27d_0,transparent_35%),radial-gradient(circle_at_80%_80%,#ff8f6b_0,transparent_30%)]" />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="absolute bottom-2 right-2 flex items-center gap-1.5 rounded-full bg-black/35 px-3 py-1.5 text-[0.68rem] font-bold text-white backdrop-blur hover:bg-black/50"
            >
              <Camera size={13} /> Change photo
            </button>
          </div>

          <div className="px-4 pb-4">
            <div className="-mt-10 flex items-end gap-3">
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="relative rounded-full"
                aria-label="Change profile photo"
              >
                <Avatar src={form.avatar} name={form.name} size="xl" className="ring-4 ring-[#e7f7ec]" />
                <span className="absolute bottom-0 right-0 flex h-7 w-7 items-center justify-center rounded-full border-2 border-[#e7f7ec] bg-[#2f8b5e] text-white">
                  {upload.isPending ? <span className="h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Camera size={13} />}
                </span>
              </button>
              <div className="pb-1">
                <p className="text-[0.7rem] font-semibold text-[var(--ink-muted)]">
                  JPG, PNG or WEBP · max 8MB
                </p>
                {form.avatar && form.avatar !== user.avatar && (
                  <button
                    type="button"
                    onClick={() => set('avatar', user.avatar || '')}
                    className="mt-1 flex items-center gap-1 text-[0.68rem] font-bold text-[#a52c2c] hover:underline"
                  >
                    <Trash2 size={11} /> Undo photo change
                  </button>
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
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={(event) => handleFile(event.target.files?.[0])}
            />

            <div className="mt-4 flex items-center gap-2">
              <Button type="submit" full loading={update.isPending} disabled={!form.name.trim() || !form.handle.trim()}>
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
            <p className="text-[0.82rem] font-bold">Profile photo tips</p>
            <p className="text-[0.7rem] text-[var(--ink-muted)]">
              Use a clear, friendly face photo. Square images look best across Sathi.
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
