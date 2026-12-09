import { OAuth2Client } from 'google-auth-library';
import { env } from './env';
import { HttpError } from './utils';

const client = new OAuth2Client();

export interface GoogleProfile {
  sub: string;
  email: string;
  name?: string;
  picture?: string;
}

interface GoogleTokenInfo {
  aud?: string;
  sub?: string;
  email?: string;
  email_verified?: boolean | string;
  name?: string;
  picture?: string;
  expires_in?: number;
}

/**
 * Verifies a Google ID token issued to one of the configured OAuth client IDs.
 *
 * The token is checked for signature, issuer, expiry and audience by Google's
 * official library; we additionally require a verified email address so an
 * account can be created or linked safely.
 */
export async function verifyGoogleIdToken(idToken: string): Promise<GoogleProfile> {
  if (env.google.clientIds.length === 0) {
    throw new HttpError(503, 'Google sign-in is not configured on this server.');
  }

  let payload;
  try {
    const ticket = await client.verifyIdToken({
      idToken,
      audience: env.google.clientIds,
    });
    payload = ticket.getPayload();
  } catch {
    throw new HttpError(401, 'Google sign-in failed. Please try again.');
  }

  if (!payload?.sub) throw new HttpError(401, 'Google did not return an account id.');
  if (!payload.email) throw new HttpError(401, 'Google did not return an email address.');

  const emailVerified = payload.email_verified === true || String(payload.email_verified) === 'true';
  if (!emailVerified) {
    throw new HttpError(401, 'Your Google email address is not verified.');
  }

  return {
    sub: payload.sub,
    email: payload.email.toLowerCase(),
    name: payload.name,
    picture: payload.picture,
  };
}

/**
 * Verifies an OAuth access token issued by Google to our web client.
 *
 * Used by the browser flow, where Google Identity Services returns an access
 * token instead of an ID token. Google's tokeninfo endpoint validates that the
 * token is live and returns its audience, so we can reject tokens minted for
 * other apps.
 */
export async function verifyGoogleAccessToken(accessToken: string): Promise<GoogleProfile> {
  if (env.google.clientIds.length === 0) {
    throw new HttpError(503, 'Google sign-in is not configured on this server.');
  }

  let info: GoogleTokenInfo;
  try {
    const response = await fetch(
      `https://oauth2.googleapis.com/tokeninfo?access_token=${encodeURIComponent(accessToken)}`,
    );
    if (!response.ok) {
      throw new Error(`tokeninfo ${response.status}`);
    }
    info = (await response.json()) as GoogleTokenInfo;
  } catch {
    throw new HttpError(401, 'Google sign-in failed. Please try again.');
  }

  if (!info.aud || !env.google.clientIds.includes(info.aud)) {
    throw new HttpError(401, 'This Google token was issued for a different app.');
  }
  if (!info.sub) throw new HttpError(401, 'Google did not return an account id.');
  if (!info.email) throw new HttpError(401, 'Google did not return an email address.');
  if (typeof info.expires_in === 'number' && info.expires_in <= 0) {
    throw new HttpError(401, 'Your Google session expired. Please try again.');
  }

  const emailVerified = info.email_verified === true || String(info.email_verified) === 'true';
  if (!emailVerified) {
    throw new HttpError(401, 'Your Google email address is not verified.');
  }

  return {
    sub: info.sub,
    email: info.email.toLowerCase(),
    name: info.name,
    picture: info.picture,
  };
}
