import { api } from './api';
import { isNativePlatform } from './platform';

export interface GoogleConfig {
  enabled: boolean;
  clientId: string | null;
}

/** Credential posted to /api/auth/google. Exactly one field is set. */
export interface GoogleCredential {
  idToken?: string;
  accessToken?: string;
}

const GIS_SRC = 'https://accounts.google.com/gsi/client';

let configPromise: Promise<GoogleConfig> | null = null;
let gisPromise: Promise<void> | null = null;

/** Reads the public Google client ID from the API (cached for the session). */
export function getGoogleConfig(): Promise<GoogleConfig> {
  if (!configPromise) {
    configPromise = api.get<GoogleConfig>('/auth/google/config').catch((error) => {
      configPromise = null;
      throw error;
    });
  }
  return configPromise;
}

/** Loads Google Identity Services on the web. */
export function loadGoogleIdentity(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Sign-In is only available in a browser.'));
  }
  if (window.google?.accounts?.oauth2) return Promise.resolve();

  if (!gisPromise) {
    gisPromise = new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SRC}"]`);
      if (existing) {
        existing.addEventListener('load', () => resolve());
        existing.addEventListener('error', () =>
          reject(new Error('Could not load Google Sign-In. Check your connection.')),
        );
        return;
      }
      const script = document.createElement('script');
      script.src = GIS_SRC;
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => {
        gisPromise = null;
        reject(new Error('Could not load Google Sign-In. Check your connection.'));
      };
      document.head.appendChild(script);
    });
  }
  return gisPromise;
}

/**
 * Creates a Google token client for the web. `requestAccessToken()` must be
 * called directly from a click handler so the browser allows the popup.
 */
export function createWebTokenClient(
  clientId: string,
  onAccessToken: (token: string) => void,
  onError: (message: string) => void,
): GoogleTokenClient {
  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) throw new Error('Google Sign-In is unavailable in this browser.');

  return oauth2.initTokenClient({
    client_id: clientId,
    scope: 'openid email profile',
    callback: (response) => {
      if (response.error) {
        onError(response.error_description || response.error);
        return;
      }
      if (!response.access_token) {
        onError('Google did not return an access token. Please try again.');
        return;
      }
      onAccessToken(response.access_token);
    },
    error_callback: (error) => {
      if (error?.type === 'popup_closed') {
        onError('Google sign-in was closed.');
        return;
      }
      onError(error?.message || 'Google sign-in was cancelled.');
    },
  });
}

/**
 * Native Android/iOS sign-in through the Google account picker.
 * Returns the Google ID token, which the backend verifies.
 */
export async function nativeGoogleSignIn(clientId: string): Promise<string> {
  const { SocialLogin } = await import('@capgo/capacitor-social-login');
  await SocialLogin.initialize({ google: { webClientId: clientId } });
  // Do not pass custom `scopes` here: @capgo/capacitor-social-login rejects
  // custom scopes on Android unless MainActivity implements its offline helper
  // interface. The plugin always requests openid + email + profile by default,
  // which is exactly what the backend needs to verify the ID token.
  const result = await SocialLogin.login({
    provider: 'google',
    options: {},
  });
  const idToken = (result as { result?: { idToken?: string | null } })?.result?.idToken;
  if (!idToken) {
    throw new Error('Google did not return a sign-in token. Please try again.');
  }
  return idToken;
}

export function googleSignInAvailable(): boolean {
  return isNativePlatform();
}
