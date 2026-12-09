import { toggleVideoFullscreen, observeVideoFullscreen } from '../utils/fullscreen';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { useBackNavigation } from '../utils/useBackNavigation';
import Hls from 'hls.js';
import mpegts from 'mpegts.js';
import { Activity, ArrowLeft, Loader2, Maximize, Minimize, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { api } from '../api/client';
import PlaybackStats from '../components/PlaybackStats';
import { useAuthStore } from '../store/auth';
import type { EpgBriefProgram } from '../components/Carousels';
import { getContentPath, getDeviceId, srtToVtt } from '../utils/content';
import { saveContinueWatching, type ContinueKind } from '../utils/continueWatching';

mpegts.LoggingControl.enableError = false;
mpegts.LoggingControl.enableWarn = false;

interface SubtitleSource {
  id?: number;
  label?: string;
  language?: string;
  lang?: string;
  url: string;
}

interface PlayerVideoCandidate {
  id?: number;
  url?: string;
  locked?: boolean;
}

interface PlayerState {
  videoUrl?: string;
  sessionId?: string;
  resumePosition?: number;
  subtitles?: SubtitleSource[];
  availableVideos?: PlayerVideoCandidate[];
  contentTitle?: string;
  contentLogo?: string;
  contentPoster?: string;
  contentBackdrop?: string;
  contentType?: string;
  contentId?: number;
  episodeId?: number;
  episodeLabel?: string;
  channel?: {
    name?: string;
    stream_url?: string;
    direct_url?: string;
    url?: string;
    fallback_urls?: string[];
    epg_id?: string;
    category?: string;
    source_name?: string;
    current_program?: EpgBriefProgram;
    next_program?: EpgBriefProgram;
  };
}

function extractUnderlyingUrl(rawUrl: string): string {
  const marker = '/api/proxy-stream?url=';
  const idx = rawUrl.indexOf(marker);
  if (idx >= 0) {
    try {
      return decodeURIComponent(rawUrl.slice(idx + marker.length).split('&')[0] || '');
    } catch {
      return rawUrl;
    }
  }
  return rawUrl;
}

function classifyPlayMode(rawUrl: string, isChannel: boolean): 'hls' | 'mpegts' | 'native' {
  const target = extractUnderlyingUrl(rawUrl).toLowerCase();
  if (/\.mp4(?:$|\?)|\.mkv(?:$|\?)|\.webm(?:$|\?)|\.mov(?:$|\?)/i.test(target)) {
    return 'native';
  }
  if (target.includes('.m3u8') || target.includes('.m3u')) {
    return 'hls';
  }
  if (/\.ts(?:$|\?)|\.flv(?:$|\?)/i.test(target)) {
    return 'mpegts';
  }
  return isChannel ? 'hls' : 'hls';
}

async function sniffStreamKind(url: string, signal: AbortSignal): Promise<'hls' | 'mpegts' | 'invalid' | 'unknown'> {
  const localAbort = new AbortController();
  const onParentAbort = () => localAbort.abort();
  signal.addEventListener('abort', onParentAbort, { once: true });
  try {
    const resp = await fetch(url, { signal: localAbort.signal });
    if (!resp.ok) return 'invalid';
    const ct = (resp.headers.get('content-type') || '').toLowerCase();
    const reader = resp.body?.getReader();
    if (!reader) return /mpegurl/i.test(ct) ? 'hls' : /mp2t/i.test(ct) ? 'mpegts' : 'unknown';
    const { value } = await reader.read();
    localAbort.abort();
    if (value && value.length > 0) {
      for (let i = 0; i < Math.min(value.length, 256); i++) {
        if (value[i] === 0x47 && (value.length > i + 188 ? value[i + 188] === 0x47 : i === 0)) {
          return 'mpegts';
        }
      }
      const head = new TextDecoder('utf-8', { fatal: false }).decode(value.subarray(0, 256)).trimStart();
      if (/^#EXTM3U\b/i.test(head)) return 'hls';
      if (head.startsWith('<') || head.startsWith('{') || head.startsWith('[')) return 'invalid';
    }
    return /mpegurl/i.test(ct) ? 'hls' : /mp2t/i.test(ct) ? 'mpegts' : 'unknown';
  } catch {
    return 'unknown';
  } finally {
    signal.removeEventListener('abort', onParentAbort);
  }
}

export default function PlayerPage() {
  const location = useLocation();
  const state = (location.state as PlayerState | null) || {};
  const primaryUrl = state.videoUrl || state.channel?.stream_url || state.channel?.url || '';
  const isLiveChannel = Boolean(state.channel);
  const goBack = useBackNavigation(
    isLiveChannel ? '/channels' : state.contentId
      ? getContentPath({ id: state.contentId, type: state.contentType })
      : '/',
  );
  const title = state.contentTitle || state.channel?.name || 'Reprodução';
  const subtitleLabel = state.episodeLabel || state.channel?.category || '';
  const profile = useAuthStore((s) => s.profile);

  const candidateUrls = useMemo(() => {
    const extras = isLiveChannel
      ? state.channel?.fallback_urls || []
      : (state.availableVideos || []).filter((v) => !v.locked && v.url).map((v) => v.url as string);
    const seen = new Set<string>();
    const list: string[] = [];
    for (const u of [primaryUrl, ...extras]) {
      if (u && !seen.has(u)) {
        seen.add(u);
        list.push(u);
      }
    }
    return list;
  }, [primaryUrl, isLiveChannel, state.channel?.fallback_urls, state.availableVideos]);

  const [sourceIndex, setSourceIndex] = useState(0);
  const [reconnectSeq, setReconnectSeq] = useState(0);
  const [fallbackNotice, setFallbackNotice] = useState('');
  const videoUrl = candidateUrls[sourceIndex] || primaryUrl;

  const [epgInfo, setEpgInfo] = useState<{ current?: EpgBriefProgram; next?: EpgBriefProgram }>({
    current: state.channel?.current_program,
    next: state.channel?.next_program,
  });

  const videoRef = useRef<HTMLVideoElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [fullscreen, setFullscreen] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [error, setError] = useState('');
  const [vttTracks, setVttTracks] = useState<Array<{ label: string; lang: string; src: string }>>([]);

  useEffect(() => {
    setSourceIndex(0);
    setReconnectSeq(0);
    setFallbackNotice('');
  }, [primaryUrl]);

  useEffect(() => {
    if (!isLiveChannel || !state.channel?.name) return;
    if (state.channel.current_program || state.channel.next_program) {
      setEpgInfo({ current: state.channel.current_program, next: state.channel.next_program });
      return;
    }
    api
      .get('/epg/now', {
        params: {
          name: state.channel.name,
          ...(state.channel.epg_id ? { epg_id: state.channel.epg_id } : {}),
        },
      })
      .then(({ data }) => {
        if (data?.current || data?.next) setEpgInfo({ current: data.current, next: data.next });
      })
      .catch(() => {});
  }, [isLiveChannel, state.channel?.name, state.channel?.epg_id, state.channel?.current_program, state.channel?.next_program]);

  useEffect(() => {
    if (!videoUrl) {
      goBack();
    }
  }, [videoUrl, goBack]);

  useEffect(() => {
    const subs = state.subtitles || [];
    if (!subs.length) {
      setVttTracks([]);
      return;
    }
    let cancelled = false;
    const objectUrls: string[] = [];
    Promise.all(
      subs.map(async (s, i) => {
        try {
          if (/\.vtt(\?|$)/i.test(s.url)) {
            return {
              label: s.label || `Legenda ${i + 1}`,
              lang: s.language || s.lang || 'pt',
              src: s.url,
            };
          }
          const resp = await fetch(s.url);
          if (!resp.ok) return null;
          const text = await resp.text();
          const vtt = srtToVtt(text);
          const blobUrl = URL.createObjectURL(new Blob([vtt], { type: 'text/vtt' }));
          objectUrls.push(blobUrl);
          return {
            label: s.label || `Legenda ${i + 1}`,
            lang: s.language || s.lang || 'pt',
            src: blobUrl,
          };
        } catch {
          return null;
        }
      }),
    ).then((rows) => {
      if (!cancelled) {
        setVttTracks(rows.filter(Boolean) as Array<{ label: string; lang: string; src: string }>);
      }
    });
    return () => {
      cancelled = true;
      objectUrls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [state.subtitles]);

  useEffect(() => {
    const el = videoRef.current;
    if (!el || !videoUrl) return;
    setError('');
    setBuffering(true);
    let cancelled = false;
    let hls: Hls | null = null;
    let tsPlayer: mpegts.Player | null = null;
    let networkRecoveries = 0;
    let mediaRecoveries = 0;
    let lastTime = el.currentTime;
    let lastProgressAt = Date.now();
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    const ac = new AbortController();

    const cleanupEngines = () => {
      if (hls) {
        hls.destroy();
        hls = null;
      }
      if (tsPlayer) {
        try {
          tsPlayer.pause();
          tsPlayer.unload();
          tsPlayer.detachMediaElement();
          tsPlayer.destroy();
        } catch {
          // ignore cleanup error
        }
        tsPlayer = null;
      }
    };

    const failOrAdvanceSource = (msg: string) => {
      if (cancelled) return;
      cleanupEngines();
      if (sourceIndex + 1 < candidateUrls.length) {
        const nextIdx = sourceIndex + 1;
        setFallbackNotice(`Alternando para servidor reserva (${nextIdx + 1}/${candidateUrls.length})…`);
        setSourceIndex(nextIdx);
        return;
      }
      if (isLiveChannel && reconnectSeq < 2) {
        const delay = 1200 * (reconnectSeq + 1);
        setFallbackNotice('Reconectando sinal ao vivo…');
        reconnectTimer = setTimeout(() => {
          if (!cancelled) setReconnectSeq((r) => r + 1);
        }, delay);
        return;
      }
      setBuffering(false);
      setFallbackNotice('');
      setError(msg);
    };

    const startHls = (url: string, allowTsFallback: boolean) => {
      cleanupEngines();
      if (!Hls.isSupported()) {
        el.src = url;
        el.play().catch(() => {});
        return;
      }
      hls = new Hls({
        enableWorker: true,
        lowLatencyMode: false,
        progressive: true,
        manifestLoadingTimeOut: 10000,
        manifestLoadingMaxRetry: 3,
        manifestLoadingRetryDelay: 800,
        levelLoadingTimeOut: 10000,
        levelLoadingMaxRetry: 3,
        fragLoadingTimeOut: 12000,
        fragLoadingMaxRetry: 5,
        fragLoadingRetryDelay: 900,
        maxBufferLength: 30,
        maxMaxBufferLength: 60,
        maxBufferSize: 60 * 1024 * 1024,
        backBufferLength: 15,
        liveSyncDurationCount: 3,
        liveMaxLatencyDurationCount: 6,
      });
      hls.loadSource(url);
      hls.attachMedia(el);
      hls.on(Hls.Events.MANIFEST_PARSED, () => {
        if (cancelled) return;
        setBuffering(false);
        setFallbackNotice('');
        if (state.resumePosition && !isLiveChannel) el.currentTime = state.resumePosition;
        el.play().catch(() => {});
      });
      hls.on(Hls.Events.ERROR, async (_e, data) => {
        if (cancelled || !data.fatal) return;

        if (
          data.details === Hls.ErrorDetails.BUFFER_ADD_CODEC_ERROR ||
          data.details === Hls.ErrorDetails.BUFFER_INCOMPATIBLE_CODECS_ERROR
        ) {
          failOrAdvanceSource('Este canal utiliza um codec de vídeo não suportado neste navegador.');
          return;
        }

        if (isLiveChannel && data.details === Hls.ErrorDetails.MANIFEST_PARSING_ERROR && allowTsFallback) {
          const sniffed = await sniffStreamKind(url, ac.signal);
          if (cancelled) return;
          if (sniffed === 'mpegts') {
            startMpegTs(url, false);
            return;
          }
          failOrAdvanceSource('Canal temporariamente fora do ar ou em formato incompatível.');
          return;
        }

        if (data.type === Hls.ErrorTypes.NETWORK_ERROR && networkRecoveries < 2) {
          networkRecoveries += 1;
          hls?.startLoad();
          return;
        }
        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRecoveries < 2) {
          mediaRecoveries += 1;
          hls?.recoverMediaError();
          return;
        }

        failOrAdvanceSource('Canal ou stream temporariamente indisponível.');
      });
    };

    const startMpegTs = (url: string, allowHlsFallback: boolean) => {
      cleanupEngines();
      if (!mpegts.isSupported()) {
        startHls(url, false);
        return;
      }
      const absUrl = url.startsWith('/') ? `${window.location.origin}${url}` : url;
      tsPlayer = mpegts.createPlayer(
        { type: 'mpegts', isLive: isLiveChannel, url: absUrl },
        {
          enableWorker: false,
          enableStashBuffer: true,
          stashInitialSize: 384 * 1024,
          lazyLoad: !isLiveChannel,
          liveBufferLatencyChasing: isLiveChannel,
          liveBufferLatencyMaxLatency: 6,
          liveBufferLatencyMinRemain: 3,
          statisticsInfoReportInterval: 60_000,
        },
      );
      tsPlayer.attachMediaElement(el);
      tsPlayer.on(mpegts.Events.ERROR, async (errType: string, errDetail: string) => {
        if (cancelled) return;
        if (
          allowHlsFallback &&
          (errDetail === 'FormatUnsupported' || /non mpeg-ts/i.test(String(errDetail)))
        ) {
          const sniffed = await sniffStreamKind(url, ac.signal);
          if (cancelled) return;
          if (sniffed === 'hls') {
            startHls(url, false);
            return;
          }
        }
        failOrAdvanceSource(
          errType === 'NetworkError'
            ? 'O servidor não entregou o stream ao vivo.'
            : 'Canal ou stream temporariamente indisponível.',
        );
      });
      tsPlayer.load();
      Promise.resolve(tsPlayer.play())
        .then(() => {
          if (!cancelled) {
            setBuffering(false);
            setFallbackNotice('');
          }
        })
        .catch(() => {
          if (!cancelled) setBuffering(false);
        });
    };

    const playableUrl = isLiveChannel && /^https?:\/\//i.test(videoUrl)
      ? `/api/proxy-stream?url=${encodeURIComponent(videoUrl)}`
      : videoUrl.startsWith('http://') && window.location.protocol === 'https:'
        ? `/api/proxy-stream?url=${encodeURIComponent(videoUrl)}`
        : videoUrl;

    const watchdog = isLiveChannel
      ? window.setInterval(() => {
          if (cancelled) return;
          if (el.paused && lastTime > 0 && !el.error) return;
          if (el.currentTime > lastTime) {
            lastTime = el.currentTime;
            lastProgressAt = Date.now();
            setBuffering(false);
            setFallbackNotice('');
          } else if (Date.now() - lastProgressAt >= 15_000) {
            lastProgressAt = Date.now();
            failOrAdvanceSource('Sinal ao vivo congelado após tentar reconexão.');
          }
        }, 1000)
      : undefined;

    const onNativeError = () => {
      if (!cancelled) failOrAdvanceSource('Não foi possível reproduzir este servidor de vídeo.');
    };
    el.addEventListener('error', onNativeError);

    const launch = async () => {
      let mode = classifyPlayMode(playableUrl, isLiveChannel);
      const rawUnderlying = extractUnderlyingUrl(playableUrl).toLowerCase();
      if (isLiveChannel && !rawUnderlying.includes('.m3u') && !/\.ts(?:$|\?)|\.flv(?:$|\?)/i.test(rawUnderlying)) {
        const sniffed = await sniffStreamKind(playableUrl, ac.signal);
        if (cancelled) return;
        if (sniffed === 'invalid') {
          failOrAdvanceSource('Canal offline ou indisponível no momento.');
          return;
        }
        if (sniffed === 'mpegts') mode = 'mpegts';
        else if (sniffed === 'hls') mode = 'hls';
      }

      if (mode === 'native') {
        el.src = playableUrl;
        if (state.resumePosition) el.currentTime = state.resumePosition;
        el.play().catch(() => {});
      } else if (mode === 'hls') {
        startHls(playableUrl, true);
      } else {
        startMpegTs(playableUrl, true);
      }
    };

    void launch();

    return () => {
      cancelled = true;
      ac.abort();
      clearTimeout(reconnectTimer);
      if (watchdog !== undefined) clearInterval(watchdog);
      el.removeEventListener('error', onNativeError);
      cleanupEngines();
    };
  }, [videoUrl, state.resumePosition, isLiveChannel, sourceIndex, candidateUrls.length, reconnectSeq]);

  useEffect(() => {
    if (!state.contentId || !profile?.id) return;
    const persistProgress = () => {
      const el = videoRef.current;
      const type = state.contentType as ContinueKind;
      if (!el || !['movie', 'series', 'anime'].includes(type)) return;
      saveContinueWatching(profile.id, {
        id: state.contentId!,
        type,
        title,
        poster: state.contentPoster,
        backdrop: state.contentBackdrop,
        episodeId: state.episodeId,
        episodeLabel: state.episodeLabel,
        progress: el.currentTime,
        duration: el.duration,
      });
    };
    const interval = window.setInterval(() => {
      if (videoRef.current && !videoRef.current.paused) persistProgress();
    }, 15000);
    window.addEventListener('pagehide', persistProgress);
    return () => {
      window.clearInterval(interval);
      window.removeEventListener('pagehide', persistProgress);
      persistProgress();
    };
  }, [state.contentId, state.contentType, state.contentPoster, state.contentBackdrop, state.episodeId, state.episodeLabel, profile?.id, title]);

  const handleClose = () => {
    if (state.sessionId) {
      api
        .post('/streaming/end', { device_id: getDeviceId(), session_id: state.sessionId })
        .catch(() => {});
    }
    goBack();
  };

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play().catch(() => {});
      setPlaying(true);
    } else {
      el.pause();
      setPlaying(false);
    }
  };

  useEffect(() => observeVideoFullscreen(videoRef.current, setFullscreen), []);
  const toggleFullscreen = () => {
    void toggleVideoFullscreen(containerRef.current, videoRef.current);
  };

  const fmt = (sec: number) => {
    const s = Math.floor(sec || 0);
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const r = s % 60;
    return h > 0
      ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`
      : `${m}:${String(r).padStart(2, '0')}`;
  };

  return (
    <div ref={containerRef} className="cine-vod-player relative flex h-dvh w-full flex-col bg-black text-white">
      <div className="absolute left-0 right-0 top-0 z-20 flex items-center justify-between bg-gradient-to-b from-black/80 to-transparent px-6 py-4">
        <button
          type="button"
          onClick={handleClose}
          className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-sm font-semibold hover:bg-white/20"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Voltar</span>
        </button>
        <div className="min-w-0 max-w-xl flex-1 px-2 text-center">
          <p className="break-words text-sm font-bold">{title}</p>
          {epgInfo.current ? (
            <p className="truncate text-xs text-gray-300">
              Agora: {epgInfo.current.title}
              {epgInfo.next ? ` · A seguir: ${epgInfo.next.title}` : ''}
            </p>
          ) : subtitleLabel ? (
            <p className="text-xs text-gray-400">{subtitleLabel}</p>
          ) : null}
          {fallbackNotice ? <p className="text-[11px] text-brand-300">{fallbackNotice}</p> : null}
        </div>
        <div className="flex min-w-20 items-center justify-end gap-2">
          <button type="button" onClick={() => setShowStats((value) => !value)} aria-label="Estatísticas" title="Estatísticas" aria-pressed={showStats} className="grid size-10 shrink-0 place-items-center rounded-full text-white transition hover:bg-white/15">
            <Activity className="size-5" />
          </button>
          {isLiveChannel ? (
            <span className="flex items-center gap-1 rounded-md bg-red-600/90 px-2 py-0.5 text-[10px] font-bold uppercase text-white">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-white" />
              Ao vivo
            </span>
          ) : null}
        </div>
      </div>

      <PlaybackStats videoRef={videoRef} visible={showStats} mode={classifyPlayMode(videoUrl, isLiveChannel)} status={error ? 'Erro' : buffering ? 'Carregando' : playing ? 'Reproduzindo' : 'Pausado'} live={isLiveChannel} proxied={videoUrl.includes('/api/proxy-stream')} />

      <video
        ref={videoRef}
        muted={muted}
        playsInline
        onClick={togglePlay}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onLoadedMetadata={(e) => {
          setDuration(e.currentTarget.duration);
          setBuffering(false);
        }}
        onCanPlay={() => setBuffering(false)}
        onWaiting={() => setBuffering(true)}
        onPlaying={() => {
          setBuffering(false);
          setPlaying(true);
        }}
        onPause={() => setPlaying(false)}
        className="h-full w-full object-contain"
      >
        {vttTracks.map((t, idx) => (
          <track
            key={t.src}
            kind="subtitles"
            src={t.src}
            srcLang={t.lang}
            label={t.label}
            default={idx === 0}
          />
        ))}
      </video>

      {buffering && !error ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <Loader2 className="h-10 w-10 animate-spin text-white/80" />
        </div>
      ) : null}

      {error ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-4 bg-black/75 px-6 text-center">
          <p className="rounded-xl border border-red-500/20 bg-red-500/10 px-6 py-4 text-sm text-red-300">
            {error}
          </p>
          <button
            type="button"
            onClick={handleClose}
            className="rounded-full bg-white px-5 py-2 text-xs font-bold text-black hover:bg-gray-200"
          >
            Voltar
          </button>
        </div>
      ) : null}

      <div className="absolute bottom-0 left-0 right-0 z-20 bg-gradient-to-t from-black/90 to-transparent px-6 pb-5 pt-10">
        {Number.isFinite(duration) && duration > 0 ? (
          <input
            type="range"
            min={0}
            max={duration}
            value={currentTime}
            onChange={(e) => {
              const t = Number(e.target.value);
              setCurrentTime(t);
              if (videoRef.current) videoRef.current.currentTime = t;
            }}
            className="mb-3 w-full accent-brand-500"
          />
        ) : null}

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 sm:gap-4">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? 'Pausar' : 'Reproduzir'}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-black"
            >
              {playing ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
            </button>
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Ativar som' : 'Silenciar'}
              className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10"
            >
              {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>
            {Number.isFinite(duration) && duration > 0 ? (
              <span className="text-xs font-mono text-gray-300">
                {fmt(currentTime)} / {fmt(duration)}
              </span>
            ) : null}
          </div>

          <button
            type="button"
            onClick={toggleFullscreen}
            aria-label="Tela cheia"
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10"
          >
            {fullscreen ? <Minimize className="h-5 w-5" /> : <Maximize className="h-5 w-5" />}
          </button>
        </div>
      </div>
    </div>
  );
}
