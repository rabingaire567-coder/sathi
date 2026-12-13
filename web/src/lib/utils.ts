import { clsx, type ClassValue } from 'clsx';
import { API_ORIGIN } from './api';

export function cn(...inputs: ClassValue[]) {
  return clsx(inputs);
}

export function timeAgo(value: string | Date): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  const seconds = Math.floor((Date.now() - date.getTime()) / 1000);
  if (seconds < 45) return 'now';
  if (seconds < 3600) return `${Math.max(1, Math.floor(seconds / 60))}m`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d`;
  if (seconds < 31536000) {
    return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
  }
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDate(value: string | Date): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function formatDateTime(value: string | Date): string {
  const date = typeof value === 'string' ? new Date(value) : value;
  return date.toLocaleString('en-GB', {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatNpr(value: number): string {
  return `NPR ${Math.round(value).toLocaleString('en-US')}`;
}

export function formatNumber(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(value % 1_000_000 === 0 ? 0 : 1)}m`;
  if (value >= 100_000) return `${(value / 1000).toFixed(0)}k`;
  if (value >= 10_000) return `${(value / 1000).toFixed(1)}k`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k`;
  return value.toLocaleString('en-US');
}

export function formatCompact(value: number): string {
  return new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(value);
}

export function mediaUrl(path?: string | null): string {
  if (!path) return '';
  if (/^(https?:|data:|blob:)/.test(path)) return path;
  return `${API_ORIGIN}${path}`;
}

export function isVideoUrl(path?: string | null): boolean {
  if (!path) return false;
  return /\.(mp4|webm|mov|m4v)(\?.*)?$/i.test(path);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1024) return `${(mb / 1024).toFixed(mb % 1024 === 0 ? 0 : 1)} GB`;
  return `${Math.round(mb)} MB`;
}

export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '';
  const minutes = Math.floor(seconds / 60);
  const rest = Math.round(seconds % 60);
  return minutes ? `${minutes}m ${rest}s` : `${rest}s`;
}

/**
 * Read a video's length locally before uploading. This lets the composer
 * enforce the 1 minute reel / 10 minute video limits without sending a huge
 * file to the server first.
 */
export function getVideoDuration(file: File): Promise<number> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    let settled = false;

    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(url);
      video.removeAttribute('src');
      video.load();
      callback();
    };

    const timer = window.setTimeout(() => {
      finish(() => reject(new Error('Could not read the video length. Please try another file.')));
    }, 20000);

    video.onloadedmetadata = () => {
      window.clearTimeout(timer);
      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      finish(() => resolve(duration));
    };
    video.onerror = () => {
      window.clearTimeout(timer);
      finish(() => reject(new Error('Could not read that video. Please try another file.')));
    };
    video.src = url;
  });
}

export function initials(name?: string | null): string {
  if (!name) return 'S';
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join('');
}

export function truncate(value: string, length = 140): string {
  if (value.length <= length) return value;
  return `${value.slice(0, length).trim()}…`;
}

export function statusClass(status?: string): string {
  const value = (status || '').toLowerCase();
  if (['completed', 'active', 'approved', 'paid', 'published', 'verified'].includes(value)) {
    return 'status-pill status-completed';
  }
  if (['pending', 'processing', 'draft', 'under_review'].includes(value)) {
    return 'status-pill status-pending';
  }
  if (['failed', 'rejected', 'cancelled', 'removed', 'sold'].includes(value)) {
    return 'status-pill status-failed';
  }
  return 'status-pill status-pending';
}

export function prettyStatus(status?: string): string {
  if (!status) return 'Unknown';
  return status.replace(/_/g, ' ').replace(/\b\w/g, (char) => char.toUpperCase());
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function parseHashTags(content: string): string[] {
  return (content.match(/#[\p{L}\p{N}_]+/gu) || []).map((tag) => tag.slice(1).toLowerCase());
}

export function renderContent(content: string) {
  const parts = content.split(/(#[\p{L}\p{N}_]+)/gu);
  return parts.map((part, index) =>
    part.startsWith('#')
      ? { type: 'hashtag', value: part, key: index }
      : { type: 'text', value: part, key: index },
  );
}

export function greeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
