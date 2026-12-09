import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Bookmark, Clock, Search, TrendingUp, X } from 'lucide-react';
import { api } from '../api/client';
import { FAVORITES_CHANGED_EVENT, readCuratedFavorites, toggleCuratedFavorite } from '../utils/curatedFavorites';
import Navbar from '../components/Navbar';
import { type MediaItem, PosterCard } from '../components/HoverPreviewCard';

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQ = searchParams.get('q') || '';
  const [input, setInput] = useState(initialQ);
  const [debounced, setDebounced] = useState(initialQ);
  const [typeFilter, setTypeFilter] = useState(searchParams.get('type') || '');
  const [results, setResults] = useState<MediaItem[]>([]);
  const [trending, setTrending] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [recent, setRecent] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('cinepl-recent-searches') || '[]');
    } catch {
      return [];
    }
  });
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
    api
      .get('/search/trending')
      .then(({ data }) => {
        const list = Array.isArray(data) ? data : data?.data || [];
        setTrending(
          list.map((t: string | { title?: string; query?: string }) =>
            typeof t === 'string' ? t : t.title || t.query || '',
          ).filter(Boolean),
        );
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(() => setDebounced(input.trim()), 350);
    return () => clearTimeout(t);
  }, [input]);

  useEffect(() => {
    const next: Record<string, string> = {};
    if (debounced) next.q = debounced;
    if (typeFilter) next.type = typeFilter;
    setSearchParams(next, { replace: true });
    setPage(1);
  }, [debounced, typeFilter, setSearchParams]);

  useEffect(() => {
    if (debounced.length < 2) {
      setResults([]);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const params: Record<string, string | number> = { q: debounced, page, per_page: 24 };
    if (typeFilter) params.type = typeFilter;
    api
      .get('/search', { params })
      .then(({ data }) => {
        if (cancelled) return;
        const rows = data?.data || [];
        setResults((prev) => (page === 1 ? rows : [...prev, ...rows]));
        setLastPage(data?.meta?.last_page || 1);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [debounced, typeFilter, page]);

  const saveRecent = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    const next = [trimmed, ...recent.filter((r) => r !== trimmed)].slice(0, 8);
    setRecent(next);
    localStorage.setItem('cinepl-recent-searches', JSON.stringify(next));
  };

  return (
    <div className="min-h-screen bg-black text-white">
      <Navbar />
      <div className="px-6 pb-24 pt-[calc(6rem+env(safe-area-inset-top))] md:px-12">
        <div className="mx-auto mb-8 max-w-2xl">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (input.trim().length >= 2) saveRecent(input);
            }}
            className="relative"
          >
            <Search className="absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-gray-400" />
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Buscar filmes, séries, animes..."
              className="w-full rounded-2xl border border-white/15 bg-white/10 py-3.5 pl-12 pr-12 text-sm text-white placeholder-gray-400 focus:border-brand-500 focus:outline-none"
            />
            {input ? (
              <button
                type="button"
                aria-label="Limpar busca"
                onClick={() => {
                  setInput('');
                  setDebounced('');
                  setResults([]);
                }}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            ) : null}
          </form>

          <div className="mt-4 flex flex-wrap gap-2">
            {[
              { key: '', label: 'Todos' },
              { key: 'movie', label: 'Filmes' },
              { key: 'series', label: 'Séries' },
              { key: 'anime', label: 'Animes' },
            ].map((t) => (
              <button
                key={t.key}
                type="button"
                onClick={() => setTypeFilter(t.key)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold transition ${
                  typeFilter === t.key ? 'bg-white text-black' : 'bg-white/10 text-gray-300 hover:bg-white/20'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {debounced.length < 2 ? (
          <div className="mx-auto max-w-2xl space-y-8">
            {recent.length > 0 ? (
              <div>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-300">
                    <Clock className="h-4 w-4" />
                    Buscas recentes
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      setRecent([]);
                      localStorage.removeItem('cinepl-recent-searches');
                    }}
                    className="text-xs text-gray-500 hover:text-white"
                  >
                    Limpar
                  </button>
                </div>
                <div className="flex flex-wrap gap-2">
                  {recent.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => {
                        setInput(q);
                        setDebounced(q);
                      }}
                      className="rounded-full bg-white/[0.08] px-3.5 py-1.5 text-xs font-medium text-gray-200 hover:bg-white/15"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {trending.length > 0 ? (
              <div>
                <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold text-gray-300">
                  <TrendingUp className="h-4 w-4 text-brand-400" />
                  Em alta
                </h2>
                <div className="flex flex-wrap gap-2">
                  {trending.map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setInput(t);
                        setDebounced(t);
                      }}
                      className="rounded-full border border-white/10 bg-white/5 px-3.5 py-1.5 text-xs font-medium text-gray-200 hover:bg-white/15"
                    >
                      {t}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : loading && page === 1 ? (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7">
            {Array.from({ length: 14 }).map((_, i) => (
              <div key={i} className="shimmer aspect-[2/3] rounded-lg bg-surface-100" />
            ))}
          </div>
        ) : results.length === 0 ? (
          <p className="py-20 text-center text-gray-400">
            Nenhum resultado encontrado para &ldquo;{debounced}&rdquo;.
          </p>
        ) : (
          <>
            <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 md:gap-4 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8">
              {results.map((item, idx) => (
                <PosterCard key={`${item.type || ''}-${item.id}-${idx}`} item={item} fluid />
              ))}
            </div>
            {page < lastPage ? (
              <div className="mt-8 text-center">
                <button
                  type="button"
                  onClick={() => setPage((p) => p + 1)}
                  className="rounded-full bg-white/10 px-6 py-2.5 text-sm font-semibold hover:bg-white/20"
                >
                  Carregar mais
                </button>
              </div>
            ) : null}
          </>
        )}
      </div>
    </div>
  );
}

const LIST_TABS = [
  { key: '', label: 'Todos' },
  { key: 'movie', label: 'Filmes' },
  { key: 'series', label: 'Séries' },
  { key: 'anime', label: 'Animes' },
];

export function MyListPage() {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('');
  const [removingId, setRemovingId] = useState<number | null>(null);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    const syncItems = () => {
      setItems(readCuratedFavorites());
      setLoading(false);
    };
    syncItems();
    window.addEventListener(FAVORITES_CHANGED_EVENT, syncItems);
    window.addEventListener('storage', syncItems);
    return () => {
      window.removeEventListener(FAVORITES_CHANGED_EVENT, syncItems);
      window.removeEventListener('storage', syncItems);
    };
  }, []);

  const filtered = useMemo(
    () => (filter ? items.filter((i) => i.type === filter) : items),
    [items, filter],
  );

  const counts = useMemo(() => {
    const map: Record<string, number> = { '': items.length };
    LIST_TABS.forEach((t) => {
      if (t.key) map[t.key] = items.filter((i) => i.type === t.key).length;
    });
    return map;
  }, [items]);

  const removeItem = async (item: MediaItem) => {
    if (removingId) return;
    setRemovingId(item.id);
    setSaveError('');
    try {
      toggleCuratedFavorite(item);
    } catch {
      setSaveError('Não foi possível atualizar sua lista neste navegador.');
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <div className="min-h-screen bg-black text-white">
      <Navbar />
      <div className="px-6 pb-24 pt-[calc(5rem+env(safe-area-inset-top))] md:px-12">
        <div className="mb-6">
          <h1 className="mb-1 text-2xl font-bold">Minha Lista</h1>
          <p className="text-sm text-gray-500">
            {loading
              ? 'Carregando...'
              : `${items.length} título${items.length === 1 ? '' : 's'} salvo${items.length === 1 ? '' : 's'}`}
          </p>
        </div>
        {saveError ? <p role="alert" className="mb-4 text-sm text-red-300">{saveError}</p> : null}

        {!loading && items.length > 0 ? (
          <div className="scrollbar-hide mb-6 flex items-center gap-2 overflow-x-auto">
            {LIST_TABS.map((tab) =>
              counts[tab.key] > 0 || tab.key === '' ? (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setFilter(tab.key)}
                  className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm font-medium transition-all ${
                    filter === tab.key
                      ? 'bg-white text-black'
                      : 'bg-white/10 text-gray-300 hover:bg-white/20'
                  }`}
                >
                  {tab.label}
                  {tab.key && counts[tab.key] > 0 ? (
                    <span className="ml-1.5 text-xs opacity-60">{counts[tab.key]}</span>
                  ) : null}
                </button>
              ) : null,
            )}
          </div>
        ) : null}

        {loading ? (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 md:gap-4 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8">
            {Array.from({ length: 16 }).map((_, i) => (
              <div key={i} className="shimmer aspect-[2/3] rounded-lg bg-surface-100" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-32">
            <Bookmark className="mb-4 h-14 w-14 text-gray-700" />
            <p className="mb-1 text-lg text-gray-400">Sua lista está vazia</p>
            <p className="text-sm text-gray-600">
              Adicione filmes e séries aos favoritos para vê-los aqui
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 md:gap-4 lg:grid-cols-6 xl:grid-cols-7 2xl:grid-cols-8">
            {filtered.map((item) => (
              <div key={`${item.type}-${item.id}`} className="relative">
                <PosterCard item={item} fluid />
                <button
                  type="button"
                  onClick={() => removeItem(item)}
                  aria-label={`Remover ${item.title}`}
                  className="absolute left-2 top-2 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-black/75 text-white hover:bg-red-600"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
