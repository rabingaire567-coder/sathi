import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.resolve(process.cwd(), '.env') });

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

export const env = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV || 'development',
  jwtSecret: required('JWT_SECRET'),
  publicUrl: (
    process.env.PUBLIC_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    'http://localhost:4000'
  ).replace(/\/$/, ''),
  appUrl: (
    process.env.APP_URL ||
    process.env.PUBLIC_URL ||
    process.env.RENDER_EXTERNAL_URL ||
    'http://localhost:5173'
  ).replace(/\/$/, ''),
  corsOrigins: [
    ...(process.env.CORS_ORIGINS || 'http://localhost:5173')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    // Capacitor WebView origins (Android uses https://localhost, iOS uses
    // capacitor://localhost). Native builds call the public API cross-origin,
    // so these must be allowed on every deployment, not just locally.
    'https://localhost',
    'capacitor://localhost',
    // Hosts that hand the app its own public URL (Render, Railway) are always
    // same-origin, so allow them without extra configuration.
    process.env.PUBLIC_URL,
    process.env.RENDER_EXTERNAL_URL,
  ].filter((origin): origin is string => Boolean(origin)).map((origin) => origin.replace(/\/$/, '')),
  google: {
    clientIds: (process.env.GOOGLE_CLIENT_ID || '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean),
  },
  gcsBucket: process.env.GCS_BUCKET || '',
  /**
   * Where uploaded media lives. `local` writes to `uploads/` on disk, `gcs`
   * uses Cloud Storage, and `db` keeps bytes in the database so they survive
   * on hosts with an ephemeral filesystem (free Render, Railway, Fly).
   */
  mediaStorage: (process.env.MEDIA_STORAGE || 'local').toLowerCase(),
  /**
   * LiveKit Cloud powers camera broadcasts. All three values are optional so
   * local installs can run without live video; the API reports the feature as
   * unavailable instead of crashing.
   */
  livekit: {
    url: process.env.LIVEKIT_URL || '',
    apiKey: process.env.LIVEKIT_API_KEY || '',
    apiSecret: process.env.LIVEKIT_API_SECRET || '',
  },
};
