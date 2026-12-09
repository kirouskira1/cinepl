import dns from 'node:dns/promises';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import path from 'node:path';
import type { Request, Response } from 'express';
import { findChannelLogoUrl, loadChannelLogoIndex } from './channelLogo.ts';
import {
  buildChannelMonogramSvg,
  classifyStreamHeader,
  isPrivateHost,
  isPrivateIpAddress,
  MAX_PROXY_PARAM_LENGTH,
  MAX_PROXY_URL_LENGTH,
  parseProxyTargetUrl,
  rewriteM3u8Manifest,
} from './proxyPolicy.ts';

const httpAgent = new http.Agent({
  keepAlive: true,
  keepAliveMsecs: 60_000,
  maxSockets: 100,
  maxFreeSockets: 20,
  timeout: 15_000,
});

const httpsAgent = new https.Agent({
  keepAlive: true,
  keepAliveMsecs: 60_000,
  maxSockets: 100,
  maxFreeSockets: 20,
  timeout: 15_000,
});

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export function isRasterImage(bytes: Buffer, contentType: string): boolean {
  const type = contentType.split(';')[0].trim().toLowerCase();
  if (type === 'image/png') return bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (type === 'image/jpeg') return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (type === 'image/gif') return /^GIF8[79]a$/.test(bytes.subarray(0, 6).toString('ascii'));
  if (type === 'image/webp') return bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP';
  if (type === 'image/avif') return bytes.toString('ascii', 4, 8) === 'ftyp' && /avif|avis/.test(bytes.toString('ascii', 8, 32));
  return false;
}

export async function resolvePublicAddresses(hostname: string): Promise<Array<{ address: string; family: number }>> {
  if (isPrivateHost(hostname)) {
    throw new Error('Disallowed host');
  }
  if (net.isIP(hostname) !== 0) {
    if (isPrivateIpAddress(hostname)) throw new Error('Disallowed host');
    return [{ address: hostname.replace(/^\[|\]$/g, ''), family: net.isIP(hostname.replace(/^\[|\]$/g, '')) }];
  }
  let records: Array<{ address: string; family: number }>;
  try {
    records = await dns.lookup(hostname, { all: true, verbatim: true });
  } catch {
    throw new Error('DNS resolution failed');
  }
  if (!records || records.length === 0) {
    throw new Error('DNS resolution failed');
  }
  for (const rec of records) {
    if (isPrivateIpAddress(rec.address)) {
      throw new Error('Disallowed host');
    }
  }
  return records;
}

export async function openUpstreamStream(
  rawUrl: string,
  opts: {
    signal?: AbortSignal;
    rangeHeader?: string;
    timeoutMs?: number;
    maxRedirects?: number;
  } = {},
): Promise<{
  finalUrl: string;
  upstreamRes: http.IncomingMessage;
}> {
  const maxRedirects = opts.maxRedirects ?? 5;
  const timeoutMs = opts.timeoutMs ?? 15_000;
  let currentUrl = rawUrl;

  for (let hop = 0; hop <= maxRedirects; hop++) {
    if (opts.signal?.aborted) {
      throw new Error('Aborted');
    }

    const parsed = parseProxyTargetUrl(currentUrl, { maxLength: MAX_PROXY_URL_LENGTH });
    if (!parsed.ok) {
      throw new Error(parsed.error);
    }

    const addresses = await resolvePublicAddresses(parsed.url.hostname.replace(/^\[|\]$/g, ''));

    if (opts.signal?.aborted) {
      throw new Error('Aborted');
    }

    const mod = parsed.url.protocol === 'https:' ? https : http;
    const agent = parsed.url.protocol === 'https:' ? httpsAgent : httpAgent;

    const result = await new Promise<{
      status: number;
      location?: string;
      upstreamRes: http.IncomingMessage;
    }>((resolve, reject) => {
      let settled = false;
      const doneReject = (err: Error) => {
        if (settled) return;
        settled = true;
        opts.signal?.removeEventListener('abort', onAbort);
        reject(err);
      };

      const headers: Record<string, string> = {
        'User-Agent': USER_AGENT,
        Accept: '*/*',
      };
      if (opts.rangeHeader) {
        headers.Range = opts.rangeHeader;
      }

      const upstreamReq = mod.request(
        parsed.url,
        {
          method: 'GET',
          agent,
          headers,
          timeout: timeoutMs,
          // Connect only to the validated addresses, retaining the URL hostname for TLS/SNI.
          lookup: (_hostname, options, callback) => {
            const eligible = options.family ? addresses.filter((record) => record.family === options.family) : addresses;
            if (!eligible.length) {
              callback(new Error('DNS address family unavailable'), '', 0);
            } else if (options.all) {
              callback(null, eligible);
            } else {
              callback(null, eligible[0].address, eligible[0].family);
            }
          },
        },
        (upstreamRes) => {
          // Clear connect/header inactivity timeout once upstream responds so long-lived streams aren't killed
          upstreamReq.setTimeout(0);
          if (settled) {
            upstreamRes.destroy();
            return;
          }
          settled = true;
          upstreamRes.once('close', () => opts.signal?.removeEventListener('abort', onAbort));
          upstreamRes.setTimeout(15_000, () => upstreamRes.destroy(new Error('Upstream body timeout')));
          const status = upstreamRes.statusCode ?? 200;
          const location = typeof upstreamRes.headers.location === 'string'
            ? upstreamRes.headers.location
            : undefined;
          resolve({ status, location, upstreamRes });
        },
      );

      // Attach error handler immediately to prevent unhandled 'error' crashes
      upstreamReq.on('error', (err) => {
        doneReject(err instanceof Error ? err : new Error(String(err)));
      });

      upstreamReq.on('timeout', () => {
        upstreamReq.destroy();
        doneReject(new Error('Upstream timeout'));
      });

      const onAbort = () => {
        upstreamReq.destroy();
        doneReject(new Error('Aborted'));
      };

      if (opts.signal?.aborted) {
        onAbort();
        return;
      }
      opts.signal?.addEventListener('abort', onAbort, { once: true });
      upstreamReq.end();
    });

    const isRedirect =
      (result.status === 301 ||
        result.status === 302 ||
        result.status === 303 ||
        result.status === 307 ||
        result.status === 308) &&
      Boolean(result.location);

    if (isRedirect && result.location) {
      result.upstreamRes.destroy();
      currentUrl = new URL(result.location, parsed.url).toString();
      continue;
    }

    return { finalUrl: parsed.url.toString(), upstreamRes: result.upstreamRes };
  }

  throw new Error('Too many redirects');
}

export async function handleProxyStreamRequest(req: Request, res: Response): Promise<void> {
  const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
  const validated = parseProxyTargetUrl(rawUrl, {
    missingMessage: 'Parâmetro url obrigatório.',
    maxLength: MAX_PROXY_URL_LENGTH,
  });
  if (!validated.ok) {
    res.status(validated.status).json({ error: validated.error });
    return;
  }

  const ac = new AbortController();
  // Only abort upstream if the response socket closes prematurely before finishing (never on req 'close'!)
  const onResponseClose = () => {
    if (!res.writableFinished) ac.abort();
  };
  res.on('close', onResponseClose);
  res.once('finish', () => res.off('close', onResponseClose));

  try {
    const rangeHeader = typeof req.headers.range === 'string' ? req.headers.range : undefined;
    const { finalUrl, upstreamRes } = await openUpstreamStream(validated.url.toString(), {
      signal: ac.signal,
      rangeHeader,
      timeoutMs: 25_000,
    });

    upstreamRes.on('error', () => {
      if (!res.headersSent) {
        res.status(502).end();
      } else if (!res.writableEnded) {
        res.end();
      }
    });

    const status = upstreamRes.statusCode ?? 200;
    if (status >= 400) {
      upstreamRes.destroy();
      res.status(status).json({ error: `Upstream retornou ${status}` });
      return;
    }

    const ct = String(upstreamRes.headers['content-type'] || '').toLowerCase();
    if (/text\/html|application\/json|application\/problem/i.test(ct)) {
      upstreamRes.resume();
      res.status(502).json({ error: 'Stream inválido ou indisponível.' });
      return;
    }

    // Binary / MPEG-TS / MP4 / live stream: pipe cleanly with backpressure after peeking first chunk
    let firstChunkChecked = false;
    const writeStreamHeaders = (resolvedCt: string) => {
      if (res.headersSent) return;
      res.status(status);
      if (resolvedCt) res.setHeader('Content-Type', resolvedCt);
      for (const h of ['content-length', 'content-range', 'accept-ranges']) {
        const val = upstreamRes.headers[h];
        if (typeof val === 'string') res.setHeader(h, val);
      }
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Access-Control-Allow-Origin', '*');
    };

    const onFirstChunk = (chunk: Buffer) => {
      if (firstChunkChecked || ac.signal.aborted || res.writableEnded) return;
      firstChunkChecked = true;
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      const kind = classifyStreamHeader(buf, ct);
      if (kind === 'invalid') {
        upstreamRes.destroy();
        if (!res.headersSent) res.status(502).json({ error: 'Payload de mídia inválido.' });
        return;
      }
      if (kind === 'hls') {
        // Redirect small plain-text HLS playlists seamlessly through rewrite logic
        upstreamRes.pause();
        const remaining: Buffer[] = [buf];
        let totalBytes = buf.length;
        upstreamRes.on('data', (c: Buffer) => {
          totalBytes += c.length;
          if (totalBytes > 4 * 1024 * 1024) {
            upstreamRes.destroy();
            if (!res.headersSent) res.status(502).end();
            return;
          }
          remaining.push(Buffer.isBuffer(c) ? c : Buffer.from(c));
        });
        upstreamRes.on('end', () => {
          if (res.writableEnded) return;
          const rewritten = rewriteM3u8Manifest(Buffer.concat(remaining).toString('utf8'), finalUrl);
          res.status(200);
          res.setHeader('Content-Type', 'application/vnd.apple.mpegurl; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.send(rewritten);
        });
        upstreamRes.resume();
        return;
      }

      const resolvedCt =
        kind === 'mpegts'
          ? 'video/mp2t'
          : kind === 'flv'
            ? 'video/x-flv'
            : ct || 'application/octet-stream';
      writeStreamHeaders(resolvedCt);
      upstreamRes.pause();
      upstreamRes.unshift(buf);
      upstreamRes.pipe(res);
    };

    upstreamRes.once('data', onFirstChunk);
    upstreamRes.on('error', () => {
      if (!res.headersSent) res.status(502).end();
      else if (!res.writableEnded) res.destroy();
    });
    upstreamRes.once('end', () => {
      if (!firstChunkChecked && !res.writableEnded) {
        if (!res.headersSent) res.status(502).end();
        else res.end();
      }
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg === 'Aborted' || ac.signal.aborted || res.writableEnded) return;
    const status = msg === 'Disallowed host' ? 400 : msg === 'Upstream timeout' ? 504 : 502;
    if (!res.headersSent) {
      res.status(status).json({ error: msg });
    }
  }
}

export async function handleImageProxyRequest(req: Request, res: Response): Promise<void> {
  const rawUrl = typeof req.query.u === 'string' ? req.query.u : '';
  const validated = parseProxyTargetUrl(rawUrl, {
    missingMessage: 'Parâmetro u obrigatório.',
    maxLength: MAX_PROXY_URL_LENGTH,
  });
  if (!validated.ok) {
    res.status(validated.status).json({ error: validated.error });
    return;
  }

  const ac = new AbortController();
  const deadline = setTimeout(() => ac.abort(), 10_000);
  const onClose = () => { if (!res.writableFinished) ac.abort(); };
  res.once('close', onClose);
  res.once('finish', () => { res.off('close', onClose); clearTimeout(deadline); });
  res.once('close', () => clearTimeout(deadline));

  try {
    const { upstreamRes } = await openUpstreamStream(validated.url.toString(), {
      signal: ac.signal,
      timeoutMs: 8_000,
    });

    const status = upstreamRes.statusCode ?? 200;
    const ct = String(upstreamRes.headers['content-type'] || '');
    if (status >= 400 || !/^image\/(png|jpeg|webp|gif|avif)(?:;|$)/i.test(ct)) {
      upstreamRes.destroy();
      const svg = buildChannelMonogramSvg('TV', false);
      res.status(200).setHeader('Content-Type', 'image/svg+xml; charset=utf-8').send(svg);
      return;
    }

    const MAX_IMG_BYTES = 8 * 1024 * 1024;
    const chunks: Buffer[] = [];
    let total = 0;
    for await (const c of upstreamRes) {
      const buf = Buffer.isBuffer(c) ? c : Buffer.from(c);
      total += buf.length;
      if (total > MAX_IMG_BYTES) {
        upstreamRes.destroy();
        res.status(502).end();
        return;
      }
      chunks.push(buf);
    }
    const bytes = Buffer.concat(chunks);
    if (!isRasterImage(bytes, ct)) {
      res.status(200).type('image/svg+xml').send(buildChannelMonogramSvg('TV', false));
      return;
    }
    res.status(200);
    res.setHeader('Content-Type', ct);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.send(bytes);
  } catch {
    if (!res.headersSent) {
      const svg = buildChannelMonogramSvg('TV', false);
      res.status(200).setHeader('Content-Type', 'image/svg+xml; charset=utf-8').send(svg);
    }
  }
}

export async function handleChannelLogoRequest(req: Request, res: Response): Promise<void> {
  const rawName = typeof req.query.name === 'string' ? req.query.name.slice(0, MAX_PROXY_PARAM_LENGTH) : 'TV';
  const banner = req.query.banner === '1' || req.query.poster === '1';
  const forceSvg = req.query.svg === '1';

  if (!forceSvg) {
    const projectRoot = process.env.VERCEL ? process.cwd() : path.resolve(import.meta.dirname, '..');
    const index = await loadChannelLogoIndex(projectRoot);
    const logoUrl = index ? findChannelLogoUrl(index, rawName) : null;
    if (logoUrl) {
      const target = /^http:\/\//i.test(logoUrl) ? `/api/img?u=${encodeURIComponent(logoUrl)}` : logoUrl;
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.redirect(302, target);
      return;
    }
  }

  const svg = buildChannelMonogramSvg(rawName, banner);
  res.status(200);
  res.setHeader('Content-Type', 'image/svg+xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=604800');
  res.send(svg);
}
