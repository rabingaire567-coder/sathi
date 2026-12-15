import crypto from 'crypto';
import { once } from 'events';
import path from 'path';
import type { Request, Response } from 'express';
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
 *
 * Large videos are uploaded in chunks when the database is the backing store.
 * Each chunk is a separate row, so a 10 minute video no longer has to fit in
 * the web server's memory or in one HTTP request. `/media` streams the chunks
 * back with HTTP range support, which is what mobile video players expect.
 */

const bucket = env.gcsBucket ? new Storage().bucket(env.gcsBucket) : null;

export const usesGcs = Boolean(bucket);
export const usesDbMedia = !usesGcs && (env.mediaStorage === 'db' || env.mediaStorage === 'database');
/** Both GCS and DB need the whole file in memory before it is written. */
export const usesBufferStorage = usesGcs || usesDbMedia;

/** Single-request uploads. Kept small so older APKs cannot exhaust RAM. */
export const maxUploadBytes = (usesDbMedia ? 25 : 80) * 1024 * 1024;
export const maxUploadLabel = usesDbMedia ? '25MB' : '80MB';

/** Chunked uploads are only used for the database-backed free-host setup. */
export const chunkedUploadChunkSize = 4 * 1024 * 1024;
export const chunkedUploadMaxBytes = 512 * 1024 * 1024;
export const chunkedUploadMaxLabel = '512MB';

const STALE_UPLOAD_MS = 24 * 60 * 60 * 1000;
const MEDIA_NAME_RE = /^[A-Za-z0-9._-]{1,160}$/;
const MEDIA_MIME_RE =
  /^(image\/(jpeg|png|webp|gif|avif)|video\/(mp4|webm|quicktime|x-m4v)|audio\/(webm|ogg|mp4|mpeg|wav|aac)|application\/(pdf|zip|epub\+zip|msword|vnd\.openxmlformats-officedocument\.(wordprocessingml\.document|spreadsheetml\.sheet|presentationml\.presentation))|text\/plain)$/;

export function normalizeMime(mimetype: string): string {
  return String(mimetype || '').split(';')[0].trim().toLowerCase();
}

export class StorageError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function isAllowedMediaMime(mimetype: string): boolean {
  return MEDIA_MIME_RE.test(normalizeMime(mimetype));
}

function extensionOf(originalName: string): string {
  const ext = path.extname(originalName).toLowerCase();
  return /^\.[a-z0-9]{1,6}$/.test(ext) ? ext : '.bin';
}

function newMediaName(originalName: string): string {
  return `${Date.now()}-${crypto.randomUUID()}${extensionOf(originalName)}`;
}

function kindOf(mimetype: string): 'image' | 'video' | 'audio' | 'file' {
  const mime = normalizeMime(mimetype);
  if (mime.startsWith('video/')) return 'video';
  if (mime.startsWith('audio/')) return 'audio';
  if (mime.startsWith('image/')) return 'image';
  return 'file';
}

export interface SavedUpload {
  url: string;
  kind: 'image' | 'video' | 'audio' | 'file';
  size: number;
}

export async function saveUploadBuffer(
  buffer: Buffer,
  rawMimetype: string,
  originalName: string,
): Promise<SavedUpload> {
  const mimetype = normalizeMime(rawMimetype);
  if (!isAllowedMediaMime(mimetype)) {
    throw new StorageError(400, 'This file type is not allowed.');
  }
  const kind = kindOf(mimetype);
  const name = newMediaName(originalName);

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
      throw new StorageError(413, `File is too large. Maximum size is ${maxUploadLabel}.`);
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

export interface ChunkedUploadSession {
  id: string;
  name: string;
  chunkSize: number;
  totalChunks: number;
}

/**
 * Create a pending media row. The row is only visible at `/media` after
 * `completeChunkedUpload` marks it ready, so an interrupted upload never shows
 * a half-written video.
 */
export async function startChunkedUpload(options: {
  ownerId: string;
  originalName: string;
  mimetype: string;
  size: number;
}): Promise<ChunkedUploadSession> {
  if (!usesDbMedia) {
    throw new StorageError(400, 'Chunked uploads are not enabled on this server.');
  }
  if (!isAllowedMediaMime(options.mimetype)) {
    throw new StorageError(
      400,
      'Only images, videos, voice notes, PDFs and document files are allowed.',
    );
  }
  if (!Number.isFinite(options.size) || options.size <= 0) {
    throw new StorageError(400, 'Choose a file to upload.');
  }
  if (options.size > chunkedUploadMaxBytes) {
    throw new StorageError(413, `File is too large. Maximum size is ${chunkedUploadMaxLabel}.`);
  }

  // Drop abandoned uploads so they do not sit in the database forever.
  await prisma.mediaObject
    .deleteMany({
      where: { ready: false, createdAt: { lt: new Date(Date.now() - STALE_UPLOAD_MS) } },
    })
    .catch(() => undefined);

  const name = newMediaName(options.originalName);
  const media = await prisma.mediaObject.create({
    data: {
      name,
      mime: normalizeMime(options.mimetype),
      kind: kindOf(options.mimetype),
      size: options.size,
      data: null,
      ready: false,
      chunked: true,
      ownerId: options.ownerId,
    },
    select: { id: true, name: true },
  });

  return {
    id: media.id,
    name: media.name,
    chunkSize: chunkedUploadChunkSize,
    totalChunks: Math.ceil(options.size / chunkedUploadChunkSize),
  };
}

export async function saveChunkedUploadPart(options: {
  mediaId: string;
  ownerId: string;
  index: number;
  buffer: Buffer;
}): Promise<{ index: number; size: number }> {
  const media = await prisma.mediaObject.findUnique({
    where: { id: options.mediaId },
    select: { id: true, ownerId: true, size: true, ready: true, chunked: true },
  });
  if (!media || media.ownerId !== options.ownerId || !media.chunked) {
    throw new StorageError(404, 'Upload not found. Start the upload again.');
  }
  if (media.ready) {
    throw new StorageError(409, 'This upload is already complete.');
  }

  const totalChunks = Math.ceil(media.size / chunkedUploadChunkSize);
  if (!Number.isInteger(options.index) || options.index < 0 || options.index >= totalChunks) {
    throw new StorageError(400, 'Invalid upload chunk.');
  }

  const expected = Math.min(
    chunkedUploadChunkSize,
    media.size - options.index * chunkedUploadChunkSize,
  );
  if (options.buffer.length !== expected) {
    throw new StorageError(
      400,
      `Upload chunk ${options.index + 1} is the wrong size. Please retry the upload.`,
    );
  }

  await prisma.mediaChunk.upsert({
    where: { mediaId_index: { mediaId: media.id, index: options.index } },
    create: {
      mediaId: media.id,
      index: options.index,
      size: options.buffer.length,
      data: options.buffer,
    },
    update: { size: options.buffer.length, data: options.buffer },
  });

  return { index: options.index, size: options.buffer.length };
}

export async function completeChunkedUpload(options: {
  mediaId: string;
  ownerId: string;
}): Promise<SavedUpload> {
  const media = await prisma.mediaObject.findUnique({
    where: { id: options.mediaId },
    select: {
      id: true,
      name: true,
      mime: true,
      kind: true,
      size: true,
      ready: true,
      chunked: true,
      ownerId: true,
    },
  });
  if (!media || media.ownerId !== options.ownerId || !media.chunked) {
    throw new StorageError(404, 'Upload not found. Start the upload again.');
  }
  if (!media.ready) {
    const [count, total] = await Promise.all([
      prisma.mediaChunk.count({ where: { mediaId: media.id } }),
      prisma.mediaChunk.aggregate({ where: { mediaId: media.id }, _sum: { size: true } }),
    ]);
    const expectedChunks = Math.ceil(media.size / chunkedUploadChunkSize);
    if (count !== expectedChunks || (total._sum.size ?? 0) !== media.size) {
      throw new StorageError(400, 'The upload is incomplete. Please retry the missing part.');
    }
    await prisma.mediaObject.update({
      where: { id: media.id },
      data: { ready: true },
    });
  }
  return {
    url: `/media/${media.name}`,
    kind: kindOf(media.mime),
    size: media.size,
  };
}

export async function cancelChunkedUpload(options: {
  mediaId: string;
  ownerId: string;
}): Promise<void> {
  await prisma.mediaObject.deleteMany({
    where: { id: options.mediaId, ownerId: options.ownerId, ready: false },
  });
}

export interface DbMediaMeta {
  id: string;
  name: string;
  mime: string;
  kind: string;
  size: number;
  ready: boolean;
  chunked: boolean;
}

export interface DbMedia extends DbMediaMeta {
  data: Buffer | null;
}

export async function getDbMedia(name: string): Promise<DbMedia | null> {
  if (!usesDbMedia) return null;
  if (!MEDIA_NAME_RE.test(name)) return null;

  const meta = await prisma.mediaObject.findUnique({
    where: { name },
    select: {
      id: true,
      name: true,
      mime: true,
      kind: true,
      size: true,
      ready: true,
      chunked: true,
    },
  });
  if (!meta || !meta.ready) return null;

  if (meta.chunked) return { ...meta, data: null };

  const object = await prisma.mediaObject.findUnique({
    where: { name },
    select: { data: true },
  });
  if (!object?.data) return null;
  return { ...meta, data: Buffer.from(object.data) };
}

/**
 * Stream a chunked video/audio file. Supports `Range` so the Android WebView
 * and mobile Safari can seek without downloading a 10 minute clip first.
 */
export async function streamDbMedia(
  req: Request,
  res: Response,
  media: DbMediaMeta,
): Promise<void> {
  const total = media.size;
  let start = 0;
  let end = total - 1;
  let status = 200;

  const rangeHeader = req.headers.range;
  if (rangeHeader) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(rangeHeader.trim());
    if (!match || (match[1] === '' && match[2] === '')) {
      res.status(416).setHeader('Content-Range', `bytes */${total}`);
      res.end();
      return;
    }
    if (match[1] === '') {
      const suffix = Number(match[2]);
      if (!Number.isFinite(suffix) || suffix <= 0) {
        res.status(416).setHeader('Content-Range', `bytes */${total}`);
        res.end();
        return;
      }
      start = Math.max(0, total - suffix);
      end = total - 1;
    } else {
      start = Number(match[1]);
      end = match[2] ? Number(match[2]) : total - 1;
    }
    if (
      !Number.isFinite(start) ||
      !Number.isFinite(end) ||
      start < 0 ||
      end < start ||
      start >= total
    ) {
      res.status(416).setHeader('Content-Range', `bytes */${total}`);
      res.end();
      return;
    }
    end = Math.min(end, total - 1);
    status = 206;
  }

  res.status(status);
  res.setHeader('Content-Type', media.mime);
  res.setHeader('Content-Length', String(end - start + 1));
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (status === 206) {
    res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
  }
  if (req.method === 'HEAD') {
    res.end();
    return;
  }

  const firstChunk = Math.floor(start / chunkedUploadChunkSize);
  const lastChunk = Math.floor(end / chunkedUploadChunkSize);

  for (let index = firstChunk; index <= lastChunk; index += 1) {
    const chunk = await prisma.mediaChunk.findUnique({
      where: { mediaId_index: { mediaId: media.id, index } },
      select: { data: true, size: true },
    });
    if (!chunk) {
      // The database row is incomplete. Stop the response rather than send a
      // corrupt file that the player would silently fail on.
      res.destroy();
      return;
    }

    const chunkStart = index * chunkedUploadChunkSize;
    const sliceStart = Math.max(0, start - chunkStart);
    const sliceEnd = Math.min(chunk.size, end - chunkStart + 1);
    if (sliceEnd <= sliceStart) continue;

    const bytes = Buffer.from(chunk.data).subarray(sliceStart, sliceEnd);
    if (bytes.length && !res.write(bytes)) {
      await once(res, 'drain');
    }
  }

  res.end();
}

/** Remove a media row when its post/story is deleted. */
export async function deleteMediaByUrl(url?: string | null): Promise<void> {
  if (!url || !url.startsWith('/media/')) return;
  let name = '';
  try {
    name = decodeURIComponent(url.slice('/media/'.length));
  } catch {
    return;
  }
  if (!MEDIA_NAME_RE.test(name)) return;
  await prisma.mediaObject.deleteMany({ where: { name } }).catch(() => undefined);
}
