import crypto from 'crypto';
import path from 'path';
import { Storage } from '@google-cloud/storage';
import { env } from './env';
import { prisma } from './prisma';

/**
 * Media storage.
 *
 * `local` (default) writes to `server/uploads` and serves it at `/media`.
 * `gcs` uses a public Cloud Storage bucket when `GCS_BUCKET` is set.
 * `db` keeps the bytes in the `MediaObject` table, which is what free hosts
 * with an ephemeral filesystem (Render, Railway, Fly) need: a restart or a
 * redeploy wipes the disk, but the database survives.
 */

const bucket = env.gcsBucket ? new Storage().bucket(env.gcsBucket) : null;

export const usesGcs = Boolean(bucket);
export const usesDbMedia = !usesGcs && (env.mediaStorage === 'db' || env.mediaStorage === 'database');
/** Both GCS and DB need the whole file in memory before it is written. */
export const usesBufferStorage = usesGcs || usesDbMedia;

/** The database is a much smaller and slower place for large files. */
export const maxUploadBytes = (usesDbMedia ? 25 : 80) * 1024 * 1024;

export const maxUploadLabel = usesDbMedia ? '25MB' : '80MB';

function extensionOf(originalName: string): string {
  const ext = path.extname(originalName).toLowerCase();
  return /^\.[a-z0-9]{1,6}$/.test(ext) ? ext : '.bin';
}

export interface SavedUpload {
  url: string;
  kind: 'image' | 'video';
  size: number;
}

export async function saveUploadBuffer(
  buffer: Buffer,
  mimetype: string,
  originalName: string,
): Promise<SavedUpload> {
  const kind: 'image' | 'video' = mimetype.startsWith('video/') ? 'video' : 'image';
  const name = `${Date.now()}-${crypto.randomUUID()}${extensionOf(originalName)}`;

  if (bucket) {
    const object = bucket.file(name);
    await object.save(buffer, {
      contentType: mimetype,
      resumable: false,
      metadata: { cacheControl: 'public, max-age=31536000, immutable' },
    });
    // The bucket is public-read for media. Ignore ACL errors on buckets with
    // uniform access, where public read is granted at the bucket level.
    await object.makePublic().catch(() => undefined);
    return {
      url: `https://storage.googleapis.com/${env.gcsBucket}/${encodeURIComponent(name)}`,
      kind,
      size: buffer.length,
    };
  }

  if (usesDbMedia) {
    if (buffer.length > maxUploadBytes) {
      throw new Error(`File is too large. Maximum size is ${maxUploadLabel}.`);
    }
    await prisma.mediaObject.create({
      data: { name, mime: mimetype, kind, size: buffer.length, data: buffer },
    });
    return { url: `/media/${name}`, kind, size: buffer.length };
  }

  // Callers only use the buffer path when GCS or the database is enabled. This
  // guard keeps the function honest if it is ever called without one.
  throw new Error('Buffer storage is not configured.');
}

/** Look up media that was stored in the database (used by the `/media` route). */
export async function readDbMedia(name: string) {
  if (!usesDbMedia) return null;
  if (!/^[A-Za-z0-9._-]{1,160}$/.test(name)) return null;
  const object = await prisma.mediaObject.findUnique({
    where: { name },
    select: { data: true, mime: true, size: true },
  });
  if (!object) return null;
  return { data: Buffer.from(object.data), mime: object.mime, size: object.size };
}
