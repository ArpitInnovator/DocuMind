import type { AudioSegment } from '../types/api';

export function formatUtcTime(date: Date = new Date()): string {
  const iso = date.toISOString();
  return `${iso.slice(11, 19)}\u00A0UTC`;
}

export function formatUtcStamp(isoString?: string | null): string {
  if (!isoString) {
    return formatUtcTime();
  }
  const parsed = new Date(isoString);
  if (Number.isNaN(parsed.getTime())) {
    return `${isoString}\u00A0UTC`;
  }
  return `${parsed.toISOString().slice(0, 10)} ${parsed.toISOString().slice(11, 19)}\u00A0UTC`;
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes}\u00A0B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(1)}\u00A0KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)}\u00A0MB`;
}

export function formatSeconds(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatTimestampValue(timestamp?: AudioSegment[] | number | null): string {
  if (timestamp === null || timestamp === undefined) {
    return '';
  }
  if (typeof timestamp === 'number') {
    return `${formatSeconds(timestamp)} offset`;
  }
  if (Array.isArray(timestamp) && timestamp.length > 0) {
    const first = timestamp[0];
    const last = timestamp[timestamp.length - 1];
    return `${formatSeconds(first.start)} to ${formatSeconds(last.end)}`;
  }
  return '';
}

export function isHttpUrl(value?: string | null): boolean {
  if (!value) {
    return false;
  }
  return /^https?:\/\//i.test(value);
}
