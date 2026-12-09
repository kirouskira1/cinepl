import { savedContentIdentity } from './catalogIdentity';
import type { MediaItem } from '../components/HoverPreviewCard';
import { resolveContentType } from './content';

const STORAGE_KEY = 'cinepl-curated-favorites-v1';
export const FAVORITES_CHANGED_EVENT = 'cinepl:favorites-changed';

function keyFor(item: MediaItem): string {
  return savedContentIdentity(item, resolveContentType(item));
}

export function readCuratedFavorites(): MediaItem[] {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]');
    if (!Array.isArray(saved)) return [];
    const seen = new Set<string>();
    return saved.filter((item): item is MediaItem =>
      item && Number.isFinite(item.id) && typeof item.title === 'string' && item.title.length > 0,
    ).filter((item) => {
      const key = keyFor(item);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  } catch {
    return [];
  }
}

export function isCuratedFavorite(item: MediaItem): boolean {
  const key = keyFor(item);
  return readCuratedFavorites().some((saved) => keyFor(saved) === key);
}

export function toggleCuratedFavorite(item: MediaItem): boolean {
  const normalized = { ...item, type: resolveContentType(item) };
  const current = readCuratedFavorites();
  const key = keyFor(normalized);
  const exists = current.some((saved) => keyFor(saved) === key);
  const next = exists
    ? current.filter((saved) => keyFor(saved) !== key)
    : [...current, normalized];
  localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  window.dispatchEvent(new Event(FAVORITES_CHANGED_EVENT));
  return !exists;
}
