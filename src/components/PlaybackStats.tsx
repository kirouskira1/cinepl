import { useEffect, useState, type RefObject } from 'react';

interface PlaybackStatsProps {
  videoRef: RefObject<HTMLVideoElement | null>;
  visible: boolean;
  mode: string;
  status: string;
  live: boolean;
  proxied?: boolean;
}

function formatSeconds(value: number): string {
  if (!Number.isFinite(value) || value < 0) return '—';
  const total = Math.floor(value);
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export default function PlaybackStats({ videoRef, visible, mode, status, live, proxied }: PlaybackStatsProps) {
  const [, setTick] = useState(0);

  useEffect(() => {
    if (!visible) return;
    const timer = window.setInterval(() => setTick((tick) => tick + 1), 1000);
    return () => window.clearInterval(timer);
  }, [visible]);

  if (!visible) return null;
  const video = videoRef.current;
  const time = video?.currentTime ?? 0;
  const buffered = video?.buffered;
  let bufferAhead = 0;
  if (buffered) {
    for (let index = 0; index < buffered.length; index++) {
      if (buffered.start(index) <= time && buffered.end(index) >= time) {
        bufferAhead = buffered.end(index) - time;
        break;
      }
    }
  }

  return (
    <div role="status" aria-label="Estatísticas de reprodução" className="absolute right-4 top-16 z-30 min-w-48 rounded-xl border border-white/15 bg-black/85 p-3 font-mono text-[11px] leading-5 text-gray-200 shadow-xl backdrop-blur-md">
      <p className="mb-1 font-semibold text-white">Estatísticas</p>
      <p>Modo: {live ? 'Ao vivo' : 'Filme/Série'} ({mode}){proxied ? ' · proxy' : ''}</p>
      <p>Estado: {status}</p>
      <p>Resolução: {video?.videoWidth && video.videoHeight ? `${video.videoWidth} × ${video.videoHeight}` : '—'}</p>
      <p>Buffer: {formatSeconds(bufferAhead)}</p>
      {!live ? <p>Posição: {formatSeconds(time)} / {formatSeconds(video?.duration ?? NaN)}</p> : null}
    </div>
  );
}
