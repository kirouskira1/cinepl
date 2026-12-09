import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  List,
  Loader2,
  Lock,
  Pause,
  Play,
  Radio,
  Search,
  Tv,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { api } from '../api/client';
import Navbar from '../components/Navbar';
import type { MediaItem } from '../components/HoverPreviewCard';
import type { FreeChannelItem } from '../components/Carousels';

interface ChannelSourceMeta {
  id: string;
  name: string;
  liveCount: number;
  vodCount: number;
  remote?: boolean;
}

function LiveChannelsView({ mode }: { mode: 'live' | 'free' }) {
  const navigate = useNavigate();
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasAccess, setHasAccess] = useState(mode === 'free');
  const [channels, setChannels] = useState<FreeChannelItem[]>([]);
  const [sources, setSources] = useState<ChannelSourceMeta[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [selectedSource, setSelectedSource] = useState('all');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [debouncedQ, setDebouncedQ] = useState('');
  const [includeRemote, setIncludeRemote] = useState(false);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);

  useEffect(() => {
    const t = window.setTimeout(() => setDebouncedQ(searchInput.trim()), 280);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  useEffect(() => {
    if (mode === 'free') {
      setHasAccess(true);
      return;
    }
    api
      .get('/iptv/access')
      .then(({ data }) => {
        setHasAccess(Boolean(data?.has_iptv_plus || data?.has_iptv_premium || data?.active));
      })
      .catch(() => setHasAccess(true));
  }, [mode]);

  useEffect(() => {
    setPage(1);
  }, [selectedSource, selectedCategory, debouncedQ, includeRemote]);

  useEffect(() => {
    if (!hasAccess) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    if (page === 1) setLoading(true);
    else setLoadingMore(true);

    api
      .get('/free-channels', {
        params: {
          page,
          per_page: 60,
          ...(selectedSource !== 'all' ? { source: selectedSource } : {}),
          ...(selectedCategory !== 'all' ? { category: selectedCategory } : {}),
          ...(debouncedQ ? { q: debouncedQ } : {}),
          ...(includeRemote ? { include_remote: '1' } : {}),
        },
      })
      .then(({ data }) => {
        if (cancelled) return;
        const list: FreeChannelItem[] = data?.channels || [];
        setChannels((prev) => (page === 1 ? list : [...prev, ...list]));
        if (Array.isArray(data?.sources)) setSources(data.sources);
        if (Array.isArray(data?.categories)) setCategories(data.categories);
        setLastPage(data?.last_page || 1);
        setTotal(data?.total ?? list.length);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          setLoadingMore(false);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [hasAccess, page, selectedSource, selectedCategory, debouncedQ, includeRemote]);

  if (loading && channels.length === 0 && !hasAccess) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black text-white">
        <Navbar />
        <Loader2 className="h-9 w-9 animate-spin text-brand-500" />
      </div>
    );
  }

  if (!hasAccess && !loading) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-black px-4 text-center text-white">
        <Navbar />
        <Lock className="mb-4 h-12 w-12 text-gray-500" />
        <h1 className="text-xl font-bold">Canais indisponíveis</h1>
        <p className="mt-2 max-w-sm text-sm text-gray-400">
          Não foi possível confirmar o acesso aos canais ao vivo. Tente atualizar a página.
        </p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <Navbar />
      <div className="mx-auto max-w-7xl px-4 pb-24 pt-[calc(6rem+env(safe-area-inset-top))] sm:px-6 md:px-12">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {mode === 'live' ? (
              <Tv className="h-6 w-6 text-brand-400" />
            ) : (
              <Radio className="h-6 w-6 text-green-400" />
            )}
            <h1 className="text-2xl font-bold md:text-3xl">
              {mode === 'live' ? 'Canais ao Vivo' : 'Canais Grátis'}
            </h1>
            {total > 0 ? (
              <span className="rounded-full border border-white/10 bg-white/5 px-3 py-0.5 text-xs font-medium text-gray-300">
                {total} canais
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Buscar canal..."
                className="w-48 rounded-full border border-white/10 bg-white/5 py-1.5 pl-9 pr-3 text-sm text-white placeholder-gray-500 focus:border-white/25 focus:outline-none sm:w-56"
              />
            </div>

            {categories.length > 0 ? (
              <select
                value={selectedCategory}
                onChange={(e) => setSelectedCategory(e.target.value)}
                aria-label="Filtrar categoria"
                className="rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-sm text-white focus:outline-none"
              >
                <option value="all" className="bg-[#0b0d14]">
                  Todas as categorias
                </option>
                {categories.map((cat) => (
                  <option key={cat} value={cat} className="bg-[#0b0d14]">
                    {cat}
                  </option>
                ))}
              </select>
            ) : null}

            <button
              type="button"
              onClick={() => setIncludeRemote((v) => !v)}
              className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                includeRemote
                  ? 'border-brand-500/40 bg-brand-500/20 text-brand-300'
                  : 'border-white/10 bg-white/5 text-gray-300 hover:bg-white/10'
              }`}
            >
              {includeRemote ? 'Listas M3U GitHub ativas' : '+ Listas M3U GitHub'}
            </button>
          </div>
        </div>

        {sources.length > 0 ? (
          <div className="hide-scrollbar mb-6 flex gap-2 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => {
                setSelectedSource('all');
                setSelectedCategory('all');
              }}
              className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                selectedSource === 'all'
                  ? 'bg-white text-black'
                  : 'bg-white/10 text-gray-300 hover:bg-white/15'
              }`}
            >
              Todos
            </button>
            {sources.map((src) => (
              <button
                key={src.id}
                type="button"
                onClick={() => {
                  setSelectedSource(src.id);
                  setSelectedCategory('all');
                }}
                className={`shrink-0 rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                  selectedSource === src.id
                    ? 'bg-white text-black'
                    : 'bg-white/10 text-gray-300 hover:bg-white/15'
                }`}
              >
                {src.name} ({src.liveCount})
              </button>
            ))}
          </div>
        ) : null}

        {loading && channels.length === 0 ? (
          <div className="flex justify-center py-24">
            <Loader2 className="h-8 w-8 animate-spin text-white" />
          </div>
        ) : channels.length === 0 ? (
          <p className="py-24 text-center text-gray-400">Nenhum canal encontrado para este filtro.</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6">
              {channels.map((ch) => (
                <button
                  key={`${ch.id}-${ch.source_id || ''}`}
                  type="button"
                  onClick={() => navigate('/live', { state: { channel: ch } })}
                  className="group overflow-hidden rounded-xl border border-white/[0.06] bg-white/5 text-left transition-all duration-200 hover:scale-[1.03] hover:border-white/20 hover:bg-white/10"
                >
                  <div className="relative aspect-video w-full overflow-hidden bg-gradient-to-br from-[#0d1326] to-[#060811]">
                    <img
                      src={ch.banner_logo}
                      alt={ch.name}
                      loading="lazy"
                      onError={(e) => {
                        const img = e.currentTarget;
                        if (!img.dataset.fallbackApplied) {
                          img.dataset.fallbackApplied = '1';
                          img.src = `/api/channel-logo?name=${encodeURIComponent(ch.name)}&banner=1&svg=1`;
                        }
                      }}
                      className="h-full w-full object-contain p-3 transition-transform duration-300 group-hover:scale-105"
                    />
                    {mode === 'live' ? (
                      <div className="absolute right-2 top-2 flex items-center gap-1 rounded-md bg-red-600/90 px-2 py-0.5">
                        <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
                        <span className="text-[10px] font-bold uppercase text-white">Ao vivo</span>
                      </div>
                    ) : (
                      <div className="absolute right-2 top-2 flex items-center gap-1 rounded-md bg-green-600/90 px-2 py-0.5">
                        <Radio className="h-3 w-3 text-white" />
                        <span className="text-[10px] font-bold uppercase text-white">Grátis</span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2.5 px-3 py-2.5">
                    {ch.mini_logo ? (
                      <img
                        src={ch.mini_logo}
                        alt={ch.name}
                        loading="lazy"
                        onError={(e) => {
                          const img = e.currentTarget;
                          if (!img.dataset.fallbackApplied) {
                            img.dataset.fallbackApplied = '1';
                            img.src = `/api/channel-logo?name=${encodeURIComponent(ch.name)}&svg=1`;
                          }
                        }}
                        className="h-7 w-7 shrink-0 rounded-md bg-white/10 object-contain p-0.5"
                      />
                    ) : null}
                    <div className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold text-white">{ch.name}</span>
                      <span className="block truncate text-[11px] text-gray-400">
                        {ch.current_program?.title ? `Agora: ${ch.current_program.title}` : ch.category || ''}
                      </span>
                    </div>
                  </div>
                </button>
              ))}
            </div>

            {page < lastPage ? (
              <div className="mt-10 flex justify-center">
                <button
                  type="button"
                  disabled={loadingMore}
                  onClick={() => setPage((p) => p + 1)}
                  className="flex items-center gap-2 rounded-full border border-white/10 bg-white/10 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-white/15 disabled:opacity-50"
                >
                  {loadingMore ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                  <span>Carregar mais canais</span>
                </button>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

export function ChannelsPage() {
  return <LiveChannelsView mode="live" />;
}

export function FreeChannelsPage() {
  return <LiveChannelsView mode="free" />;
}

interface ShortEpisode {
  id: number;
  number?: number;
  title?: string;
  video_url?: string;
}

interface ShortDetail {
  id: number;
  title: string;
  poster?: string;
  description?: string;
  genres?: Array<{ id: number; name: string }>;
  episodes?: ShortEpisode[];
}

export function ShortsPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [items, setItems] = useState<MediaItem[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [detail, setDetail] = useState<ShortDetail | null>(null);
  const [currentEp, setCurrentEp] = useState<ShortEpisode | null>(null);
  const [epListOpen, setEpListOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [detailError, setDetailError] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (id) return;
    setLoading(true);
    api
      .get('/shorts', { params: { page, per_page: 28 } })
      .then(({ data }) => {
        const rows: MediaItem[] = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
        setItems((prev) => (page === 1 ? rows : [...prev, ...rows]));
        setLastPage(data?.last_page || 1);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id, page]);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setDetailError('');
    setDetail(null);
    setCurrentEp(null);
    api
      .get(`/shorts/${id}`)
      .then(({ data }) => {
        setDetail(data);
        const eps: ShortEpisode[] = data?.episodes || [];
        if (eps.length > 0) setCurrentEp(eps[0]);
      })
      .catch(() => setDetailError('Erro ao carregar o short.'))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    if (!currentEp?.video_url || !videoRef.current) return;
    const v = videoRef.current;
    v.src = currentEp.video_url;
    v.load();
    v.play()
      .then(() => setPlaying(true))
      .catch(() => {
        v.muted = true;
        setMuted(true);
        v.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
      });
  }, [currentEp]);

  if (id) {
    const episodes = detail?.episodes || [];
    const currentIdx = episodes.findIndex((e) => e.id === currentEp?.id);

    const goEp = (delta: number) => {
      const next = episodes[currentIdx + delta];
      if (next) setCurrentEp(next);
    };

    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center bg-black text-white">
        <div className="fixed left-4 right-4 top-4 z-30 flex items-center justify-between">
          <button
            type="button"
            onClick={() => navigate('/shorts')}
            className="flex items-center gap-2 rounded-full bg-black/70 px-4 py-2 text-sm font-semibold text-white backdrop-blur hover:bg-white/20"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Shorts</span>
          </button>
          {episodes.length > 0 ? (
            <button
              type="button"
              onClick={() => setEpListOpen((v) => !v)}
              className="flex items-center gap-2 rounded-full bg-black/70 px-4 py-2 text-sm font-semibold text-white backdrop-blur hover:bg-white/20"
            >
              <List className="h-4 w-4" />
              <span>
                Ep. {currentEp?.number ?? currentIdx + 1} / {episodes.length}
              </span>
            </button>
          ) : null}
        </div>

        {loading ? (
          <Loader2 className="h-10 w-10 animate-spin text-brand-500" />
        ) : detailError || !detail ? (
          <p className="text-gray-400">{detailError || 'Short não encontrado.'}</p>
        ) : (
          <div className="relative flex h-screen w-full max-w-[440px] items-center justify-center bg-black">
            <video
              ref={videoRef}
              playsInline
              muted={muted}
              onClick={() => {
                const v = videoRef.current;
                if (!v) return;
                if (v.paused) {
                  v.play().catch(() => {});
                  setPlaying(true);
                } else {
                  v.pause();
                  setPlaying(false);
                }
              }}
              onTimeUpdate={(e) => {
                setProgress(e.currentTarget.currentTime);
                setDuration(e.currentTarget.duration || 0);
              }}
              onEnded={() => goEp(1)}
              className="h-full w-full object-contain"
            />

            <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/40 to-transparent p-5">
              <div className="pointer-events-auto mb-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="truncate text-base font-bold text-white">{detail.title}</p>
                  <p className="text-xs text-gray-300">
                    {currentEp?.title || `Episódio ${currentEp?.number ?? 1}`}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    aria-label={playing ? 'Pausar' : 'Reproduzir'}
                    onClick={() => {
                      const v = videoRef.current;
                      if (!v) return;
                      if (v.paused) {
                        v.play().catch(() => {});
                        setPlaying(true);
                      } else {
                        v.pause();
                        setPlaying(false);
                      }
                    }}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"
                  >
                    {playing ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    aria-label={muted ? 'Ativar som' : 'Silenciar'}
                    onClick={() => {
                      if (videoRef.current) videoRef.current.muted = !muted;
                      setMuted((m) => !m);
                    }}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 hover:bg-white/25"
                  >
                    {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                  <button
                    type="button"
                    aria-label="Episódio anterior"
                    disabled={currentIdx <= 0}
                    onClick={() => goEp(-1)}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-30"
                  >
                    <ChevronUp className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Próximo episódio"
                    disabled={currentIdx < 0 || currentIdx >= episodes.length - 1}
                    onClick={() => goEp(1)}
                    className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 hover:bg-white/25 disabled:opacity-30"
                  >
                    <ChevronDown className="h-4 w-4" />
                  </button>
                </div>
              </div>

              {duration > 0 ? (
                <input
                  type="range"
                  min={0}
                  max={duration}
                  value={progress}
                  onChange={(e) => {
                    const t = Number(e.target.value);
                    setProgress(t);
                    if (videoRef.current) videoRef.current.currentTime = t;
                  }}
                  className="pointer-events-auto w-full accent-brand-500"
                />
              ) : null}
            </div>
          </div>
        )}

        {epListOpen ? (
          <div
            className="fixed inset-0 z-40 flex items-end justify-center bg-black/75 p-4 backdrop-blur-sm sm:items-center"
            onClick={() => setEpListOpen(false)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="max-h-[75vh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-[#0d1018] p-5"
            >
              <h2 className="mb-3 text-base font-bold text-white">Episódios ({episodes.length})</h2>
              <div className="grid grid-cols-4 gap-2">
                {episodes.map((ep, idx) => (
                  <button
                    key={ep.id}
                    type="button"
                    onClick={() => {
                      setCurrentEp(ep);
                      setEpListOpen(false);
                    }}
                    className={`rounded-lg py-2.5 text-sm font-semibold transition ${
                      ep.id === currentEp?.id
                        ? 'bg-brand-600 text-white'
                        : 'bg-white/5 text-gray-300 hover:bg-white/15'
                    }`}
                  >
                    {ep.number ?? idx + 1}
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-black text-white">
      <Navbar />
      <div className="mx-auto max-w-7xl px-6 pb-24 pt-[calc(6rem+env(safe-area-inset-top))] md:px-12">
        <div className="mb-6 flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Shorts</h1>
            <p className="text-sm text-gray-400">Episódios rápidos gratuitos para assistir agora</p>
          </div>
        </div>
        {loading && items.length === 0 ? (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
            {Array.from({ length: 12 }).map((_, i) => (
              <div key={i} className="shimmer aspect-[2/3] rounded-xl bg-surface-100" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <p className="text-gray-400">Nenhum short disponível no momento.</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-6">
              {items.map((item) => (
                <Link
                  key={item.id}
                  to={`/shorts/${item.id}`}
                  className="group relative overflow-hidden rounded-xl border border-white/10 bg-white/5"
                >
                  <img
                    src={item.poster}
                    alt={item.title}
                    loading="lazy"
                    className="aspect-[2/3] w-full object-cover transition-transform duration-300 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-transparent to-transparent" />
                  <span className="absolute left-2 top-2 rounded bg-emerald-500/90 px-2 py-0.5 text-[10px] font-bold uppercase text-black">
                    Grátis
                  </span>
                  <p className="absolute inset-x-2.5 bottom-2.5 truncate text-xs font-semibold text-white">
                    {item.title}
                  </p>
                </Link>
              ))}
            </div>
            {page < lastPage ? (
              <div className="mt-8 flex justify-center">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-full border border-white/15 bg-white/10 px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-white/20"
                >
                  {loading ? 'Carregando...' : 'Carregar mais'}
                </button>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

