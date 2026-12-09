export const LIVE_FAVORITES_KEY = 'cinepl.live.favorites';

export function readLiveFavorites(): number[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(LIVE_FAVORITES_KEY) || '[]');
    return Array.isArray(parsed) ? parsed.filter((id): id is number => Number.isSafeInteger(id)) : [];
  } catch {
    return [];
  }
}
