import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_BRAND_COLOR, generateBrandScale, hexToRgb } from './theme';
import {
  computeLetterboxTransform,
  detectLetterboxFromPixels,
  fallbackAspectLetterboxCrop,
} from './videoCrop';
import {
  formatRuntime,
  getAgeRatingColor,
  getContentPath,
  isDirectHttpUrl,
  resolveContentType,
  srtToVtt,
} from './content';
import {
  classifyStreamHeader,
  MAX_PROXY_URL_LENGTH,
  parseProxyTargetUrl,
  rewriteM3u8Manifest,
} from '../../lib/proxyPolicy';
import { cleanDisplayTitle, CuratedCatalogStore, parseM3uText } from '../../lib/curatedCatalogs';
import { parseEpgXmlLite } from '../../lib/epgService';
import path from 'node:path';

test('hexToRgb parses 3-digit and 6-digit hex colors accurately', () => {
  assert.deepEqual(hexToRgb(DEFAULT_BRAND_COLOR), [37, 83, 235]);
  assert.deepEqual(hexToRgb('#fff'), [255, 255, 255]);
});

test('títulos de lançamentos mantêm o nome estável entre categorias', () => {
  assert.equal(cleanDisplayTitle('Devoradores de Estrelas [Lançamento]'), 'Devoradores de Estrelas');
});

test('generateBrandScale returns all 11 Tailwind shade stops', () => {
  const scale = generateBrandScale('#2553eb');
  const keys = Object.keys(scale);
  assert.deepEqual(keys, ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950']);
  for (const hex of Object.values(scale)) {
    assert.match(hex, /^#[0-9a-f]{6}$/i);
  }
});

test('detectLetterboxFromPixels detects top and bottom black bars', () => {
  const width = 4;
  const height = 6;
  const data = new Uint8ClampedArray(width * height * 4);
  // Rows 0 and 5 are black (0), rows 1..4 are bright (200)
  for (let y = 1; y <= 4; y++) {
    for (let x = 0; x < width; x++) {
      const idx = (y * width + x) * 4;
      data[idx] = 200;
      data[idx + 1] = 200;
      data[idx + 2] = 200;
      data[idx + 3] = 255;
    }
  }
  const crop = detectLetterboxFromPixels(data, width, height);
  assert.ok(crop);
  assert.ok(Math.abs(crop.top - 1 / 6) < 1e-6);
  assert.ok(Math.abs(crop.bottom - 1 / 6) < 1e-6);
});

test('fallbackAspectLetterboxCrop computes Cinemascope crop for 16:9 video', () => {
  const crop = fallbackAspectLetterboxCrop(1920, 1080);
  assert.ok(crop.top > 0.1 && crop.top < 0.2);
  assert.equal(crop.top, crop.bottom);
  const transform = computeLetterboxTransform(crop, 1920, 1080, 1280, 720);
  assert.ok(transform && transform.includes('scale('));
});

test('content helpers route movies, series, animes, and shorts properly', () => {
  assert.equal(resolveContentType({ id: 1, type: 'anime' }), 'anime');
  assert.equal(getContentPath({ id: 23646, type: 'movie' }), '/movies/23646');
  assert.equal(getContentPath({ id: 10, type: 'series' }), '/series/10');
  assert.equal(getContentPath({ id: 5, type: 'animes' }), '/animes/5');
  assert.equal(getContentPath({ id: 9, type: 'short' }), '/shorts/9');
  assert.equal(formatRuntime(115), '1h 55min');
  assert.equal(formatRuntime(45), '45min');
  assert.equal(getAgeRatingColor('10'), 'bg-sky-500');
  assert.equal(getAgeRatingColor({ name: '18' }), 'bg-zinc-900 border border-white/25');
});

test('isDirectHttpUrl and srtToVtt handle encrypted payloads and SRT subtitles', () => {
  assert.equal(isDirectHttpUrl('https://server.com/video.mp4'), true);
  assert.equal(isDirectHttpUrl('/api/proxy-stream?url=https%3A%2F%2Fx.com%2Fa.m3u8'), true);
  assert.equal(isDirectHttpUrl('12X8uAwml27+encryptedPayload=='), false);
  assert.equal(isDirectHttpUrl(''), false);

  const vtt = srtToVtt('\uFEFF1\r\n00:01:02,345 --> 00:01:05,678\r\nOlá mundo\r\n');
  assert.ok(vtt.startsWith('WEBVTT\n\n'));
  assert.ok(vtt.includes('00:01:02.345 --> 00:01:05.678'));
  assert.ok(vtt.includes('Olá mundo'));
});

test('proxyPolicy enforces SSRF blocks, 16KB URL limit, and M3U8 manifest rewriting', () => {
  assert.equal(parseProxyTargetUrl('http://127.0.0.1/live.m3u8').ok, false);
  assert.equal(parseProxyTargetUrl('http://[::ffff:127.0.0.1]/live.m3u8').ok, false);
  assert.equal(parseProxyTargetUrl('http://169.254.169.254/latest').ok, false);
  assert.equal(parseProxyTargetUrl('http://2130706433/live.m3u8').ok, false);
  assert.equal(parseProxyTargetUrl('https://cdn.example.com/stream/playlist.m3u8').ok, true);

  const longUrl = `https://cdn.example.com/live.m3u8?token=${'a'.repeat(4000)}`;
  assert.equal(parseProxyTargetUrl(longUrl).ok, true);
  const tooLongUrl = `https://cdn.example.com/live.m3u8?token=${'a'.repeat(MAX_PROXY_URL_LENGTH)}`;
  assert.equal(parseProxyTargetUrl(tooLongUrl).ok, false);

  const manifest = `#EXTM3U\n#EXT-X-KEY:METHOD=AES-128,URI="key.bin"\nsegment-0.ts\n`;
  const rewritten = rewriteM3u8Manifest(manifest, 'https://cdn.example.com/hls/master.m3u8');
  assert.ok(rewritten.includes('/api/proxy-stream?url=https%3A%2F%2Fcdn.example.com%2Fhls%2Fkey.bin'));
  assert.ok(rewritten.includes('/api/proxy-stream?url=https%3A%2F%2Fcdn.example.com%2Fhls%2Fsegment-0.ts'));

  assert.equal(classifyStreamHeader(Buffer.from('#EXTM3U\n#EXT-X-VERSION:3')), 'hls');
  assert.equal(classifyStreamHeader(Buffer.from('<html>403</html>'), 'text/html'), 'invalid');
  const tsBuf = Buffer.alloc(200);
  tsBuf[0] = 0x47;
  tsBuf[188] = 0x47;
  assert.equal(classifyStreamHeader(tsBuf), 'mpegts');
});

test('CuratedCatalogStore loads curated lists into CinePL channels and VOD details cleanly', async () => {
  const store = new CuratedCatalogStore(path.resolve(import.meta.dirname, '..', '..'));
  await store.ensureLoaded();

  const sources = store.getSources();
  assert.ok(sources.length >= 4);

  const chResult = store.queryChannels({ page: 1, perPage: 30 });
  assert.ok(chResult.total > 500);
  assert.equal(chResult.channels.length, 30);
  assert.ok(chResult.channels.every((c) => c.id >= 9_000_000 && c.is_active && c.stream_url.startsWith('/api/proxy-stream')));

  const homePayload = store.getHomePayload();
  assert.ok(homePayload.recently_added.length >= 0);
  assert.ok(homePayload.movies.every((m) => m.has_real_poster));
  assert.ok(homePayload.series.every((s) => s.has_real_poster));
  const homeIds = [
    ...homePayload.recently_added.map((i) => i.id),
    ...homePayload.trending.map((i) => i.id),
    ...homePayload.movies.map((i) => i.id),
    ...homePayload.series.map((i) => i.id),
  ];
  assert.equal(new Set(homeIds).size, homeIds.length);
  const feat = store.getHomeFeaturedPayload();
  assert.ok(feat.featured.length >= 3);
  assert.ok(feat.featured.every((f) => Boolean(f.content?.title && f.backdrop)));
  assert.ok(feat.featured.every((f) => Boolean(store.getVodById(f.id)?.videos?.length)));
  assert.ok(feat.featured.every((f) => /^https:\/\/www\.youtube\.com\/watch\?v=[\w-]{11}$/.test(f.video_url_web || '')));

  const vodQuery = store.queryVod({ type: 'series', page: 1, perPage: 10 });
  assert.ok(vodQuery.data.length > 0);
  const firstSeries = await store.getVodByIdAsync(vodQuery.data[0].id);
  assert.ok(firstSeries && firstSeries.seasons && firstSeries.seasons.length > 0);
  const firstEp = firstSeries.seasons[0].episodes[0];
  assert.ok(firstEp.videos.length > 0);
  const epVideos = store.getEpisodeVideos(firstEp.id);
  assert.ok(epVideos && epVideos.length > 0);
  assert.ok(store.getVideoResolution(firstEp.videos[0].id)?.url.startsWith('/api/proxy-stream'));

  const parsedM3u = parseM3uText(
    '#EXTM3U\n#EXTINF:-1 group-title="Abertos" tvg-logo="http://example.com/logo.png",TV Teste\nhttp://example.com/live.m3u8\n',
    'test-m3u',
    'Teste',
  );
  assert.equal(parsedM3u.length, 1);
  assert.equal(parsedM3u[0].kind, 'live');
  assert.equal(parsedM3u[0].name, 'TV Teste');
});

test('parseEpgXmlLite indexes Brazilian XMLTV channels and program schedules cleanly', () => {
  const sampleXml = `<?xml version="1.0" encoding="utf-8"?>
    <tv>
      <channel id="CNNBrasil.br"><display-name>CNN Brasil</display-name></channel>
      <programme start="20261208120000 -0300" stop="20261208130000 -0300" channel="CNNBrasil.br">
        <title>CNN 360</title>
        <category>Notícias</category>
        <desc>Principais notícias ao vivo.</desc>
      </programme>
    </tv>`;
  const map = parseEpgXmlLite(sampleXml);
  const progs = map.get('cnn brasil');
  assert.ok(progs && progs.length === 1);
  assert.equal(progs[0].title, 'CNN 360');
  assert.equal(progs[0].category, 'Notícias');
});

