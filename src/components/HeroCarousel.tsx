import HeroYoutubeTrailer from './HeroYoutubeTrailer';
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'motion/react';
import { ChevronLeft, ChevronRight, Play, Volume2, VolumeX } from 'lucide-react';
import {
  computeLetterboxTransform,
  detectLetterboxFromPixels,
  fallbackAspectLetterboxCrop,
  type LetterboxCrop,
} from '../utils/videoCrop';
import { getContentPath } from '../utils/content';

export interface FeaturedItem {
  id?: number;
  backdrop?: string;
  poster?: string;
  mini_logo?: string;
  video_url?: string;
  video_url_web?: string;
  video_url_mobile?: string;
  content?: {
    id: number;
    type?: string;
    title?: string;
    description?: string;
    backdrop?: string;
    poster?: string;
    logo?: string;
    year?: number | string;
    rating_avg?: number;
    genres?: Array<string | { name: string }>;
  };
}

const SAMPLE_DELAYS = [1000, 2500, 5000];
const AUTO_ADVANCE_MS = 4000;

function getYoutubeId(value: string): string | null {
  try {
    const url = new URL(value);
    const host = url.hostname.replace(/^www\./, '');
    const id = host === 'youtu.be' ? url.pathname.slice(1) : host === 'youtube.com' ? url.searchParams.get('v') : null;
    return id && /^[\w-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

function HeroVideoTrailer({
  src,
  muted,
  ready,
  onCanPlay,
  onReady,
  onError,
}: {
  src: string;
  muted: boolean;
  ready: boolean;
  onCanPlay: (e: React.SyntheticEvent<HTMLVideoElement>) => void;
  onReady: () => void;
  onError: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [crop, setCrop] = useState<LetterboxCrop | null>(null);
  const [box, setBox] = useState({ width: 0, height: 0 });
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setBox({ width, height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    return () => timersRef.current.forEach(clearTimeout);
  }, []);

  const handlePlaying = () => {
    const el = videoRef.current;
    if (!el || timersRef.current.length > 0) {
      onReady();
      return;
    }
    const canvas = document.createElement('canvas');
    let canReadPixels = true;

    const sampleFrame = () => {
      if (!el.videoWidth || !el.videoHeight) return;
      let detected: LetterboxCrop | null = null;
      try {
        const h = Math.max(1, Math.round((64 * el.videoHeight) / el.videoWidth));
        canvas.width = 64;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(el, 0, 0, 64, h);
          const { data } = ctx.getImageData(0, 0, 64, h);
          detected = detectLetterboxFromPixels(data, 64, h);
        }
      } catch {
        detected = fallbackAspectLetterboxCrop(el.videoWidth, el.videoHeight);
        canReadPixels = false;
      }
      if (detected) {
        setCrop((prev) =>
          prev
            ? { top: Math.min(prev.top, detected.top), bottom: Math.min(prev.bottom, detected.bottom) }
            : detected,
        );
      }
    };

    sampleFrame();
    timersRef.current = canReadPixels
      ? SAMPLE_DELAYS.map((delay) => setTimeout(sampleFrame, delay))
      : [setTimeout(sampleFrame, 0)];
    onReady();
  };

  const el = videoRef.current;
  const transform = el?.videoWidth
    ? computeLetterboxTransform(crop, el.videoWidth, el.videoHeight, box.width, box.height)
    : undefined;

  return (
    <video
      ref={videoRef}
      src={src}
      autoPlay
      muted={muted}
      loop
      playsInline
      preload="auto"
      onCanPlay={onCanPlay}
      onPlaying={handlePlaying}
      onError={onError}
      style={{ transform }}
      className={`absolute inset-0 h-full w-full object-cover transition-[opacity,transform] duration-1000 ${
        ready ? 'opacity-100' : 'opacity-0'
      }`}
    />
  );
}

function ExpandableSynopsis({ text, maxLength = 180 }: { text: string; maxLength?: number }) {
  const [expanded, setExpanded] = useState(false);
  if (!text) return null;
  const needsTruncate = text.length > maxLength;
  const displayed = expanded || !needsTruncate ? text : `${text.slice(0, maxLength).trimEnd()}...`;
  return (
    <div>
      <p className="text-sm leading-relaxed text-gray-300 md:text-base">{displayed}</p>
      {needsTruncate ? (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="pointer-events-auto mt-2 text-sm font-semibold text-white transition-colors hover:text-brand-300"
        >
          {expanded ? 'Ver menos' : 'Ver mais'}
        </button>
      ) : null}
    </div>
  );
}

export function HeroSkeleton() {
  return (
    <div className="relative h-[85vh] max-h-[900px] min-h-[500px] w-full overflow-hidden bg-neutral-950">
      <div className="shimmer absolute inset-0" />
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/40 to-transparent" />
      <div className="absolute bottom-0 left-0 right-0 px-6 pb-32 md:px-16">
        <div className="max-w-2xl space-y-4">
          <div className="shimmer h-12 w-80 rounded-xl bg-white/5" />
          <div className="flex gap-2">
            <div className="shimmer h-6 w-16 rounded-md bg-white/5" />
            <div className="shimmer h-6 w-12 rounded-md bg-white/5" />
            <div className="shimmer h-6 w-20 rounded-md bg-white/5" />
          </div>
          <div className="shimmer h-16 w-96 rounded-xl bg-white/5" />
          <div className="flex gap-3">
            <div className="shimmer h-12 w-36 rounded-xl bg-white/5" />
            <div className="shimmer h-12 w-32 rounded-xl bg-white/5" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function HeroCarousel({
  items,
  current,
  onPrev,
  onNext,
  onDot,
}: {
  items: FeaturedItem[];
  current: number;
  onPrev: () => void;
  onNext: () => void;
  onDot: (idx: number) => void;
}) {
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 767px)').matches : false,
  );
  const [muted, setMuted] = useState(true);
  const [videoReady, setVideoReady] = useState(false);
  const [trailerFailed, setTrailerFailed] = useState(false);
  const [trailerInView, setTrailerInView] = useState(() => window.scrollY <= 32);
  const [pageVisible, setPageVisible] = useState(() => !document.hidden);
  const onNextRef = useRef(onNext);
  onNextRef.current = onNext;

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const onChange = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    setIsMobile(mq.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  const item = items[current];
  const videoSrc = item
    ? (isMobile ? item.video_url_mobile || item.video_url_web || item.video_url : item.video_url_web || item.video_url) || null
    : null;
  const youtubeId = videoSrc ? getYoutubeId(videoSrc) : null;
  const trailerActive = Boolean(videoSrc && trailerInView && pageVisible && !trailerFailed);

  useEffect(() => {
    const update = () => {
      setTrailerInView(window.scrollY <= 32);
      setPageVisible(!document.hidden);
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    document.addEventListener('visibilitychange', update);
    return () => {
      window.removeEventListener('scroll', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);

  useEffect(() => {
    if (items.length < 2 || trailerActive || !pageVisible) return;
    const timer = window.setTimeout(() => onNextRef.current(), AUTO_ADVANCE_MS);
    return () => window.clearTimeout(timer);
  }, [current, items.length, trailerActive, pageVisible]);


  useEffect(() => {
    setVideoReady(false);
    setTrailerFailed(false);
    setMuted(true);
  }, [videoSrc, current, trailerInView, pageVisible]);

  if (!item) return null;

  const content = item.content || { id: item.id || 0 };
  const backdrop = item.backdrop || content.backdrop || item.poster || content.poster;
  const poster = item.poster || content.poster || backdrop;
  const hasImage = poster || backdrop;
  const title = content.title || '';
  const alignPosterTop = ['A Casa da Armadilha', '10DANCE', 'A Casa do Engano'].includes(title);
  const description = content.description || '';
  const genres = content.genres || [];
  const year = content.year;
  const rating = Number(content.rating_avg || 0);
  const targetPath = getContentPath({ id: content.id, type: content.type });

  const metaChips: Array<{ type: 'rating' | 'text' | 'genre'; value: string }> = [];
  if (rating > 0) metaChips.push({ type: 'rating', value: rating.toFixed(1) });
  if (year) metaChips.push({ type: 'text', value: String(year) });
  genres.slice(0, 3).forEach((g) => {
    metaChips.push({ type: 'genre', value: typeof g === 'string' ? g : g.name });
  });

  const handleCanPlay = (e: React.SyntheticEvent<HTMLVideoElement>) => {
    const v = e.currentTarget;
    v.play().catch(() => {
      v.muted = true;
      setMuted(true);
      v.play().catch(() => {});
    });
  };

  return (
    <div
      className="relative h-[620px] max-h-[900px] min-h-[560px] w-full overflow-hidden bg-black md:h-[82vh]"
    >
      <AnimatePresence mode="wait">
        <motion.div
          key={current}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.3 }}
          className="absolute inset-0"
        >
          {hasImage ? (
            <picture className="absolute inset-0 block h-full w-full">
              <source media="(max-width: 767px)" srcSet={poster} />
              <img
                src={backdrop}
                alt=""
                aria-hidden="true"
                className="block h-full w-full scale-110 object-cover opacity-90 [filter:blur(40px)]"
              />
            </picture>
          ) : null}
        </motion.div>
      </AnimatePresence>

      <div className="absolute inset-0 bg-black/35" />
      <div className="absolute inset-0 bg-gradient-to-t from-black via-black/20 to-black/30" />

      <div className="cine-hero-frame absolute inset-x-4 bottom-16 top-20 z-10 sm:inset-x-8 md:inset-x-16 md:bottom-20 md:top-24 lg:inset-x-24">
        <AnimatePresence mode="wait">
          <motion.div
            key={`frame-${current}`}
            initial={{ opacity: 0, scale: 1.015 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.995 }}
            transition={{ duration: 0.35 }}
            className="relative h-full overflow-hidden rounded-[14px] border border-white/20 bg-surface-100 shadow-2xl shadow-black/40"
          >
            {hasImage ? (
              <picture className="absolute inset-0 block h-full w-full">
                <source media="(max-width: 767px)" srcSet={poster} />
                <img src={backdrop} alt={title} className={`block h-full w-full ${title.startsWith('Backrooms') ? 'object-contain' : 'object-cover'} ${alignPosterTop ? 'object-top md:object-center' : 'object-center'}`} />
              </picture>
            ) : null}

            {trailerActive && youtubeId ? (
              <HeroYoutubeTrailer
                key={youtubeId}
                videoId={youtubeId}
                title={title}
                muted={muted}
                ready={videoReady}
                onPlaying={() => setVideoReady(true)}
                onError={() => { setVideoReady(false); setTrailerFailed(true); }}
              />
            ) : trailerActive && videoSrc ? (
              <HeroVideoTrailer
                key={videoSrc}
                src={videoSrc}
                muted={muted}
                ready={videoReady}
                onCanPlay={handleCanPlay}
                onReady={() => setVideoReady(true)}
                onError={() => { setVideoReady(false); setTrailerFailed(true); }}
              />
            ) : null}

            <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
            <div className="absolute inset-0 hidden bg-gradient-to-r from-black/45 via-transparent to-black/10 md:block" />
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Mobile swipe layer */}
      <motion.div
        className="absolute inset-0 z-20 md:hidden"
        style={{ touchAction: 'pan-y pinch-zoom' }}
        drag="x"
        dragConstraints={{ left: 0, right: 0 }}
        dragElastic={0.15}
        onDragEnd={(_, info) => {
          if (info.offset.x < -60) onNext();
          else if (info.offset.x > 60) onPrev();
        }}
      />

      {trailerActive ? (
        <div className="cine-hero-frame pointer-events-none absolute inset-x-4 bottom-16 top-20 z-40 sm:inset-x-8 md:inset-x-16 md:bottom-20 md:top-24 lg:inset-x-24">
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Ativar som' : 'Desativar som'}
            aria-pressed={!muted}
            title={muted ? 'Ativar som' : 'Desativar som'}
            className="pointer-events-auto absolute bottom-4 right-4 flex h-10 w-10 items-center justify-center rounded-full border border-white/40 bg-black/45 backdrop-blur transition hover:bg-black/70 md:bottom-6 md:right-6 md:h-11 md:w-11"
          >
            {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
          </button>
        </div>
      ) : null}

      <div className="pointer-events-none absolute bottom-0 left-0 right-0 z-30 px-8 pb-24 sm:px-12 md:px-24 md:pb-32 lg:px-32">
        <AnimatePresence mode="wait">
          <motion.div
            key={current}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.3, delay: 0.1 }}
            className="mx-auto max-w-2xl text-center md:mx-0 md:text-left"
          >
            {item.mini_logo || content.logo ? (
              <img
                src={item.mini_logo || content.logo}
                alt={title}
                className="mx-auto mb-3 max-h-24 max-w-[220px] object-contain drop-shadow-2xl sm:max-h-28 sm:max-w-xs md:mx-0 md:mb-4 md:max-h-36 md:max-w-lg lg:max-h-40 lg:max-w-xl"
              />
            ) : (
              <h1 className="mb-4 text-2xl font-extrabold leading-tight drop-shadow-lg sm:text-3xl md:text-5xl lg:text-6xl">
                {title}
              </h1>
            )}

            <div className="mb-3 flex flex-wrap items-center justify-center gap-2 text-sm font-bold text-white md:justify-start">
              {metaChips.map((chip, idx) => (
                <span key={idx} className="flex items-center gap-2">
                  {idx > 0 ? <span className="h-1 w-1 rounded-full bg-brand-400" /> : null}
                  {chip.type === 'rating' ? (
                    <span className="flex items-center gap-1">
                      <img src="/ic_imdb.svg" alt="IMDb" className="h-5 w-12 object-contain" />
                      {chip.value}
                    </span>
                  ) : chip.type === 'genre' ? (
                    <span className="rounded-md bg-white/10 px-2 py-0.5 text-xs font-medium">
                      {chip.value}
                    </span>
                  ) : (
                    <span>{chip.value}</span>
                  )}
                </span>
              ))}
            </div>

            <div className="mx-auto mb-6 hidden max-w-lg md:mx-0 md:block">
              <ExpandableSynopsis text={description} maxLength={180} />
            </div>

            <div className="pointer-events-auto flex items-center justify-center gap-3 md:justify-start">
              <Link
                to={targetPath}
                className="flex items-center gap-2 rounded-lg bg-white px-6 py-2.5 text-sm font-semibold text-black shadow-lg shadow-white/10 transition-colors duration-200 hover:bg-gray-100 md:gap-2.5 md:px-9 md:py-3.5 md:text-base"
              >
                <Play className="h-4.5 w-4.5 text-black md:h-5.5 md:w-5.5" fill="black" />
                Assistir
              </Link>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {items.length > 1 ? (
        <>
          <button
            type="button"
            onClick={onPrev}
            aria-label="Slide anterior"
            className="absolute left-3 top-1/2 z-30 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur transition hover:bg-white/25 md:flex lg:left-6"
          >
            <ChevronLeft className="h-5 w-5" />
          </button>
          <button
            type="button"
            onClick={onNext}
            aria-label="Próximo slide"
            className="absolute right-3 top-1/2 z-30 hidden h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/10 text-white backdrop-blur transition hover:bg-white/25 md:flex lg:right-6"
          >
            <ChevronRight className="h-5 w-5" />
          </button>

          <div className="absolute bottom-6 left-1/2 z-30 flex -translate-x-1/2 items-center gap-2 md:bottom-8">
            {items.map((_, idx) => (
              <button
                key={idx}
                type="button"
                aria-label={`Ir para slide ${idx + 1}`}
                onClick={() => onDot(idx)}
                className={`h-2 rounded-full transition-all duration-300 ${
                  idx === current ? 'w-2 bg-white' : 'w-2 bg-white/35 hover:bg-white/60'
                }`}
              />
            ))}
          </div>
        </>
      ) : null}
    </div>
  );
}
