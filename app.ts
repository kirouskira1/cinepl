import express from 'express';
import { createProxyConcurrencyLimit } from './lib/proxyLimits.ts';
import path from 'path';
import { fileURLToPath } from 'url';
import { CuratedCatalogStore } from './lib/curatedCatalogs.ts';
import { brEpgService } from './lib/epgService.ts';
import { classifyLiveChannel, isFootballRelevantChannel, sortCategoriesByOrder } from './src/utils/liveCategories.ts';
import {
  handleChannelLogoRequest,
  handleImageProxyRequest,
  handleProxyStreamRequest,
} from './lib/streamProxy.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const LOCAL_CURATED_TOKEN = 'cinepl-curated-local';

const curatedStore = new CuratedCatalogStore(process.env.VERCEL ? process.cwd() : __dirname);

export async function createApp() {
  await curatedStore.ensureLoaded();
  void brEpgService.ensureLoaded();

  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });
  app.use(['/api/proxy-stream', '/api/img'], createProxyConcurrencyLimit());

  app.get('/api/curated/status', (_req, res) => {
    void curatedStore.ensureRemotePresetsLoaded();
    res.setHeader('Cache-Control', 'no-store');
    res.json(curatedStore.getRemoteStatus());
  });

  // --- Media & Security Proxies ---
  app.get('/api/proxy-stream', handleProxyStreamRequest);
  app.get('/api/img', handleImageProxyRequest);
  app.get('/api/channel-logo', handleChannelLogoRequest);

  // --- Local Curated Session ---
  app.post('/api/auth/guest', (_req, res) => {
    const guestUser = {
      id: 900001,
      name: 'Visitante CinePL',
      profiles: [{ id: 1, name: 'Principal', is_kids: false }],
    };
    res.json({
      token: LOCAL_CURATED_TOKEN,
      user: guestUser,
      profiles: guestUser.profiles,
    });
  });

  // --- Live TV Channels Activation (Always Active + Curated + Remote Presets) ---
  app.get('/api/iptv/access', async (_req, res) => {
    res.json({
      has_iptv_plus: true,
      has_iptv_premium: true,
      active: true,
      plan_name: 'TV ao Vivo + Acervo Curado',
    });
  });

  app.get('/api/curated/sources', async (req, res) => {
    await curatedStore.ensureLoaded();
    if (req.query.refresh === '1') {
      await curatedStore.waitForRemotePresets();
    }
    res.json({ sources: curatedStore.getSources() });
  });

  app.get('/api/live-tv/catalog', async (req, res) => {
    await curatedStore.ensureLoaded();
    await curatedStore.waitForRemotePresets();
    const sources = curatedStore.getSources().filter((source) => source.liveCount > 0);
    const source = typeof req.query.source === 'string' ? req.query.source : 'all';
    const limit = req.query.limit ? Math.max(1, Math.min(80, Number(req.query.limit) || 40)) : undefined;
    if (source !== 'all' && !sources.some((item) => item.id === source)) {
      res.status(400).json({ error: 'Lista de canais inválida.' });
      return;
    }

    const { channels } = curatedStore.queryChannels({ source });
    const requestedIds = typeof req.query.ids === 'string'
      ? req.query.ids.split(',').slice(0, 80).map(Number).filter(Number.isSafeInteger)
      : null;
    const order = requestedIds ? new Map(requestedIds.map((id, index) => [id, index])) : null;
    const selectedChannels = order
      ? channels.filter((channel) => order.has(channel.id)).sort((a, b) => order.get(a.id)! - order.get(b.id)!)
      : channels;
    const categories = new Map<string, ReturnType<typeof classifyLiveChannel>>();
    const counts: Record<string, number> = {};
    const nowMs = Date.now();
    const items = selectedChannels.map((channel, index) => {
      const bucket = classifyLiveChannel(channel.name, channel.category);
      const epg = brEpgService.getNowNext(channel.name, channel.epg_id, nowMs);
      categories.set(bucket.id, bucket);
      counts[bucket.id] = (counts[bucket.id] || 0) + 1;
      return {
        id: channel.id,
        num: index + 1,
        name: channel.name,
        logo: channel.mini_logo,
        categoryId: bucket.id,
        sourceId: channel.source_id,
        streamUrl: channel.stream_url,
        fallbackUrls: channel.fallback_urls,
        epgId: channel.epg_id,
        currentProgram: epg.current,
        nextProgram: epg.next,
      };
    });
    counts.futebol = items.filter((channel) => isFootballRelevantChannel(channel.name, channel.categoryId)).length;
    if (counts.futebol > 0 && !categories.has('futebol')) {
      categories.set('futebol', classifyLiveChannel('NOSSO FUTEBOL', 'Futebol'));
    }
    res.json({
      items: limit ? items.slice(0, limit) : items,
      categories: sortCategoriesByOrder(Array.from(categories.values())),
      counts,
      sources: [{ id: 'all', name: 'Todas as listas', liveCount: items.length }, ...sources],
    });
  });

  app.get('/api/epg/now', async (req, res) => {
    await brEpgService.ensureLoaded();
    const name = typeof req.query.name === 'string' ? req.query.name : '';
    const epgId = typeof req.query.epg_id === 'string' ? req.query.epg_id : undefined;
    if (!name) {
      res.status(400).json({ error: 'Parâmetro name obrigatório.' });
      return;
    }
    res.json(brEpgService.getNowNext(name, epgId));
  });

  app.get('/api/free-channels', async (req, res) => {
    await curatedStore.ensureLoaded();
    void brEpgService.ensureLoaded();
    if (req.query.include_remote === '1') {
      await curatedStore.waitForRemotePresets();
    } else {
      // Wait briefly if background warmup is nearly finished so all CapivaraTV lists show up right away
      await Promise.race([
        curatedStore.ensureRemotePresetsLoaded(),
        new Promise((r) => setTimeout(r, 1500)),
      ]);
    }

    const source = typeof req.query.source === 'string' ? req.query.source : '';
    const category = typeof req.query.category === 'string' ? req.query.category : '';
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const page = req.query.page ? Math.max(1, Number(req.query.page) || 1) : undefined;
    const perPage = req.query.per_page ? Math.max(1, Math.min(200, Number(req.query.per_page) || 60)) : undefined;
    const limit = req.query.limit ? Math.max(1, Math.min(200, Number(req.query.limit) || 40)) : undefined;

    const effectivePage = page ?? 1;
    const effectivePerPage = limit ?? perPage ?? (source || category || q ? 80 : 60);

    const curated = curatedStore.queryChannels({
      source,
      category,
      q,
      page: effectivePage,
      perPage: effectivePerPage,
    });

    const nowMs = Date.now();
    const channels = curated.channels.map((ch) => {
      const epg = brEpgService.getNowNext(ch.name, ch.epg_id, nowMs);
      return {
        ...ch,
        ...(epg.current ? { current_program: epg.current } : {}),
        ...(epg.next ? { next_program: epg.next } : {}),
      };
    });
    res.json({
      channels,
      total: curated.total,
      page: effectivePage,
      per_page: effectivePerPage,
      last_page: Math.max(1, Math.ceil(curated.total / effectivePerPage)),
      sources: curated.sources,
      categories: curated.categories,
    });
  });

  // --- Home & Curated VOD Integration ---
  app.get('/api/home/featured', async (_req, res) => {
    await curatedStore.ensureLoaded();
    await curatedStore.waitForRemotePresets();
    res.json(curatedStore.getHomeFeaturedPayload());
  });

  app.get('/api/home/top10', async (_req, res) => {
    await curatedStore.ensureLoaded();
    await curatedStore.waitForRemotePresets();
    res.json(curatedStore.getTop10Payload());
  });

  app.get('/api/home', async (req, res) => {
    await curatedStore.ensureLoaded();
    await curatedStore.waitForRemotePresets();
    const curatedHome = curatedStore.getHomePayload();
    if (req.query.only_custom === '1') {
      res.json({ custom_sections: curatedHome.custom_sections });
      return;
    }
    res.json(curatedHome);
  });

  app.get('/api/catalog/filters', async (_req, res) => {
    await curatedStore.ensureLoaded();
    await curatedStore.waitForRemotePresets();
    res.json(curatedStore.getCatalogFiltersPayload());
  });

  app.get('/api/catalog/:type', async (req, res) => {
    await curatedStore.ensureLoaded();
    await curatedStore.waitForRemotePresets();
    const type = req.params.type || 'all';
    const page = Math.max(1, Number(req.query.page) || 1);
    const perPage = Math.max(1, Math.min(60, Number(req.query.per_page) || 24));
    const genre = typeof req.query.genre === 'string' ? req.query.genre : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort : '';
    const q = typeof req.query.q === 'string' ? req.query.q : '';

    res.json(curatedStore.queryVod({ type, genre, sort, q, page, perPage }));
  });

  app.get('/api/search/trending', (_req, res) => {
    res.json(['Avatar: The Last Airbender', 'ESPN', 'Telecine Action', 'CNN Brasil', 'Cartoonito', 'RecordTV']);
  });

  app.get('/api/search', async (req, res) => {
    await curatedStore.ensureLoaded();
    await curatedStore.waitForRemotePresets();
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const type = typeof req.query.type === 'string' ? req.query.type : 'all';
    const page = Math.max(1, Number(req.query.page) || 1);
    const perPage = Math.max(1, Math.min(60, Number(req.query.per_page) || 24));

    res.json(curatedStore.queryVod({ type, q, page, perPage }));
  });

  // --- Curated VOD Details & Video Resolution (IDs >= 9_000_000) ---
  app.get('/api/:kind(movies|series|animes|shorts)/:id', async (req, res) => {
    const numId = Number(req.params.id);
    if (Number.isFinite(numId) && numId >= 9_000_000) {
      await curatedStore.ensureLoaded();
      const detail = await curatedStore.getVodByIdAsync(numId);
      if (!detail) {
        res.status(404).json({ message: 'Conteúdo não encontrado.' });
        return;
      }
      res.json(detail);
      return;
    }
    res.status(404).json({ message: 'Conteúdo não encontrado no acervo curado.' });
  });

  app.get('/api/:kind(movies|series|animes|shorts)/:id/comments', (_req, res) => {
    res.json([]);
  });

  app.get('/api/streaming/movies/:id/videos', async (req, res, next) => {
    const numId = Number(req.params.id);
    if (Number.isFinite(numId) && numId >= 9_000_000) {
      await curatedStore.ensureLoaded();
      const detail = curatedStore.getVodById(numId);
      res.json({ videos: detail?.videos || [], subtitles: [] });
      return;
    }
    next();
  });

  app.get('/api/streaming/episodes/:eid/videos', async (req, res, next) => {
    const numId = Number(req.params.eid);
    if (Number.isFinite(numId) && numId >= 9_000_000) {
      await curatedStore.ensureLoaded();
      const videos = curatedStore.getEpisodeVideos(numId);
      if (videos && videos.length > 0) {
        res.json({ videos, subtitles: [] });
        return;
      }
      const info = curatedStore.getVideoResolution(numId);
      if (info) {
        res.json({
          videos: [
            {
              id: numId,
              title: 'Acervo Curado (HD)',
              label: 'Acervo Curado',
              audio_type: 'dubbed',
              quality: 'HD',
              url: info.url,
              is_premium: false,
              locked: false,
            },
          ],
          subtitles: [],
        });
        return;
      }
    }
    next();
  });

  app.get('/api/streaming/:kind(movies|episodes)/:id/video/:vid', async (req, res, next) => {
    const vid = Number(req.params.vid);
    if (Number.isFinite(vid) && vid >= 9_000_000) {
      await curatedStore.ensureLoaded();
      const info = curatedStore.getVideoResolution(vid);
      if (!info) {
        res.status(404).json({ message: 'Stream indisponível.' });
        return;
      }
      res.json({
        video_url: info.url,
        session_id: `curated-${vid}`,
        resume_position: 0,
        subtitles: [],
      });
      return;
    }
    next();
  });

  app.post('/api/streaming/resolve-url', express.json(), (req, res) => {
    const payload = typeof req.body?.payload === 'string' ? req.body.payload.trim() : '';
    if (payload.startsWith('/api/') || /^https?:\/\//i.test(payload)) {
      res.json({ url: payload });
      return;
    }
    res.status(400).json({ message: 'URL de stream inválida.' });
  });

  // Empty responses for optional features unavailable in the curated catalog.
  const localGuestStubPaths = [
    '/api/platforms',
    '/api/football/matches',
    '/api/football/home',
    '/api/events',
    '/api/announcements',
    '/api/profiles/:id/continue-watching',
  ];
  for (const stubPath of localGuestStubPaths) {
    app.get(stubPath, (_req, res) => {
      res.json({ data: [], items: [], matches: [], platforms: [], count: 0 });
    });
  }

  app.post('/api/watch-progress', (_req, res) => {
    res.json({ ok: true });
  });

  app.use('/api', (_req, res) => {
    res.json({ data: [], items: [], matches: [], ok: true, count: 0 });
  });

  return app;
}
