import fs from 'node:fs/promises';
import path from 'node:path';

export interface ChannelLogoIndex {
  br: Record<string, string>;
  global: Record<string, string>;
}

const DIACRITICS = /[\u0300-\u036f]/g;
const REGION_SUFFIX_RE =
  /\b(sp|rj|mg|rs|ba|pr|pe|ce|df|sc|go|pa|am|es|br|pt|brasil|brazil|latam|hd|fhd|sd|uhd|4k)\b/gi;

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(DIACRITICS, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function cleanMediaTitle(raw: string): string {
  const cleaned = raw
    .replace(/^[\s|·\-•\u2666\u2B50\u2714\uFE0F]+/gu, '')
    .replace(/\s*\((?:19|20)\d{2}\)\s*$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || raw;
}

export function stripQualityTags(raw: string): string {
  return (
    raw
      .replace(/^\s*[a-z]{2}\s*[:|]\s+/i, '')
      .replace(/[[({][^\]\)}]*[\])}]/g, ' ')
      .replace(
        /\b(f?hd|sd|uhd|4k|\d{3,4}p|h\.?26[45]|hevc|x26[45]|dv|hdr|dublado|legendado|dual(\s+audio)?|nacional|dub|leg|alt|estendido|extended|cam|web-?dl|bluray|bdrip)\b/gi,
        ' ',
      )
      .replace(/[\s-]+(19|20)\d{2}\s*$/, '')
      .replace(/\s+/g, ' ')
      .trim() || raw
  );
}

export function extractChannelLogoLookupKeys(rawName: string): string[] {
  const cleaned = cleanMediaTitle(rawName);
  const stripped = stripQualityTags(cleaned);
  const keys: string[] = [];
  const seen = new Set<string>();

  const pushKey = (val: string) => {
    const norm = normalizeText(val);
    if (norm && norm.length >= 2 && !seen.has(norm)) {
      seen.add(norm);
      keys.push(norm);
    }
    const collapsed = norm.replace(/\s+/g, '');
    if (collapsed && collapsed.length >= 3 && !seen.has(collapsed)) {
      seen.add(collapsed);
      keys.push(collapsed);
    }
  };

  pushKey(stripped);
  const withoutRegion = stripped.replace(REGION_SUFFIX_RE, ' ').replace(/\s+/g, ' ').trim();
  if (withoutRegion) {
    pushKey(withoutRegion);
  }

  const withoutNumber = (withoutRegion || stripped)
    .replace(/\s+(?:ch|canal)?\s*\d{1,3}$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (withoutNumber && withoutNumber !== normalizeText(withoutRegion || stripped)) {
    pushKey(withoutNumber);
  }

  const base = normalizeText(withoutNumber || withoutRegion || stripped);
  if (base === 'globo' || base.startsWith('globo ')) {
    pushKey('tv globo');
    pushKey('globo');
  } else if (base === 'globonews' || base === 'globo news') {
    pushKey('globonews');
    pushKey('globo news');
  } else if (base === 'record' || base.startsWith('record ')) {
    pushKey('recordtv');
    pushKey('record tv');
    pushKey('record');
  } else if (base === 'band' || base.startsWith('band ')) {
    pushKey('band');
    pushKey('tv bandeirantes');
  } else if (base === 'bandnews' || base === 'band news') {
    pushKey('bandnews');
    pushKey('band news');
  } else if (base === 'sbt' || base.startsWith('sbt ')) {
    pushKey('sbt');
  } else if (base.includes('prime video') || base === 'amazon prime') {
    pushKey('prime video');
    pushKey('amazon prime video');
  } else if (base.startsWith('premiere')) {
    pushKey('premiere');
    pushKey('premiere clubes');
  } else if (base === 'caze tv' || base === 'cazetv') {
    pushKey('cazetv');
    pushKey('caze tv');
  } else if (base === 'paramount' || base === 'paramount plus') {
    pushKey('paramount+');
    pushKey('paramount plus');
  } else if (base === 'disney plus') {
    pushKey('disney+');
    pushKey('disney plus');
  } else if (base === 'hbo max' || base === 'max') {
    pushKey('max');
    pushKey('hbo max');
  }

  return keys;
}

export function findChannelLogoUrl(index: ChannelLogoIndex, rawName: string): string | null {
  const keys = extractChannelLogoLookupKeys(rawName);
  for (const k of keys) {
    if (index.br[k]) return index.br[k];
  }
  for (const k of keys) {
    if (index.global[k]) return index.global[k];
  }
  return null;
}

let cachedIndex: ChannelLogoIndex | null = null;
let loadPromise: Promise<ChannelLogoIndex | null> | null = null;

export async function loadChannelLogoIndex(projectRoot: string): Promise<ChannelLogoIndex | null> {
  if (cachedIndex) return cachedIndex;
  if (loadPromise) return loadPromise;

  loadPromise = (async () => {
    const candidates = [
      path.join(projectRoot, 'data', 'channel-logos.json'),
      path.resolve(projectRoot, '..', '.cache', 'channel-logos.json'),
    ];
    for (const filePath of candidates) {
      try {
        const raw = await fs.readFile(filePath, 'utf8');
        const parsed = JSON.parse(raw) as { data?: ChannelLogoIndex } & Partial<ChannelLogoIndex>;
        const data = parsed?.data || (parsed.br && parsed.global ? (parsed as ChannelLogoIndex) : null);
        if (data?.br && data?.global) {
          cachedIndex = data;
          return cachedIndex;
        }
      } catch {
        // try next
      }
    }
    return null;
  })();

  return loadPromise;
}
