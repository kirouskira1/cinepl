import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { api } from '../api/client';
import { useAuthStore } from '../store/auth';
import Navbar from '../components/Navbar';
import HeroCarousel, { type FeaturedItem, HeroSkeleton } from '../components/HeroCarousel';
import {
  CarouselSkeletonRow,
  ContentCarousel,
  ContinueWatchingCarousel,
  type ContinueWatchingItem,
  FootballHomeSection,
  type FreeChannelItem,
  FreeChannelsRow,
  type PlatformItem,
  PlatformsCarousel,
  Top10Carousel,
} from '../components/Carousels';
import type { MediaItem } from '../components/HoverPreviewCard';
import { readLiveFavorites } from '../utils/liveFavorites';

interface HomeData {
  recently_added?: MediaItem[];
  trending?: MediaItem[];
  movies?: MediaItem[];
  series?: MediaItem[];
  animes?: MediaItem[];
  shorts?: MediaItem[];
  custom_sections?: Array<{ id?: number; slug?: string; title: string; items?: MediaItem[] }>;
}

interface Top10Data {
  movies?: MediaItem[];
  series?: MediaItem[];
}

function mapContinueWatching(raw: Record<string, unknown>): ContinueWatchingItem | null {
  const watchable = (raw.watchable as Record<string, unknown>) || raw;
  if (!watchable) return null;
  const wType = String(raw.watchable_type || '');
  const type: 'movie' | 'series' | 'anime' =
    (raw.content_type as 'movie' | 'series' | 'anime') ||
    (wType.includes('Movie') ? 'movie' : wType.includes('Anime') ? 'anime' : 'series');
  const ep = (raw.episode as Record<string, unknown>) || null;
  return {
    id: Number(watchable.id ?? raw.content_id ?? raw.watchable_id),
    title: String(watchable.title ?? raw.title ?? ''),
    poster: watchable.poster as string | undefined,
    backdrop: (watchable.backdrop || raw.backdrop || raw.backdrop_titled) as string | undefined,
    type,
    progress: Number(raw.progress || 0),
    duration: Number(raw.duration || 0),
    episode: ep
      ? {
          number: ep.number as number | undefined,
          title: ep.title as string | undefined,
          season_number: (ep.season_number ?? raw.season_number) as number | undefined,
        }
      : null,
    seasonNumber: (raw.season_number ?? ep?.season_number) as number | undefined,
    _cwId: Number(raw.id),
    _cwType: type,
  };
}

export default function HomePage() {
  const profile = useAuthStore((s) => s.profile);
  const [featured, setFeatured] = useState<FeaturedItem[]>([]);
  const [homeData, setHomeData] = useState<HomeData | null>(null);
  const [top10, setTop10] = useState<Top10Data | null>(null);
  const [continueList, setContinueList] = useState<ContinueWatchingItem[]>([]);
  const [freeChannels, setFreeChannels] = useState<FreeChannelItem[]>([]);
  const [showFavoriteChannels, setShowFavoriteChannels] = useState(false);
  const [platforms, setPlatforms] = useState<PlatformItem[]>([]);
  const [slideIdx, setSlideIdx] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;

    const loadAll = async () => {
      setLoading(true);
      setHomeData(null);
      setTop10(null);
      setContinueList([]);

      const params: Record<string, string | number> = {
        device: 'web',
        limit: 15,
        include_continue: 0,
        include_custom: 0,
      };
      if (profile?.id) params.profile_id = profile.id;

      api
        .get('/home/featured', { signal, timeout: 12000 })
        .then(({ data }) => {
          if (!signal.aborted) {
            setFeatured(data.featured || []);
            setSlideIdx(0);
          }
        })
        .catch(() => {
          if (!signal.aborted) setFeatured([]);
        });

      api
        .get('/home', { params, signal, timeout: 12000 })
        .then(({ data }) => {
          if (signal.aborted) return;
          setHomeData(data || {});
          api
            .get('/home', { params: { ...params, only_custom: 1 }, signal, timeout: 12000 })
            .then(({ data: customRes }) => {
              if (!signal.aborted) {
                setHomeData((prev) => ({
                  ...(prev || {}),
                  custom_sections: customRes?.custom_sections || [],
                }));
              }
            })
            .catch(() => {});
        })
        .catch(() => {
          if (!signal.aborted) setHomeData({});
        })
        .finally(() => {
          if (!signal.aborted) setLoading(false);
        });

      api
        .get('/home/top10', { signal, timeout: 12000 })
        .then(({ data }) => {
          if (!signal.aborted) setTop10(data || {});
        })
        .catch(() => {
          if (!signal.aborted) setTop10({});
        });

      if (profile?.id) {
        api
          .get(`/profiles/${profile.id}/continue-watching`, { signal, timeout: 12000 })
          .then(({ data }) => {
            if (signal.aborted) return;
            const list = Array.isArray(data) ? data : data?.data || [];
            setContinueList(list.map(mapContinueWatching).filter(Boolean) as ContinueWatchingItem[]);
          })
          .catch(() => {
            if (!signal.aborted) setContinueList([]);
          });
      }

      const favoriteIds = readLiveFavorites();
      api
        .get('/live-tv/catalog', {
          params: favoriteIds.length ? { ids: favoriteIds.join(',') } : { limit: 40 },
          signal,
          timeout: 20000,
        })
        .then(async ({ data }) => {
          if (signal.aborted) return;
          let list = Array.isArray(data?.items) ? data.items : [];
          const hasFavorites = favoriteIds.length > 0 && list.length > 0;
          if (favoriteIds.length > 0 && list.length === 0) {
            const fallback = await api.get('/live-tv/catalog', { params: { limit: 40 }, signal, timeout: 20000 });
            list = Array.isArray(fallback.data?.items) ? fallback.data.items : [];
          }
          if (signal.aborted) return;
          setShowFavoriteChannels(hasFavorites);
          setFreeChannels(list.slice(0, 40).map((channel: { id: number; name: string; logo: string; streamUrl: string; sourceId: string; currentProgram?: { title: string; start: number; stop: number } }) => ({
            id: channel.id,
            name: channel.name,
            mini_logo: channel.logo,
            banner_logo: channel.logo,
            stream_url: channel.streamUrl,
            source_id: channel.sourceId,
            is_active: true,
            current_program: channel.currentProgram,
          })));
        })
        .catch(() => {
          if (!signal.aborted) {
            setShowFavoriteChannels(false);
            setFreeChannels([]);
          }
        });

      api
        .get('/platforms', { signal, timeout: 12000 })
        .then(({ data }) => {
          if (!signal.aborted) setPlatforms(Array.isArray(data) ? data : data?.data || []);
        })
        .catch(() => {
          if (!signal.aborted) setPlatforms([]);
        });
    };

    loadAll();
    return () => controller.abort();
  }, [profile]);

  const removeContinueWatching = async (item: ContinueWatchingItem) => {
    if (!profile?.id) return;
    setContinueList((prev) => prev.filter((i) => i._cwId !== item._cwId));
    try {
      await api.delete(`/profiles/${profile.id}/continue-watching/${item._cwType}/${item.id}`);
    } catch {
      // ignore
    }
  };

  const stepSlide = (dir: 'prev' | 'next') => {
    setSlideIdx((prev) => {
      if (featured.length === 0) return 0;
      const next = dir === 'next' ? prev + 1 : prev - 1;
      if (next < 0) return featured.length - 1;
      if (next >= featured.length) return 0;
      return next;
    });
  };

  const sectionLabels: Array<[keyof HomeData, string]> = [
    ['recently_added', 'Adicionados Recentemente'],
    ['trending', 'Em Alta'],
    ['movies', 'Filmes'],
    ['series', 'Séries'],
    ['animes', 'Animes'],
    ['shorts', 'Shorts'],
  ];

  const renderSection = ([key, label]: [keyof HomeData, string]) => {
    const items = homeData?.[key] as MediaItem[] | undefined;
    if (!items?.length) return null;
    if (key === 'shorts') {
      return (
        <ContentCarousel
          key={key}
          title={label}
          items={items.map((item) => ({ ...item, type: 'short' }))}
          titleExtra={
            <Link to="/shorts" className="flex items-center gap-1 text-sm font-medium text-brand-400 transition-colors hover:text-brand-300">
              Ver todos <ChevronRight className="h-4 w-4" />
            </Link>
          }
        />
      );
    }
    return <ContentCarousel key={key} title={label} items={items} />;
  };

  return (
    <div className="min-h-screen bg-black">
      <Navbar />
      {loading ? (
        <HeroSkeleton />
      ) : featured.length > 0 ? (
        <HeroCarousel
          items={featured}
          current={slideIdx}
          onPrev={() => stepSlide('prev')}
          onNext={() => stepSlide('next')}
          onDot={setSlideIdx}
        />
      ) : null}

      <div
        className={`relative z-10 space-y-2 pb-24 md:pb-16 ${
          loading || featured.length > 0 ? 'mt-2 md:mt-3' : 'pt-20'
        }`}
      >
        {loading ? (
          <>
            <CarouselSkeletonRow />
            <CarouselSkeletonRow />
            <CarouselSkeletonRow />
          </>
        ) : (
          <>
            {continueList.length > 0 ? (
              <ContinueWatchingCarousel items={continueList} onRemove={removeContinueWatching} />
            ) : null}
            <PlatformsCarousel platforms={platforms} />
            <FootballHomeSection />
            <FreeChannelsRow channels={freeChannels} title={showFavoriteChannels ? 'Canais Favoritos ao Vivo' : 'Canais Grátis'} favoritesOnly={showFavoriteChannels} />

            {sectionLabels.slice(0, 2).map(renderSection)}

            {top10?.movies && top10.movies.length > 0 ? (
              <Top10Carousel title="Top 10 Filmes" items={top10.movies} />
            ) : null}
            {top10?.series && top10.series.length > 0 ? (
              <Top10Carousel title="Top 10 Séries" items={top10.series} />
            ) : null}

            {sectionLabels.slice(2).map(renderSection)}

            {homeData?.custom_sections?.map((sec, i) => (
              <ContentCarousel key={sec.id || sec.slug || i} title={sec.title} items={sec.items || []} />
            ))}
          </>
        )}
      </div>
    </div>
  );
}
