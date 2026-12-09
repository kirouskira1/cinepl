import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Play, Radio, Tv, X } from 'lucide-react';
import { api } from '../api/client';
import { type MediaItem, PosterCard } from './HoverPreviewCard';
import { getContentPath } from '../utils/content';

export function CarouselSkeletonRow() {
  return (
    <section className="px-6 py-3 md:px-12">
      <div className="shimmer mb-3 h-6 w-48 rounded-lg bg-white/5" />
      <div className="flex gap-3 overflow-hidden">
        {Array.from({ length: 8 }).map((_, idx) => (
          <div key={idx} className="w-[160px] shrink-0 md:w-[200px]">
            <div className="shimmer aspect-[2/3] rounded-lg bg-neutral-900" />
            <div className="shimmer mt-2 h-4 w-3/4 rounded bg-white/5" />
            <div className="shimmer mt-1 h-3 w-1/2 rounded bg-white/5" />
          </div>
        ))}
      </div>
    </section>
  );
}

export function ContentCarousel({
  title,
  items,
  titleExtra,
}: {
  title: string;
  items: MediaItem[];
  titleExtra?: ReactNode;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(true);

  if (!items || items.length === 0) return null;

  const scrollRow = (dir: 'left' | 'right') => {
    const el = rowRef.current;
    if (!el) return;
    const dist = el.clientWidth * 0.8;
    el.scrollBy({ left: dir === 'right' ? dist : -dist, behavior: 'smooth' });
  };

  return (
    <section className="group/row relative px-6 py-3 md:px-12">
      <h2 className="mb-3 flex items-center gap-3 text-lg font-bold md:text-xl">
        {title}
        {titleExtra}
      </h2>
      <div className="relative -mx-6 md:-mx-12">
        {canLeft ? (
          <button
            type="button"
            onClick={() => scrollRow('left')}
            aria-label="Rolar para esquerda"
            className="absolute bottom-0 left-0 top-0 z-20 flex w-12 items-center justify-center bg-gradient-to-r from-black to-transparent opacity-0 transition-opacity group-hover/row:opacity-100 md:w-16"
          >
            <ChevronLeft className="h-7 w-7" />
          </button>
        ) : null}
        {canRight ? (
          <button
            type="button"
            onClick={() => scrollRow('right')}
            aria-label="Rolar para direita"
            className="absolute bottom-0 right-0 top-0 z-20 flex w-12 items-center justify-center bg-gradient-to-l from-black to-transparent opacity-0 transition-opacity group-hover/row:opacity-100 md:w-16"
          >
            <ChevronRight className="h-7 w-7" />
          </button>
        ) : null}
        <div
          ref={rowRef}
          onScroll={() => {
            const el = rowRef.current;
            if (!el) return;
            setCanLeft(el.scrollLeft > 20);
            setCanRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 20);
          }}
          className="hide-scrollbar flex gap-3 overflow-x-auto scroll-smooth px-6 md:px-12"
        >
          {items.map((item, idx) => (
            <PosterCard key={`${item.type || ''}-${item.id ?? idx}-${idx}`} item={item} />
          ))}
        </div>
      </div>
    </section>
  );
}

const TOP10_PATHS: Record<string, string> = {
  '0': 'm256 0c-109.482 0-165 86.518-165 255.194 0 63.267 0 256.806 165 256.806 109.482 0 165-86.737 165-255.839 0-169.307-55.518-256.161-165-256.161zm0 105.707c45.26 0 42.349 104.904 42.349 150.454 0 45.233 3.176 150.132-42.349 150.132-45.361 0-42.349-104.514-42.349-150.132 0-45.363-3.228-150.454 42.349-150.454z',
  '1': 'm376 512v-512h-99.902l-3.56 9.932c-9.419 26.294-27.202 49.746-52.837 69.697-26.528 20.684-51.211 34.849-73.359 42.1l-10.342 3.383v114.771l19.702-6.519c36.387-12.012 69.448-29.268 98.672-51.445v330.081z',
  '2': 'm436.879 148.037c0-73.682-52.808-148.037-170.786-148.037-105.308 0-166.875 53.555-178.067 154.878l-1.67 15.103 124.336 12.114 1.025-15.439c3.545-53.467 28.286-60.674 52.031-60.674 32.285 0 48.647 16.348 48.647 48.589 0 94.33-216.104 166.375-235.43 340.774l-1.844 16.655h361.758v-117.107h-171.797c54.405-60.11 171.797-126.067 171.797-246.856z',
  '3': 'm363.395 231.083c33.926-25.107 51.079-56.792 51.079-94.526 0-66.636-60.732-136.557-162.378-136.557-158.476 0-167.63 144.392-171.108 151.117l118.74 19.087c1.679-4.734-1.149-65.142 49.658-65.142 45.748 0 47.476 48.183 27.715 67.441-13.91 13.568-22.534 11.392-65.405 14.78l-15.601 109.058c14.685-3.471 39.459-12.041 61.758-12.041 25.591 0 51.416 18.164 51.416 58.755 0 43.682-27.524 63.237-54.8 63.237-57.998 0-55.866-65.857-57.524-70.195l-121.787 13.975c1.564 3.002 3.976 161.928 179.985 161.928 101.895 0 181.699-73.085 181.699-165.092 0-52.207-27.934-94.936-73.447-115.825z',
  '4': 'm379.018 0h-96.988l-206.03 314.106v99.697h187.852v98.197h115.166v-98.196h56.982v-110.537h-56.982zm-178.14 303.267 62.974-97.5v97.5z',
  '5': 'm272.399 153.729c-15.044 0-30 2.227-44.722 6.621l7.72-42.524h178.606v-117.826h-274.802l-53.54 278.621 99.727 14.077c4.191-3.409 26.049-35.874 66.929-35.874 37.383 0 57.964 25.972 57.964 73.11 0 49.248-20.669 78.647-55.283 78.647-55.767 0-54.844-65.602-56.279-68.613l-123.722 12.496c1.589 3.083 6.57 159.536 178.989 159.536 118.872 0 183.018-94.644 183.018-183.706-.001-114.609-82.808-174.565-164.605-174.565z',
  '6': 'm207.528 187.158c6.797-50.501 21.724-82.211 58.418-82.211 16.025 0 34.995 4.49 39.39 39.523l1.816 14.535 122.314-12.844-2.798-15.76c-14.574-82.238-71.073-130.401-154.994-130.401-126.182 0-195.674 92.76-195.674 259.368 0 162.263 66.138 252.632 186.24 252.632 102.305 0 173.76-72.685 173.76-175.335-.015-146.489-147.158-200.781-228.472-149.507zm54.712 76.875c32.93 0 51.064 26.14 51.064 73.594 0 31.374-8.042 68.783-46.348 68.783-26.382 0-54.771-24.041-54.771-76.802.002-41.053 18.708-65.575 50.055-65.575z',
  '7': 'm76 118.646h203.628c-111.729 149.702-123.431 274.51-136.348 393.354h123.516c20.146-158.928 47.398-305.069 164.531-416.411l4.673-4.424v-91.165h-360z',
  '8': 'm359.389 233.456c30.161-22.441 47.611-56.338 47.611-96.328 0-82.69-60.268-137.128-152.553-137.128-92.3 0-152.447 54.438-152.447 137.128 0 41.118 17.652 74.736 49.381 97.017-38.701 26.337-60.381 68.496-60.381 119.267 0 94.263 67.31 158.588 167.49 158.588 98.873 0 162.51-68.304 162.51-162.44 0-49.6-22.119-90.66-61.611-116.104zm-103.697 54.199c33.706 0 48.794 29.165 48.794 58.066 0 39.36-17.769 62.856-47.549 62.856-24.038 0-49.731-16.772-49.731-63.823 0-21.21 10.21-57.099 48.486-57.099zm-1.245-102.085c-25.254 0-39.155-14.927-39.155-42.041 0-25.723 14.985-41.074 40.093-41.074 24.316 0 38.833 15.234 38.833 40.752 0 27.319-14.121 42.363-39.771 42.363z',
  '9': 'm250.023 0c-93.632 0-159.023 72.528-159.023 174.936 0 109.849 74.678 169.116 144.932 169.116 23.306 0 44.297-5.977 62.783-17.827-5.83 45.059-18.442 80.435-50.83 80.435-39.824 0-33.909-47.047-36.753-53.848l-113.804 13.125c4.562 10.036-2.356 146.063 144.111 146.063 115.796 0 179.561-92.582 179.561-258.886 0-162.583-60.718-253.114-170.977-253.114zm44.444 182.304c0 10.972-2.109 65.742-43.828 65.742-40.664 0-45.059-51.123-45.059-73.11 0-31.597 7.017-69.272 40.459-69.272 35.537-.001 48.428 45.834 48.428 76.64z',
};

const TOP10_VIEWBOXES: Record<string, string> = {
  '0': '83 -8 346 528',
  '1': '128 -8 256 528',
  '2': '69 -8 376 528',
  '3': '69 -8 378 528',
  '4': '68 -8 378 528',
  '5': '77 -8 362 528',
  '6': '68 -8 376 528',
  '7': '68 -8 376 528',
  '8': '83 -8 346 528',
  '9': '83 -8 346 528',
};

export function Top10Carousel({ title, items }: { title: string; items: MediaItem[] }) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(true);

  if (!items || items.length === 0) return null;

  const scrollRow = (dir: 'left' | 'right') => {
    const el = rowRef.current;
    if (!el) return;
    const dist = el.clientWidth * 0.8;
    el.scrollBy({ left: dir === 'right' ? dist : -dist, behavior: 'smooth' });
  };

  return (
    <section className="group/row relative px-6 py-3 md:px-12">
      <h2 className="mb-3 text-lg font-bold md:text-xl">{title}</h2>
      <div className="relative -mx-6 md:-mx-12">
        {canLeft ? (
          <button
            type="button"
            onClick={() => scrollRow('left')}
            aria-label="Rolar para esquerda"
            className="absolute bottom-0 left-0 top-0 z-20 flex w-12 items-center justify-center bg-gradient-to-r from-black to-transparent opacity-0 transition-opacity group-hover/row:opacity-100 md:w-16"
          >
            <ChevronLeft className="h-7 w-7" />
          </button>
        ) : null}
        {canRight ? (
          <button
            type="button"
            onClick={() => scrollRow('right')}
            aria-label="Rolar para direita"
            className="absolute bottom-0 right-0 top-0 z-20 flex w-12 items-center justify-center bg-gradient-to-l from-black to-transparent opacity-0 transition-opacity group-hover/row:opacity-100 md:w-16"
          >
            <ChevronRight className="h-7 w-7" />
          </button>
        ) : null}
        <div
          ref={rowRef}
          onScroll={() => {
            const el = rowRef.current;
            if (!el) return;
            setCanLeft(el.scrollLeft > 20);
            setCanRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 20);
          }}
          className="hide-scrollbar flex gap-8 overflow-x-auto scroll-smooth px-6 md:px-12"
        >
          {items.map((item, idx) => {
            const rank = item.rank ?? idx + 1;
            const digits = String(rank).split('');
            const isDouble = rank >= 10;
            const cfg = isDouble
              ? {
                  position: 'left-[1rem]',
                  svgHeight: 'h-[120px] md:h-[140px]',
                  posterMargin: 'ml-[5.5rem] md:ml-[6.5rem]',
                }
              : rank === 1
                ? {
                    position: 'left-[-2.5rem]',
                    svgHeight: 'h-[140px] md:h-[160px]',
                    posterMargin: 'ml-6 md:ml-7',
                  }
                : {
                    position: '-left-10 md:-left-12',
                    svgHeight: 'h-[140px] md:h-[160px]',
                    posterMargin: 'ml-10 md:ml-12',
                  };
            return (
              <div
                key={item.id}
                className={`group/card relative shrink-0 ${idx === 0 ? 'pl-8' : ''}`}
              >
                <Link to={getContentPath(item)} className="block">
                  <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute bottom-0 z-0 flex select-none items-end ${cfg.position}`}
                  >
                    {digits.map((d, dIdx) => (
                      <svg
                        key={dIdx}
                        viewBox={(isDouble && TOP10_VIEWBOXES[d]) || '-8 -8 528 528'}
                        className={`${cfg.svgHeight} w-auto`}
                        style={isDouble ? { marginLeft: dIdx === 0 ? '-1rem' : '0.15rem' } : undefined}
                      >
                        <defs>
                          <linearGradient id={`top10g-${item.id}-${dIdx}`} x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0%" stopColor="rgb(var(--color-brand-300-rgb, 147 180 253))" />
                            <stop offset="52%" stopColor="rgb(var(--color-brand-500-rgb, 59 108 246))" />
                            <stop offset="100%" stopColor="rgb(var(--color-brand-950-rgb, 23 34 84))" />
                          </linearGradient>
                        </defs>
                        <path
                          d={TOP10_PATHS[d] || TOP10_PATHS['1']}
                          fill={`url(#top10g-${item.id}-${dIdx})`}
                          stroke="rgb(var(--color-brand-300-rgb, 147 180 253) / 0.35)"
                          strokeWidth="6"
                        />
                      </svg>
                    ))}
                  </div>
                  <div
                    className={`relative z-10 w-[135px] overflow-hidden rounded-lg bg-surface-100 md:w-[165px] ${cfg.posterMargin}`}
                  >
                    <div className="aspect-[2/3]">
                      <img
                        src={item.poster}
                        alt={item.title}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover/card:scale-105"
                      />
                    </div>
                  </div>
                  <p className={`mt-2 w-[135px] truncate text-sm font-medium text-gray-200 md:w-[165px] ${cfg.posterMargin}`}>
                    {item.title}
                  </p>
                </Link>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export interface PlatformItem {
  id: number;
  name: string;
  logo: string;
}

export function PlatformsCarousel({ platforms }: { platforms: PlatformItem[] }) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(true);

  if (!platforms || platforms.length === 0) return null;

  const scrollRow = (dir: 'left' | 'right') => {
    const el = rowRef.current;
    if (!el) return;
    const dist = el.clientWidth * 0.8;
    el.scrollBy({ left: dir === 'right' ? dist : -dist, behavior: 'smooth' });
  };

  return (
    <section className="group/row relative px-6 py-3 md:px-12">
      <h2 className="mb-3 text-lg font-bold md:text-xl">Plataformas</h2>
      <div className="relative -mx-6 md:-mx-12">
        {canLeft ? (
          <button
            type="button"
            onClick={() => scrollRow('left')}
            aria-label="Rolar para esquerda"
            className="absolute bottom-0 left-0 top-0 z-20 flex w-12 items-center justify-center bg-gradient-to-r from-black to-transparent opacity-0 transition-opacity group-hover/row:opacity-100 md:w-16"
          >
            <ChevronLeft className="h-7 w-7" />
          </button>
        ) : null}
        {canRight ? (
          <button
            type="button"
            onClick={() => scrollRow('right')}
            aria-label="Rolar para direita"
            className="absolute bottom-0 right-0 top-0 z-20 flex w-12 items-center justify-center bg-gradient-to-l from-black to-transparent opacity-0 transition-opacity group-hover/row:opacity-100 md:w-16"
          >
            <ChevronRight className="h-7 w-7" />
          </button>
        ) : null}
        <div
          ref={rowRef}
          onScroll={() => {
            const el = rowRef.current;
            if (!el) return;
            setCanLeft(el.scrollLeft > 20);
            setCanRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 20);
          }}
          className="hide-scrollbar flex gap-3 overflow-x-auto overflow-y-visible scroll-smooth px-6 py-2 md:px-12"
        >
          {platforms.map((p) => (
            <Link
              key={p.id}
              to={`/platforms/${p.id}`}
              className="w-44 shrink-0 transition-transform duration-200 hover:scale-105 sm:w-52 md:w-60"
            >
              <div className="relative aspect-video overflow-hidden rounded-lg bg-surface-100">
                <img src={p.logo} alt={p.name} loading="lazy" className="h-full w-full object-cover" />
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

export interface EpgBriefProgram {
  title: string;
  subtitle?: string;
  category?: string;
  description?: string;
  start: number;
  stop: number;
}

export interface FreeChannelItem {
  id: number;
  name: string;
  banner_logo?: string;
  mini_logo?: string;
  stream_url?: string;
  direct_url?: string;
  fallback_urls?: string[];
  is_active?: boolean;
  category?: string;
  source_id?: string;
  source_name?: string;
  epg_id?: string;
  current_program?: EpgBriefProgram;
  next_program?: EpgBriefProgram;
}

export function FreeChannelsRow({ channels, title = 'Canais Grátis', favoritesOnly = false }: { channels: FreeChannelItem[]; title?: string; favoritesOnly?: boolean }) {
  const rowRef = useRef<HTMLDivElement>(null);
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(true);
  const navigate = useNavigate();

  if (!channels || channels.length === 0) return null;

  const scrollRow = (dir: 'left' | 'right') => {
    const el = rowRef.current;
    if (!el) return;
    const dist = el.clientWidth * 0.8;
    el.scrollBy({ left: dir === 'right' ? dist : -dist, behavior: 'smooth' });
  };

  return (
    <section className="group/row relative px-6 py-3 md:px-12">
      <div className="mb-3 flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-bold md:text-xl">
          <Tv className="h-5 w-5 text-brand-500 animate-pulse" />
          {title}
        </h2>
        <Link
          to={favoritesOnly ? '/channels?favorites=1' : '/channels'}
          className="text-xs font-medium text-gray-400 transition-colors hover:text-white md:text-sm"
        >
          Ver todos →
        </Link>
      </div>
      <div className="relative -mx-6 md:-mx-12">
        {canLeft ? (
          <button
            type="button"
            onClick={() => scrollRow('left')}
            aria-label="Rolar para esquerda"
            className="absolute bottom-0 left-0 top-0 z-20 flex w-12 items-center justify-center bg-gradient-to-r from-black to-transparent opacity-0 transition-opacity group-hover/row:opacity-100 md:w-16"
          >
            <ChevronLeft className="h-7 w-7" />
          </button>
        ) : null}
        {canRight ? (
          <button
            type="button"
            onClick={() => scrollRow('right')}
            aria-label="Rolar para direita"
            className="absolute bottom-0 right-0 top-0 z-20 flex w-12 items-center justify-center bg-gradient-to-l from-black to-transparent opacity-0 transition-opacity group-hover/row:opacity-100 md:w-16"
          >
            <ChevronRight className="h-7 w-7" />
          </button>
        ) : null}
        <div
          ref={rowRef}
          onScroll={() => {
            const el = rowRef.current;
            if (!el) return;
            setCanLeft(el.scrollLeft > 20);
            setCanRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 20);
          }}
          className="hide-scrollbar flex gap-3 overflow-x-auto scroll-smooth px-6 md:px-12"
        >
          {channels.map((ch) => (
            <button
              key={ch.id}
              type="button"
              onClick={() => navigate(`/channels?ch=${ch.id}`)}
              className="group/card relative w-36 flex-shrink-0 overflow-hidden rounded-xl border border-white/[0.06] bg-white/5 text-left transition-all duration-200 hover:scale-[1.03] hover:border-white/20 hover:bg-white/10 sm:w-44 md:w-52"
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
                  className="h-full w-full object-contain p-3 transition-transform duration-300 group-hover/card:scale-105"
                />
                <div className="absolute right-2 top-2 flex items-center gap-1 rounded-md bg-brand-600/90 px-2 py-0.5 backdrop-blur-sm">
                  <Radio className="h-3 w-3 text-white" />
                  <span className="text-[10px] font-bold uppercase tracking-wide text-white">Grátis</span>
                </div>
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
                    className="h-7 w-7 flex-shrink-0 rounded-md bg-white/10 object-contain p-0.5"
                  />
                ) : null}
                <div className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-white">{ch.name}</span>
                  {ch.current_program?.title ? (
                    <span className="block truncate text-[11px] text-gray-400">
                      Agora: {ch.current_program.title}
                    </span>
                  ) : null}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

export interface ContinueWatchingItem {
  id: number;
  title: string;
  poster?: string;
  backdrop?: string;
  type: 'movie' | 'series' | 'anime';
  progress: number;
  duration: number;
  episodeLabel?: string;
  episode?: { number?: number; title?: string; season_number?: number } | null;
  seasonNumber?: number;
}

export function ContinueWatchingCarousel({
  items,
  onRemove,
}: {
  items: ContinueWatchingItem[];
  onRemove: (item: ContinueWatchingItem) => void;
}) {
  const rowRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const [canLeft, setCanLeft] = useState(false);
  const [canRight, setCanRight] = useState(true);

  if (!items || items.length === 0) return null;

  const scrollRow = (dir: 'left' | 'right') => {
    const el = rowRef.current;
    if (!el) return;
    const dist = el.clientWidth * 0.8;
    el.scrollBy({ left: dir === 'right' ? dist : -dist, behavior: 'smooth' });
  };

  return (
    <section className="group/row relative px-6 py-3 md:px-12">
      <h2 className="mb-3 text-lg font-bold md:text-xl">Continue Assistindo</h2>
      <div className="relative -mx-6 md:-mx-12">
        {canLeft ? (
          <button
            type="button"
            onClick={() => scrollRow('left')}
            aria-label="Rolar para esquerda"
            className="absolute bottom-0 left-0 top-0 z-20 flex w-12 items-center justify-center bg-gradient-to-r from-black to-transparent opacity-0 transition-opacity group-hover/row:opacity-100 md:w-16"
          >
            <ChevronLeft className="h-7 w-7" />
          </button>
        ) : null}
        {canRight ? (
          <button
            type="button"
            onClick={() => scrollRow('right')}
            aria-label="Rolar para direita"
            className="absolute bottom-0 right-0 top-0 z-20 flex w-12 items-center justify-center bg-gradient-to-l from-black to-transparent opacity-0 transition-opacity group-hover/row:opacity-100 md:w-16"
          >
            <ChevronRight className="h-7 w-7" />
          </button>
        ) : null}
        <div
          ref={rowRef}
          onScroll={() => {
            const el = rowRef.current;
            if (!el) return;
            setCanLeft(el.scrollLeft > 20);
            setCanRight(el.scrollLeft < el.scrollWidth - el.clientWidth - 20);
          }}
          className="hide-scrollbar flex gap-3 overflow-x-auto scroll-smooth px-6 md:px-12"
        >
          {items.map((item) => {
            const pct = item.duration > 0 ? Math.round((item.progress / item.duration) * 100) : 0;
            const remaining = Math.max(1, Math.ceil(Math.max(0, item.duration - item.progress) / 60));
            const subtitle = item.type !== 'movie' && item.episodeLabel
              ? `${item.episodeLabel} · ${remaining}min restantes`
              : item.type !== 'movie' && item.episode?.number
                ? `T${item.seasonNumber || 1} · Ep. ${item.episode.number}`
                : `${remaining}min restantes`;

            return (
              <div
                key={`${item.type}-${item.id}`}
                className="group/card relative w-[260px] shrink-0 sm:w-[300px] md:w-[340px]"
              >
                <div
                  onClick={() => navigate(getContentPath(item), { state: { continueWatching: true } })}
                  className="relative aspect-video cursor-pointer overflow-hidden rounded-lg bg-surface-100 shadow-lg shadow-black/25"
                >
                  <img
                    src={item.backdrop || item.poster}
                    alt={item.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-300 group-hover/card:scale-105"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                  <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity group-hover/card:opacity-100">
                    <div className="flex h-11 w-11 items-center justify-center rounded-full bg-white/90">
                      <Play className="ml-0.5 h-5 w-5 text-black" fill="black" />
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label="Remover de continuar assistindo"
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemove(item);
                    }}
                    className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-white opacity-0 transition hover:bg-black group-hover/card:opacity-100"
                  >
                    <X className="h-4 w-4" />
                  </button>
                  <div className="absolute bottom-0 left-0 right-0 h-1 bg-white/20">
                    <div
                      className="h-full rounded-r-full bg-brand-500"
                      style={{ width: `${Math.min(pct, 100)}%` }}
                    />
                  </div>
                </div>
                <p className="mt-2 truncate text-sm font-medium text-white">{item.title}</p>
                <p className="truncate text-xs text-gray-400">{subtitle}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export interface FootballTeam {
  id?: number;
  name?: string;
  badge?: string;
}

export interface FootballEvent {
  id: number;
  is_live?: boolean;
  status?: string;
  status_text?: string;
  round?: number | string;
  timestamp?: string;
  date?: string;
  time?: string;
  home_score?: number | null;
  away_score?: number | null;
  home_team?: FootballTeam;
  away_team?: FootballTeam;
  league?: { id?: number; name?: string; badge?: string };
  channels?: Array<{ id?: number; name?: string }>;
}

const TEAM_COLORS_FALLBACK: Array<[number, number, number]> = [
  [220, 38, 38],
  [37, 99, 235],
  [16, 185, 129],
  [245, 158, 11],
  [139, 92, 246],
];

function hashTeamColor(name?: string): [number, number, number] {
  if (!name) return [148, 163, 184];
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = (hash * 31 + name.charCodeAt(i)) | 0;
  return TEAM_COLORS_FALLBACK[Math.abs(hash) % TEAM_COLORS_FALLBACK.length];
}

function rgba([r, g, b]: [number, number, number], a: number) {
  return `rgba(${r}, ${g}, ${b}, ${a})`;
}

export function FootballMatchCard({
  event,
  showLeague = true,
  large = false,
}: {
  event: FootballEvent;
  showLeague?: boolean;
  large?: boolean;
}) {
  const homeColor = hashTeamColor(event.home_team?.name);
  const awayColor = hashTeamColor(event.away_team?.name);
  const hasScores =
    event.home_score !== null &&
    event.home_score !== undefined &&
    event.away_score !== null &&
    event.away_score !== undefined;
  const isFinished =
    hasScores && !event.is_live && /ft|encerrado|finished|ended/i.test(event.status || event.status_text || 'FT');
  const homeDim = isFinished && (event.home_score ?? 0) < (event.away_score ?? 0);
  const awayDim = isFinished && (event.away_score ?? 0) < (event.home_score ?? 0);
  const channels = (event.channels || []).map((c) => c.name).filter(Boolean);
  const topLabel = showLeague
    ? event.league?.name || 'Futebol'
    : event.round
      ? `Rodada ${event.round}`
      : event.date || '';

  const formatTime = () => {
    if (event.time) return event.time.slice(0, 5);
    if (event.timestamp) {
      const d = new Date(event.timestamp);
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      }
    }
    return 'vs';
  };

  return (
    <Link
      to={`/football/matches/${event.id}`}
      className={`group relative block overflow-hidden bg-white/[0.035] ring-1 ring-inset ring-white/[0.07] transition duration-300 hover:-translate-y-0.5 hover:bg-white/[0.055] hover:shadow-[0_18px_40px_-18px_rgba(0,0,0,0.8)] hover:ring-white/15 ${
        large ? 'rounded-3xl' : 'rounded-2xl'
      }`}
    >
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-700"
        style={{
          background: `radial-gradient(120% 135% at 0% 50%, ${rgba(homeColor, large ? 0.5 : 0.42)} 0%, ${rgba(homeColor, 0.14)} 34%, transparent 62%)`,
        }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-opacity duration-700"
        style={{
          background: `radial-gradient(120% 135% at 100% 50%, ${rgba(awayColor, large ? 0.5 : 0.42)} 0%, ${rgba(awayColor, 0.14)} 34%, transparent 62%)`,
        }}
      />

      <div className={`relative ${large ? 'px-5 pb-6 pt-4 sm:px-8' : 'px-4 pb-4 pt-3.5 sm:px-5'}`}>
        <div className="flex h-5 items-center justify-between gap-3">
          <span className="truncate text-[11px] font-semibold uppercase tracking-wider text-white/55">
            {topLabel}
          </span>
          {event.is_live ? (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-500/20 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-red-300">
              <span className="h-1.5 w-1.5 rounded-full bg-red-400" />
              Ao vivo
            </span>
          ) : isFinished ? (
            <span className="shrink-0 text-[11px] font-medium text-white/40">
              {event.status_text || 'Ontem'}
            </span>
          ) : null}
        </div>

        <div className={`grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-4 ${large ? 'mt-5' : 'mt-3'}`}>
          <div className={`flex min-w-0 flex-col items-center gap-2 text-center ${homeDim ? 'opacity-55' : ''}`}>
            {event.home_team?.badge ? (
              <img
                src={event.home_team.badge}
                alt={event.home_team.name}
                className={`object-contain ${large ? 'h-16 w-16 sm:h-20 sm:w-20' : 'h-11 w-11 sm:h-12 sm:w-12'}`}
              />
            ) : (
              <div className="h-11 w-11 rounded-full bg-white/10" />
            )}
            <span className={`line-clamp-2 font-semibold leading-tight ${large ? 'text-sm sm:text-base' : 'text-[13px] sm:text-sm'}`}>
              {event.home_team?.name || 'A definir'}
            </span>
          </div>

          <div className={large ? 'min-w-[120px] px-2 text-center' : 'min-w-[84px] text-center'}>
            {event.is_live ? (
              <div className="flex flex-col items-center">
                <span className={`${large ? 'text-4xl sm:text-5xl' : 'text-3xl'} font-black tabular-nums tracking-tight`}>
                  {event.home_score ?? 0}
                  <span className="mx-1.5 text-white/35">–</span>
                  {event.away_score ?? 0}
                </span>
                <span className="mt-1 text-xs font-bold text-red-300">{event.status_text || 'AO VIVO'}</span>
              </div>
            ) : isFinished ? (
              <div className="flex flex-col items-center">
                <span className={`${large ? 'text-4xl sm:text-5xl' : 'text-3xl'} font-black tabular-nums tracking-tight text-white/90`}>
                  {event.home_score}
                  <span className="mx-1.5 text-white/30">–</span>
                  {event.away_score}
                </span>
                <span className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-white/45">
                  Encerrado
                </span>
              </div>
            ) : (
              <div className="flex flex-col items-center">
                <span className={`${large ? 'text-3xl sm:text-4xl' : 'text-2xl'} font-bold tabular-nums tracking-tight`}>
                  {formatTime()}
                </span>
                <span className="mt-1 text-[11px] font-semibold uppercase tracking-wider text-white/45">
                  {event.status_text || 'Hoje'}
                </span>
              </div>
            )}
          </div>

          <div className={`flex min-w-0 flex-col items-center gap-2 text-center ${awayDim ? 'opacity-55' : ''}`}>
            {event.away_team?.badge ? (
              <img
                src={event.away_team.badge}
                alt={event.away_team.name}
                className={`object-contain ${large ? 'h-16 w-16 sm:h-20 sm:w-20' : 'h-11 w-11 sm:h-12 sm:w-12'}`}
              />
            ) : (
              <div className="h-11 w-11 rounded-full bg-white/10" />
            )}
            <span className={`line-clamp-2 font-semibold leading-tight ${large ? 'text-sm sm:text-base' : 'text-[13px] sm:text-sm'}`}>
              {event.away_team?.name || 'A definir'}
            </span>
          </div>
        </div>

        {channels.length > 0 ? (
          <p className="mt-3 truncate text-center text-[11px] font-medium text-white/45">
            {channels.slice(0, 3).join('  ·  ')}
            {channels.length > 3 ? `  +${channels.length - 3}` : ''}
          </p>
        ) : null}
      </div>
    </Link>
  );
}

export function FootballHomeSection() {
  const [events, setEvents] = useState<FootballEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api
      .get('/football/today')
      .then(({ data }) => {
        if (!active) return;
        const leagues = data?.leagues || [];
        const all: FootballEvent[] = leagues.flatMap((l: { events?: FootballEvent[]; name?: string }) =>
          (l.events || []).map((ev) => ({ ...ev, league: ev.league || { name: l.name } })),
        );
        setEvents(all.slice(0, 3));
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) {
    return (
      <section className="px-6 py-3 md:px-12">
        <div className="shimmer mb-3 h-7 w-40 rounded-lg" />
        <div className="grid gap-3 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <div key={i} className="shimmer h-[150px] rounded-2xl" />
          ))}
        </div>
      </section>
    );
  }

  if (!events.length) return null;

  return (
    <section className="px-6 py-3 md:px-12">
      <div className="mb-3 flex items-center justify-between gap-4">
        <h2 className="text-lg font-bold md:text-xl">Futebol hoje</h2>
        <Link
          to="/football"
          className="shrink-0 rounded-full bg-white/[0.12] px-4 py-1.5 text-sm font-semibold text-white transition hover:bg-white hover:text-black"
        >
          Ver mais
        </Link>
      </div>
      <div className="hide-scrollbar -mx-6 flex snap-x snap-mandatory gap-3 overflow-x-auto px-6 py-1 md:mx-0 md:grid md:grid-cols-3 md:overflow-visible md:px-0">
        {events.map((ev) => (
          <div key={ev.id} className="w-[85%] shrink-0 snap-start sm:w-[60%] md:w-auto">
            <FootballMatchCard event={ev} />
          </div>
        ))}
      </div>
    </section>
  );
}
