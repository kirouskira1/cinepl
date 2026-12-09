import { useCatalogRevision } from '../utils/useCatalogRevision';
import BackButton from '../components/BackButton';
import { toggleVideoFullscreen, observeVideoFullscreen } from '../utils/fullscreen';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Hls from 'hls.js';
import mpegts from 'mpegts.js';
import { Activity, ChevronDown, ChevronUp, Home, Info, Loader2, Maximize, Minimize, Pause, Play, Search, Star, Tv, Volume2, VolumeX } from 'lucide-react';
import { api } from '../api/client';
import PlaybackStats from '../components/PlaybackStats';
import { LIVE_FAVORITES_KEY, readLiveFavorites } from '../utils/liveFavorites';
import { footballChannelPriority, isFootballRelevantChannel } from '../utils/liveCategories';
import './LiveTvPage.css';

interface LiveChannel {
  id: number;
  num: number;
  name: string;
  logo: string;
  categoryId: string;
  sourceId: string;
  streamUrl: string;
  fallbackUrls: string[];
  epgId?: string;
  currentProgram?: Program;
  nextProgram?: Program;
}

interface LiveCatalog {
  items: LiveChannel[];
  categories: Array<{ id: string; name: string; adult: boolean }>;
  counts: Record<string, number>;
  sources: Array<{ id: string; name: string; liveCount: number }>;
}

interface Program {
  title: string;
  description?: string;
  start: number;
  stop: number;
}

function playerUrl(url: string): string {
  return /^https?:\/\//i.test(url) ? `/api/proxy-stream?url=${encodeURIComponent(url)}` : url;
}

function streamKind(url: string): 'hls' | 'mpegts' | 'native' {
  let target = url;
  try {
    if (url.startsWith('/api/proxy-stream')) target = new URL(url, location.origin).searchParams.get('url') || url;
  } catch { /* use the supplied URL */ }
  if (/\.(mp4|webm|mov)(?:$|\?)/i.test(target)) return 'native';
  if (/\.(ts|flv)(?:$|\?)/i.test(target)) return 'mpegts';
  return 'hls';
}

function formatTime(value: number): string {
  return new Date(value).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}

function LivePlayer({ channel, onPrevious, onNext, program }: {
  channel: LiveChannel | null;
  onPrevious: () => void;
  onNext: () => void;
  program: Program | null;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const controlsTimerRef = useRef<number | undefined>(undefined);
  const [candidateIndex, setCandidateIndex] = useState(0);
  const [retryCount, setRetryCount] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [error, setError] = useState('');
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [fullscreen, setFullscreen] = useState(false);
  const [controlsVisible, setControlsVisible] = useState(true);
  const [showStats, setShowStats] = useState(false);

  const candidates = useMemo(() => {
    if (!channel) return [];
    return Array.from(new Set([channel.streamUrl, ...(channel.fallbackUrls || [])].filter(Boolean))).map(playerUrl);
  }, [channel]);

  useEffect(() => { setCandidateIndex(0); setError(''); }, [channel?.id]);

  useEffect(() => {
    const video = videoRef.current;
    const url = candidates[candidateIndex];
    if (!video || !url) return;
    let disposed = false;
    let failed = false;
    let hls: Hls | null = null;
    let ts: mpegts.Player | null = null;
    setBuffering(true);
    setError('');

    const fail = () => {
      if (disposed || failed) return;
      failed = true;
      setBuffering(false);
      if (candidateIndex + 1 < candidates.length) setCandidateIndex(candidateIndex + 1);
      else setError('Este canal está indisponível ou usa um formato incompatível com o navegador.');
    };
    const play = async () => {
      try { await video.play(); }
      catch {
        if (disposed) return;
        video.muted = true;
        setMuted(true);
        try { await video.play(); } catch { setBuffering(false); }
      }
    };
    const onPlaying = () => { setPlaying(true); setBuffering(false); };
    const onPause = () => setPlaying(false);
    const onWaiting = () => setBuffering(true);
    video.addEventListener('playing', onPlaying);
    video.addEventListener('pause', onPause);
    video.addEventListener('waiting', onWaiting);
    video.addEventListener('error', fail);

    const kind = streamKind(url);
    if (kind === 'hls' && Hls.isSupported()) {
      hls = new Hls({ enableWorker: true, lowLatencyMode: true });
      hls.on(Hls.Events.MANIFEST_PARSED, () => { if (!disposed) void play(); });
      hls.on(Hls.Events.ERROR, (_event, data) => { if (data.fatal) fail(); });
      hls.loadSource(url);
      hls.attachMedia(video);
    } else if (kind === 'mpegts' && mpegts.isSupported()) {
      ts = mpegts.createPlayer({ type: 'mpegts', isLive: true, url: new URL(url, location.origin).toString() }, { enableWorker: false, lazyLoad: false });
      ts.on(mpegts.Events.ERROR, fail);
      ts.attachMediaElement(video);
      ts.load();
      void play();
    } else {
      video.src = url;
      void play();
    }

    return () => {
      disposed = true;
      video.removeEventListener('playing', onPlaying);
      video.removeEventListener('pause', onPause);
      video.removeEventListener('waiting', onWaiting);
      video.removeEventListener('error', fail);
      hls?.destroy();
      if (ts) { try { ts.pause(); ts.unload(); ts.detachMediaElement(); ts.destroy(); } catch { /* player already closed */ } }
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }, [candidates, candidateIndex, retryCount]);


  const showControls = useCallback(() => {
    setControlsVisible(true);
    window.clearTimeout(controlsTimerRef.current);
    if (playing && !showStats) controlsTimerRef.current = window.setTimeout(() => setControlsVisible(false), 3200);
  }, [playing, showStats]);

  useEffect(() => {
    showControls();
    return () => window.clearTimeout(controlsTimerRef.current);
  }, [showControls]);

  const togglePlay = () => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) void video.play(); else video.pause();
  };
  const toggleMute = () => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = !video.muted;
    setMuted(video.muted);
  };
  useEffect(() => observeVideoFullscreen(videoRef.current, setFullscreen), []);
  const toggleFullscreen = () => {
    void toggleVideoFullscreen(containerRef.current, videoRef.current);
  };

  return (
    <div ref={containerRef} className={`cine-live-player ${controlsVisible ? '' : 'controls-hidden'}`} onMouseMove={showControls} onTouchStart={showControls} onMouseLeave={() => { if (playing && !showStats) setControlsVisible(false); }}>
      <video ref={videoRef} playsInline onClick={togglePlay} />
      {channel && <div className="cine-live-player-title"><strong>{channel.name}</strong><span>{program ? `${program.title} · ${formatTime(program.start)}–${formatTime(program.stop)}` : 'Ao vivo'}</span></div>}
      {!channel && <div className="cine-live-player-message">Selecione um canal para assistir</div>}
      {buffering && !error && <div className="cine-live-player-message"><Loader2 className="animate-spin" size={32} /></div>}
      {error && <div className="cine-live-player-message"><span>{error}</span><button onClick={() => { setCandidateIndex(0); setRetryCount((count) => count + 1); setError(''); }} type="button">Tentar novamente</button></div>}
      <PlaybackStats videoRef={videoRef} visible={showStats} mode={streamKind(candidates[candidateIndex] || '')} status={error ? 'Erro' : buffering ? 'Carregando' : playing ? 'Reproduzindo' : 'Pausado'} live proxied={(candidates[candidateIndex] || '').includes('/api/proxy-stream')} />
      <div className="cine-live-controls">
        <button type="button" onClick={togglePlay} aria-label={playing ? 'Pausar' : 'Reproduzir'}>{playing ? <Pause /> : <Play />}</button>
        <button type="button" onClick={onPrevious} aria-label="Canal anterior"><ChevronUp /></button>
        <button type="button" onClick={onNext} aria-label="Próximo canal"><ChevronDown /></button>
        <button type="button" onClick={toggleMute} aria-label={muted ? 'Ativar som' : 'Silenciar'}>{muted ? <VolumeX /> : <Volume2 />}</button>
        <input aria-label="Volume" type="range" min="0" max="1" step="0.05" value={muted ? 0 : volume} onChange={(event) => { const value = Number(event.target.value); if (videoRef.current) { videoRef.current.volume = value; videoRef.current.muted = value === 0; } setVolume(value); setMuted(value === 0); }} />
        <span className="cine-live-badge">● AO VIVO</span>
        <button type="button" onClick={() => setShowStats((value) => !value)} aria-label="Estatísticas" title="Estatísticas" aria-pressed={showStats}><Activity /></button>
        <button type="button" onClick={toggleFullscreen} aria-label="Tela cheia" className="cine-live-fullscreen">{fullscreen ? <Minimize /> : <Maximize />}</button>
      </div>
    </div>
  );
}

export default function LiveTvPage() {
  const [params, setParams] = useSearchParams();
  const source = params.get('source') || 'all';
  const catalogRevision = useCatalogRevision();
  const [catalog, setCatalog] = useState<LiveCatalog | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [category, setCategory] = useState(params.get('favorites') === '1' ? 'favorites' : params.get('category') || 'all');
  const [search, setSearch] = useState('');
  const [favorites, setFavorites] = useState<number[]>(readLiveFavorites);
  const [showAdult, setShowAdult] = useState(false);
  const [program, setProgram] = useState<Program | null>(null);
  const [nextProgram, setNextProgram] = useState<Program | null>(null);
  const [mobileTab, setMobileTab] = useState<'categories' | 'channels' | 'guide'>('channels');
  const [scrollTop, setScrollTop] = useState(0);
  const [listHeight, setListHeight] = useState(600);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0;
    setScrollTop(0);
  }, [source, category, search, showAdult]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');
    api.get<LiveCatalog>('/live-tv/catalog', { params: { source } })
      .then(({ data }) => { if (active) setCatalog(data); })
      .catch(() => { if (active) setLoadError('Não foi possível carregar as listas de canais.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [source, catalogRevision]);

  useEffect(() => { try { localStorage.setItem(LIVE_FAVORITES_KEY, JSON.stringify(favorites)); } catch { /* private mode */ } }, [favorites]);

  const selectedId = Number(params.get('ch'));
  const items = catalog?.items || [];
  const selected = items.find((channel) => channel.id === selectedId && (showAdult || channel.categoryId !== 'adulto')) || null;

  // The old WebPlayer link used a position-based ID for this channel.
  useEffect(() => {
    if (selectedId !== 200001 || !catalog) return;
    const match = catalog.items.find((channel) => channel.name === 'A&E FHD H.265');
    if (match) setParams(source === 'all' ? { ch: String(match.id) } : { source, ch: String(match.id) }, { replace: true });
  }, [catalog, selectedId, setParams, source]);

  useEffect(() => {
    if (!selected) { setProgram(null); setNextProgram(null); return; }
    let active = true;
    const fetchProgram = () => api.get<{ current?: Program; next?: Program }>('/epg/now', { params: { name: selected.name, ...(selected.epgId ? { epg_id: selected.epgId } : {}) } })
      .then(({ data }) => { if (active) { setProgram(data.current || null); setNextProgram(data.next || null); } })
      .catch(() => { if (active) { setProgram(null); setNextProgram(null); } });
    void fetchProgram();
    const timer = window.setInterval(() => { void fetchProgram(); }, 60_000);
    return () => { active = false; window.clearInterval(timer); };
  }, [selected?.id]);

  useEffect(() => {
    const el = listRef.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setListHeight(el.clientHeight));
    observer.observe(el);
    setListHeight(el.clientHeight);
    return () => observer.disconnect();
  }, [loading]);

  const visible = useMemo(() => {
    const term = search.trim().toLocaleLowerCase('pt-BR');
    const filtered = items.filter((channel) => {
      if (!showAdult && channel.categoryId === 'adulto') return false;
      if (category === 'favorites' && !favorites.includes(channel.id)) return false;
      if (category === 'futebol' && !isFootballRelevantChannel(channel.name, channel.categoryId)) return false;
      if (category !== 'all' && category !== 'favorites' && category !== 'futebol' && channel.categoryId !== category) return false;
      return !term || channel.name.toLocaleLowerCase('pt-BR').includes(term) || String(channel.num) === term;
    });
    return category === 'futebol'
      ? filtered.sort((a, b) => footballChannelPriority(b.name, b.categoryId) - footballChannelPriority(a.name, a.categoryId))
      : filtered;
  }, [items, showAdult, category, favorites, search]);

  const selectChannel = useCallback((channel: LiveChannel) => {
    const nextParams: Record<string, string> = { ch: String(channel.id) };
    if (source !== 'all') nextParams.source = source;
    if (category === 'favorites') nextParams.favorites = '1';
    else if (category !== 'all') nextParams.category = category;
    setParams(nextParams);
    setMobileTab('channels');
  }, [setParams, source, category]);

  const stepChannel = (direction: number) => {
    if (!visible.length) return;
    const index = visible.findIndex((channel) => channel.id === selected?.id);
    selectChannel(visible[index < 0 ? 0 : (index + direction + visible.length) % visible.length]);
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const tag = (event.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      if (event.key === 'ArrowUp') { event.preventDefault(); stepChannel(-1); }
      if (event.key === 'ArrowDown') { event.preventDefault(); stepChannel(1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const rowHeight = 64;
  const from = Math.max(0, Math.floor(scrollTop / rowHeight) - 5);
  const to = Math.min(visible.length, from + Math.ceil(listHeight / rowHeight) + 10);

  return (
    <div className="cine-live-page">
      <nav className="cine-live-navigation" aria-label="Navegação dos canais">
        <BackButton />
        <Link to="/" className="cine-live-home"><Home size={18} aria-hidden="true" />Início</Link>
      </nav>
      <div className={`cine-live-shell cine-live-tab-${mobileTab}`}>
        <aside className="cine-live-categories">
          <Link className="cine-live-back" to="/" aria-label="Ir para o início"><img src="/logo-cinepl-wide.png" alt="CinePL" /></Link>
          <h2>Categorias</h2>
          <div className="cine-live-categories-scroll">
            <button className={category === 'all' ? 'active' : ''} onClick={() => { setCategory('all'); setMobileTab('channels'); setScrollTop(0); }} type="button"><span className="cine-live-category-name">Todos os canais</span><span className="cine-live-category-count">{items.length}</span></button>
            <button className={category === 'favorites' ? 'active' : ''} onClick={() => { setCategory('favorites'); setMobileTab('channels'); setScrollTop(0); }} type="button"><Star size={16} /><span className="cine-live-category-name">Favoritos</span><span className="cine-live-category-count">{favorites.length}</span></button>
            {catalog?.categories.filter((item) => showAdult || !item.adult).map((item) => <button key={item.id} className={category === item.id ? 'active' : ''} onClick={() => { setCategory(item.id); setMobileTab('channels'); setScrollTop(0); }} type="button"><span className="cine-live-category-name">{item.name}</span><span className="cine-live-category-count">{catalog.counts[item.id] || 0}</span></button>)}
            {catalog?.categories.some((item) => item.adult) && <button type="button" onClick={() => { setShowAdult((value) => !value); setCategory('all'); }}>{showAdult ? 'Ocultar +18' : 'Mostrar +18'}</button>}
          </div>
        </aside>

        <section className="cine-live-list" aria-label="Canais">
          <div className="cine-live-list-head">
            <select aria-label="Lista de canais" value={source} onChange={(event) => { setParams(event.target.value === 'all' ? {} : { source: event.target.value }); setCategory('all'); setSearch(''); setScrollTop(0); }}>
              {(catalog?.sources || [{ id: 'all', name: 'Todas as listas', liveCount: 0 }]).map((item) => <option key={item.id} value={item.id}>{item.name} ({item.liveCount})</option>)}
            </select>
            <label className="cine-live-search"><Search size={17} /><input value={search} onChange={(event) => { setSearch(event.target.value); setScrollTop(0); }} placeholder="Buscar canal ou número" /></label>
            <span>{loading ? 'Carregando canais…' : `${visible.length} canais`}</span>
          </div>
          {loadError ? <div className="cine-live-empty">{loadError}<button type="button" onClick={() => setParams(source === 'all' ? { source: 'iptv-org-br' } : {})}>Tentar outra lista</button></div> : null}
          {loading ? <div className="cine-live-empty"><Loader2 className="animate-spin" /> Carregando listas…</div> : null}
          {!loading && !loadError && visible.length === 0 ? <div className="cine-live-empty">Nenhum canal encontrado.</div> : null}
          <div ref={listRef} className="cine-live-list-scroll" onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}>
            <div style={{ height: visible.length * rowHeight, position: 'relative' }}>
              {visible.slice(from, to).map((channel, offset) => <div key={channel.id} className={`cine-live-row ${selected?.id === channel.id ? 'active' : ''}`} style={{ top: (from + offset) * rowHeight }}>
                <button type="button" className="cine-live-row-main" onClick={() => selectChannel(channel)}>
                  <span className="cine-live-num">{channel.num}</span>
                  <span className="cine-live-row-logo"><img src={channel.logo} alt="" loading="lazy" onError={(event) => { event.currentTarget.style.visibility = 'hidden'; }} /></span>
                  <span className="cine-live-row-text"><strong className="cine-live-row-name">{channel.name}</strong><span className="cine-live-row-program">{channel.currentProgram?.title || 'Sem programação disponível'}</span>{channel.currentProgram && <span className="cine-live-row-progress"><i style={{ width: `${Math.max(0, Math.min(100, (Date.now() - channel.currentProgram.start) / Math.max(1, channel.currentProgram.stop - channel.currentProgram.start) * 100))}%` }} /></span>}</span>
                </button>
                <button className={`cine-live-favorite ${favorites.includes(channel.id) ? 'active' : ''}`} type="button" aria-label={favorites.includes(channel.id) ? 'Remover favorito' : 'Favoritar canal'} onClick={() => setFavorites((current) => current.includes(channel.id) ? current.filter((id) => id !== channel.id) : [...current, channel.id])}><Star size={17} fill={favorites.includes(channel.id) ? 'currentColor' : 'none'} /></button>
              </div>)}
            </div>
          </div>
        </section>

        <main className="cine-live-main">
          <LivePlayer channel={selected} onPrevious={() => stepChannel(-1)} onNext={() => stepChannel(1)} program={program} />
          {selected && <div className="cine-live-now"><img src={selected.logo} alt="" /><div><strong>{selected.name}</strong><span>{program ? `${formatTime(program.start)}–${formatTime(program.stop)} · ${program.title}` : 'Sem informações de programação'}</span></div><span className="cine-live-badge">● AO VIVO</span></div>}
          <div className="cine-live-guide"><h2><Info size={18} /> Guia de programação</h2>{program ? <div><strong>Agora: {program.title}</strong>{program.description && <p>{program.description}</p>}</div> : <p>Sem informações de programação para este canal.</p>}{nextProgram && <div><strong>A seguir: {formatTime(nextProgram.start)} · {nextProgram.title}</strong></div>}</div>
        </main>
        <nav className="cine-live-mobile-tabs"><button type="button" onClick={() => setMobileTab('categories')} className={mobileTab === 'categories' ? 'active' : ''}>Categorias</button><button type="button" onClick={() => setMobileTab('channels')} className={mobileTab === 'channels' ? 'active' : ''}>Canais</button><button type="button" onClick={() => setMobileTab('guide')} className={mobileTab === 'guide' ? 'active' : ''}><Tv size={17} /> Guia</button></nav>
      </div>
    </div>
  );
}
