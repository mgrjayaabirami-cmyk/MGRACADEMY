// Field bounds mirrored verbatim from firebase-blueprint.json & firestore.rules
export const LIMITS = {
  ID_MAX: 128,
  EMAIL_MIN: 3,
  EMAIL_MAX: 160,
  FULL_NAME_MAX: 100,
  URL_SHORT_MAX: 500,
  URL_LONG_MAX: 1000,
  COURSE_TITLE_MAX: 120,
  SUBJECT_MAX: 60,
  DESCRIPTION_MAX: 1000,
  LESSON_TITLE_MAX: 140,
  CHAPTER_NAME_MAX: 100,
  FILE_NAME_MAX: 180,
  SCHEDULED_AT_MAX: 40,
  SORT_ORDER_MIN: 0,
  SORT_ORDER_MAX: 10000,
  QUESTION_MAX: 500,
  OPTION_MAX: 200,
  PDF_MAX_BYTES: 5 * 1024 * 1024, // 5 MB
  PDF_CHUNK_BYTES: 450 * 1024, // 450 KB raw -> ~600 KB base64 (< 1 MiB Firestore doc limit)
  PDF_MAX_CHUNKS: 15,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_-]+$/;
export const HTTP_URL_PATTERN = /^(|https?:\/\/.*)$/;
export const LESSON_FILE_URL_PATTERN = /^(|https?:\/\/.*|pdf-file:\/\/[a-zA-Z0-9_-]+)$/;
export const PDF_FILE_PREFIX = 'pdf-file://';
export const THUMBNAIL_URL_PATTERN =
  /^(|https?:\/\/.*|\/src\/assets\/images\/[a-zA-Z0-9_-]+\.jpg)$/;
export const ISO_OR_EMPTY_PATTERN =
  /^(|[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}.*)$/;

export function cleanText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function isValidHttpUrl(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length <= LIMITS.URL_LONG_MAX && HTTP_URL_PATTERN.test(trimmed);
}

export function isValidLessonFileUrl(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length <= LIMITS.URL_LONG_MAX && LESSON_FILE_URL_PATTERN.test(trimmed);
}

export function extractPdfFileId(fileUrl: string): string | null {
  const trimmed = fileUrl.trim();
  if (!trimmed.startsWith(PDF_FILE_PREFIX)) return null;
  const id = trimmed.slice(PDF_FILE_PREFIX.length);
  return ID_PATTERN.test(id) && id.length <= LIMITS.ID_MAX ? id : null;
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function isValidThumbnailUrl(value: string): boolean {
  const trimmed = value.trim();
  return trimmed.length <= LIMITS.URL_SHORT_MAX && THUMBNAIL_URL_PATTERN.test(trimmed);
}

export function isValidSafeExternalLink(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getYouTubeEmbedUrl(url: string): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url.trim());
    const host = parsed.hostname.replace(/^www\./, '');
    if (host === 'youtu.be') {
      const id = parsed.pathname.slice(1).split('/')[0];
      return id && /^[a-zA-Z0-9_-]{6,20}$/.test(id)
        ? `https://www.youtube.com/embed/${id}`
        : null;
    }
    if (host === 'youtube.com' || host === 'm.youtube.com') {
      const v = parsed.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,20}$/.test(v)) {
        return `https://www.youtube.com/embed/${v}`;
      }
      const embedMatch = parsed.pathname.match(/^\/(?:embed|shorts)\/([a-zA-Z0-9_-]{6,20})/);
      if (embedMatch?.[1]) {
        return `https://www.youtube.com/embed/${embedMatch[1]}`;
      }
    }
  } catch {
    return null;
  }
  return null;
}

export function formatScheduledDateTime(iso: string): string {
  if (!iso) return 'Date TBD';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'Date TBD';
  return date.toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function formatRelativeSchedule(iso: string): {
  label: string;
  isLiveNow: boolean;
  isPast: boolean;
} {
  if (!iso) return { label: 'Unscheduled', isLiveNow: false, isPast: false };
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return { label: 'Unscheduled', isLiveNow: false, isPast: false };
  }
  const diffMs = date.getTime() - Date.now();
  const diffMin = Math.round(diffMs / 60000);
  if (diffMin <= 0 && diffMin >= -90) {
    return { label: 'Live now', isLiveNow: true, isPast: false };
  }
  if (diffMin < -90) {
    return { label: 'Ended', isLiveNow: false, isPast: true };
  }
  if (diffMin < 60) {
    return { label: `Starts in ${diffMin} min`, isLiveNow: false, isPast: false };
  }
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 24) {
    return { label: `In ${diffHours} hr`, isLiveNow: false, isPast: false };
  }
  const diffDays = Math.round(diffHours / 24);
  return {
    label: diffDays === 1 ? 'Tomorrow' : `In ${diffDays} days`,
    isLiveNow: false,
    isPast: false,
  };
}

export function toDatetimeLocalValue(iso: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
