import { cleanMediaTitle, extractChannelLogoLookupKeys, normalizeText, stripQualityTags } from './channelLogo.ts';

export interface EpgProgramInfo {
  title: string;
  subtitle?: string;
  category?: string;
  description?: string;
  start: number;
  stop: number;
}

export interface EpgNowNext {
  current?: EpgProgramInfo;
  next?: EpgProgramInfo;
}

const BR_EPG_SOURCES = [
  'https://raw.githubusercontent.com/marcoshimselfxd/EPG-Scrapper-BR/main/epg_meuguia.xml',
  'https://raw.githubusercontent.com/marcoshimselfxd/EPG-Scrapper-BR/main/epg_tvmap.xml',
];
const CACHE_TTL_MS = 4 * 3600_000;

function parseXmltvTimestamp(raw: string): number {
  const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})(?:\s*([+-]\d{4}|Z))?/i.exec(raw.trim());
  if (!m) return 0;
  const [, y, mo, d, h, mi, s, tz] = m;
  const tzStr = tz && tz.toUpperCase() !== 'Z' ? `${tz.slice(0, 3)}:${tz.slice(3, 5)}` : 'Z';
  const ts = Date.parse(`${y}-${mo}-${d}T${h}:${mi}:${s}${tzStr}`);
  return Number.isFinite(ts) ? ts : 0;
}

function decodeXml(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/gi, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .trim();
}

export function parseEpgXmlLite(xmlText: string): Map<string, EpgProgramInfo[]> {
  const map = new Map<string, EpgProgramInfo[]>();
  const channelNames = new Map<string, string>();

  const chRe = /<channel\b([^>]*)>([\s\S]*?)<\/channel>/gi;
  let cm: RegExpExecArray | null;
  while ((cm = chRe.exec(xmlText)) !== null) {
    const idMatch = /\bid\s*=\s*["']([^"']+)["']/i.exec(cm[1]);
    const dnMatch = /<display-name\b[^>]*>([\s\S]*?)<\/display-name>/i.exec(cm[2]);
    if (idMatch && dnMatch) {
      channelNames.set(decodeXml(idMatch[1]), decodeXml(dnMatch[1]));
    }
  }

  const progRe = /<programme\b([^>]*)>([\s\S]*?)<\/programme>/gi;
  let pm: RegExpExecArray | null;
  while ((pm = progRe.exec(xmlText)) !== null) {
    const attrs = pm[1];
    const body = pm[2];
    const startMatch = /\bstart\s*=\s*["']([^"']+)["']/i.exec(attrs);
    const stopMatch = /\bstop\s*=\s*["']([^"']+)["']/i.exec(attrs);
    const chIdMatch = /\bchannel\s*=\s*["']([^"']+)["']/i.exec(attrs);
    const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(body);
    if (!startMatch || !chIdMatch || !titleMatch) continue;

    const start = parseXmltvTimestamp(startMatch[1]);
    const stop = stopMatch ? parseXmltvTimestamp(stopMatch[1]) : 0;
    if (!start) continue;

    const chId = decodeXml(chIdMatch[1]);
    const title = decodeXml(titleMatch[1]);
    const subMatch = /<sub-title\b[^>]*>([\s\S]*?)<\/sub-title>/i.exec(body);
    const catMatch = /<category\b[^>]*>([\s\S]*?)<\/category>/i.exec(body);
    const descMatch = /<desc\b[^>]*>([\s\S]*?)<\/desc>/i.exec(body);

    const prog: EpgProgramInfo = {
      title,
      subtitle: subMatch ? decodeXml(subMatch[1]) : undefined,
      category: catMatch ? decodeXml(catMatch[1]) : undefined,
      description: descMatch ? decodeXml(descMatch[1]) : undefined,
      start,
      stop,
    };

    const list = map.get(chId) || [];
    list.push(prog);
    map.set(chId, list);
  }

  const normalizedMap = new Map<string, EpgProgramInfo[]>();
  for (const [chId, progs] of map.entries()) {
    progs.sort((a, b) => a.start - b.start);
    for (let i = 0; i < progs.length; i++) {
      if (!progs[i].stop || progs[i].stop <= progs[i].start) {
        const next = progs[i + 1];
        progs[i].stop = next && next.start > progs[i].start ? next.start : progs[i].start + 3600_000;
      }
    }

    const aliases = new Set<string>([
      chId,
      normalizeText(chId),
      normalizeText(chId).replace(/\s+/g, ''),
    ]);
    const dn = channelNames.get(chId);
    if (dn) {
      aliases.add(normalizeText(dn));
      aliases.add(normalizeText(stripQualityTags(cleanMediaTitle(dn))));
      aliases.add(normalizeText(dn).replace(/\s+/g, ''));
    }
    for (const k of aliases) {
      if (k && !normalizedMap.has(k)) normalizedMap.set(k, progs);
    }
  }
  return normalizedMap;
}

class EpgService {
  private guide = new Map<string, EpgProgramInfo[]>();
  private expiresAt = 0;
  private loadingPromise: Promise<void> | null = null;

  async ensureLoaded(): Promise<void> {
    if (this.guide.size > 0 && this.expiresAt > Date.now()) return;
    if (this.loadingPromise) return this.loadingPromise;

    this.loadingPromise = (async () => {
      try {
        const results = await Promise.allSettled(
          BR_EPG_SOURCES.map(async (url) => {
            const resp = await fetch(url, {
              signal: AbortSignal.timeout(10_000),
              headers: { 'User-Agent': 'CinePL-EPG/1.0' },
            });
            if (!resp.ok) return null;
            const xml = await resp.text();
            return parseEpgXmlLite(xml);
          }),
        );
        const merged = new Map<string, EpgProgramInfo[]>();
        for (const r of results) {
          if (r.status === 'fulfilled' && r.value) {
            for (const [k, v] of r.value.entries()) {
              if (!merged.has(k)) merged.set(k, v);
            }
          }
        }
        if (merged.size > 0) {
          this.guide = merged;
          this.expiresAt = Date.now() + CACHE_TTL_MS;
        }
      } catch {
        // EPG is enhancement only; never block catalog loading
      } finally {
        this.loadingPromise = null;
      }
    })();

    return this.loadingPromise;
  }

  getNowNext(channelName: string, epgId?: string, nowMs = Date.now()): EpgNowNext {
    if (this.guide.size === 0) return {};
    const keys = [
      ...(epgId ? [epgId, normalizeText(epgId), normalizeText(epgId).replace(/\s+/g, '')] : []),
      ...extractChannelLogoLookupKeys(channelName),
    ].filter(Boolean);

    let list: EpgProgramInfo[] | undefined;
    for (const k of keys) {
      const hit = this.guide.get(k);
      if (hit?.length) {
        list = hit;
        break;
      }
    }
    if (!list) return {};

    const idx = list.findIndex((p) => p.start <= nowMs && p.stop > nowMs);
    if (idx >= 0) {
      return { current: list[idx], next: list[idx + 1] };
    }
    const upcoming = list.find((p) => p.start > nowMs);
    return upcoming ? { next: upcoming } : {};
  }
}

export const brEpgService = new EpgService();
