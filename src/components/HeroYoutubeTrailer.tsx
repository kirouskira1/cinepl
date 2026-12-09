import { useEffect, useRef } from 'react';

interface YoutubePlayer {
  mute(): void;
  unMute(): void;
  playVideo(): void;
  destroy(): void;
  getIframe(): HTMLIFrameElement;
}

interface YoutubeApi {
  Player: new (element: HTMLElement, options: {
    host: string;
    videoId: string;
    width: string;
    height: string;
    playerVars: Record<string, string | number>;
    events: {
      onReady: (event: { target: YoutubePlayer }) => void;
      onStateChange: (event: { data: number }) => void;
      onError: () => void;
      onAutoplayBlocked: () => void;
    };
  }) => YoutubePlayer;
}

type YoutubeWindow = Window & { YT?: YoutubeApi; onYouTubeIframeAPIReady?: () => void };
let apiPromise: Promise<YoutubeApi> | undefined;

export function preloadYoutubeApi(): Promise<YoutubeApi> {
  const target = window as YoutubeWindow;
  if (target.YT?.Player) return Promise.resolve(target.YT);
  if (apiPromise) return apiPromise;
  apiPromise = new Promise<YoutubeApi>((resolve, reject) => {
    const script = document.createElement('script');
    const previous = target.onYouTubeIframeAPIReady;
    const cleanup = () => {
      clearTimeout(timer);
      target.onYouTubeIframeAPIReady = previous;
    };
    const fail = () => {
      cleanup();
      script.remove();
      reject(new Error('YouTube API unavailable'));
    };
    const timer = window.setTimeout(fail, 12000);
    target.onYouTubeIframeAPIReady = () => {
      cleanup();
      previous?.();
      if (target.YT?.Player) resolve(target.YT);
      else reject(new Error('YouTube API unavailable'));
    };
    script.src = 'https://www.youtube.com/iframe_api';
    script.async = true;
    script.onerror = fail;
    document.head.append(script);
  }).catch((error) => { apiPromise = undefined; throw error; });
  return apiPromise;
}

export default function HeroYoutubeTrailer({ videoId, title, muted, ready, onPlaying, onError }: {
  videoId: string;
  title: string;
  muted: boolean;
  ready: boolean;
  onPlaying: () => void;
  onError: () => void;
}) {
  const container = useRef<HTMLDivElement>(null);
  const player = useRef<YoutubePlayer | null>(null);
  const playerReady = useRef(false);
  const callbacks = useRef({ onPlaying, onError });
  callbacks.current = { onPlaying, onError };
  const desiredMuted = useRef(muted);
  desiredMuted.current = muted;

  useEffect(() => {
    let disposed = false;
    void preloadYoutubeApi().then((api) => {
      if (disposed || !container.current) return;
      const host = document.createElement('div');
      container.current.append(host);
      player.current = new api.Player(host, {
        host: 'https://www.youtube-nocookie.com', videoId, width: '100%', height: '100%',
        playerVars: { autoplay: 1, mute: 1, controls: 0, playsinline: 1, loop: 1, playlist: videoId, rel: 0, origin: window.location.origin },
        events: {
          onReady: ({ target }) => {
            if (disposed) return;
            playerReady.current = true;
            if (desiredMuted.current) target.mute();
            else target.unMute();
            target.playVideo();
          },
          onStateChange: ({ data }) => { if (!disposed && data === 1) callbacks.current.onPlaying(); },
          onError: () => { if (!disposed) callbacks.current.onError(); },
          onAutoplayBlocked: () => { if (!disposed) callbacks.current.onError(); },
        },
      });
      const iframe = player.current.getIframe();
      iframe.title = `Trailer de ${title}`;
      iframe.allow = 'autoplay; encrypted-media; picture-in-picture';
      iframe.referrerPolicy = 'strict-origin-when-cross-origin';
    }).catch(() => { if (!disposed) callbacks.current.onError(); });
    return () => { disposed = true; playerReady.current = false; player.current?.destroy(); player.current = null; };
  }, [videoId, title]);

  useEffect(() => {
    if (!playerReady.current) return;
    if (muted) player.current?.mute();
    else { player.current?.unMute(); player.current?.playVideo(); }
  }, [muted]);

  return <div ref={container} className={`pointer-events-none absolute inset-0 h-full w-full transition-opacity duration-700 [&_iframe]:h-full [&_iframe]:w-full [&_iframe]:border-0 ${ready ? 'opacity-100' : 'opacity-0'}`} />;
}
