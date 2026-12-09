import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  CheckCircle2,
  Coins,
  Eye,
  EyeOff,
  Gift,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { Button, GlassCard, Logo } from '../components/ui';
import { GoogleAuthButton } from '../components/GoogleAuthButton';
import { api } from '../lib/api';
import type { GoogleCredential } from '../lib/google';
import { useAuthStore } from '../store/auth';
import { toast } from '../store/toast';
import type { User } from '../lib/types';

const highlights = [
  { icon: Users, title: 'Your people, together', text: 'Friends, groups and creators from every district of Nepal.' },
  { icon: Sparkles, title: 'Create and get paid', text: 'Gifts, memberships, gigs and marketplace sales in one place.' },
  { icon: Wallet, title: 'Cash-friendly coins', text: 'Top up coins with an approved money loader and withdraw to your bank.' },
];

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const setAuth = useAuthStore((state) => state.setAuth);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [error, setError] = useState('');

  const from = (location.state as { from?: string } | null)?.from || '/';

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await api.post<{ token: string; user: User }>('/auth/login', { email, password });
      setAuth(data.token, data.user);
      queryClient.setQueryData(['me'], { user: data.user, badges: { notifications: 0, messages: 0, friendRequests: 0, unreadConversations: 0 } });
      toast.success(`Welcome back, ${data.user.name.split(' ')[0]}!`);
      navigate(from, { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const googleLogin = async (credential: GoogleCredential) => {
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
          ? `Welcome to Sathi, ${data.user.name.split(' ')[0]}!`
          : `Welcome back, ${data.user.name.split(' ')[0]}!`,
      );
      navigate(from, { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setGoogleLoading(false);
    }
  };

  const fillDemo = (kind: 'creator' | 'admin') => {    if (kind === 'creator') {
      setEmail('rabin@sathi.app');
      setPassword('Sathi@123');
    } else {
      setEmail('admin@sathi.app');
      setPassword('Admin@123');
    }
    setError('');
  };

  return (
    <div className="flex min-h-dvh items-stretch">
      <div className="hidden flex-1 flex-col justify-between p-10 lg:flex xl:p-14">
        <Link to="/login" className="flex items-center gap-2">
          <Logo className="text-[2.8rem]" />
          <span className="rounded-full border border-white/35 bg-white/20 px-2.5 py-1 text-[0.62rem] font-extrabold uppercase tracking-[0.18em] text-white/90">
            Nepal
          </span>
        </Link>

        <div className="max-w-[540px]">
          <span className="brand-chip inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[0.7rem] font-bold text-[#4c2a12]">
            <Sparkles size={13} /> Made for Nepali creators
          </span>
          <h1 className="mt-5 font-display text-[3.2rem] font-extrabold leading-[1.02] tracking-[-0.04em] text-white xl:text-[3.8rem]">
            Your people.
            <br />
            Your work.
            <br />
            <span className="text-[#ffe0b3]">Your Nepal.</span>
          </h1>
          <p className="mt-4 max-w-md text-[0.95rem] leading-relaxed text-white/80">
            Sathi brings your community, creator studio and income together — from Kathmandu to
            Karnali, in one beautifully simple app.
          </p>

          <div className="mt-8 space-y-3">
            {highlights.map((item) => (
              <div key={item.title} className="flex items-start gap-3">
                <span className="flex h-10 w-10 flex-none items-center justify-center rounded-2xl border border-white/30 bg-white/20 text-white">
                  <item.icon size={18} />
                </span>
                <div>
                  <p className="text-[0.86rem] font-bold text-white">{item.title}</p>
                  <p className="text-[0.75rem] leading-snug text-white/70">{item.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-4 text-[0.7rem] text-white/65">
          <span className="flex items-center gap-1.5">
            <ShieldCheck size={14} /> Secure by design
          </span>
          <span className="flex items-center gap-1.5">
            <Coins size={14} /> Coin payments
          </span>
          <span>© {new Date().getFullYear()} Sathi</span>
        </div>
      </div>

      <div className="flex w-full flex-col justify-center px-4 py-8 sm:px-8 lg:w-[520px] lg:flex-none xl:w-[560px]">
        <div className="mx-auto w-full max-w-[430px]">
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <Logo className="text-[2.2rem]" />
            <span className="rounded-full border border-white/35 bg-white/20 px-2.5 py-1 text-[0.6rem] font-extrabold uppercase tracking-widest text-white/90">
              Nepal
            </span>
          </div>

          <GlassCard strong className="p-5 sm:p-7">
            <h2 className="font-display text-[1.7rem] font-extrabold tracking-tight">Welcome back</h2>
            <p className="mt-1 text-[0.82rem] text-[var(--ink-muted)]">
              Sign in to your Sathi account and pick up where you left off.
            </p>

            <form onSubmit={submit} className="mt-5 space-y-3.5">
              <div>
                <label className="field-label" htmlFor="login-email">
                  Email or @handle
                </label>
                <div className="relative">
                  <Mail size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
                  <input
                    id="login-email"
                    value={email}
                    onChange={(event) => setEmail(event.target.value)}
                    placeholder="you@example.com"
                    autoComplete="username"
                    className="field pl-10!"
                    required
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="field-label" htmlFor="login-password">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      toast.info('Password reset is handled by support. Message @demo from Help & About.')
                    }
                    className="mb-1 text-[0.7rem] font-bold text-[#0f6b46] hover:underline"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <LockKeyhole size={16} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--ink-muted)]" />
                  <input
                    id="login-password"
                    type={show ? 'text' : 'password'}
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    className="field px-10!"
                    required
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

              <label className="flex cursor-pointer items-center gap-2 text-[0.78rem] font-medium">
                <button
                  type="button"
                  role="checkbox"
                  aria-checked={remember}
                  onClick={() => setRemember((value) => !value)}
                  className={`flex h-5 w-5 items-center justify-center rounded-md border transition ${
                    remember ? 'border-[#2f8b5e] bg-[#2f8b5e] text-white' : 'border-[#0b2318]/25 bg-white/50'
                  }`}
                >
                  {remember && <CheckCircle2 size={13} />}
                </button>
                Remember me on this device
              </label>

              {error && (
                <p className="rounded-xl border border-[#d94c4c]/25 bg-[#d94c4c]/10 px-3 py-2 text-[0.76rem] font-semibold text-[#8e2626]">
                  {error}
                </p>
              )}

              <Button type="submit" full size="lg" loading={loading}>
                Sign in <ArrowRight size={17} />
              </Button>
            </form>

            <div className="my-4 flex items-center gap-2">
              <span className="h-px flex-1 bg-[#0b2318]/12" />
              <span className="text-[0.66rem] font-bold uppercase tracking-widest text-[var(--ink-muted)]">
                or continue with
              </span>
              <span className="h-px flex-1 bg-[#0b2318]/12" />
            </div>

            <GoogleAuthButton
              onCredential={googleLogin}
              loading={googleLoading}
              text="Continue with Google"
            />

            <p className="mt-4 text-center text-[0.8rem] text-[var(--ink-muted)]">
              New to Sathi?{' '}
              <Link to="/register" className="font-bold text-[#0f6b46] hover:underline">
                Create an account
              </Link>
            </p>
          </GlassCard>

          <GlassCard className="mt-3 p-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="flex items-center gap-1.5 text-[0.72rem] font-extrabold uppercase tracking-wide text-[var(--ink-muted)]">
                <Gift size={13} /> Demo accounts
              </p>
              <span className="rounded-full bg-[#f6d98f]/80 px-2 py-0.5 text-[0.58rem] font-extrabold uppercase tracking-wide text-[#4c3510]">
                Sandbox
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => fillDemo('creator')}
                className="rounded-xl border border-white/50 bg-white/30 px-2.5 py-2 text-left transition hover:bg-white/45"
              >
                <p className="text-[0.72rem] font-bold">Creator</p>
                <p className="truncate text-[0.62rem] text-[var(--ink-muted)]">rabin@sathi.app</p>
              </button>
              <button
                onClick={() => fillDemo('admin')}
                className="rounded-xl border border-white/50 bg-white/30 px-2.5 py-2 text-left transition hover:bg-white/45"
              >
                <p className="text-[0.72rem] font-bold">Admin</p>
                <p className="truncate text-[0.62rem] text-[var(--ink-muted)]">admin@sathi.app</p>
              </button>
            </div>
            <p className="mt-2 text-[0.62rem] leading-snug text-[var(--ink-muted)]">
              Tap a card to fill the form. Creator password <b>Sathi@123</b> · Admin <b>Admin@123</b>.
            </p>
          </GlassCard>
        </div>
      </div>
    </div>
  );
}
