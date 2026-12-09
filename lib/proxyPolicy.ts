export const MAX_PROXY_URL_LENGTH = 16 * 1024;
export const MAX_PROXY_PARAM_LENGTH = 512;

const SENSITIVE_QUERY_KEYS = new Set([
  'password',
  'pass',
  'pwd',
  'token',
  'devkey',
  'key',
  'code',
  'username',
  'user',
  'auth',
  'md5',
  'hash',
]);

export function redactSensitiveUrl(rawUrl: string): string {
  try {
    const parsed = new URL(rawUrl, 'http://localhost');
    for (const key of parsed.searchParams.keys()) {
      if (SENSITIVE_QUERY_KEYS.has(key.toLowerCase())) {
        parsed.searchParams.set(key, '[REDACTED]');
      }
    }
    if (parsed.password) parsed.password = '[REDACTED]';
    if (parsed.username) parsed.username = '[REDACTED]';
    return parsed.origin === 'http://localhost'
      ? `${parsed.pathname}${parsed.search}`
      : parsed.toString();
  } catch {
    return rawUrl.split('?')[0] || rawUrl;
  }
}

export function isPrivateIpAddress(rawIp: string): boolean {
  let ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
  if (!ip) return true;

  const zoneIdx = ip.indexOf('%');
  if (zoneIdx >= 0) ip = ip.slice(0, zoneIdx);

  if (ip.startsWith('::ffff:')) {
    const mapped = ip.slice(7);
    if (mapped.includes('.')) {
      return isPrivateIpAddress(mapped);
    }
    const hexParts = mapped.split(':');
    if (hexParts.length === 2) {
      const hi = parseInt(hexParts[0], 16);
      const lo = parseInt(hexParts[1], 16);
      if (Number.isFinite(hi) && Number.isFinite(lo)) {
        const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
        return isPrivateIpAddress(ipv4);
      }
    }
    return true;
  }

  if (ip.includes(':')) {
    if (ip === '::' || ip === '::1' || ip === '0:0:0:0:0:0:0:1' || ip === '0:0:0:0:0:0:0:0') {
      return true;
    }
    const firstHextet = ip.split(':')[0] || '';
    const val = parseInt(firstHextet, 16);
    if (!Number.isNaN(val)) {
      if ((val & 0xfe00) === 0xfc00) return true;
      if ((val & 0xffc0) === 0xfe80) return true;
      if ((val & 0xff00) === 0xff00) return true;
    }
    return false;
  }

  const parts = ip.split('.');
  if (parts.length === 4 && parts.every((p) => /^\d{1,3}$/.test(p))) {
    const nums = parts.map((p) => Number(p));
    if (nums.some((n) => n < 0 || n > 255)) return true;
    const [a, b] = nums;
    if (a === 0 || a === 10 || a === 127 || a >= 224) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 192 && b === 0 && (nums[2] === 0 || nums[2] === 2)) return true;
    if (a === 198 && (b === 18 || b === 19)) return true;
    return false;
  }

  if (/^(0x[0-9a-f]+|0[0-7]+|\d+)$/i.test(ip)) {
    return true;
  }

  return false;
}

export function isPrivateHost(hostname: string): boolean {
  const lower = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '').replace(/\.+$/, '');
  if (!lower) return true;
  if (
    lower === 'localhost' ||
    lower.endsWith('.localhost') ||
    lower.endsWith('.local') ||
    lower.endsWith('.internal') ||
    lower.endsWith('.arpa') ||
    lower === 'metadata.google.internal'
  ) {
    return true;
  }
  return isPrivateIpAddress(lower);
}

export type ProxyUrlValidationResult =
  | { ok: true; url: URL }
  | { ok: false; status: 400; error: string };

export function parseProxyTargetUrl(
  rawUrl: unknown,
  opts?: { missingMessage?: string; maxLength?: number },
): ProxyUrlValidationResult {
  const maxLength = opts?.maxLength ?? MAX_PROXY_URL_LENGTH;
  const trimmed = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!trimmed) {
    return { ok: false, status: 400, error: opts?.missingMessage ?? 'URL obrigatória.' };
  }
  if (trimmed.length > maxLength) {
    return { ok: false, status: 400, error: 'URL excede o tamanho máximo permitido.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, status: 400, error: 'URL inválida.' };
  }
  if ((parsed.protocol !== 'http:' && parsed.protocol !== 'https:') || isPrivateHost(parsed.hostname)) {
    return { ok: false, status: 400, error: 'Endereço não permitido.' };
  }
  return { ok: true, url: parsed };
}

export function unwrapProxyStreamUrl(rawUrl?: string): string {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim();
  const marker = '/api/proxy-stream?url=';
  const idx = trimmed.indexOf(marker);
  if (idx >= 0) {
    const encoded = trimmed.slice(idx + marker.length).split('&')[0] || '';
    try {
      return decodeURIComponent(encoded);
    } catch {
      return trimmed;
    }
  }
  return trimmed;
}

export function rewriteM3u8Manifest(
  manifestText: string,
  baseUrl: string,
  proxyPrefix = '/api/proxy-stream?url=',
): string {
  const resolveAndProxy = (rawRef: string): string => {
    const ref = rawRef.trim();
    if (!ref || ref.startsWith('data:') || ref.startsWith('blob:')) return ref;
    try {
      const abs = new URL(ref, baseUrl).toString();
      if (abs.startsWith(proxyPrefix)) return abs;
      return `${proxyPrefix}${encodeURIComponent(abs)}`;
    } catch {
      return ref;
    }
  };

  return manifestText
    .split(/\r?\n/)
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed) return line;
      if (trimmed.startsWith('#')) {
        return line.replace(/URI="([^"]+)"/gi, (_m, uri: string) => `URI="${resolveAndProxy(uri)}"`);
      }
      return resolveAndProxy(trimmed);
    })
    .join('\n');
}

export type SniffedStreamKind = 'hls' | 'mpegts' | 'flv' | 'invalid' | 'unknown';

export function classifyStreamHeader(bytes: Uint8Array, contentType = ''): SniffedStreamKind {
  const ct = contentType.toLowerCase();

  if (bytes.length > 0) {
    if (bytes.length >= 3 && bytes[0] === 0x46 && bytes[1] === 0x4c && bytes[2] === 0x56) {
      return 'flv';
    }

    const scanMax = Math.min(bytes.length, 256);
    for (let i = 0; i < scanMax; i++) {
      if (bytes[i] === 0x47) {
        if (bytes.length > i + 188) {
          if (bytes[i + 188] === 0x47) return 'mpegts';
        } else if (i === 0) {
          return 'mpegts';
        }
      }
    }

    const sample = new TextDecoder('utf-8', { fatal: false })
      .decode(bytes.subarray(0, Math.min(bytes.length, 256)))
      .replace(/^\uFEFF/, '')
      .trimStart();
    if (/^#EXTM3U\b/i.test(sample)) {
      return 'hls';
    }
    if (sample.startsWith('<') || sample.startsWith('{') || sample.startsWith('[')) {
      return 'invalid';
    }
  }

  if (/mpegurl/i.test(ct)) return 'hls';
  if (/video\/mp2t/i.test(ct)) return 'mpegts';
  if (/video\/x-flv/i.test(ct)) return 'flv';
  return 'unknown';
}

export function getChannelMonogram(rawName: string): string {
  const cleaned = rawName
    .replace(/\((?:\d{3,4}[pi]|4k|uhd|hd|fhd|sd|brazil|br|pt|en|es|us|uk|it|fr|ro|tr|pl|cl|pe|mx|ar|not 24\/7)[^)]*\)/gi, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/[^a-zA-Z0-9À-ÿ\s]/g, ' ')
    .trim();
  const words = cleaned.split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'TV';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export function buildChannelMonogramSvg(rawName: string, banner = false): string {
  const mono = getChannelMonogram(rawName).replace(/[<>&"']/g, '');
  const title = rawName.replace(/[<>&"']/g, '').slice(0, 34);
  if (!banner) {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64"><rect width="64" height="64" rx="12" fill="#0d1326"/><text x="32" y="34" text-anchor="middle" dominant-baseline="central" fill="#60a5fa" font-family="Inter,system-ui,-apple-system,sans-serif" font-size="22" font-weight="800" letter-spacing="-0.02em">${mono}</text></svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 225" width="400" height="225"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#0d1326"/><stop offset="100%" stop-color="#060811"/></linearGradient></defs><rect width="400" height="225" fill="url(#g)"/><circle cx="200" cy="96" r="40" fill="#2553eb" fill-opacity="0.16" stroke="#3b82f6" stroke-opacity="0.35" stroke-width="1.5"/><text x="200" y="99" text-anchor="middle" dominant-baseline="central" fill="#93c5fd" font-family="Inter,system-ui,-apple-system,sans-serif" font-size="28" font-weight="800">${mono}</text><text x="200" y="168" text-anchor="middle" fill="#cbd5e1" font-family="Inter,system-ui,-apple-system,sans-serif" font-size="15" font-weight="600">${title}</text></svg>`;
}
