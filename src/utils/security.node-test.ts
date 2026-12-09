import test from 'node:test';
import assert from 'node:assert/strict';
import dns from 'node:dns/promises';
import https from 'node:https';
import http from 'node:http';
import { EventEmitter } from 'node:events';
import { PassThrough } from 'node:stream';
import { isRasterImage, openUpstreamStream } from '../../lib/streamProxy.ts';
import { fetchRemoteBytes } from '../../lib/remoteFetch.ts';
import { CuratedCatalogStore } from '../../lib/curatedCatalogs.ts';
import path from 'node:path';
import { toggleVideoFullscreen, observeVideoFullscreen } from './fullscreen.ts';

test('proxy connects using validated DNS addresses instead of resolving the host again', async (t) => {
  let lookups = 0;
  t.mock.method(dns, 'lookup', async () => {
    lookups++;
    return [{ address: lookups === 1 ? '93.184.216.34' : '127.0.0.1', family: 4 }];
  });
  let pinned = '';
  t.mock.method(https, 'request', (_url: URL, options: {
    lookup: (host: string, options: { all: boolean }, callback: (error: Error | null, addresses: Array<{ address: string }>) => void) => void;
  }, receive: (response: PassThrough) => void) => {
    options.lookup('media.example', { all: true }, (_error: Error | null, addresses: Array<{ address: string }>) => {
      pinned = addresses[0].address;
    });
    const response = Object.assign(new PassThrough(), { statusCode: 200, headers: {}, setTimeout: () => {} });
    const request = Object.assign(new EventEmitter(), {
      end: () => queueMicrotask(() => receive(response)),
      setTimeout: () => {}, destroy: () => response.destroy(),
    });
    return request;
  });
  const result = await openUpstreamStream('https://media.example/video.mp4');
  assert.equal(pinned, '93.184.216.34');
  assert.equal(lookups, 1);
  result.upstreamRes.destroy();
});

test('remote image validation rejects active content and mismatched types', () => {
  const png = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(isRasterImage(png, 'image/png'), true);
  assert.equal(isRasterImage(Buffer.from('<svg onload="alert(1)"/>'), 'image/png'), false);
  assert.equal(isRasterImage(png, 'image/svg+xml'), false);
});

test('remote transfers stop on byte limits and body deadlines', async () => {
  const server = http.createServer((req, res) => {
    if (req.url === '/large') { res.end('123456789'); return; }
    res.writeHead(200);
    res.write('1');
    const timer = setTimeout(() => res.end('2'), 500);
    res.once('close', () => clearTimeout(timer));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address() as { port: number };
    const base = `http://127.0.0.1:${address.port}`;
    assert.equal(await fetchRemoteBytes(`${base}/large`, 1000, 4), null);
    assert.equal(await fetchRemoteBytes(`${base}/slow`, 80, 100), null);
    assert.equal((await fetchRemoteBytes(`${base}/large`, 1000, 10))?.toString(), '123456789');
  } finally { server.closeAllConnections(); await new Promise<void>((resolve) => server.close(() => resolve())); }
});

test('remote catalog retries failed sources without ingesting successful lists twice', async (t) => {
  let phase = 0;
  let clock = Date.now();
  t.mock.method(Date, 'now', () => clock);
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (phase === 0 || url.includes('graphql')) throw new Error('Offline');
    if (url.endsWith('catalog.json')) return Response.json({ movies: [{ slug: 'test', label: 'Teste' }], series: [] });
    if (url.endsWith('home.json')) return Response.json({});
    if (url.includes('/api/discover')) return Response.json({ rows: [] });
    if (url.endsWith('movies/test.json') && phase === 1) throw new Error('Temporary error');
    if (url.endsWith('.json')) return Response.json([]);
    if (url.endsWith('.gz')) throw new Error('Unavailable optional source');
    return new Response('#EXTM3U\n#EXTINF:-1,Teste Retry\nhttps://media.example/retry.m3u8\n');
  });
  const store = new CuratedCatalogStore(path.resolve(import.meta.dirname, '../..'));
  await store.ensureLoaded();
  await store.ensureRemotePresetsLoaded();
  assert.equal(store.getRemoteStatus().complete, false);
  phase = 1; clock += 31_000;
  await store.ensureRemotePresetsLoaded();
  const before = store.getSources().find((source) => source.id === 'iptv-brasil-2026')?.liveCount;
  assert.equal(before, 1);
  phase = 2; clock += 31_000;
  await store.ensureRemotePresetsLoaded();
  assert.equal(store.getSources().find((source) => source.id === 'iptv-brasil-2026')?.liveCount, before);
  assert.ok(store.queryVod({ type: 'all' }).meta.total > 0);
});

test('catalog aliases share a listing and retain episodes, alternate sources and old IDs', async (t) => {
  const rows = [
    { t: '8 em Istambul', l: 'https://image.tmdb.org/t/p/w500/test.jpg', eps: [{ s: 1, e: 1, u: 'https://media.example/a.mp4' }] },
    { t: '8 em Istambul - Bir Baskadir', l: 'https://image.tmdb.org/t/p/w500/test.jpg', eps: [{ s: 1, e: 1, u: 'https://media.example/b.mp4' }, { s: 1, e: 2, u: 'https://media.example/c.mp4' }] },
  ];
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    if (url.endsWith('/home.json')) return Response.json({});
    if (url.endsWith('/catalog.json')) return Response.json({ movies: [], series: [{ slug: 'turcas', label: 'Turcas' }] });
    if (url.endsWith('/series/turcas.json')) return Response.json(rows);
    if (url.includes('discover')) return Response.json({ rows: [] });
    throw new Error('Optional source unavailable');
  });
  const store = new CuratedCatalogStore(path.resolve(import.meta.dirname, '../..'));
  await store.ensureLoaded(); await store.ensureRemotePresetsLoaded();
  const listing = store.queryVod({ type: 'series', q: '8 em Istambul', perPage: 60 });
  assert.equal(listing.data.length, 1);
  const primary = await store.getVodByIdAsync(listing.data[0].id);
  assert.equal(primary?.seasons?.[0].episodes.length, 2);
  const first = primary!.seasons![0].episodes[0];
  assert.equal(first.videos.length, 2);
  assert.equal(first.legacy_ids?.length, 1);
  assert.ok(store.getEpisodeVideos(first.legacy_ids![0])?.length);
  assert.equal(store.queryVod({ type: 'series', q: 'Bir Baskadir' }).data[0].id, primary?.id);
});

test('fullscreen falls back to native video and observes native entry and exit', async (t) => {
  let native = false;
  const video = Object.assign(new EventTarget(), {
    webkitDisplayingFullscreen: false,
    webkitEnterFullscreen() { native = true; },
  });
  const document = Object.assign(new EventTarget(), { fullscreenElement: null });
  const original = Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis, 'document', { value: document, configurable: true });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'document', original);
    else Reflect.deleteProperty(globalThis, 'document');
  });
  await toggleVideoFullscreen({ requestFullscreen: async () => { throw new Error('Unsupported'); } } as unknown as HTMLElement, video as unknown as HTMLVideoElement);
  assert.equal(native, true);
  const states: boolean[] = [];
  const stop = observeVideoFullscreen(video as unknown as HTMLVideoElement, (active) => states.push(active));
  video.webkitDisplayingFullscreen = true;
  video.dispatchEvent(new Event('webkitbeginfullscreen'));
  video.webkitDisplayingFullscreen = false;
  video.dispatchEvent(new Event('webkitendfullscreen'));
  stop();
  assert.deepEqual(states, [true, false]);
});
