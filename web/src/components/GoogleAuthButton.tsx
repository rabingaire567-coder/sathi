import { useEffect, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  createWebTokenClient,
  getGoogleConfig,
  loadGoogleIdentity,
  nativeGoogleSignIn,
  type GoogleCredential,
} from '../lib/google';
import { isNativePlatform } from '../lib/platform';
import { toast } from '../store/toast';
import { cn } from '../lib/utils';

export function GoogleMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={cn('h-4 w-4', className)} aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34.1 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.1-4.1 5.5l6.2 5.2C36.9 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

interface GoogleAuthButtonProps {
  /** Receives a Google ID token (native) or access token (web). */
  onCredential: (credential: GoogleCredential) => void | Promise<void>;
  text?: string;
  loading?: boolean;
  disabled?: boolean;
  className?: string;
}

/**
 * Google sign-in button.
 *
 * - Android/iOS: opens the native Google account picker and returns an ID token.
 * - Web: opens Google's OAuth popup and returns an access token, which the
 *   backend validates with Google's tokeninfo endpoint.
 *
 * If the server has no GOOGLE_CLIENT_ID configured, the button explains that
 * instead of failing silently.
 */
export function GoogleAuthButton({
  onCredential,
  text = 'Continue with Google',
  loading = false,
  disabled = false,
  className,
}: GoogleAuthButtonProps) {
  const native = isNativePlatform();
  const callbackRef = useRef(onCredential);
  callbackRef.current = onCredential;

  const tokenClient = useRef<GoogleTokenClient | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'unavailable'>('loading');
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (native) {
      setStatus('ready');
      return;
    }
    let cancelled = false;

    (async () => {
      try {
        const config = await getGoogleConfig();
        if (cancelled) return;
        if (!config.enabled || !config.clientId) {
          setStatus('unavailable');
          return;
        }
        await loadGoogleIdentity();
        if (cancelled) return;

        tokenClient.current = createWebTokenClient(
          config.clientId,
          (accessToken) => {
            setBusy(false);
            void Promise.resolve(callbackRef.current({ accessToken })).catch((error) => {
              toast.error((error as Error).message || 'Google sign-in failed.');
            });
          },
          (message) => {
            setBusy(false);
            toast.error(message);
          },
        );
        setStatus('ready');
      } catch (error) {
        if (cancelled) return;
        setProblem((error as Error).message || 'Google Sign-In could not load.');
        setStatus('unavailable');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [native]);

  const startNative = async () => {
    setBusy(true);
    try {
      const config = await getGoogleConfig();
      if (!config.enabled || !config.clientId) {
        toast.info('Google sign-in is not set up yet. Add GOOGLE_CLIENT_ID on the server.');
        return;
      }
      const idToken = await nativeGoogleSignIn(config.clientId);
      await onCredential({ idToken });
    } catch (error) {
      toast.error((error as Error).message || 'Google sign-in failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleClick = () => {
    if (busy || loading || disabled) return;

    if (native) {
      void startNative();
      return;
    }

    if (status === 'unavailable') {
      toast.info(
        problem
          ? `Google Sign-In could not load: ${problem}`
          : 'Google sign-in is not set up yet. Add GOOGLE_CLIENT_ID on the server.',
      );
      return;
    }

    if (status === 'loading' || !tokenClient.current) {
      toast.info('Google Sign-In is still loading. Try again in a moment.');
      return;
    }

    // Must be called synchronously from the click so the popup is allowed.
    setBusy(true);
    tokenClient.current.requestAccessToken();
  };

  const working = busy || loading;

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={disabled || working}
      className={cn('btn btn-white w-full py-3', working && 'opacity-70', className)}
    >
      {working ? <Loader2 size={16} className="animate-spin" /> : <GoogleMark />}
      {text}
    </button>
  );
}
