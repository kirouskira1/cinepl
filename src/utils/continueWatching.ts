export type ContinueKind = 'movie' | 'series' | 'anime';

export interface SavedProgress {
  id: number;
  type: ContinueKind;
  title: string;
  poster?: string;
  backdrop?: string;
  progress: number;
  duration: number;
  episodeId?: number;
  episodeLabel?: string;
  updatedAt: number;
}

const PREFIX = 'cinepl-continue-watching-v1:';
export const CONTINUE_WATCHING_CHANGED_EVENT = 'cinepl:continue-watching-changed';

function storageKey(profileId: number): string {
  return `${PREFIX}${profileId}`;
}

export function readContinueWatching(profileId: number): SavedProgress[] {
  if (!Number.isFinite(profileId) || profileId <= 0) return [];
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(storageKey(profileId)) || '[]');
    if (!Array.isArray(raw)) return [];
    return raw.filter((item): item is SavedProgress =>
      Boolean(item) && Number.isFinite(item.id) &&
      ['movie', 'series', 'anime'].includes(item.type) &&
      typeof item.title === 'string' && item.title.length > 0 &&
      Number.isFinite(item.progress) && Number.isFinite(item.duration) &&
      Number.isFinite(item.updatedAt),
    ).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 50);
  } catch {
    return [];
  }
}

export function getContinueWatching(profileId: number, type: ContinueKind, id: number): SavedProgress | undefined {
  return readContinueWatching(profileId).find((item) => item.type === type && item.id === id);
}

export function removeContinueWatching(profileId: number, type: ContinueKind, id: number): void {
  const next = readContinueWatching(profileId).filter((item) => item.type !== type || item.id !== id);
  try {
    localStorage.setItem(storageKey(profileId), JSON.stringify(next));
    window.dispatchEvent(new Event(CONTINUE_WATCHING_CHANGED_EVENT));
  } catch {
    // Storage can be disabled or full; playback should continue.
  }
}

export function saveContinueWatching(profileId: number, entry: Omit<SavedProgress, 'updatedAt'>): void {
  if (!Number.isFinite(profileId) || profileId <= 0 || !Number.isFinite(entry.id) || !entry.title) return;
  if (!Number.isFinite(entry.progress) || !Number.isFinite(entry.duration) || entry.duration <= 0) return;
  const progress = Math.max(0, Math.min(entry.progress, entry.duration));
  if (progress < 10) return;
  if (progress / entry.duration >= 0.95) {
    removeContinueWatching(profileId, entry.type, entry.id);
    return;
  }
  const next = readContinueWatching(profileId)
    .filter((item) => item.type !== entry.type || item.id !== entry.id);
  next.unshift({ ...entry, progress, updatedAt: Date.now() });
  try {
    localStorage.setItem(storageKey(profileId), JSON.stringify(next.slice(0, 50)));
    window.dispatchEvent(new Event(CONTINUE_WATCHING_CHANGED_EVENT));
  } catch {
    // Storage can be disabled or full; playback should continue.
  }
}
