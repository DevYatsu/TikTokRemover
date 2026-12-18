export interface TikTokAuthor {
  nickname: string;
  uniqueId: string;
  avatar: string;
}

export interface TikTokMediaResult {
  kind: 'video' | 'images';
  id: string;
  title: string;
  author: TikTokAuthor;
  cover: string;
  duration: number;
  hdUrl: string | null;
  sdUrl: string | null;
  musicUrl: string | null;
  musicTitle: string;
  images: string[];
  hdSizeBytes: number | null;
  sdSizeBytes: number | null;
}

export const DEFAULT_API_ENDPOINT = 'https://www.tikwm.com/api/';

const TIKTOK_URL_REGEX =
  /https?:\/\/(?:(?:www|m|vm|vt)\.)?tiktok\.com\/[^\s"'<>]+/i;

/**
 * Extracts the first TikTok URL from raw input (handles pasted share text like
 * "Check this out! https://vm.tiktok.com/ZM...").
 */
export function extractTikTokUrl(rawInput: string): string | null {
  const trimmed = rawInput.trim();
  if (!trimmed) return null;
  const match = trimmed.match(TIKTOK_URL_REGEX);
  if (!match) return null;
  // Strip trailing punctuation often included when copying from chat apps
  return match[0].replace(/[),.;!?]+$/, '');
}

function resolveMaybeRelativeUrl(url: string | undefined | null, baseOrigin: string): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('//')) return `https:${trimmed}`;
  if (trimmed.startsWith('/')) return `${baseOrigin}${trimmed}`;
  return trimmed;
}

interface TikWmRawResponse {
  code: number;
  msg?: string;
  data?: {
    id?: string;
    title?: string;
    cover?: string;
    origin_cover?: string;
    duration?: number;
    play?: string;
    hdplay?: string;
    size?: number;
    hd_size?: number;
    music?: string;
    music_info?: {
      title?: string;
      play?: string;
    };
    images?: string[];
    author?: {
      nickname?: string;
      unique_id?: string;
      avatar?: string;
    };
  };
}

export function normalizeTikWmResponse(
  payload: TikWmRawResponse,
  apiEndpoint = DEFAULT_API_ENDPOINT,
): TikTokMediaResult {
  if (!payload || payload.code !== 0 || !payload.data) {
    throw new Error(payload?.msg || 'Could not resolve this TikTok link. Make sure the post is public.');
  }

  let origin = 'https://www.tikwm.com';
  try {
    origin = new URL(apiEndpoint).origin;
  } catch {
    // keep default origin
  }

  const d = payload.data;
  const images = Array.isArray(d.images)
    ? d.images
        .map((img) => resolveMaybeRelativeUrl(img, origin))
        .filter((u): u is string => Boolean(u))
    : [];

  const isImages = images.length > 0;
  const hdUrl = resolveMaybeRelativeUrl(d.hdplay, origin);
  const sdUrl = resolveMaybeRelativeUrl(d.play, origin);
  const musicUrl = resolveMaybeRelativeUrl(d.music || d.music_info?.play, origin);
  const cover = resolveMaybeRelativeUrl(d.origin_cover || d.cover, origin) || images[0] || '';

  if (!isImages && !hdUrl && !sdUrl) {
    throw new Error('No downloadable video or images were found for this link.');
  }

  return {
    kind: isImages ? 'images' : 'video',
    id: d.id || String(Date.now()),
    title: (d.title || '').trim() || 'TikTok Post',
    author: {
      nickname: d.author?.nickname || 'TikTok Creator',
      uniqueId: d.author?.unique_id || 'tiktok',
      avatar: resolveMaybeRelativeUrl(d.author?.avatar, origin) || '',
    },
    cover,
    duration: typeof d.duration === 'number' ? d.duration : 0,
    hdUrl,
    sdUrl,
    musicUrl,
    musicTitle: d.music_info?.title || 'Original Sound',
    images,
    hdSizeBytes: typeof d.hd_size === 'number' && d.hd_size > 0 ? d.hd_size : null,
    sdSizeBytes: typeof d.size === 'number' && d.size > 0 ? d.size : null,
  };
}

export async function resolveTikTokUrl(
  rawInput: string,
  options?: { apiEndpoint?: string; fetchImpl?: typeof fetch; signal?: AbortSignal },
): Promise<TikTokMediaResult> {
  const url = extractTikTokUrl(rawInput);
  if (!url) {
    throw new Error('Please enter a valid TikTok video or photo link (tiktok.com, vm.tiktok.com, vt.tiktok.com).');
  }

  const apiEndpoint = (options?.apiEndpoint || DEFAULT_API_ENDPOINT).trim() || DEFAULT_API_ENDPOINT;
  const fetchFn = options?.fetchImpl || fetch;

  const requestUrl = `${apiEndpoint}${apiEndpoint.includes('?') ? '&' : '?'}url=${encodeURIComponent(url)}&hd=1`;

  let res: Response;
  try {
    res = await fetchFn(requestUrl, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: options?.signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err;
    throw new Error('Network error while contacting the resolver API. Check your connection or try again.');
  }

  if (!res.ok) {
    throw new Error(`Resolver API returned HTTP ${res.status}. Please try again in a moment.`);
  }

  const json = (await res.json()) as TikWmRawResponse;
  return normalizeTikWmResponse(json, apiEndpoint);
}

/**
 * Downloads a remote media file cleanly as a Blob when CORS allows it,
 * falling back to opening the direct URL in a new tab if the media CDN blocks CORS.
 */
export async function downloadRemoteFile(url: string, filename: string): Promise<'blob' | 'fallback'> {
  try {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 10_000);
    return 'blob';
  } catch {
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    return 'fallback';
  }
}
