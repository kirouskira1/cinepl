type NativeVideo = HTMLVideoElement & {
  webkitEnterFullscreen?: () => void;
  webkitExitFullscreen?: () => void;
  webkitDisplayingFullscreen?: boolean;
};

export async function toggleVideoFullscreen(container: HTMLElement | null, video: HTMLVideoElement | null): Promise<void> {
  if (!container || !video) return;
  const native = video as NativeVideo;
  try {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (native.webkitDisplayingFullscreen) native.webkitExitFullscreen?.();
    else if (container.requestFullscreen) await container.requestFullscreen();
    else native.webkitEnterFullscreen?.();
  } catch {
    try { native.webkitEnterFullscreen?.(); } catch { /* Keep inline playback available. */ }
  }
}

export function observeVideoFullscreen(video: HTMLVideoElement | null, update: (active: boolean) => void): () => void {
  const sync = () => update(Boolean(document.fullscreenElement || (video as NativeVideo | null)?.webkitDisplayingFullscreen));
  document.addEventListener('fullscreenchange', sync);
  video?.addEventListener('webkitbeginfullscreen', sync);
  video?.addEventListener('webkitendfullscreen', sync);
  return () => {
    document.removeEventListener('fullscreenchange', sync);
    video?.removeEventListener('webkitbeginfullscreen', sync);
    video?.removeEventListener('webkitendfullscreen', sync);
  };
}
