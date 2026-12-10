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
  const token = useAuthStore.getState().token;
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  // The demo tunnel (localtunnel) can answer with an interstitial instead of
  // JSON unless this header is sent. Real API hosts simply ignore it.
  if (IS_ABSOLUTE_API) headers['bypass-tunnel-reminder'] = 'true';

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
  upload: <T>(file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return request<T>('/uploads', { method: 'POST', formData });
  },
};
