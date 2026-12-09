export function getDeviceId(): string {
  try {
    let id = localStorage.getItem('cinepl-device-id');
    if (!id) {
      id =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : `web-${Date.now()}-${Math.random().toString(16).slice(2)}`;
      localStorage.setItem('cinepl-device-id', id);
    }
    return id;
  } catch {
    return `web-${Date.now()}`;
  }
}

export function getDeviceName(): string {
  if (typeof navigator === 'undefined') return 'Navegador Web';
  const ua = navigator.userAgent;
  if (/Mac/i.test(ua)) return 'Mac (Web)';
  if (/Win/i.test(ua)) return 'Windows (Web)';
  if (/Linux/i.test(ua)) return 'Linux (Web)';
  if (/iPhone|iPad/i.test(ua)) return 'iOS (Web)';
  if (/Android/i.test(ua)) return 'Android (Web)';
  return 'Navegador Web';
}

export interface ContentRouteInput {
  id: number | string;
  type?: string;
  content_type?: string;
  _cwType?: string;
}

export function resolveContentType(item: ContentRouteInput): 'movie' | 'series' | 'anime' | 'short' {
  const raw = (item.type || item._cwType || item.content_type || 'movie').toLowerCase();
  if (raw === 'anime' || raw === 'animes') return 'anime';
  if (raw === 'series' || raw === 'serie') return 'series';
  if (raw === 'short' || raw === 'shorts') return 'short';
  return 'movie';
}

export function getContentPath(item: ContentRouteInput): string {
  const type = resolveContentType(item);
  if (type === 'short') return `/shorts/${item.id}`;
  if (type === 'anime') return `/animes/${item.id}`;
  if (type === 'series') return `/series/${item.id}`;
  return `/movies/${item.id}`;
}

export function formatRuntime(minutes?: number | null): string | null {
  if (!minutes || minutes <= 0) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return h > 0 ? `${h}h ${m}min` : `${m}min`;
}

export function getAgeRatingColor(rating: unknown): string {
  const raw =
    typeof rating === 'string'
      ? rating
      : typeof rating === 'object' && rating !== null && 'name' in rating
        ? String((rating as { name?: string }).name || '')
        : '';
  const norm = raw.trim().toUpperCase();
  if (norm === 'L' || norm === 'LIVRE') return 'bg-emerald-600';
  if (norm.includes('10')) return 'bg-sky-500';
  if (norm.includes('12')) return 'bg-amber-500 text-black';
  if (norm.includes('14')) return 'bg-orange-500';
  if (norm.includes('16')) return 'bg-red-600';
  if (norm.includes('18')) return 'bg-zinc-900 border border-white/25';
  return 'bg-sky-500';
}

export function formatRelativeTimePt(dateStr?: string | null): string {
  if (!dateStr) return '';
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return '';
  const diffSec = Math.floor((Date.now() - date.getTime()) / 1000);
  if (diffSec < 60) return 'agora';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `há ${mins} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `há ${hrs}h`;
  const days = Math.floor(hrs / 24);
  if (days < 7) return `há ${days}d`;
  return new Intl.DateTimeFormat('pt-BR', { day: '2-digit', month: 'short' }).format(date);
}

export function isDirectHttpUrl(value?: string | null): boolean {
  if (!value) return false;
  const trimmed = value.trim();
  return /^https?:\/\//i.test(trimmed) || trimmed.startsWith('/api/proxy-stream');
}

export function srtToVtt(srtText: string): string {
  const normalized = srtText.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').trim();
  const body = normalized.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g, '$1.$2');
  return `WEBVTT\n\n${body}\n`;
}

