import { catalogAlias, catalogSearchText } from '../src/utils/catalogIdentity.ts';
import { fetchRemoteBytes } from './remoteFetch.ts';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import zlib from 'node:zlib';
import {
  cleanMediaTitle,
  findChannelLogoUrl,
  loadChannelLogoIndex,
  normalizeText,
  stripQualityTags,
  type ChannelLogoIndex,
} from './channelLogo.ts';
import { unwrapProxyStreamUrl } from './proxyPolicy.ts';

export interface CuratedPlayInfo {
  url: string;
  title?: string;
  subtitle?: string;
  logo?: string;
  live?: boolean;
  kind?: 'live' | 'movie' | 'series';
}

export interface CuratedEpisode {
  id: string;
  key?: string;
  season: number;
  episode: number;
  title?: string;
  play: CuratedPlayInfo;
}

export interface CuratedRawItem {
  key?: string;
  id: string;
  kind: 'live' | 'movie' | 'series';
  name: string;
  group?: string;
  logo?: string;
  canonicalId?: string;
  epgChannelId?: string;
  categoryId?: string;
  sourceId?: string;
  sourceName?: string;
  info?: {
    added?: number;
    year?: string | number;
    plot?: string;
    rating?: number | string;
    genres?: string[];
    poster?: string;
    backdrop?: string;
  };
  play?: CuratedPlayInfo;
  episodes?: CuratedEpisode[];
}

export interface CuratedListFile {
  id: string;
  name: string;
  kind?: string;
  customItems: CuratedRawItem[];
}

export interface CineplChannelItem {
  id: number;
  name: string;
  banner_logo: string;
  mini_logo: string;
  stream_url: string;
  direct_url: string;
  is_active: boolean;
  category: string;
  source_id: string;
  source_name: string;
  epg_id?: string;
  canonical_id: string;
  has_real_logo: boolean;
  fallback_urls?: string[];
}

export interface CineplMediaItem {
  id: number;
  title: string;
  poster: string;
  backdrop: string;
  backdrop_titled: string;
  logo: string;
  year: number | string;
  duration: number;
  rating_avg: number;
  genres: string[];
  type: 'movie' | 'series' | 'anime';
  content_type: 'movie' | 'series' | 'anime';
  quality: string;
  description: string;
  source_id: string;
  source_name: string;
  has_real_poster: boolean;
  rank?: number;
}

export interface CineplVideoSource {
  id: number;
  title: string;
  label: string;
  audio_type: string;
  quality: string;
  url: string;
  is_premium: boolean;
  locked: boolean;
}

export interface CineplEpisode {
  legacy_ids?: number[];
  id: number;
  number: number;
  title: string;
  description: string;
  thumbnail: string;
  duration: number;
  videos: CineplVideoSource[];
}

export interface CineplSeason {
  id: number;
  number: number;
  title: string;
  episodes: CineplEpisode[];
}

export interface CineplContentDetail extends CineplMediaItem {
  synopsis: string;
  videos?: CineplVideoSource[];
  seasons?: CineplSeason[];
  related?: CineplMediaItem[];
  _mobtvSlug?: string;
  _mobtvTitle?: string;
}

export interface CineplFeaturedItem {
  id: number;
  backdrop: string;
  poster: string;
  mini_logo?: string;
  video_url_web?: string;
  content: {
    id: number;
    type: 'movie' | 'series' | 'anime';
    title: string;
    description: string;
    backdrop: string;
    poster: string;
    year?: number | string;
    rating_avg?: number;
    genres?: string[];
  };
}

// Preferência editorial para lançamentos de 2026; o hero também usa o acervo quando eles faltam.
// Fonte: https://www.the-numbers.com/box-office-records/worldwide/all-movies/cumulative/released-in-2026
const MOBTV_2026_TITLES = new Set(['Devoradores de Estrelas', 'Como Roubar um Banco'].map(normalizeText));

export interface CuratedSourceMeta {
  id: string;
  name: string;
  liveCount: number;
  vodCount: number;
  remote?: boolean;
}

interface RemoteM3uPreset {
  id: string;
  name: string;
  url: string;
  isGzip?: boolean;
  maxItems?: number;
  priority: number;
}

interface MobtvHomeRailItem {
  t?: string;
  l?: string;
  u?: string;
  b?: string;
  o?: string;
  r?: number;
  slug?: string;
  type?: 'movie' | 'series';
}

interface MobtvHomeRail {
  slug: string;
  label: string;
  count: number;
  items: MobtvHomeRailItem[];
}

interface MobtvHomeJson {
  hero?: MobtvHomeRailItem[];
  rails_live?: Array<{ slug: string; label: string; items: Array<{ t?: string; l?: string; u?: string }> }>;
  rails_movies?: MobtvHomeRail[];
  rails_series?: MobtvHomeRail[];
}

interface MobtvVodRawItem {
  t?: string;
  l?: string;
  u?: string;
  b?: string;
  o?: string;
  r?: number;
  eps?: Array<{ s: number; e: number; u: string }>;
}

interface DiscoverRow {
  id: string;
  title: string;
  kind: 'movie' | 'series';
  ranked?: boolean;
  titles: Array<{ title: string; original?: string; year?: string }>;
}

const MOBTV_DATA_BASE = 'https://raw.githubusercontent.com/notfakelucas/Iptv-Brasil-2026/main/data';
const DISCOVER_URL = 'https://hypetvbr.com/api/discover';

const MOBTV_MOVIE_SLUGS = [
  { slug: 'lancamentos', label: 'Lançamentos' },
  { slug: 'acao', label: 'Ação' },
  { slug: 'animacao', label: 'Animação' },
  { slug: 'comedia', label: 'Comédia' },
  { slug: 'drama', label: 'Drama' },
  { slug: 'terror', label: 'Terror' },
  { slug: 'ficcao-cientifica', label: 'Ficção Científica' },
  { slug: 'suspense', label: 'Suspense' },
  { slug: 'nacionais', label: 'Nacionais' },
  { slug: '4k-uhd', label: '4K UHD' },
];

const MOBTV_SERIES_SLUGS = [
  { slug: 'netflix', label: 'Netflix' },
  { slug: 'amazon-prime-video', label: 'Prime Video' },
  { slug: 'disney-plus', label: 'Disney+' },
  { slug: 'max', label: 'Max' },
  { slug: 'crunchyroll', label: 'Animes' },
  { slug: 'dorama', label: 'Doramas' },
  { slug: 'novelas', label: 'Novelas' },
];

const LOCAL_FILE_SOURCES: Array<{ file: string; priority: number }> = [
  { file: 'cinepro-catalog.json', priority: 2 },
  { file: 'cinepro-intl-catalog.json', priority: 5 },
  { file: 'iptvcom-catalog.json', priority: 6 },
  { file: 'br-audited-2026.json', priority: 7 },
  { file: 'catalog.json', priority: 7 },
  { file: 'cinepro-unclassified-catalog.json', priority: 8 },
];

const REMOTE_M3U_PRESETS: RemoteM3uPreset[] = [
  {
    id: 'iptv-brasil-2026',
    name: 'IPTV Brasil 2026 (Ramys)',
    url: 'https://raw.githubusercontent.com/Ramys/Iptv-Brasil-2026/master/Canais.m3u8',
    maxItems: 700,
    priority: 3,
  },
  {
    id: 'mobtv-extra-2026',
    name: 'MobTV Extra (notfakelucas)',
    url: 'https://raw.githubusercontent.com/notfakelucas/Iptv-Brasil-2026/main/MobTV-Extra.m3u8.gz',
    isGzip: true,
    maxItems: 700,
    priority: 4,
  },
  {
    id: 'notfakelucas-canais-2026',
    name: 'Canais Brasil (notfakelucas)',
    url: 'https://raw.githubusercontent.com/notfakelucas/Iptv-Brasil-2026/main/Canais.m3u8.gz',
    isGzip: true,
    maxItems: 800,
    priority: 4,
  },
  {
    id: 'iptv-org-br',
    name: 'Canais Brasil (iptv-org)',
    url: 'https://iptv-org.github.io/iptv/countries/br.m3u',
    maxItems: 600,
    priority: 5,
  },
];

const DEAD_IMAGE_HOSTS = new Set([
  'logos.imperioapps.xyz',
  'cdnplaynewcast.fun',
  'megazord.click',
  'dns.watchplay.top',
  '136.176.65.31',
  'texprxf.shop',
  'logos.serveronline.top',
  'www.fontedecanais.bz',
  'www.fontedecanais.dev',
  'playfacil.net',
  'hy320.top',
]);

function stableNumericHash(seed: string, base: number, span: number): number {
  const digest = crypto.createHash('sha1').update(seed).digest();
  const num = digest.readUInt32BE(0);
  return base + (num % span);
}

export function cleanCategoryLabel(group?: string): string {
  if (!group || !group.trim()) return 'Geral';
  return (
    group
      .replace(/^Canais\s*\|\s*/i, '')
      .replace(/^CANAIS:\s*/i, '')
      .replace(/[\u2660-\u2667\u2B50\u2714\u2728\u26A1\u{1F300}-\u{1FAFF}]/gu, '')
      .replace(/\s+/g, ' ')
      .trim() || 'Geral'
  );
}

export function isValidMediaImageUrl(rawUrl: string | undefined): boolean {
  if (!rawUrl) return false;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('/api/channel-logo')) return false;
  if (trimmed.startsWith('/api/img?u=')) return true;
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (DEAD_IMAGE_HOSTS.has(host)) return false;
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function normalizeCineplImageUrl(
  rawUrl: string | undefined,
  title: string,
  variant: 'mini' | 'banner' | 'poster',
): string {
  const fallback = `/api/channel-logo?name=${encodeURIComponent(title)}${
    variant === 'banner' ? '&banner=1' : variant === 'poster' ? '&poster=1' : ''
  }`;

  if (!rawUrl || !rawUrl.trim()) return fallback;
  const trimmed = rawUrl.trim();
  if (trimmed.startsWith('/api/channel-logo')) {
    return variant === 'banner' && !trimmed.includes('banner=')
      ? `${trimmed}&banner=1`
      : variant === 'poster' && !trimmed.includes('poster=')
        ? `${trimmed}&poster=1`
        : trimmed;
  }
  if (trimmed.startsWith('/api/img?u=')) {
    return trimmed;
  }

  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (DEAD_IMAGE_HOSTS.has(host)) return fallback;
    if (parsed.protocol === 'http:' || host === 'i.imgur.com' || host === 'imgur.com') {
      return `/api/img?u=${encodeURIComponent(trimmed)}`;
    }
    if (parsed.protocol === 'https:') return trimmed;
  } catch {
    return fallback;
  }
  return fallback;
}

export function toProxiedPlayableUrl(rawUrl: string): string {
  const direct = unwrapProxyStreamUrl(rawUrl);
  if (!direct) return '';
  return `/api/proxy-stream?url=${encodeURIComponent(direct)}`;
}

export function inferQualityTag(name: string): string {
  if (/\b(4k|2160p|uhd)\b/i.test(name)) return '4K';
  if (/\b(1080p|fhd|full\s*hd)\b/i.test(name)) return 'FHD';
  if (/\b(720p|hd)\b/i.test(name)) return 'HD';
  return 'HD';
}

export function inferYear(rawName: string, infoYear?: string | number): number {
  if (infoYear) {
    const parsed = Number(infoYear);
    if (Number.isFinite(parsed) && parsed >= 1920 && parsed <= 2030) return parsed;
  }
  const m = rawName.match(/\((19\d{2}|20[0-3]\d)\)/);
  return m ? Number(m[1]) : 2025;
}

export function cleanDisplayTitle(raw: string): string {
  return (
    raw
      .replace(/>\s*\((?:19|20)\d{2}\).*$/i, '')
      .replace(/\bTRAILER(?:\s+EM\s+BREVE)?\b/gi, '')
      .replace(/\[(?:L|D|HDR|4K|FHD|HD|SD|LEG|DUB|CAM)\]/gi, '')
      .replace(/\[(?:Lançamento|Lancamento)\]/gi, '')
      .replace(/\s+/g, ' ')
      .trim() || raw
  );
}

export function getCanonicalVodBase(kind: 'movie' | 'series' | 'anime', rawName: string): string {
  const base = normalizeText(stripQualityTags(cleanMediaTitle(cleanDisplayTitle(rawName))));
  const kindGroup = kind === 'movie' ? 'movie' : 'series';
  return `${kindGroup}:${base}`;
}

export function getCanonicalChannelKey(name: string, epgId?: string): string {
  if (epgId && epgId.trim()) return `live:epg:${epgId.trim().toLowerCase()}`;
  return `live:${normalizeText(stripQualityTags(cleanMediaTitle(name)))}`;
}

export function parseM3uText(text: string, sourceId: string, sourceName: string, maxItems = 700): CuratedRawItem[] {
  const items: CuratedRawItem[] = [];
  const lines = text.split(/\r?\n/);
  let currentMeta: {
    name: string;
    group: string;
    logo?: string;
    tvgId?: string;
  } | null = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    if (line.startsWith('#EXTINF:')) {
      const commaIdx = line.indexOf(',');
      const attrsPart = commaIdx >= 0 ? line.slice(0, commaIdx) : line;
      const name = (commaIdx >= 0 ? line.slice(commaIdx + 1) : 'Canal ao vivo').trim();
      const attr = (key: string) => {
        const m = attrsPart.match(new RegExp(`${key}="([^"]*)"`, 'i'));
        return m ? m[1].trim() : undefined;
      };
      currentMeta = {
        name: name || attr('tvg-name') || 'Canal',
        group: attr('group-title') || 'Canais',
        logo: attr('tvg-logo') || undefined,
        tvgId: attr('tvg-id') || undefined,
      };
      continue;
    }

    if (line.startsWith('#')) continue;

    if (/^https?:\/\//i.test(line) && currentMeta) {
      const lowerUrl = line.toLowerCase();
      if (lowerUrl.includes('/movie/') || /\.(mp4|mkv|avi)(\?|$)/i.test(lowerUrl)) {
        const hashId = crypto.createHash('sha1').update(`${sourceId}:movie:${currentMeta.name}:${line}`).digest('hex').slice(0, 16);
        items.push({
          id: hashId,
          kind: 'movie',
          name: currentMeta.name,
          group: currentMeta.group,
          logo: currentMeta.logo,
          sourceId,
          sourceName,
          canonicalId: getCanonicalVodBase('movie', currentMeta.name),
          play: { url: line, title: currentMeta.name, subtitle: currentMeta.group, live: false, kind: 'movie' },
        });
      } else {
        const hashId = crypto.createHash('sha1').update(`${sourceId}:live:${currentMeta.name}:${line}`).digest('hex').slice(0, 16);
        items.push({
          id: hashId,
          kind: 'live',
          name: currentMeta.name,
          group: currentMeta.group,
          logo: currentMeta.logo,
          epgChannelId: currentMeta.tvgId,
          sourceId,
          sourceName,
          canonicalId: getCanonicalChannelKey(currentMeta.name, currentMeta.tvgId),
          play: { url: line, title: currentMeta.name, subtitle: currentMeta.group, live: true, kind: 'live' },
        });
      }
      currentMeta = null;
      if (items.length >= maxItems) break;
    }
  }
  return items;
}


export class CuratedCatalogStore {
  private channels: CineplChannelItem[] = [];
  private uniqueChannels: CineplChannelItem[] = [];
  private uniqueChannelByCanon = new Map<string, CineplChannelItem>();
  private vods: CineplContentDetail[] = [];
  private vodById = new Map<number, CineplContentDetail>();
  private vodByCanon = new Map<string, CineplContentDetail>();
  private episodeVideoMap = new Map<number, { url: string; title: string }>();
  private episodeVideosByEpId = new Map<number, CineplVideoSource[]>();
  private sourcesMap = new Map<string, CuratedSourceMeta>();
  private heroSeeds: CineplContentDetail[] = [];
  private discoverRows: DiscoverRow[] = [];
  private mobtvRailsMovies: Array<{ title: string; items: CineplContentDetail[] }> = [];
  private mobtvRailsSeries: Array<{ title: string; items: CineplContentDetail[] }> = [];
  private mobtvSeriesSlugCache = new Map<string, MobtvVodRawItem[]>();
  private usedIds = new Set<number>();
  private logoIndex: ChannelLogoIndex | null = null;
  private initialized = false;
  private initPromise: Promise<void> | null = null;
  private remotePromise: Promise<void> | null = null;
  private remoteLoaded = false;
  private remoteRetryAt = 0;
  private completedRemoteTasks = new Set<string>();
  private failedRemoteTasks = new Set<string>();
  private initialHomeLoaded = false;

  getRemoteStatus() {
    return { loading: Boolean(this.remotePromise), complete: this.remoteLoaded, revision: this.completedRemoteTasks.size, retryAt: this.remoteRetryAt, failedSources: [...this.failedRemoteTasks] };
  }

  async waitForRemotePresets(timeoutMs = 7000): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([this.ensureRemotePresetsLoaded(), new Promise<void>((resolve) => { timer = setTimeout(resolve, timeoutMs); })]);
    } finally {
      clearTimeout(timer);
    }
  }

  private async runRemoteTask(key: string, task: () => Promise<boolean>): Promise<boolean> {
    if (this.completedRemoteTasks.has(key)) return true;
    let succeeded = false;
    try { succeeded = await task(); } catch { /* Preserve successful sources for the next retry. */ }
    if (succeeded) {
      this.completedRemoteTasks.add(key);
      this.failedRemoteTasks.delete(key);
    } else this.failedRemoteTasks.add(key);
    return succeeded;
  }

  constructor(private readonly projectRoot: string) {}

  private allocId(seed: string, base: number): number {
    let id = stableNumericHash(seed, base, 900_000);
    while (this.usedIds.has(id)) id++;
    this.usedIds.add(id);
    return id;
  }

  private async resolveCatalogPath(filename: string): Promise<string | null> {
    const candidates = [
      path.join(this.projectRoot, 'data', 'curated', filename),
      path.resolve(this.projectRoot, '..', '.cache', 'iptv-audit', filename),
    ];
    for (const candidate of candidates) {
      try {
        await fs.access(candidate);
        return candidate;
      } catch {
        // try next
      }
    }
    return null;
  }

  async ensureLoaded(): Promise<void> {
    if (this.initialized) return;
    if (this.initPromise) return this.initPromise;

    this.initPromise = (async () => {
      this.logoIndex = await loadChannelLogoIndex(this.projectRoot);

      // 1. Load MobTV TMDB-rich home + discover + local curated lists concurrently!
      const [mobtvHome, discoverPayload, localFiles] = await Promise.all([
        this.fetchMobtvJson<MobtvHomeJson>('home.json'),
        this.fetchJsonUrl<{ rows?: DiscoverRow[] }>(DISCOVER_URL),
        this.readLocalCuratedFiles(),
      ]);

      if (discoverPayload?.rows && Array.isArray(discoverPayload.rows)) {
        this.discoverRows = discoverPayload.rows;
      }

      if (mobtvHome) {
        this.ingestMobtvHomeVodOnly(mobtvHome);
      }

      const sortedLocals = localFiles.sort((a, b) => a.priority - b.priority);
      for (const { list } of sortedLocals) {
        this.ingestRawList(list, false);
      }

      if (mobtvHome) {
        this.ingestMobtvHomeLiveOnly(mobtvHome);
        this.initialHomeLoaded = true;
      }

      this.initialized = true;
      // 2. Load remaining MobTV categories, remote GitHub M3U/M3U.GZ lists & AniList enrichments cleanly
      void this.ensureRemotePresetsLoaded();
    })();

    return this.initPromise;
  }

  private async fetchJsonUrl<T>(url: string, timeoutMs = 8000): Promise<T | null> {
    const bytes = await fetchRemoteBytes(url, timeoutMs);
    if (!bytes) return null;
    try {
      return JSON.parse(bytes.toString('utf8')) as T;
    } catch {
      return null;
    }
  }

  private async fetchMobtvJson<T>(relPath: string): Promise<T | null> {
    return this.fetchJsonUrl<T>(`${MOBTV_DATA_BASE}/${relPath}`, 9000);
  }

  private async readLocalCuratedFiles(): Promise<Array<{ list: CuratedListFile; priority: number }>> {
    const loaded: Array<{ list: CuratedListFile; priority: number }> = [];
    for (const src of LOCAL_FILE_SOURCES) {
      const filePath = await this.resolveCatalogPath(src.file);
      if (!filePath) continue;
      try {
        const raw = await fs.readFile(filePath, 'utf8');
        const parsed = JSON.parse(raw) as CuratedListFile;
        if (parsed && Array.isArray(parsed.customItems)) {
          loaded.push({ list: parsed, priority: src.priority });
        }
      } catch {
        // skip malformed
      }
    }
    return loaded;
  }

  private ingestMobtvVodRecord(
    rec: MobtvHomeRailItem | MobtvVodRawItem,
    kind: 'movie' | 'series',
    genreLabel: string,
    mobtvSlug?: string,
  ): CineplContentDetail | null {
    const rawName = String(rec.t || '').trim();
    if (!rawName) return null;
    const displayTitle = cleanDisplayTitle(rawName);
    const known2026Release = MOBTV_2026_TITLES.has(normalizeText(displayTitle));
    const canonBase = getCanonicalVodBase(kind, displayTitle);
    const isAnime = /anime|crunchyroll|anima[cç][aã]o/i.test(genreLabel);
    const resolvedType: 'movie' | 'series' | 'anime' = isAnime && kind === 'series' ? 'anime' : kind;

    const rawPoster = isValidMediaImageUrl(rec.l) ? rec.l : undefined;
    const rawBackdrop = isValidMediaImageUrl(rec.b) ? rec.b : rawPoster;
    const poster = normalizeCineplImageUrl(rawPoster, displayTitle, 'poster');
    const backdrop = normalizeCineplImageUrl(rawBackdrop, displayTitle, 'banner');
    const hasRealPoster = Boolean(rawPoster);
    const plot = String(rec.o || '').trim();
    const rating = Number(rec.r) || 7.6;

    const sourceId = 'mobtv-vod-2026';
    const sourceName = 'Catálogo Brasil 2026 (TMDB)';

    const existing = this.vodByCanon.get(canonBase);
    if (existing) {
      if (known2026Release) existing.year = 2026;
      if (hasRealPoster && (!existing.has_real_poster || existing.poster.includes('L89LBAz.png'))) {
        existing.poster = poster;
        existing.backdrop = backdrop;
        existing.backdrop_titled = backdrop;
        existing.has_real_poster = true;
      }
      if (plot && existing.description.includes('Disponível no acervo curado')) {
        existing.description = plot;
        existing.synopsis = plot;
      }
      if (rating > 0 && (!existing.rating_avg || existing.rating_avg === 7.8 || existing.rating_avg === 8.3)) {
        existing.rating_avg = rating;
      }
      if (mobtvSlug && !existing._mobtvSlug) {
        existing._mobtvSlug = mobtvSlug;
        existing._mobtvTitle = rawName;
      }
      if (kind === 'movie' && rec.u && /^https?:\/\//i.test(rec.u)) {
        const proxied = toProxiedPlayableUrl(rec.u);
        existing.videos = existing.videos || [];
        if (!existing.videos.some((v) => v.url === proxied)) {
          const vidId = this.allocId(`${sourceId}:vid:${displayTitle}:${rec.u}`, 9_800_000);
          existing.videos.unshift({
            id: vidId,
            title: `${sourceName} (${inferQualityTag(rawName)})`,
            label: sourceName,
            audio_type: 'dubbed',
            quality: inferQualityTag(rawName),
            url: proxied,
            is_premium: false,
            locked: false,
          });
          this.episodeVideoMap.set(vidId, { url: proxied, title: displayTitle });
        }
      }
      return existing;
    }

    const id = this.allocId(
      `${sourceId}:${resolvedType}:${displayTitle}`,
      resolvedType === 'movie' ? 9_400_000 : 9_600_000,
    );

    const detail: CineplContentDetail = {
      id,
      title: displayTitle,
      poster,
      backdrop,
      backdrop_titled: backdrop,
      logo: '',
      year: known2026Release ? 2026 : inferYear(rawName),
      duration: kind === 'movie' ? 110 : 45,
      rating_avg: rating,
      genres: [genreLabel],
      type: resolvedType,
      content_type: resolvedType,
      quality: inferQualityTag(rawName),
      description: plot || `${displayTitle} — ${genreLabel}.`,
      synopsis: plot || `${displayTitle} — ${genreLabel}.`,
      source_id: sourceId,
      source_name: sourceName,
      has_real_poster: hasRealPoster,
      _mobtvSlug: mobtvSlug,
      _mobtvTitle: rawName,
    };

    if (kind === 'movie' && rec.u && /^https?:\/\//i.test(rec.u)) {
      const proxied = toProxiedPlayableUrl(rec.u);
      const vidId = this.allocId(`${sourceId}:vid:${displayTitle}:${rec.u}`, 9_800_000);
      detail.videos = [
        {
          id: vidId,
          title: `${sourceName} (${inferQualityTag(rawName)})`,
          label: sourceName,
          audio_type: 'dubbed',
          quality: inferQualityTag(rawName),
          url: proxied,
          is_premium: false,
          locked: false,
        },
      ];
      this.episodeVideoMap.set(vidId, { url: proxied, title: displayTitle });
    } else if (kind === 'series') {
      detail.seasons = [];
      if ('eps' in rec && Array.isArray(rec.eps) && rec.eps.length > 0) {
        this.attachMobtvEpisodes(detail, rec.eps);
      }
    }

    this.vodByCanon.set(canonBase, detail);
    this.vods.push(detail);
    this.vodById.set(id, detail);
    return detail;
  }

  private attachMobtvEpisodes(
    detail: CineplContentDetail,
    eps: Array<{ s: number; e: number; u: string }>,
  ): void {
    const seasonMap = new Map<number, CineplSeason>();
    for (const s of detail.seasons || []) seasonMap.set(s.number, s);

    for (const ep of eps) {
      if (!ep.u || !/^https?:\/\//i.test(ep.u)) continue;
      const sNum = Number(ep.s) || 1;
      const eNum = Number(ep.e) || 1;
      let season = seasonMap.get(sNum);
      if (!season) {
        season = {
          id: this.allocId(`${detail.id}:s:${sNum}`, 9_700_000),
          number: sNum,
          title: `Temporada ${sNum}`,
          episodes: [],
        };
        seasonMap.set(sNum, season);
      }
      const proxied = toProxiedPlayableUrl(ep.u);
      const vidId = this.allocId(`${detail.id}:s${sNum}e${eNum}:${ep.u}`, 9_900_000);
      const epId = this.allocId(`${detail.id}:ep:${sNum}:${eNum}`, 9_750_000);
      const vSrc: CineplVideoSource = {
        id: vidId,
        title: `${detail.source_name} (HD)`,
        label: detail.source_name,
        audio_type: 'dubbed',
        quality: 'HD',
        url: proxied,
        is_premium: false,
        locked: false,
      };
      this.episodeVideoMap.set(vidId, { url: proxied, title: `${detail.title} T${sNum} · Ep. ${eNum}` });
      const existingEp = season.episodes.find((item) => item.number === eNum);
      if (existingEp) {
        if (!existingEp.videos.some((v) => v.url === proxied)) existingEp.videos.unshift(vSrc);
        this.episodeVideosByEpId.set(existingEp.id, existingEp.videos);
      } else {
        const newEp: CineplEpisode = {
          id: epId,
          number: eNum,
          title: `Episódio ${eNum}`,
          description: `${detail.title} — Temporada ${sNum}, Episódio ${eNum}`,
          thumbnail: detail.backdrop,
          duration: 42,
          videos: [vSrc],
        };
        season.episodes.push(newEp);
        this.episodeVideosByEpId.set(epId, newEp.videos);
      }
    }

    detail.seasons = Array.from(seasonMap.values())
      .sort((a, b) => a.number - b.number)
      .map((s) => ({ ...s, episodes: s.episodes.sort((a, b) => a.number - b.number) }));
  }

  private ingestMobtvHomeVodOnly(home: MobtvHomeJson): void {
    let heroCount = 0;
    for (const h of home.hero || []) {
      const kind = h.type === 'series' ? 'series' : 'movie';
      const detail = this.ingestMobtvVodRecord(h, kind, 'Lançamentos', h.slug);
      if (detail && detail.has_real_poster) {
        this.heroSeeds.push(detail);
        heroCount++;
      }
    }

    for (const rail of home.rails_movies || []) {
      const items: CineplContentDetail[] = [];
      for (const it of rail.items || []) {
        const d = this.ingestMobtvVodRecord(it, 'movie', rail.label, rail.slug);
        if (d && d.has_real_poster) items.push(d);
      }
      if (items.length > 0) this.mobtvRailsMovies.push({ title: rail.label, items });
    }

    for (const rail of home.rails_series || []) {
      const items: CineplContentDetail[] = [];
      for (const it of rail.items || []) {
        const d = this.ingestMobtvVodRecord(it, 'series', rail.label, rail.slug);
        if (d && d.has_real_poster) items.push(d);
      }
      if (items.length > 0) this.mobtvRailsSeries.push({ title: rail.label, items });
    }

    if (heroCount > 0 || this.mobtvRailsMovies.length > 0) {
      this.sourcesMap.set('mobtv-vod-2026', {
        id: 'mobtv-vod-2026',
        name: 'Catálogo Brasil 2026 (TMDB)',
        liveCount: 0,
        vodCount: this.vods.filter((v) => v.source_id === 'mobtv-vod-2026').length,
        remote: true,
      });
    }
  }

  private ingestMobtvHomeLiveOnly(home: MobtvHomeJson): void {
    for (const rail of home.rails_live || []) {
      for (const ch of rail.items || []) {
        if (!ch.t || !ch.u || !/^https?:\/\//i.test(ch.u)) continue;
        this.addLiveChannel({
          id: crypto.createHash('sha1').update(`mobtv-live:${ch.t}:${ch.u}`).digest('hex').slice(0, 16),
          kind: 'live',
          name: ch.t,
          group: cleanCategoryLabel(rail.label),
          logo: ch.l,
          sourceId: 'mobtv-live-2026',
          sourceName: 'MobTV · Canais Brasil',
          play: { url: ch.u, title: ch.t, subtitle: cleanCategoryLabel(rail.label), live: true, kind: 'live' },
        }, true);
      }
    }
  }

  private resolveChannelImages(rawLogo: string | undefined, name: string): { mini: string; banner: string; real: boolean } {
    if (isValidMediaImageUrl(rawLogo)) {
      return {
        mini: normalizeCineplImageUrl(rawLogo, name, 'mini'),
        banner: normalizeCineplImageUrl(rawLogo, name, 'banner'),
        real: true,
      };
    }
    const official = this.logoIndex ? findChannelLogoUrl(this.logoIndex, name) : null;
    if (official) {
      return {
        mini: normalizeCineplImageUrl(official, name, 'mini'),
        banner: normalizeCineplImageUrl(official, name, 'banner'),
        real: true,
      };
    }
    return {
      mini: `/api/channel-logo?name=${encodeURIComponent(name)}`,
      banner: `/api/channel-logo?name=${encodeURIComponent(name)}&banner=1`,
      real: false,
    };
  }

  private addLiveChannel(raw: CuratedRawItem, remote?: boolean): boolean {
    if (!raw.play?.url) return false;
    const directUrl = unwrapProxyStreamUrl(raw.play.url);
    if (!/^https?:\/\//i.test(directUrl)) return false;

    const listId = raw.sourceId || 'curated';
    const listName = raw.sourceName || listId;
    const category = cleanCategoryLabel(raw.group || raw.categoryId);
    const canon = getCanonicalChannelKey(raw.name, raw.epgChannelId);
    const id = this.allocId(`${listId}:live:${raw.id}:${directUrl}`, 9_000_000);
    const imgs = this.resolveChannelImages(raw.logo || raw.play.logo, raw.name);

    const ch: CineplChannelItem = {
      id,
      name: raw.name,
      mini_logo: imgs.mini,
      banner_logo: imgs.banner,
      stream_url: toProxiedPlayableUrl(directUrl),
      direct_url: directUrl,
      is_active: true,
      category,
      source_id: listId,
      source_name: listName,
      epg_id: raw.epgChannelId,
      canonical_id: canon,
      has_real_logo: imgs.real,
      fallback_urls: [],
    };

    this.channels.push(ch);
    const primary = this.uniqueChannelByCanon.get(canon);
    if (!primary) {
      this.uniqueChannelByCanon.set(canon, ch);
      this.uniqueChannels.push(ch);
    } else if (
      ch.stream_url !== primary.stream_url &&
      !/\b(h\.?265|hevc)\b/i.test(ch.name) &&
      (primary.fallback_urls?.length ?? 0) < 4 &&
      !primary.fallback_urls?.includes(ch.stream_url)
    ) {
      primary.fallback_urls = primary.fallback_urls || [];
      primary.fallback_urls.push(ch.stream_url);
    }

    const meta = this.sourcesMap.get(listId) || {
      id: listId,
      name: listName,
      liveCount: 0,
      vodCount: 0,
      remote,
    };
    meta.liveCount++;
    this.sourcesMap.set(listId, meta);
    return true;
  }

  private ingestVodRawItem(raw: CuratedRawItem): boolean {
    const listId = raw.sourceId || 'curated';
    const listName = raw.sourceName || listId;
    const displayTitle = cleanDisplayTitle(raw.name);
    const category = cleanCategoryLabel(raw.group || raw.categoryId);
    // Some imported movie entries are trailers and should not appear as full films.
    if (raw.kind === 'movie' && /\btrailer\b|\bem breve\b/i.test(raw.name)) return false;
    const genres = raw.info?.genres?.length ? raw.info.genres.map(cleanCategoryLabel) : [category];
    const kind = raw.kind === 'series' ? 'series' : 'movie';
    const canonBase = getCanonicalVodBase(kind, displayTitle);

    const rawPosterUrl = [raw.info?.poster, raw.logo, raw.play?.logo].find((u) => isValidMediaImageUrl(u));
    const rawBackdropUrl = isValidMediaImageUrl(raw.info?.backdrop) ? raw.info?.backdrop : rawPosterUrl;
    const hasRealPoster = Boolean(rawPosterUrl);

    if (raw.kind === 'movie') {
      const directUrl = unwrapProxyStreamUrl(raw.play?.url);
      if (!/^https?:\/\//i.test(directUrl)) return false;

      const proxied = toProxiedPlayableUrl(directUrl);
      const vidId = this.allocId(`${listId}:vid:${raw.id}:${directUrl}`, 9_800_000);
      const vSrc: CineplVideoSource = {
        id: vidId,
        title: `${listName} (${inferQualityTag(raw.name)})`,
        label: listName,
        audio_type: /dublad/i.test(`${raw.name} ${category}`) ? 'dubbed' : 'subtitled',
        quality: inferQualityTag(raw.name),
        url: proxied,
        is_premium: false,
        locked: false,
      };
      this.episodeVideoMap.set(vidId, { url: proxied, title: displayTitle });

      const existing = this.vodByCanon.get(canonBase);
      if (existing) {
        if (!existing.has_real_poster && hasRealPoster && rawPosterUrl) {
          existing.poster = normalizeCineplImageUrl(rawPosterUrl, displayTitle, 'poster');
          existing.backdrop = normalizeCineplImageUrl(rawBackdropUrl, displayTitle, 'banner');
          existing.backdrop_titled = existing.backdrop;
          existing.has_real_poster = true;
        }
        existing.videos = existing.videos || [];
        if (!existing.videos.some((v) => v.url === proxied)) existing.videos.push(vSrc);
        return false;
      }

      const id = this.allocId(`${listId}:movie:${raw.id}:${displayTitle}`, 9_400_000);
      const poster = normalizeCineplImageUrl(rawPosterUrl, displayTitle, 'poster');
      const backdrop = normalizeCineplImageUrl(rawBackdropUrl, displayTitle, 'banner');
      const detail: CineplContentDetail = {
        id,
        title: displayTitle,
        poster,
        backdrop,
        backdrop_titled: backdrop,
        logo: '',
        year: inferYear(raw.name, raw.info?.year),
        duration: 105,
        rating_avg: Number(raw.info?.rating) || 7.6,
        genres,
        type: 'movie',
        content_type: 'movie',
        quality: inferQualityTag(raw.name),
        description: raw.info?.plot || `${displayTitle} — Disponível no acervo curado (${listName}).`,
        synopsis: raw.info?.plot || `${displayTitle} — Disponível no acervo curado (${listName}).`,
        source_id: listId,
        source_name: listName,
        has_real_poster: hasRealPoster,
        videos: [vSrc],
      };
      this.vodByCanon.set(canonBase, detail);
      this.vods.push(detail);
      this.vodById.set(id, detail);
      return true;
    }

    if (raw.kind === 'series' && Array.isArray(raw.episodes) && raw.episodes.length > 0) {
      let detail = this.vodByCanon.get(canonBase);
      if (!detail) {
        const id = this.allocId(`${listId}:series:${raw.id}:${displayTitle}`, 9_600_000);
        const poster = normalizeCineplImageUrl(rawPosterUrl, displayTitle, 'poster');
        const backdrop = normalizeCineplImageUrl(rawBackdropUrl, displayTitle, 'banner');
        detail = {
          id,
          title: displayTitle,
          poster,
          backdrop,
          backdrop_titled: backdrop,
          logo: '',
          year: inferYear(raw.name, raw.info?.year),
          duration: 45,
          rating_avg: Number(raw.info?.rating) || 8.2,
          genres,
          type: 'series',
          content_type: 'series',
          quality: 'HD',
          description: raw.info?.plot || `${displayTitle} — Série do acervo curado (${listName}).`,
          synopsis: raw.info?.plot || `${displayTitle} — Série do acervo curado (${listName}).`,
          source_id: listId,
          source_name: listName,
          has_real_poster: hasRealPoster,
          seasons: [],
        };
        this.vodByCanon.set(canonBase, detail);
        this.vods.push(detail);
        this.vodById.set(id, detail);
      }

      const seasonMap = new Map<number, CineplSeason>();
      for (const s of detail.seasons || []) seasonMap.set(s.number, s);
      for (const ep of raw.episodes) {
        const directUrl = unwrapProxyStreamUrl(ep.play?.url);
        if (!/^https?:\/\//i.test(directUrl)) continue;
        const sNum = Number(ep.season) || 1;
        const eNum = Number(ep.episode) || 1;
        let season = seasonMap.get(sNum);
        if (!season) {
          season = {
            id: this.allocId(`${detail.id}:s:${sNum}`, 9_700_000),
            number: sNum,
            title: `Temporada ${sNum}`,
            episodes: [],
          };
          seasonMap.set(sNum, season);
        }
        const proxied = toProxiedPlayableUrl(directUrl);
        const vidId = this.allocId(`${detail.id}:s${sNum}e${eNum}:${directUrl}`, 9_900_000);
        const epId = this.allocId(`${detail.id}:ep:${sNum}:${eNum}`, 9_750_000);
        const vSrc: CineplVideoSource = {
          id: vidId,
          title: `${listName} (${inferQualityTag(ep.title || '')})`,
          label: listName,
          audio_type: /dublad/i.test(`${raw.name} ${category}`) ? 'dubbed' : 'subtitled',
          quality: 'HD',
          url: proxied,
          is_premium: false,
          locked: false,
        };
        this.episodeVideoMap.set(vidId, { url: proxied, title: `${displayTitle} T${sNum} · Ep. ${eNum}` });
        const existingEp = season.episodes.find((e) => e.number === eNum);
        if (existingEp) {
          if (!existingEp.videos.some((v) => v.url === proxied)) existingEp.videos.push(vSrc);
          this.episodeVideosByEpId.set(existingEp.id, existingEp.videos);
        } else {
          const newEp: CineplEpisode = {
            id: epId,
            number: eNum,
            title: ep.title || `Episódio ${eNum}`,
            description: `${displayTitle} — Temporada ${sNum}, Episódio ${eNum}`,
            thumbnail: detail.backdrop,
            duration: 42,
            videos: [vSrc],
          };
          season.episodes.push(newEp);
          this.episodeVideosByEpId.set(epId, newEp.videos);
        }
      }
      detail.seasons = Array.from(seasonMap.values())
        .sort((a, b) => a.number - b.number)
        .map((s) => ({ ...s, episodes: s.episodes.sort((a, b) => a.number - b.number) }));
      return true;
    }

    return false;
  }

  private ingestRawList(list: CuratedListFile, remote: boolean): void {
    const listId = list.id || 'curated';
    const listName = list.name || listId;
    const meta = this.sourcesMap.get(listId) || {
      id: listId,
      name: listName,
      liveCount: 0,
      vodCount: 0,
      remote,
    };
    this.sourcesMap.set(listId, meta);

    for (const raw of list.customItems) {
      const normalizedRaw = { ...raw, sourceId: listId, sourceName: listName };
      if (raw.kind === 'live') {
        this.addLiveChannel(normalizedRaw, remote);
      } else {
        if (this.ingestVodRawItem(normalizedRaw)) {
          meta.vodCount++;
        }
      }
    }
  }

  async ensureRemotePresetsLoaded(): Promise<void> {
    if (this.remoteLoaded || Date.now() < this.remoteRetryAt) return;
    if (this.remotePromise) return this.remotePromise;

    this.remotePromise = (async () => {
      await this.ensureLoaded();

      // The public MobTV index contains more categories than the original home rails.
      const recoveryTasks = [
        this.runRemoteTask('home', async () => {
          if (this.initialHomeLoaded) return true;
          const home = await this.fetchMobtvJson<MobtvHomeJson>('home.json');
          if (!home) return false;
          this.ingestMobtvHomeVodOnly(home);
          this.ingestMobtvHomeLiveOnly(home);
          this.initialHomeLoaded = true;
          return true;
        }),
        this.runRemoteTask('discover', async () => {
          if (this.discoverRows.length) return true;
          const payload = await this.fetchJsonUrl<{ rows?: DiscoverRow[] }>(DISCOVER_URL);
          if (!Array.isArray(payload?.rows)) return false;
          this.discoverRows = payload.rows;
          return true;
        }),
      ];
      const catalogIndexPromise = this.fetchMobtvJson<{
        movies?: Array<{ slug: string; label: string }>;
        series?: Array<{ slug: string; label: string }>;
      }>('catalog.json');

      // Fetch CapivaraTV's exact remote M3U presets + full MobTV categories concurrently
      const m3uTasks = [...REMOTE_M3U_PRESETS]
        .sort((a, b) => a.priority - b.priority)
        .map((preset) => this.runRemoteTask(preset.id, async () => {
          const arrayBuf = await fetchRemoteBytes(preset.url, 10_000);
          if (!arrayBuf) return false;
          const isGz = preset.isGzip || (arrayBuf.length >= 2 && arrayBuf[0] === 0x1f && arrayBuf[1] === 0x8b);
          const rawBuf = isGz
            ? zlib.gunzipSync(arrayBuf, { maxOutputLength: 40 * 1024 * 1024 })
            : arrayBuf;
          const items = parseM3uText(rawBuf.toString('utf8'), preset.id, preset.name, preset.maxItems ?? 700);
          if (items.length > 0) {
            this.ingestRawList({ id: preset.id, name: preset.name, kind: 'remote-m3u', customItems: items }, true);
          }
          return items.length > 0;
        }));

      const catalogIndex = await catalogIndexPromise;
      const validCategory = (cat: { slug: string; label: string }) => /^[a-z0-9-]+$/.test(cat.slug) && Boolean(cat.label);
      const indexedMovies = catalogIndex?.movies?.filter(validCategory);
      const indexedSeries = catalogIndex?.series?.filter(validCategory);
      const movieCategories = indexedMovies?.length ? indexedMovies : MOBTV_MOVIE_SLUGS;
      const seriesCategories = indexedSeries?.length ? indexedSeries : MOBTV_SERIES_SLUGS;

      const mobtvMovieTasks = movieCategories.map((cat) => this.runRemoteTask(`movies/${cat.slug}`, async () => {
        const rows = await this.fetchMobtvJson<MobtvVodRawItem[]>(`movies/${cat.slug}.json`);
        if (!Array.isArray(rows)) return false;
        for (const row of rows) {
          this.ingestMobtvVodRecord(row, 'movie', cat.label, cat.slug);
        }
        return true;
      }));

      const mobtvSeriesTasks = seriesCategories.map((cat) => this.runRemoteTask(`series/${cat.slug}`, async () => {
        const rows = await this.fetchMobtvJson<MobtvVodRawItem[]>(`series/${cat.slug}.json`);
        if (!Array.isArray(rows)) return false;
        this.mobtvSeriesSlugCache.set(cat.slug, rows);
        for (const row of rows) {
          this.ingestMobtvVodRecord(row, 'series', cat.label, cat.slug);
        }
        return true;
      }));

      const results = await Promise.all([...recoveryTasks, ...m3uTasks, ...mobtvMovieTasks, ...mobtvSeriesTasks]);

      // Update mobtv-vod-2026 count & enrich Avatar/Animes without cover via AniList
      const mobtvMeta = this.sourcesMap.get('mobtv-vod-2026');
      if (mobtvMeta) {
        mobtvMeta.vodCount = this.vods.filter((v) => v.source_id === 'mobtv-vod-2026').length;
      }
      this.remoteLoaded = Boolean(catalogIndex) && results.every(Boolean);
      this.remoteRetryAt = this.remoteLoaded ? 0 : Date.now() + 30_000;
      void this.enrichMissingAnimeCovers();
    })().catch(() => {
      this.remoteRetryAt = Date.now() + 30_000;
    }).finally(() => {
      this.remotePromise = null;
    });

    return this.remotePromise;
  }

  private async enrichMissingAnimeCovers(): Promise<void> {
    const candidates = this.vods
      .filter((v) => !v.has_real_poster && (v.type === 'series' || v.type === 'anime'))
      .slice(0, 6);

    for (const item of candidates) {
      try {
        const resp = await fetch('https://graphql.anilist.co', {
          method: 'POST',
          signal: AbortSignal.timeout(4500),
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({
            query: `query ($search: String) { Media(search: $search, type: ANIME) { title { romaji english } coverImage { extraLarge large } bannerImage averageScore description(asHtml: false) seasonYear } }`,
            variables: { search: stripQualityTags(item.title) },
          }),
        });
        if (!resp.ok) continue;
        const json = (await resp.json()) as {
          data?: {
            Media?: {
              coverImage?: { extraLarge?: string; large?: string };
              bannerImage?: string;
              averageScore?: number;
              description?: string;
              seasonYear?: number;
            };
          };
        };
        const media = json?.data?.Media;
        const cover = media?.coverImage?.extraLarge || media?.coverImage?.large;
        if (cover) {
          item.poster = cover;
          item.backdrop = media?.bannerImage || cover;
          item.backdrop_titled = item.backdrop;
          item.has_real_poster = true;
          if (media?.averageScore) item.rating_avg = Number((media.averageScore / 10).toFixed(1));
          if (media?.seasonYear) item.year = media.seasonYear;
          if (media?.description) {
            const cleanDesc = media.description.replace(/<[^>]+>/g, '').trim();
            item.description = cleanDesc;
            item.synopsis = cleanDesc;
          }
        }
      } catch {
        // ignore AniList fallback timeout
      }
    }
  }

  getSources(): CuratedSourceMeta[] {
    return Array.from(this.sourcesMap.values());
  }

  queryChannels(opts?: {
    source?: string;
    category?: string;
    q?: string;
    page?: number;
    perPage?: number;
  }) {
    const sourceFilter = opts?.source?.trim() || '';
    const categoryFilter = opts?.category?.trim() || '';
    const q = opts?.q ? normalizeText(opts.q) : '';

    const pool =
      sourceFilter && sourceFilter !== 'all'
        ? this.channels.filter((c) => c.source_id === sourceFilter)
        : this.uniqueChannels;

    const categorySet = new Set<string>();
    for (const c of pool) {
      if (c.category) categorySet.add(c.category);
    }

    let filtered = pool;
    if (categoryFilter && categoryFilter !== 'all') {
      filtered = filtered.filter((c) => c.category.toLowerCase() === categoryFilter.toLowerCase());
    }
    if (q) {
      filtered = filtered.filter(
        (c) => normalizeText(c.name).includes(q) || normalizeText(c.category).includes(q),
      );
    }

    // Prioritize browser-playable HLS/H.264 channels with official logos before H.265 streams
    const scoreCh = (c: CineplChannelItem): number => {
      let s = c.has_real_logo ? 10 : 0;
      if (c.source_id === 'cinepro-br-audited-2026') s += 8;
      if (/\.m3u8?(?:$|\?)/i.test(c.direct_url)) s += 6;
      if (c.direct_url.startsWith('https://')) s += 3;
      if (/\b(h\.?265|hevc)\b/i.test(c.name)) s -= 20;
      return s;
    };
    const sorted = [...filtered].sort((a, b) => scoreCh(b) - scoreCh(a));
    const total = sorted.length;
    const paged =
      opts?.page && opts?.perPage
        ? sorted.slice(Math.max(0, (opts.page - 1) * opts.perPage), Math.max(0, (opts.page - 1) * opts.perPage) + opts.perPage)
        : sorted;

    return {
      channels: paged,
      total,
      sources: this.getSources().filter((s) => s.liveCount > 0),
      categories: Array.from(categorySet).sort((a, b) => a.localeCompare(b, 'pt-BR')).slice(0, 32),
    };
  }

  private listingIdentity(item: CineplContentDetail): string {
    return getCanonicalVodBase(item.type, catalogAlias(item.title) || item.title);
  }

  private uniqueListings(items: CineplContentDetail[]): CineplContentDetail[] {
    const seen = new Set<string>();
    return items.filter((item) => {
      const identity = this.listingIdentity(item);
      if (seen.has(identity)) return false;
      seen.add(identity);
      return true;
    });
  }

  private mergeAliasDetails(item: CineplContentDetail): CineplContentDetail {
    if (!catalogAlias(item.title)) return item;
    const siblings = this.vods.filter((other) => other.id !== item.id && this.listingIdentity(other) === this.listingIdentity(item));
    const seasons = new Map<number, CineplSeason>();
    for (const source of [item, ...siblings]) {
      for (const season of source.seasons || []) {
        let target = seasons.get(season.number);
        if (!target) {
          target = { ...season, episodes: [] };
          seasons.set(season.number, target);
        }
        for (const episode of season.episodes) {
          const previous = target.episodes.find((entry) => entry.number === episode.number);
          if (!previous) target.episodes.push({ ...episode, videos: [...episode.videos] });
          else {
            previous.legacy_ids = [...new Set([...(previous.legacy_ids || []), episode.id])];
            for (const video of episode.videos) {
              if (!previous.videos.some((entry) => entry.url === video.url)) previous.videos.push(video);
            }
          }
        }
      }
    }
    for (const season of seasons.values()) {
      season.episodes.sort((a, b) => a.number - b.number);
      for (const episode of season.episodes) this.episodeVideosByEpId.set(episode.id, episode.videos);
    }
    return { ...item, seasons: [...seasons.values()].sort((a, b) => a.number - b.number) };
  }

  async getVodByIdAsync(id: number): Promise<CineplContentDetail | null> {
    const item = this.vodById.get(id);
    if (!item) return null;
    const siblings = catalogAlias(item.title)
      ? this.vods.filter((other) => other.id !== id && this.listingIdentity(other) === this.listingIdentity(item))
      : [];
    await Promise.all([item, ...siblings].map((entry) => this.getVodRawByIdAsync(entry.id)));
    return this.getVodById(id);
  }

  private correctArtwork(detail: CineplContentDetail): CineplContentDetail {
    const posters: Record<string, string> = {
      'a dona': '/posters/a-dona.jpg',
      '2035 dimensao proibida': '/posters/2035-dimensao-proibida.webp',
      '30 dias de noite 1': '/posters/30-dias-de-noite.webp',
    };
    const poster = posters[normalizeText(detail.title)];
    return poster ? { ...detail, poster, backdrop: poster, backdrop_titled: poster, has_real_poster: true } : detail;
  }

  toMediaItem(detail: CineplContentDetail, rank?: number): CineplMediaItem {
    detail = this.correctArtwork(detail);
    return {
      id: detail.id,
      title: detail.title,
      poster: detail.poster,
      backdrop: detail.backdrop,
      backdrop_titled: detail.backdrop_titled,
      logo: detail.logo,
      year: detail.year,
      duration: detail.duration,
      rating_avg: detail.rating_avg,
      genres: detail.genres,
      type: detail.type,
      content_type: detail.content_type,
      quality: detail.quality,
      description: detail.description,
      source_id: detail.source_id,
      source_name: detail.source_name,
      has_real_poster: detail.has_real_poster,
      ...(rank ? { rank } : {}),
    };
  }

  private async getVodRawByIdAsync(id: number): Promise<CineplContentDetail | null> {
    const item = this.vodById.get(id);
    if (!item) return null;

    if (
      (item.type === 'series' || item.type === 'anime') &&
      (!item.seasons || item.seasons.length === 0) &&
      item._mobtvSlug
    ) {
      let rows = this.mobtvSeriesSlugCache.get(item._mobtvSlug);
      if (!rows) {
        const fetched = await this.fetchMobtvJson<MobtvVodRawItem[]>(`series/${item._mobtvSlug}.json`);
        if (Array.isArray(fetched)) {
          rows = fetched;
          this.mobtvSeriesSlugCache.set(item._mobtvSlug, rows);
        }
      }
      if (rows) {
        const targetNorm = normalizeText(item._mobtvTitle || item.title);
        const match =
          rows.find((r) => r.t === (item._mobtvTitle || item.title)) ||
          rows.find((r) => normalizeText(String(r.t || '')) === targetNorm);
        if (match?.eps?.length) {
          this.attachMobtvEpisodes(item, match.eps);
        }
      }
    }

    const related = this.vods
      .filter((v) => this.listingIdentity(v) !== this.listingIdentity(item) && v.has_real_poster && v.type === item.type)
      .slice(0, 12)
      .map((v) => this.toMediaItem(v));
    return { ...this.correctArtwork(this.mergeAliasDetails(item)), related };
  }

  getVodById(id: number): CineplContentDetail | null {
    const item = this.vodById.get(id);
    if (!item) return null;
    const related = this.vods
      .filter((v) => this.listingIdentity(v) !== this.listingIdentity(item) && v.has_real_poster && v.type === item.type)
      .slice(0, 12)
      .map((v) => this.toMediaItem(v));
    return { ...this.correctArtwork(this.mergeAliasDetails(item)), related };
  }

  getVideoResolution(videoId: number): { url: string; title: string } | null {
    return this.episodeVideoMap.get(videoId) || null;
  }

  getEpisodeVideos(episodeId: number): CineplVideoSource[] | null {
    return this.episodeVideosByEpId.get(episodeId) || null;
  }

  queryVod(opts: {
    type?: string;
    genre?: string;
    sort?: string;
    q?: string;
    page?: number;
    perPage?: number;
  }) {
    const normalizedType = opts.type?.toLowerCase() || 'all';
    let list = this.vods;
    if (normalizedType === 'movies' || normalizedType === 'movie') {
      list = list.filter((v) => v.type === 'movie');
    } else if (normalizedType === 'series') {
      list = list.filter((v) => v.type === 'series');
    } else if (normalizedType === 'animes' || normalizedType === 'anime') {
      list = list.filter((v) => v.type === 'anime');
    } else if (normalizedType === 'shorts' || normalizedType === 'short') {
      list = [];
    }

    if (opts.genre) {
      const gNorm = opts.genre.toLowerCase();
      list = list.filter((v) => v.genres.some((g) => g.toLowerCase() === gNorm || normalizeText(g) === gNorm));
    }

    if (opts.q) {
      const qNorm = normalizeText(opts.q);
      list = list.filter(
        (v) =>
          catalogSearchText(v.title).includes(qNorm) ||
          v.genres.some((g) => normalizeText(g).includes(qNorm)),
      );
    }

    // Always surface items with real TMDB/AniList covers first unless explicitly sorted otherwise
    if (opts.sort === 'rating') {
      list = [...list].sort(
        (a, b) => Number(b.has_real_poster) - Number(a.has_real_poster) || b.rating_avg - a.rating_avg,
      );
    } else if (opts.sort === 'recent') {
      list = [...list].sort(
        (a, b) => Number(b.has_real_poster) - Number(a.has_real_poster) || Number(b.year) - Number(a.year),
      );
    } else {
      list = [...list].sort((a, b) => Number(b.has_real_poster) - Number(a.has_real_poster));
    }

    list = this.uniqueListings(list);
    const page = Math.max(1, opts.page || 1);
    const perPage = Math.max(1, Math.min(60, opts.perPage || 24));
    const total = list.length;
    const lastPage = Math.max(1, Math.ceil(total / perPage));
    const start = (page - 1) * perPage;

    return {
      data: list.slice(start, start + perPage).map((v) => this.toMediaItem(v)),
      meta: {
        current_page: page,
        last_page: lastPage,
        per_page: perPage,
        total,
      },
    };
  }

  private matchDiscoverList(kind: 'movie' | 'series', rowIdHint: string): CineplContentDetail[] {
    const row =
      this.discoverRows.find((r) => r.kind === kind && r.id.includes(rowIdHint)) ||
      this.discoverRows.find((r) => r.kind === kind && r.ranked);
    if (!row) return [];

    const matched: CineplContentDetail[] = [];
    const seen = new Set<number>();
    for (const entry of row.titles || []) {
      const targetNorm = normalizeText(stripQualityTags(entry.title));
      const origNorm = entry.original ? normalizeText(stripQualityTags(entry.original)) : '';
      const found = this.vods.find((v) => {
        if (!v.has_real_poster || seen.has(v.id)) return false;
        const isSameKind = kind === 'movie' ? v.type === 'movie' : v.type !== 'movie';
        if (!isSameKind) return false;
        const vn = normalizeText(v.title);
        return vn === targetNorm || (origNorm && vn === origNorm);
      });
      if (found) {
        seen.add(found.id);
        matched.push(found);
      }
    }
    return matched;
  }

  getHomePayload() {
    // Home strictly shows unique items with REAL posters/backdrops!
    const usedIds = new Set<string>();
    const pickUnique = (pool: CineplContentDetail[], limit: number): CineplMediaItem[] => {
      const picked: CineplMediaItem[] = [];
      for (const item of pool) {
        if (!item.has_real_poster || usedIds.has(this.listingIdentity(item))) continue;
        usedIds.add(this.listingIdentity(item));
        picked.push(this.toMediaItem(item));
        if (picked.length >= limit) break;
      }
      return picked;
    };

    const moviePool = this.vods.filter((v) => v.type === 'movie' && v.has_real_poster);
    const seriesPool = this.vods.filter((v) => v.type === 'series' && v.has_real_poster);
    const animePool = this.vods.filter((v) => v.type === 'anime' && v.has_real_poster);

    const recentlyAdded = pickUnique(
      this.mobtvRailsMovies[0]?.items || moviePool,
      16,
    );
    const discoverTrending = this.matchDiscoverList('movie', 'trending');
    const trending = pickUnique(
      [...discoverTrending, ...moviePool, ...seriesPool],
      16,
    );
    const movies = pickUnique(moviePool, 20);
    const series = pickUnique(seriesPool, 20);
    const animes = pickUnique(animePool, 20);

    const custom_sections: Array<{ id: string; slug: string; title: string; items: CineplMediaItem[] }> = [];
    for (const rail of [...this.mobtvRailsMovies.slice(1), ...this.mobtvRailsSeries]) {
      const items = pickUnique(rail.items, 18);
      if (items.length >= 4) {
        const slug = normalizeText(rail.title).replace(/\s+/g, '-');
        custom_sections.push({
          id: `rail-${slug}`,
          slug,
          title: rail.title,
          items,
        });
      }
    }

    return {
      recently_added: recentlyAdded,
      trending,
      movies,
      series,
      animes,
      shorts: [],
      custom_sections,
    };
  }

  getHomeFeaturedPayload(): { featured: CineplFeaturedItem[] } {
    const editorialTitles = [
      ['Devoradores de Estrelas'], ['Obsessão'], ['Sterling Point'],
      ['Backrooms Um Não-Lugar', 'Backrooms'], ['Como Roubar um Banco'],
    ];
    const candidates = editorialTitles.flatMap((aliases) => {
      const detail = this.vods.find((item) => aliases.some((title) => normalizeText(item.title) === normalizeText(title)));
      return detail ? [{ detail, youtubeId: normalizeText(detail.title) === normalizeText('Devoradores de Estrelas') ? '44FQc8r_8QE' : '' }] : [];
    });
    const seen = new Set<number>();
    const featured: CineplFeaturedItem[] = [];
    for (const { detail, youtubeId } of candidates) {
      if (seen.has(detail.id) || !detail.has_real_poster || !detail.backdrop || (detail.type === 'movie' && !detail.videos?.length)) continue;
      seen.add(detail.id);
      const heroBackdrop = normalizeText(detail.title).startsWith('backrooms') ? '/backrooms-hero.webp' : detail.backdrop;
      featured.push({
        id: detail.id,
        backdrop: heroBackdrop,
        poster: heroBackdrop === '/backrooms-hero.webp' ? heroBackdrop : detail.poster,
        ...(youtubeId ? { video_url_web: `https://www.youtube.com/watch?v=${youtubeId}`, video_url_mobile: `https://www.youtube.com/watch?v=${youtubeId}` } : {}),
        content: {
          id: detail.id,
          type: detail.type,
          title: detail.title,
          description: detail.description,
          backdrop: detail.backdrop,
          poster: detail.poster,
          year: detail.year,
          rating_avg: detail.rating_avg,
          genres: detail.genres,
        },
      });
      if (featured.length >= 8) break;
    }

    return { featured };
  }

  getTop10Payload(): { movies: CineplMediaItem[]; series: CineplMediaItem[] } {
    const movieCandidates = [
      ...this.matchDiscoverList('movie', 'top-movie'),
      ...this.heroSeeds.filter((v) => v.type === 'movie'),
      ...this.vods.filter((v) => v.type === 'movie' && v.has_real_poster),
    ];
    const seenMovies = new Set<string>();
    const movies: CineplMediaItem[] = [];
    for (const m of movieCandidates) {
      if (!m.has_real_poster || seenMovies.has(this.listingIdentity(m))) continue;
      seenMovies.add(this.listingIdentity(m));
      movies.push(this.toMediaItem(m, movies.length + 1));
      if (movies.length >= 10) break;
    }

    const seriesCandidates = [
      ...this.matchDiscoverList('series', 'top-series'),
      ...this.heroSeeds.filter((v) => v.type !== 'movie'),
      ...this.vods.filter((v) => v.type !== 'movie' && v.has_real_poster),
    ];
    const seenSeries = new Set<string>();
    const series: CineplMediaItem[] = [];
    for (const s of seriesCandidates) {
      if (!s.has_real_poster || seenSeries.has(this.listingIdentity(s))) continue;
      seenSeries.add(this.listingIdentity(s));
      series.push(this.toMediaItem(s, series.length + 1));
      if (series.length >= 10) break;
    }

    return { movies, series };
  }

  getCatalogFiltersPayload() {
    const genresMap = new Map<string, { id: string; name: string }>();
    for (const v of this.vods) {
      for (const g of v.genres) {
        if (!genresMap.has(g)) genresMap.set(g, { id: g, name: g });
      }
    }
    return {
      genres: Array.from(genresMap.values()),
      platforms: [],
      years: [2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018],
      sort_options: [
        { value: 'recent', label: 'Mais recentes' },
        { value: 'popular', label: 'Mais populares' },
        { value: 'rating', label: 'Melhor avaliados' },
      ],
    };
  }
}
