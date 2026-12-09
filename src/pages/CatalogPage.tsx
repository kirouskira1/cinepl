import { useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { SlidersHorizontal, X } from 'lucide-react';
import { api } from '../api/client';
import Navbar from '../components/Navbar';
import { type MediaItem, PosterCard } from '../components/HoverPreviewCard';

const CATALOG_TABS = [
  { key: 'all', label: 'Todos' },
  { key: 'movies', label: 'Filmes' },
  { key: 'series', label: 'Séries' },
  { key: 'animes', label: 'Animes' },
  { key: 'shorts', label: 'Shorts' },
];

interface FilterMeta {
  genres?: Array<{ id: number; name: string }>;
  platforms?: Array<{ id: number; name: string }>;
  age_ratings?: Array<{ id: number; name: string }>;
  audio_types?: Array<{ value: string; label: string }>;
  sort_options?: Array<{ value: string; label: string }>;
  years?: number[];
}

export function CatalogPage() {
  const { type = 'all' } = useParams();
  const navigate = useNavigate();

  const [filtersMeta, setFiltersMeta] = useState<FilterMeta | null>(null);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [genreId, setGenreId] = useState('');
  const [year, setYear] = useState('');
  const [platformId, setPlatformId] = useState('');
  const [ageRatingId, setAgeRatingId] = useState('');
  const [audioType, setAudioType] = useState('');
  const [sort, setSort] = useState('recent');

  const [items, setItems] = useState<MediaItem[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const sentinelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api
      .get('/catalog/filters')
      .then(({ data }) => setFiltersMeta(data || {}))
      .catch(() => {});
  }, []);

  useEffect(() => {
    setPage(1);
    setItems([]);
  }, [type, genreId, year, platformId, ageRatingId, audioType, sort]);

  useEffect(() => {
    let cancelled = false;
    if (page === 1) setLoading(true);
    else setLoadingMore(true);

    const params: Record<string, string | number> = { page, per_page: 28, sort };
    if (genreId) params.genre_id = genreId;
    if (year) params.year = year;
    if (platformId) params.platform_id = platformId;
    if (ageRatingId) params.age_rating_id = ageRatingId;
    if (audioType) params.audio_type = audioType;

    const endpoint = type === 'shorts' ? '/shorts' : `/catalog/${type}`;
    api
      .get(endpoint, { params })
      .then(({ data }) => {
        if (cancelled) return;
        const rawRows: MediaItem[] = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
        const rows = type === 'shorts' ? rawRows.map((r) => ({ ...r, type: 'short' })) : rawRows;
        setItems((prev) => (page === 1 ? rows : [...prev, ...rows]));
        setLastPage(data?.meta?.last_page || data?.last_page || 1);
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
  }, [type, page, genreId, year, platformId, ageRatingId, audioType, sort]);

  useEffect(() => {
    const el = sentinelRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting && !loading && !loadingMore && page < lastPage) {
          setPage((p) => p + 1);
        }
      },
      { rootMargin: '400px' },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, [loading, loadingMore, page, lastPage]);

  const hasFilters = Boolean(genreId || year || platformId || ageRatingId || audioType || sort !== 'recent');

  const clearFilters = () => {
    setGenreId('');
    setYear('');
    setPlatformId('');
    setAgeRatingId('');
    setAudioType('');
    setSort('recent');
    setPage(1);
    setItems([]);
  };

  return (
    <div className="min-h-screen bg-black text-white">
      <Navbar />
      <div className="pb-24 pt-[calc(5rem+env(safe-area-inset-top))] md:pb-16">
        <div className="mb-6 px-6 md:px-12">
          <div className="scrollbar-hide flex items-center gap-2 overflow-x-auto">
            {CATALOG_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => navigate(tab.key === 'all' ? '/catalog' : `/catalog/${tab.key}`)}
                className={`whitespace-nowrap rounded-full px-5 py-2 text-sm font-semibold transition-all ${
                  type === tab.key
                    ? 'bg-white text-black'
                    : 'bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                {tab.label}
              </button>
            ))}

            <div className="mx-2 h-6 w-px shrink-0 bg-white/10" />

            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className={`flex items-center gap-2 whitespace-nowrap rounded-full px-4 py-2 text-sm font-medium transition-all ${
                hasFilters
                  ? 'bg-brand-600 text-white'
                  : 'bg-white/10 text-gray-300 hover:bg-white/20'
              }`}
            >
              <SlidersHorizontal className="h-4 w-4" />
              <span>Filtros</span>
              {hasFilters ? <span className="h-2 w-2 rounded-full bg-white" /> : null}
            </button>

            {hasFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-xs font-medium text-red-400 transition hover:bg-red-500/10"
              >
                <X className="h-3.5 w-3.5" />
                <span>Limpar</span>
              </button>
            ) : null}
          </div>
        </div>

        <div className="px-6 md:px-12">
          {loading ? (
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 md:gap-4 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8">
              {Array.from({ length: 24 }).map((_, i) => (
                <div key={i} className="shimmer aspect-[2/3] rounded-lg bg-surface-100" />
              ))}
            </div>
          ) : items.length === 0 ? (
            <div className="py-24 text-center text-gray-400">
              Nenhum título encontrado para os filtros selecionados.
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 md:gap-4 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8">
              {items.map((item, idx) => (
                <PosterCard key={`${item.type || ''}-${item.id}-${idx}`} item={item} fluid />
              ))}
            </div>
          )}
          <div ref={sentinelRef} className="h-10" />
        </div>
      </div>

      {drawerOpen ? (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
          onClick={() => setDrawerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="h-full w-full max-w-sm overflow-y-auto border-l border-white/10 bg-[#0b0d14] p-6"
          >
            <div className="mb-6 flex items-center justify-between">
              <h2 className="text-lg font-bold">Filtros</h2>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                aria-label="Fechar filtros"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-gray-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-5">
              <div>
                <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-gray-400">
                  Ordenar por
                </label>
                <select
                  value={sort}
                  onChange={(e) => setSort(e.target.value)}
                  className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-white"
                >
                  {(filtersMeta?.sort_options || [
                    { value: 'recent', label: 'Mais recentes' },
                    { value: 'popular', label: 'Mais populares' },
                    { value: 'rating', label: 'Melhor avaliados' },
                  ]).map((opt) => (
                    <option key={opt.value} value={opt.value} className="bg-[#0b0d14]">
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              {filtersMeta?.genres?.length ? (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-gray-400">
                    Gênero
                  </label>
                  <select
                    value={genreId}
                    onChange={(e) => setGenreId(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-white"
                  >
                    <option value="" className="bg-[#0b0d14]">
                      Todos os gêneros
                    </option>
                    {filtersMeta.genres.map((g) => (
                      <option key={g.id} value={String(g.id)} className="bg-[#0b0d14]">
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              {filtersMeta?.platforms?.length ? (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-gray-400">
                    Plataforma
                  </label>
                  <select
                    value={platformId}
                    onChange={(e) => setPlatformId(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-white"
                  >
                    <option value="" className="bg-[#0b0d14]">
                      Todas as plataformas
                    </option>
                    {filtersMeta.platforms.map((p) => (
                      <option key={p.id} value={String(p.id)} className="bg-[#0b0d14]">
                        {p.name}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              {filtersMeta?.years?.length ? (
                <div>
                  <label className="mb-1.5 block text-xs font-semibold uppercase tracking-wider text-gray-400">
                    Ano
                  </label>
                  <select
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-white/5 px-3 py-2.5 text-sm text-white"
                  >
                    <option value="" className="bg-[#0b0d14]">
                      Qualquer ano
                    </option>
                    {filtersMeta.years.map((y) => (
                      <option key={y} value={String(y)} className="bg-[#0b0d14]">
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              ) : null}

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={clearFilters}
                  className="flex-1 rounded-xl border border-white/10 py-2.5 text-sm font-medium text-gray-300 hover:bg-white/5"
                >
                  Limpar
                </button>
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  className="flex-1 rounded-xl bg-brand-600 py-2.5 text-sm font-semibold text-white hover:bg-brand-500"
                >
                  Aplicar
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}

export function PlatformPage() {
  const { id } = useParams();
  const [platform, setPlatform] = useState<{ name?: string; logo?: string } | null>(null);
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .get(`/platforms/${id}`)
      .then(({ data }) => {
        setPlatform(data.platform || data);
        setItems(data.items || data.contents || data.data || []);
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id]);

  return (
    <div className="min-h-screen bg-black text-white">
      <Navbar />
      <div className="px-6 pb-24 pt-[calc(6rem+env(safe-area-inset-top))] md:px-12">
        {platform?.logo ? (
          <img src={platform.logo} alt={platform.name} className="mb-6 h-14 rounded-lg object-contain" />
        ) : (
          <h1 className="mb-6 text-2xl font-bold">{platform?.name || 'Plataforma'}</h1>
        )}
        {loading ? (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7">
            {Array.from({ length: 14 }).map((_, i) => (
              <div key={i} className="shimmer aspect-[2/3] rounded-lg bg-surface-100" />
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 md:gap-4 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8">
            {items.map((item, idx) => (
              <PosterCard key={`${item.id}-${idx}`} item={item} fluid />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

