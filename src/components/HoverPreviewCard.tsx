import { type ReactNode, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Loader2, Play, Plus } from 'lucide-react';
import { getContentPath, resolveContentType } from '../utils/content';
import { FAVORITES_CHANGED_EVENT, isCuratedFavorite, toggleCuratedFavorite } from '../utils/curatedFavorites';

export interface MediaItem {
  id: number;
  title: string;
  poster?: string;
  backdrop?: string;
  backdrop_titled?: string;
  logo?: string;
  mini_logo?: string;
  description?: string;
  synopsis?: string;
  year?: number | string;
  duration?: number;
  rating_avg?: number;
  genres?: Array<string | { id?: number; name: string }>;
  type?: string;
  content_type?: string;
  premium?: boolean;
  is_favorited?: boolean;
  percentage?: number;
  progress?: number;
  rank?: number;
  user_context?: { is_favorited?: boolean };
}

interface BoxBounds {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface PreviewCoords {
  from: BoxBounds;
  to: BoxBounds;
}

export function HoverPreviewCard({
  item,
  className = '',
  children,
}: {
  item: MediaItem;
  className?: string;
  children: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<PreviewCoords | null>(null);
  const [favorited, setFavorited] = useState(
    () => isCuratedFavorite(item),
  );
  const [toggling, setToggling] = useState(false);

  const openTimer = useRef<number | undefined>(undefined);
  const closeTimer = useRef<number | undefined>(undefined);
  const cardRef = useRef<HTMLDivElement>(null);

  const type = resolveContentType(item);
  const targetPath = getContentPath(item);

  const backdropSrc = item.backdrop || item.backdrop_titled || item.poster;
  const logoSrc = item.mini_logo || item.logo;
  const rating = Number(item.rating_avg || 0);
  const description = item.description || item.synopsis || '';
  const genreNames = (item.genres || [])
    .slice(0, 3)
    .map((g) => (typeof g === 'string' ? g : g.name))
    .filter(Boolean);

  const computeCoords = (): PreviewCoords | null => {
    const el = cardRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const scrollX = window.scrollX;
    const scrollY = window.scrollY;
    const previewW = 320;
    const previewH = 360;
    const centerLeft = rect.left + rect.width / 2 - previewW / 2;
    const clampedLeft = Math.max(16, Math.min(centerLeft, window.innerWidth - previewW - 16));
    const centerTop = rect.top + rect.height / 2 - previewH / 2;
    const clampedTop = Math.max(76, Math.min(centerTop, window.innerHeight - previewH - 20));
    return {
      from: {
        top: rect.top + scrollY,
        left: rect.left + scrollX,
        width: rect.width,
        height: rect.height,
      },
      to: {
        top: clampedTop + scrollY,
        left: clampedLeft + scrollX,
        width: previewW,
        height: previewH,
      },
    };
  };

  const handleEnter = () => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    window.clearTimeout(openTimer.current);
    window.clearTimeout(closeTimer.current);
    openTimer.current = window.setTimeout(() => {
      const next = computeCoords();
      if (next) {
        setCoords(next);
        setOpen(true);
      }
    }, 220);
  };

  const handleLeave = () => {
    window.clearTimeout(openTimer.current);
    closeTimer.current = window.setTimeout(() => setOpen(false), 120);
  };

  const handleImmediateClose = () => {
    window.clearTimeout(openTimer.current);
    window.clearTimeout(closeTimer.current);
    setOpen(false);
  };

  const handlePortalEnter = () => {
    window.clearTimeout(closeTimer.current);
  };

  const toggleFavorite = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (toggling || type === 'short') return;
    setToggling(true);
    try {
      setFavorited(toggleCuratedFavorite(item));
    } catch {
      setFavorited(isCuratedFavorite(item));
    } finally {
      setToggling(false);
    }
  };

  useEffect(() => {
    const syncFavorite = () => setFavorited(isCuratedFavorite(item));
    window.addEventListener(FAVORITES_CHANGED_EVENT, syncFavorite);
    window.addEventListener('storage', syncFavorite);
    return () => {
      window.removeEventListener(FAVORITES_CHANGED_EVENT, syncFavorite);
      window.removeEventListener('storage', syncFavorite);
    };
  }, [item]);

  useEffect(() => {
    if (!open) return;
    window.addEventListener('scroll', handleImmediateClose, true);
    window.addEventListener('resize', handleImmediateClose);
    return () => {
      window.removeEventListener('scroll', handleImmediateClose, true);
      window.removeEventListener('resize', handleImmediateClose);
    };
  }, [open]);

  useEffect(() => {
    return () => {
      window.clearTimeout(openTimer.current);
      window.clearTimeout(closeTimer.current);
    };
  }, []);

  return (
    <div
      ref={cardRef}
      className={`relative ${className}`}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
      onFocus={handleEnter}
      onBlur={handleLeave}
    >
      {children}
      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence initial={false}>
            {open && coords ? (
              <motion.div
                key="preview"
                initial={{ ...coords.from, opacity: 0.25, borderRadius: 8 }}
                animate={{ ...coords.to, opacity: 1, borderRadius: 10 }}
                exit={{ ...coords.from, opacity: 0, borderRadius: 8 }}
                transition={{ type: 'spring', stiffness: 420, damping: 36, mass: 0.85 }}
                onMouseEnter={handlePortalEnter}
                onMouseLeave={handleLeave}
                className="absolute z-[90] hidden overflow-hidden border border-white/15 bg-zinc-950 shadow-[0_22px_70px_rgba(0,0,0,0.72)] md:block"
              >
                <div className="relative h-[162px] overflow-hidden bg-surface-100">
                  {backdropSrc ? (
                    <img
                      src={backdropSrc}
                      alt=""
                      className="h-full w-full object-cover"
                      loading="lazy"
                      aria-hidden="true"
                    />
                  ) : null}
                  <div className="absolute inset-0 bg-gradient-to-t from-zinc-950 via-zinc-950/25 to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4">
                    {logoSrc ? (
                      <img
                        src={logoSrc}
                        alt={item.title}
                        className="max-h-14 max-w-[210px] object-contain object-left drop-shadow-xl"
                      />
                    ) : (
                      <h3 className="line-clamp-2 max-w-[240px] text-xl font-extrabold leading-tight text-white drop-shadow-xl">
                        {item.title}
                      </h3>
                    )}
                  </div>
                </div>

                <div className="space-y-3 p-4">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-semibold text-gray-200">
                    {rating > 0 ? (
                      <span className="flex items-center gap-1 text-white">
                        <img src="/ic_imdb.svg" alt="IMDb" className="h-4 w-8 object-contain" />
                        {rating.toFixed(1)}
                      </span>
                    ) : null}
                    {item.year ? <span>{item.year}</span> : null}
                    {item.duration && item.duration > 0 ? <span>{item.duration} min</span> : null}
                    {genreNames.map((g) => (
                      <span key={g} className="rounded bg-white/10 px-1.5 py-0.5 text-[11px] text-gray-100">
                        {g}
                      </span>
                    ))}
                  </div>

                  {description ? (
                    <p className="line-clamp-3 min-h-[3.75rem] text-sm leading-5 text-gray-300">
                      {description}
                    </p>
                  ) : null}

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={toggleFavorite}
                      disabled={toggling || type === 'short'}
                      className="flex h-10 flex-1 items-center justify-center gap-2 rounded-md border border-white/20 bg-white/10 px-3 text-sm font-semibold text-white transition hover:bg-white/20 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {toggling ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : favorited ? (
                        <Check className="h-4 w-4" />
                      ) : (
                        <Plus className="h-4 w-4" />
                      )}
                      {favorited ? 'Salvo' : 'Salvar na lista'}
                    </button>
                    <Link
                      to={targetPath}
                      className="flex h-10 flex-1 items-center justify-center gap-2 rounded-md bg-white px-3 text-sm font-bold text-black transition hover:bg-gray-200"
                    >
                      <Play className="h-4 w-4 text-black" fill="black" />
                      Ver agora
                    </Link>
                  </div>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>,
          document.body,
        )}
    </div>
  );
}

export function PosterCard({ item, fluid }: { item: MediaItem; fluid?: boolean }) {
  const [loaded, setLoaded] = useState(false);
  const path = getContentPath(item);
  const pct =
    item.percentage ??
    (item.progress && item.duration ? Math.round((item.progress / item.duration) * 100) : null);

  return (
    <HoverPreviewCard
      item={item}
      className={`group/card ${fluid ? 'w-full' : 'w-[160px] shrink-0 md:w-[200px]'}`}
    >
      <Link to={path}>
        <div className="relative aspect-[2/3] cursor-pointer overflow-hidden rounded-lg bg-surface-100">
          {!loaded ? <div className="shimmer absolute inset-0" /> : null}
          <img
            src={item.poster}
            alt={item.title}
            loading="lazy"
            onLoad={() => setLoaded(true)}
            className={`h-full w-full object-cover transition-transform duration-300 group-hover/card:scale-105 ${
              loaded ? 'opacity-100' : 'opacity-0'
            }`}
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent opacity-0 transition-opacity duration-200 group-hover/card:opacity-100" />
          <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover/card:opacity-100">
            <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white/90">
              <Play className="ml-0.5 h-5 w-5 text-black" fill="black" />
            </div>
          </div>
          {item.premium ? (
            <span className="absolute right-2 top-2 rounded bg-yellow-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-yellow-300 backdrop-blur">
              VIP
            </span>
          ) : null}
          {pct != null && pct > 0 ? (
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/20">
              <div
                className="h-full rounded-r-full bg-brand-500"
                style={{ width: `${Math.min(pct, 100)}%` }}
              />
            </div>
          ) : null}
        </div>
        <p className="mt-2 truncate text-sm font-medium text-gray-200 transition-colors duration-200 group-hover/card:text-white">
          {item.title}
        </p>
      </Link>
    </HoverPreviewCard>
  );
}
