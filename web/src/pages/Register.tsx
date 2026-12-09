import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import { ArrowRight, AtSign, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, UserRound } from 'lucide-react';
import { Button, GlassCard, Logo } from '../components/ui';
import { GoogleAuthButton } from '../components/GoogleAuthButton';
import { api } from '../lib/api';
import type { GoogleCredential } from '../lib/google';
import { useAuthStore } from '../store/auth';
import { toast } from '../store/toast';
import type { User } from '../lib/types';

export default function Register() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const setAuth = useAuthStore((state) => state.setAuth);
  const [form, setForm] = useState({ name: '', email: '', handle: '', password: '' });
  const [show, setShow] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');

  const update = (key: keyof typeof form, value: string) => {
    setForm((current) => {
      const next = { ...current, [key]: value };
      if (key === 'name' && !current.handle) {
        next.handle = value.toLowerCase().replace(/[^a-z0-9._]/g, '').slice(0, 20);
      }
      return next;
    });
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    if (!accepted) {
      setError('Please accept the community guidelines and terms to continue.');
      return;
    }
    setLoading(true);
    try {
      const data = await api.post<{ token: string; user: User }>('/auth/register', {
        name: form.name,
        email: form.email,
        handle: form.handle,
        password: form.password,
      });
      setAuth(data.token, data.user);
      queryClient.setQueryData(['me'], {
        user: data.user,
        badges: { notifications: 0, messages: 0, friendRequests: 0, unreadConversations: 0 },
      });
      toast.success('Your Sathi account is ready. Welcome!');
      navigate('/', { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const googleSignup = async (credential: GoogleCredential) => {
    setError('');
    setGoogleLoading(true);
    try {
      const data = await api.post<{ token: string; user: User; isNew?: boolean }>(
        '/auth/google',
        credential,
      );
      setAuth(data.token, data.user);
      queryClient.setQueryData(['me'], {
        user: data.user,
        badges: { notifications: 0, messages: 0, friendRequests: 0, unreadConversations: 0 },
      });
      toast.success(
        data.isNew
          ? `Your Sathi account is ready. Welcome, ${data.user.name.split(' ')[0]}!`
          : `Welcome back, ${data.user.name.split(' ')[0]}!`,
      );
      navigate('/', { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <div className="flex min-h-dvh flex-col items-center justify-center px-4 py-8">
      <div className="mb-5 flex w-full max-w-[460px] items-center justify-between">
        <Link to="/login">
          <Logo className="text-[2.3rem]" />
        </Link>
        <Link to="/login" className="text-[0.78rem] font-bold text-white/85 hover:text-white">
          Already have an account?
        </Link>
      </div>

      <GlassCard strong className="w-full max-w-[460px] p-5 sm:p-7">
        <span className="brand-chip inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[0.62rem] font-extrabold uppercase tracking-widest text-[#4c2a12]">
          <ShieldCheck size={12} /> Join Sathi
        </span>
        <h1 className="mt-3 font-display text-[1.8rem] font-extrabold tracking-tight">Create your account</h1>
        <p className="mt-1 text-[0.82rem] text-[var(--ink-muted)]">
          Your community, creator tools and earnings — in one place.
        </p>

        <form onSubmit={submit} className="mt-5 space-y-3">
          <div>
            <label className="field-label" htmlFor="register-name">
              Full name
            </label>
            <div className="relative">
              <UserRound size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
              <input
                id="register-name"
                value={form.name}
                onChange={(event) => update('name', event.target.value)}
                placeholder="Rabin Gaire"
                className="field pl-10!"
                autoComplete="name"
                required
                minLength={2}
                maxLength={60}
              />
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="register-email">
              Email
            </label>
            <div className="relative">
              <Mail size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
              <input
                id="register-email"
                type="email"
                value={form.email}
                onChange={(event) => update('email', event.target.value)}
                placeholder="you@example.com"
                className="field pl-10!"
                autoComplete="email"
                required
              />
            </div>
          </div>

          <div>
            <label className="field-label" htmlFor="register-handle">
              Handle
            </label>
            <div className="relative">
              <AtSign size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
              <input
                id="register-handle"
                value={form.handle}
                onChange={(event) => update('handle', event.target.value.toLowerCase().replace(/[^a-z0-9._]/g, ''))}
                placeholder="rabingaire"
                className="field pl-10!"
                autoComplete="username"
                required
                minLength={3}
                maxLength={20}
              />
            </div>
            <p className="mt-1.5 text-[0.68rem] text-[var(--ink-muted)]">
              sathi.app/u/{form.handle || 'yourhandle'}
            </p>
          </div>

          <div>
            <label className="field-label" htmlFor="register-password">
              Password
            </label>
            <div className="relative">
              <LockKeyhole size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
              <input
                id="register-password"
                type={show ? 'text' : 'password'}
                value={form.password}
                onChange={(event) => update('password', event.target.value)}
                placeholder="At least 8 characters"
                className="field px-10!"
                autoComplete="new-password"
                required
                minLength={8}
              />
              <button
                type="button"
                onClick={() => setShow((value) => !value)}
                className="absolute right-3 top-1/2 -translate-y-1/2 rounded-full p-1 text-[var(--ink-muted)] hover:bg-black/5"
                aria-label={show ? 'Hide password' : 'Show password'}
              >
                {show ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-2 text-[0.72rem] leading-snug text-[var(--ink-soft)]">
            <button
              type="button"
              role="checkbox"
              aria-checked={accepted}
              onClick={() => setAccepted((value) => !value)}
              className={`mt-0.5 flex h-4.5 w-4.5 flex-none items-center justify-center rounded border transition ${
                accepted ? 'border-[#2f8b5e] bg-[#2f8b5e] text-white' : 'border-[#0b2318]/25 bg-white/50'
              }`}
              style={{ width: 18, height: 18 }}
            >
              {accepted && <ShieldCheck size={12} />}
            </button>
            <span>
              I agree to the{' '}
              <Link to="/help#terms" className="font-bold text-[#0f6b46] hover:underline">
                Terms
              </Link>
              ,{' '}
              <Link to="/help#privacy" className="font-bold text-[#0f6b46] hover:underline">
                Privacy Policy
              </Link>{' '}
              and community guidelines.
            </span>
          </label>

          {error && (
            <p className="rounded-xl border border-[#d94c4c]/25 bg-[#d94c4c]/10 px-3 py-2 text-[0.76rem] font-semibold text-[#8e2626]">
              {error}
            </p>
          )}

          <Button type="submit" full size="lg" loading={loading}>
            Create account <ArrowRight size={17} />
          </Button>
        </form>

        <div className="my-4 flex items-center gap-2">
          <span className="h-px flex-1 bg-[#0b2318]/12" />
          <span className="text-[0.66rem] font-bold uppercase tracking-widest text-[var(--ink-muted)]">
            or
          </span>
          <span className="h-px flex-1 bg-[#0b2318]/12" />
        </div>

        <GoogleAuthButton
          onCredential={googleSignup}
          text="Sign up with Google"
          loading={googleLoading}
        />

        <p className="mt-4 text-center text-[0.8rem] text-[var(--ink-muted)]">
          Already on Sathi?{' '}
          <Link to="/login" className="font-bold text-[#0f6b46] hover:underline">
            Sign in
          </Link>
        </p>
      </GlassCard>

      <p className="mt-4 flex items-center gap-1.5 text-[0.66rem] text-white/70">
        <ShieldCheck size={13} /> Your data stays yours. We never post without permission.
      </p>
    </div>
  );
}
