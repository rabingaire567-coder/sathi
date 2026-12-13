import { useAuthStore } from '../store/auth';
import { isNativePlatform } from './platform';

/**
 * On the web the API is same-origin (`/api`, proxied by Vite in dev and served
 * by Express in production). The native Android build has no origin, so it
 * falls back to the LAN/dev backend. Override with VITE_API_URL at build time
 * (or VITE_NATIVE_API_URL for native-only builds).
 */
const NATIVE_API_URL =
  (import.meta.env.VITE_NATIVE_API_URL as string | undefined) ||
  'https://sathi-r34l.onrender.com/api';
const rawBase =
  (import.meta.env.VITE_API_URL as string | undefined) ||
  (isNativePlatform() ? NATIVE_API_URL : '/api');
export const API_BASE = rawBase.replace(/\/$/, '');
const IS_ABSOLUTE_API = /^https?:\/\//.test(API_BASE);
export const API_ORIGIN = /^https?:\/\//.test(API_BASE)
  ? new URL(API_BASE).origin
  : typeof window !== 'undefined'
    ? window.location.origin
    : '';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export interface UploadConfig {
  maxUploadBytes: number;
  singleUploadBytes: number;
  chunkSize: number;
  chunkedUploads: boolean;
  reelMaxSeconds: number;
  videoMaxSeconds: number;
  storyMaxSeconds: number;
}

function authHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const token = useAuthStore.getState().token;
  const headers: Record<string, string> = { ...extra };
  if (token) headers.Authorization = `Bearer ${token}`;
  // The demo tunnel (localtunnel) can answer with an interstitial instead of
  // JSON unless this header is sent. Real API hosts simply ignore it.
  if (IS_ABSOLUTE_API) headers['bypass-tunnel-reminder'] = 'true';
  return headers;
}

function guessMime(file: File): string {
  if (file.type && file.type !== 'application/octet-stream') return file.type;
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  const byExtension: Record<string, string> = {
    mp4: 'video/mp4',
    webm: 'video/webm',
    mov: 'video/quicktime',
    m4v: 'video/x-m4v',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    gif: 'image/gif',
    avif: 'image/avif',
  };
  return byExtension[ext] || 'application/octet-stream';
}

let uploadConfigPromise: Promise<UploadConfig> | null = null;

export function getUploadConfig(): Promise<UploadConfig> {
  if (!uploadConfigPromise) {
    uploadConfigPromise = request<UploadConfig>('/config').catch((error) => {
      uploadConfigPromise = null;
      throw error;
    });
  }
  return uploadConfigPromise;
}

async function parseError(response: Response): Promise<ApiError> {
  const text = await response.text();
  let message = `Request failed (${response.status}).`;
  if (text) {
    try {
      const data = JSON.parse(text);
      if (data?.error) message = String(data.error);
    } catch {
      message = text;
    }
  }
  return new ApiError(message, response.status);
}

/**
 * Upload a large file as 4 MB pieces. Each request stays well below the
 * server's memory limit, which is what makes 10 minute videos possible on a
 * free Render instance. Returns the same `{ url, kind, size }` as the simple
 * upload endpoint.
 */
async function uploadChunked<T>(
  file: File,
  config: UploadConfig,
  onProgress?: (percent: number) => void,
): Promise<T> {
  const init = await request<{
    id: string;
    name: string;
    chunkSize: number;
    totalChunks: number;
  }>('/uploads/init', {
    method: 'POST',
    body: { name: file.name, mime: guessMime(file), size: file.size },
  });

  const cancel = () => {
    fetch(`${API_BASE}/uploads/${init.id}`, {
      method: 'DELETE',
      headers: authHeaders(),
    }).catch(() => undefined);
  };

  for (let index = 0; index < init.totalChunks; index += 1) {
    const start = index * init.chunkSize;
    const end = Math.min(file.size, start + init.chunkSize);
    let lastError: Error | null = null;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const response = await fetch(`${API_BASE}/uploads/${init.id}/chunk/${index}`, {
          method: 'PUT',
          headers: authHeaders({ 'Content-Type': 'application/octet-stream' }),
          body: file.slice(start, end),
        });
        if (!response.ok) {
          if (response.status === 401) useAuthStore.getState().logout();
          throw await parseError(response);
        }
        lastError = null;
        break;
      } catch (error) {
        lastError = error as Error;
        if (attempt < 2) {
          await new Promise((resolve) => window.setTimeout(resolve, 800 * (attempt + 1)));
        }
      }
    }

    if (lastError) {
      cancel();
      throw lastError;
    }
    onProgress?.(Math.round((end / file.size) * 100));
  }

  return request<T>(`/uploads/${init.id}/complete`, { method: 'POST' });
}

type QueryValue = string | number | boolean | null | undefined;

function withQuery(path: string, query?: Record<string, QueryValue>) {
  if (!query) return path;
  const params = new URLSearchParams();
  Object.entries(query).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== '') params.set(key, String(value));
  });
  const qs = params.toString();
  return qs ? `${path}?${qs}` : path;
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
  body?: unknown;
  query?: Record<string, QueryValue>;
  formData?: FormData;
  signal?: AbortSignal;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const headers = authHeaders();

  let body: BodyInit | undefined;
  if (options.formData) {
    body = options.formData;
  } else if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
    body = JSON.stringify(options.body);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${withQuery(path, options.query)}`, {
      method: options.method || 'GET',
      headers,
      body,
      signal: options.signal,
    });
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error;
    throw new ApiError(
      'Cannot reach the Sathi server. Check your connection and try again.',
      0,
    );
  }

  const text = await response.text();
  let data: any = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { error: text };
    }
  }

  if (!response.ok) {
    if (response.status === 401) {
      useAuthStore.getState().logout();
    }
    throw new ApiError(data?.error || `Request failed (${response.status}).`, response.status);
  }
  return data as T;
}

export const api = {
  get: <T>(path: string, query?: Record<string, QueryValue>, signal?: AbortSignal) =>
    request<T>(path, { query, signal }),
  post: <T>(path: string, body?: unknown) => request<T>(path, { method: 'POST', body }),
  patch: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PATCH', body }),
  put: <T>(path: string, body?: unknown) => request<T>(path, { method: 'PUT', body }),
  del: <T>(path: string, body?: unknown) => request<T>(path, { method: 'DELETE', body }),
  upload: async <T>(file: File, onProgress?: (percent: number) => void) => {
    let config: UploadConfig | null = null;
    try {
      config = await getUploadConfig();
    } catch {
      // Older servers do not expose /config. Fall back to the simple upload.
    }
    if (config?.chunkedUploads && file.size > config.chunkSize) {
      return uploadChunked<T>(file, config, onProgress);
    }
    const formData = new FormData();
    formData.append('file', file);
    return request<T>('/uploads', { method: 'POST', formData });
  },
};
