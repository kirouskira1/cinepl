import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  Check,
  Loader2,
  MessageCircle,
  Play,
  Plus,
  Send,
  Share2,
  ThumbsUp,
  Tv,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useAuthStore } from '../store/auth';
import Navbar from '../components/Navbar';
import { ContentCarousel } from '../components/Carousels';
import type { MediaItem } from '../components/HoverPreviewCard';
import { isCuratedFavorite, toggleCuratedFavorite } from '../utils/curatedFavorites';
import { getContinueWatching } from '../utils/continueWatching';
import { formatRuntime, getAgeRatingColor, getDeviceId, getDeviceName, isDirectHttpUrl } from '../utils/content';

interface SubtitleSource {
  id?: number;
  label?: string;
  language?: string;
  lang?: string;
  url: string;
}

interface VideoSource {
  id: number;
  title?: string;
  label?: string;
  audio_type?: string;
  quality?: string;
  url?: string;
  is_premium?: boolean;
  locked?: boolean;
  subtitles?: SubtitleSource[];
}

interface EpisodeItem {
  legacy_ids?: number[];
  id: number;
  number?: number;
  title?: string;
  description?: string;
  thumbnail?: string;
  duration?: number;
  videos?: VideoSource[];
}

interface SeasonItem {
  id?: number;
  number?: number;
  title?: string;
  episodes?: EpisodeItem[];
}

interface ContentDetail {
  id: number;
  title: string;
  backdrop?: string;
  poster?: string;
  logo?: string;
  description?: string;
  synopsis?: string;
  trailer_url?: string;
  year?: number | string;
  duration?: number;
  quality?: string;
  premium?: boolean;
  rating_avg?: number;
  reviews_summary?: { average?: number };
  age_rating?: string | { name?: string };
  genres?: Array<string | { id?: number; name: string }>;
  related?: MediaItem[];
  videos?: VideoSource[];
  seasons?: SeasonItem[];
  user_context?: {
    is_favorited?: boolean;
    watch_progress?: { progress?: number; episode_id?: number };
  };
}

interface CommentItem {
  id: number;
  body: string;
  created_at?: string;
  profile?: { name?: string; avatar_url?: string };
  user?: { name?: string };
}

const AUDIO_LABELS: Record<string, string> = {
  dubbed: 'Dublado',
  subtitled: 'Legendado',
  original: 'Original',
  dual: 'Dual Audio',
};

function DetailSkeleton() {
  return (
    <div className="min-h-screen bg-black">
      <Navbar />
      <div className="pt-[38vh]">
        <div className="max-w-4xl space-y-4 px-6 md:px-16">
          <div className="shimmer h-14 w-72 rounded-xl" />
          <div className="shimmer h-5 w-64 rounded" />
          <div className="shimmer h-20 w-full max-w-2xl rounded-xl" />
          <div className="flex gap-3">
            <div className="shimmer h-12 w-36 rounded-xl" />
            <div className="shimmer h-12 w-32 rounded-xl" />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function DetailPage({ kind }: { kind: 'movie' | 'series' | 'anime' | 'share' }) {
  const { id, type: shareType } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const profile = useAuthStore((s) => s.profile);

  const resolvedKind: 'movie' | 'series' | 'anime' =
    kind === 'share'
      ? shareType === 'animes' || shareType === 'anime'
        ? 'anime'
        : shareType === 'series'
          ? 'series'
          : 'movie'
      : location.pathname.startsWith('/animes')
        ? 'anime'
        : kind;

  const endpointBase =
    resolvedKind === 'movie' ? 'movies' : resolvedKind === 'anime' ? 'animes' : 'series';

  const [item, setItem] = useState<ContentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [favorited, setFavorited] = useState(false);
  const [favoriteError, setFavoriteError] = useState('');
  const [liked, setLiked] = useState(false);
  const [shareState, setShareState] = useState<'idle' | 'copied' | 'shared'>('idle');
  const [expandedDesc, setExpandedDesc] = useState(false);
  const [seasonIdx, setSeasonIdx] = useState(0);

  const [trailerOpen, setTrailerOpen] = useState(false);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [commentText, setCommentText] = useState('');
  const [sourceModal, setSourceModal] = useState<{
    episodeId?: number;
    episodeLabel?: string;
    videos: VideoSource[];
    subtitles?: SubtitleSource[];
  } | null>(null);
  const [resolvingPlay, setResolvingPlay] = useState(false);
  const [playError, setPlayError] = useState('');
  const autoResumeKey = useRef('');

  useEffect(() => {
    setLoading(true);
    setError('');
    setSeasonIdx(0);
    const params: Record<string, string | number> = {};
    if (profile?.id) params.profile_id = profile.id;

    api
      .get(`/${endpointBase}/${id}`, { params })
      .then(({ data }) => {
        setItem(data);
        setFavorited(isCuratedFavorite({ ...data, type: resolvedKind }));
      })
      .catch((err) => {
        setError(err?.response?.data?.message || 'Erro ao carregar o conteúdo.');
      })
      .finally(() => setLoading(false));
  }, [id, endpointBase, profile?.id]);

  useEffect(() => {
    if (!profile?.id || !id) return;
    api
      .get('/reactions', { params: { content_type: resolvedKind, content_id: id } })
      .then(({ data }) => setLiked(data.user_reaction === 'like'))
      .catch(() => {});
  }, [id, resolvedKind, profile?.id]);

  const toggleFavorite = async () => {
    if (!item) return;
    setFavoriteError('');
    try {
      setFavorited(toggleCuratedFavorite({ ...item, type: resolvedKind }));
    } catch {
      setFavoriteError('Não foi possível salvar na lista neste navegador.');
    }
  };

  const toggleLike = async () => {
    if (!item || !profile?.id) return;
    try {
      const { data } = await api.post('/reactions/toggle', {
        content_type: resolvedKind,
        content_id: item.id,
        type: 'like',
        profile_id: profile.id,
      });
      setLiked(data.user_reaction === 'like');
    } catch {
      // ignore
    }
  };

  const handleShare = async () => {
    if (!item) return;
    const shareUrl = `${window.location.origin}/share/${endpointBase}/${item.id}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: item.title, text: `Assista ${item.title} no CinePL`, url: shareUrl });
        setShareState('shared');
      } else {
        await navigator.clipboard?.writeText(shareUrl);
        setShareState('copied');
      }
    } catch {
      setShareState('copied');
    }
    window.setTimeout(() => setShareState('idle'), 2200);
  };

  const openComments = async () => {
    setCommentsOpen(true);
    try {
      const { data } = await api.get(`/${endpointBase}/${id}/comments`);
      setComments(Array.isArray(data) ? data : data?.data || []);
    } catch {
      setComments([]);
    }
  };

  const submitComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!commentText.trim() || !item) return;
    try {
      const { data } = await api.post('/comments', {
        content_type: resolvedKind,
        content_id: item.id,
        body: commentText.trim(),
        profile_id: profile?.id,
      });
      setComments((prev) => [data.comment || data, ...prev]);
      setCommentText('');
    } catch {
      // ignore
    }
  };

  const resolvePlayableUrl = async (rawUrl?: string, sessionId?: number | string): Promise<string> => {
    if (!rawUrl) return '';
    if (isDirectHttpUrl(rawUrl)) return rawUrl;
    const { data } = await api.post('/streaming/resolve-url', {
      payload: rawUrl,
      session_id: sessionId,
    });
    return data?.url || '';
  };

  const playVideoSource = async (
    video: VideoSource,
    allVideos: VideoSource[],
    episodeId?: number,
    episodeLabel?: string,
    fallbackSubtitles: SubtitleSource[] = [],
  ) => {
    if (!item) return;
    const savedProgress = profile?.id ? getContinueWatching(profile.id, resolvedKind, item.id, item.title) : undefined;
    const selectedEpisode = item.seasons?.flatMap((season) => season.episodes || []).find((episode) => episode.id === episodeId);
    const sameEpisode = savedProgress && (savedProgress.episodeId === episodeId || selectedEpisode?.legacy_ids?.includes(savedProgress.episodeId || 0));
    const resumePosition = sameEpisode ? savedProgress.progress : 0;
    setResolvingPlay(true);
    setPlayError('');
    try {
      const url =
        resolvedKind === 'movie'
          ? `/streaming/movies/${item.id}/video/${video.id}`
          : `/streaming/episodes/${episodeId}/video/${video.id}`;
      const { data } = await api.get(url, {
        params: {
          device_id: getDeviceId(),
          profile_id: profile?.id || 0,
          device_name: getDeviceName(),
          device_type: 'web',
          platform: 'web',
        },
      });
      const rawStream = data.video_url || data.url || data.stream_url || video.url || '';
      const resolvedUrl = await resolvePlayableUrl(rawStream, data.session_id);
      if (!resolvedUrl) {
        setPlayError('Não foi possível obter o link de reprodução deste servidor.');
        return;
      }
      const subtitles =
        data.extracted_subtitles?.length
          ? data.extracted_subtitles
          : data.subtitles?.length
            ? data.subtitles
            : data.video?.subtitles?.length
              ? data.video.subtitles
              : video.subtitles?.length
                ? video.subtitles
                : fallbackSubtitles;

      setSourceModal(null);
      navigate('/player', {
        state: {
          videoUrl: resolvedUrl,
          sessionId: data.session_id,
          resumePosition: resumePosition || data.resume_position || 0,
          video: data.video || video,
          subtitles,
          availableVideos: allVideos,
          selectedVideoId: video.id,
          contentTitle: item.title,
          contentLogo: item.logo,
          contentPoster: item.poster,
          contentBackdrop: item.backdrop,
          contentDescription: item.description || item.synopsis,
          contentType: resolvedKind,
          contentId: item.id,
          episodeId,
          episodeLabel,
        },
      });
    } catch (err: unknown) {
      const axiosErr = err as { response?: { status?: number; data?: { message?: string; error?: string } } };
      if (video.url && isDirectHttpUrl(video.url)) {
        setSourceModal(null);
        navigate('/player', {
          state: {
            videoUrl: video.url,
            video,
            subtitles: video.subtitles || fallbackSubtitles,
            availableVideos: allVideos,
            selectedVideoId: video.id,
            contentTitle: item.title,
            contentLogo: item.logo,
            contentPoster: item.poster,
            contentBackdrop: item.backdrop,
            resumePosition,
            contentType: resolvedKind,
            contentId: item.id,
            episodeId,
            episodeLabel,
          },
        });
        return;
      }
      const msg =
        axiosErr?.response?.data?.message ||
        'Este servidor não está disponível para a conta atual.';
      setPlayError(msg);
    } finally {
      setResolvingPlay(false);
    }
  };

  const handlePlayMain = async (episode?: EpisodeItem, seasonNumber?: number) => {
    if (!item) return;
    setPlayError('');
    if (resolvedKind === 'movie') {
      setResolvingPlay(true);
      try {
        const { data } = await api.get(`/streaming/movies/${item.id}/videos`, {
          params: { platform: 'web', device_type: 'web' },
        });
        const list: VideoSource[] = Array.isArray(data) ? data : data?.videos || item.videos || [];
        const subs: SubtitleSource[] = data?.subtitles || [];
        if (list.length === 0) {
          setPlayError('Nenhum servidor disponível para este título.');
          return;
        }
        const unlocked = list.filter((v) => !v.locked);
        if (unlocked.length === 1) {
          await playVideoSource(unlocked[0], list, undefined, undefined, subs);
        } else if (list.length === 1) {
          await playVideoSource(list[0], list, undefined, undefined, subs);
        } else {
          setSourceModal({ videos: list, subtitles: subs });
        }
      } catch {
        const fallback = item.videos || [];
        if (fallback.length === 1) {
          await playVideoSource(fallback[0], fallback);
        } else if (fallback.length > 1) {
          setSourceModal({ videos: fallback });
        } else {
          setPlayError('Erro ao carregar opções de vídeo.');
        }
      } finally {
        setResolvingPlay(false);
      }
      return;
    }

    const ep = episode || item.seasons?.[seasonIdx]?.episodes?.[0];
    if (!ep) return;
    const epLabel = `T${seasonNumber ?? item.seasons?.[seasonIdx]?.number ?? 1} · Ep. ${ep.number ?? 1}`;
    setResolvingPlay(true);
    try {
      const { data } = await api.get(`/streaming/episodes/${ep.id}/videos`, {
        params: { platform: 'web', device_type: 'web' },
      });
      const list: VideoSource[] = Array.isArray(data) ? data : data?.videos || ep.videos || [];
      const subs: SubtitleSource[] = data?.subtitles || [];
      if (list.length === 0) {
        setPlayError('Nenhum servidor disponível para este episódio.');
        return;
      }
      const unlocked = list.filter((v) => !v.locked);
      if (unlocked.length === 1) {
        await playVideoSource(unlocked[0], list, ep.id, epLabel, subs);
      } else if (list.length === 1) {
        await playVideoSource(list[0], list, ep.id, epLabel, subs);
      } else {
        setSourceModal({ episodeId: ep.id, episodeLabel: epLabel, videos: list, subtitles: subs });
      }
    } catch {
      const fallback = ep.videos || [];
      if (fallback.length === 1) {
        await playVideoSource(fallback[0], fallback, ep.id, epLabel);
      } else if (fallback.length > 1) {
        setSourceModal({ episodeId: ep.id, episodeLabel: epLabel, videos: fallback });
      } else {
        setPlayError('Erro ao carregar opções de vídeo.');
      }
    } finally {
      setResolvingPlay(false);
    }
  };

  useEffect(() => {
    if (!(location.state as { continueWatching?: boolean } | null)?.continueWatching || !item) return;
    const key = `${resolvedKind}:${item.id}`;
    if (autoResumeKey.current === key) return;
    autoResumeKey.current = key;
    const saved = profile?.id ? getContinueWatching(profile.id, resolvedKind, item.id, item.title) : undefined;
    const season = item.seasons?.find((candidate) => candidate.episodes?.some((episode) => (episode.id === saved?.episodeId || episode.legacy_ids?.includes(saved?.episodeId || 0))));
    const episode = season?.episodes?.find((candidate) => (candidate.id === saved?.episodeId || candidate.legacy_ids?.includes(saved?.episodeId || 0)));
    void handlePlayMain(episode, season?.number);
  }, [item, location.state, profile?.id, resolvedKind]);

  if (loading) return <DetailSkeleton />;

  if (error || !item) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black">
        <Navbar />
        <div className="pt-20 text-center">
          <p className="text-gray-400">{error || 'Conteúdo não encontrado.'}</p>
          <Link to="/" className="mt-3 inline-block text-sm text-brand-400 hover:underline">
            Voltar ao início
          </Link>
        </div>
      </div>
    );
  }

  const rating = Number(item.rating_avg || item.reviews_summary?.average || 0);
  const ageName =
    typeof item.age_rating === 'string' ? item.age_rating : item.age_rating?.name || '';
  const runtime = formatRuntime(item.duration);
  const seasons = item.seasons || [];
  const currentSeason = seasons[seasonIdx];
  const episodes = currentSeason?.episodes || [];
  const desc = item.description || item.synopsis || '';
  const genreNames = (item.genres || []).map((g) => (typeof g === 'string' ? g : g.name));

  return (
    <div className="relative min-h-screen bg-black">
      <Navbar />
      <div className="absolute inset-x-0 top-[calc(55px+env(safe-area-inset-top))] z-0 aspect-video md:fixed md:inset-0 md:aspect-auto">
        {item.backdrop ? (
          <img src={item.backdrop} alt={item.title} className="h-full w-full object-contain md:object-cover" />
        ) : null}
        <div className="absolute inset-0 bg-gradient-to-t from-black via-black/60 to-black/30" />
        <div className="absolute inset-0 bg-gradient-to-r from-black/60 via-transparent to-transparent" />
      </div>

      <div className="relative z-10 min-h-screen pt-[calc(55px+env(safe-area-inset-top)+56.25vw)] md:pt-[38vh]">
        <div className="bg-gradient-to-b from-transparent via-black/80 to-black">
          <div className="max-w-6xl px-6 pb-10 md:px-16">
            {item.logo ? (
              <img
                src={item.logo}
                alt={item.title}
                className="mb-4 max-h-20 max-w-[200px] object-contain object-left drop-shadow-2xl sm:max-h-28 sm:max-w-xs md:max-h-36 md:max-w-lg lg:max-h-40 lg:max-w-xl"
              />
            ) : (
              <h1 className="mb-4 text-3xl font-extrabold md:text-5xl">{item.title}</h1>
            )}

            <div className="mb-4 flex flex-wrap items-center gap-2.5 text-sm font-semibold text-white">
              {ageName ? (
                <span
                  className={`flex h-6 min-w-6 items-center justify-center rounded px-1.5 text-xs font-bold ${getAgeRatingColor(ageName)}`}
                >
                  {ageName}
                </span>
              ) : null}
              {rating > 0 ? (
                <>
                  <span className="h-1 w-1 rounded-full bg-brand-400" />
                  <span className="flex items-center gap-1">
                    <img src="/ic_imdb.svg" alt="IMDb" className="h-5 w-10 object-contain" />
                    {rating.toFixed(1)}
                  </span>
                </>
              ) : null}
              {item.year ? (
                <>
                  <span className="h-1 w-1 rounded-full bg-brand-400" />
                  <span>{item.year}</span>
                </>
              ) : null}
              {runtime ? (
                <>
                  <span className="h-1 w-1 rounded-full bg-brand-400" />
                  <span>{runtime}</span>
                </>
              ) : seasons.length > 0 ? (
                <>
                  <span className="h-1 w-1 rounded-full bg-brand-400" />
                  <span>
                    {seasons.length} temporada{seasons.length > 1 ? 's' : ''}
                  </span>
                </>
              ) : null}
              {item.premium ? (
                <>
                  <span className="h-1 w-1 rounded-full bg-brand-400" />
                  <span className="rounded bg-yellow-500/20 px-2 py-0.5 text-xs font-bold text-yellow-300">
                    VIP
                  </span>
                </>
              ) : null}
            </div>

            {desc ? (
              <div className="mb-5 max-w-2xl">
                <p className={`text-sm leading-relaxed text-gray-300 md:text-base ${!expandedDesc ? 'line-clamp-3' : ''}`}>
                  {desc}
                </p>
                {desc.length > 180 ? (
                  <button
                    type="button"
                    onClick={() => setExpandedDesc((v) => !v)}
                    className="mt-1.5 text-sm font-semibold text-white hover:text-brand-300"
                  >
                    {expandedDesc ? 'Ver menos' : 'Ver mais'}
                  </button>
                ) : null}
              </div>
            ) : null}

            <div className="mb-6 flex flex-wrap gap-2">
              {genreNames.map((g) => (
                <span
                  key={g}
                  className="rounded-lg border border-white/10 bg-white/[0.06] px-3 py-1 text-xs font-medium text-gray-200"
                >
                  {g}
                </span>
              ))}
              {item.quality ? (
                <span className="rounded-lg border border-white/10 bg-white/[0.06] px-3 py-1 text-xs font-medium text-gray-200">
                  {item.quality}
                </span>
              ) : null}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => handlePlayMain()}
                disabled={resolvingPlay}
                className="flex items-center gap-2.5 rounded-xl bg-white px-7 py-3.5 text-base font-bold text-black shadow-lg shadow-white/10 transition hover:bg-gray-200 disabled:opacity-60"
              >
                {resolvingPlay ? (
                  <Loader2 className="h-5 w-5 animate-spin text-black" />
                ) : (
                  <Play className="h-5 w-5 text-black" fill="black" />
                )}
                <span>Assistir</span>
              </button>

              {item.trailer_url ? (
                <button
                  type="button"
                  onClick={() => setTrailerOpen(true)}
                  className="flex items-center gap-2 rounded-xl border border-white/15 bg-white/10 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur transition hover:bg-white/20"
                >
                  <Tv className="h-4 w-4" />
                  <span>Trailer</span>
                </button>
              ) : null}

              <button
                type="button"
                onClick={toggleFavorite}
                aria-label={favorited ? 'Remover da lista' : 'Salvar na lista'}
                className={`flex h-12 w-12 items-center justify-center rounded-xl border transition ${
                  favorited
                    ? 'border-brand-500 bg-brand-500/20 text-brand-300'
                    : 'border-white/15 bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                {favorited ? <Check className="h-5 w-5" /> : <Plus className="h-5 w-5" />}
              </button>

              <button
                type="button"
                onClick={toggleLike}
                aria-label="Curtir"
                className={`flex h-12 w-12 items-center justify-center rounded-xl border transition ${
                  liked
                    ? 'border-brand-500 bg-brand-500/20 text-brand-300'
                    : 'border-white/15 bg-white/10 text-white hover:bg-white/20'
                }`}
              >
                <ThumbsUp className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={handleShare}
                aria-label="Compartilhar"
                className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white transition hover:bg-white/20"
              >
                {shareState === 'copied' ? <Check className="h-5 w-5 text-emerald-400" /> : <Share2 className="h-5 w-5" />}
              </button>

              <button
                type="button"
                onClick={openComments}
                aria-label="Comentários"
                className="flex h-12 w-12 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white transition hover:bg-white/20"
              >
                <MessageCircle className="h-5 w-5" />
              </button>
            </div>

            {favoriteError ? <p role="alert" className="mt-3 text-sm text-red-300">{favoriteError}</p> : null}

            {playError ? (
              <div className="mt-4 flex max-w-xl items-center rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
                <span>{playError}</span>
              </div>
            ) : null}
          </div>

          {/* Seasons & Episodes */}
          {seasons.length > 0 ? (
            <div className="px-6 pb-10 md:px-16">
              <div className="mb-5 flex flex-wrap items-center gap-2">
                {seasons.map((s, idx) => (
                  <button
                    key={s.id || idx}
                    type="button"
                    onClick={() => setSeasonIdx(idx)}
                    className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
                      idx === seasonIdx
                        ? 'bg-white text-black'
                        : 'bg-white/10 text-gray-300 hover:bg-white/20'
                    }`}
                  >
                    {s.title || `Temporada ${s.number ?? idx + 1}`}
                  </button>
                ))}
              </div>

              <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {episodes.map((ep, idx) => (
                  <button
                    key={ep.id || idx}
                    type="button"
                    onClick={() => handlePlayMain(ep, currentSeason?.number)}
                    className="group flex items-center gap-4 rounded-xl border border-white/[0.07] bg-white/[0.03] p-3 text-left transition hover:border-white/20 hover:bg-white/[0.07]"
                  >
                    <div className="relative aspect-video w-32 shrink-0 overflow-hidden rounded-lg bg-surface-100">
                      {ep.thumbnail || item.backdrop ? (
                        <img
                          src={ep.thumbnail || item.backdrop}
                          alt={ep.title}
                          className="h-full w-full object-cover"
                        />
                      ) : null}
                      <div className="absolute inset-0 flex items-center justify-center bg-black/35 opacity-0 transition group-hover:opacity-100">
                        <Play className="h-6 w-6 text-white" fill="white" />
                      </div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold text-brand-400">
                        Episódio {ep.number ?? idx + 1}
                      </p>
                      <p className="truncate text-sm font-semibold text-white">
                        {ep.title || `Episódio ${ep.number ?? idx + 1}`}
                      </p>
                      {ep.description ? (
                        <p className="mt-1 line-clamp-2 text-xs text-gray-400">{ep.description}</p>
                      ) : null}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ) : null}

          {item.related?.length ? (
            <div className="pb-24 md:pb-16">
              <ContentCarousel title="Relacionados" items={item.related} />
            </div>
          ) : (
            <div className="pb-24" />
          )}
        </div>
      </div>

      {/* Source selector modal */}
      {sourceModal ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 px-4 backdrop-blur-sm"
          onClick={() => setSourceModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0d1018] p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold text-white">Escolher opção de áudio</h3>
                {sourceModal.episodeLabel ? (
                  <p className="text-xs text-gray-400">{sourceModal.episodeLabel}</p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setSourceModal(null)}
                aria-label="Fechar"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2.5">
              {sourceModal.videos.map((v) => {
                const qualityLabel = v.quality || v.title || '';
                const audioLabel = v.label || AUDIO_LABELS[v.audio_type || ''] || 'Reproduzir';
                return (
                  <button
                    key={v.id}
                    type="button"
                    disabled={resolvingPlay}
                    onClick={() =>
                      playVideoSource(
                        v,
                        sourceModal.videos,
                        sourceModal.episodeId,
                        sourceModal.episodeLabel,
                        sourceModal.subtitles || [],
                      )
                    }
                    className="flex w-full items-center justify-between rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-left transition hover:border-brand-500 hover:bg-white/10 disabled:opacity-60"
                  >
                    <div>
                      <p className="text-sm font-semibold text-white">
                        {audioLabel}
                        {qualityLabel ? ` · ${qualityLabel}` : ''}
                      </p>
                      {v.is_premium || v.locked ? (
                        <p className="text-xs text-amber-400">
                          {v.locked ? 'Requer assinatura ativa' : 'Servidor VIP'}
                        </p>
                      ) : (
                        <p className="text-xs text-emerald-400">Disponível</p>
                      )}
                    </div>
                    <Play className="h-4 w-4 text-brand-400" />
                  </button>
                );
              })}
            </div>
            {playError ? (
              <p className="mt-3 rounded-lg border border-amber-500/25 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                {playError}
              </p>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Trailer modal */}
      {trailerOpen && item.trailer_url ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
          onClick={() => setTrailerOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="relative aspect-video w-full max-w-4xl overflow-hidden rounded-2xl border border-white/15 bg-black"
          >
            <button
              type="button"
              onClick={() => setTrailerOpen(false)}
              aria-label="Fechar trailer"
              className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-black/70 text-white"
            >
              <X className="h-5 w-5" />
            </button>
            {item.trailer_url.includes('youtube') || item.trailer_url.includes('youtu.be') ? (
              <iframe
                src={item.trailer_url.replace('watch?v=', 'embed/')}
                title="Trailer"
                allowFullScreen
                className="h-full w-full"
              />
            ) : (
              <video src={item.trailer_url} controls autoPlay className="h-full w-full" />
            )}
          </div>
        </div>
      ) : null}

      {/* Comments modal */}
      {commentsOpen ? (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/75 backdrop-blur-sm"
          onClick={() => setCommentsOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-full max-w-md flex-col border-l border-white/10 bg-[#0b0d14] p-6"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-bold text-white">Comentários</h3>
              <button
                type="button"
                onClick={() => setCommentsOpen(false)}
                aria-label="Fechar comentários"
                className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={submitComment} className="mb-4 flex gap-2">
              <input
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Escreva um comentário..."
                className="flex-1 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-sm text-white focus:border-brand-500 focus:outline-none"
              />
              <button
                type="submit"
                aria-label="Enviar comentário"
                className="rounded-xl bg-brand-600 px-3 py-2 text-white hover:bg-brand-500"
              >
                <Send className="h-4 w-4" />
              </button>
            </form>
            <div className="flex-1 space-y-3 overflow-y-auto">
              {comments.length === 0 ? (
                <p className="py-12 text-center text-sm text-gray-500">Nenhum comentário ainda.</p>
              ) : (
                comments.map((c) => (
                  <div key={c.id} className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-3">
                    <p className="text-xs font-semibold text-white">
                      {c.profile?.name || c.user?.name || 'Usuário'}
                    </p>
                    <p className="mt-1 text-sm text-gray-300">{c.body}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
