import { beforeEach, expect, test, vi } from 'vitest';
import { isCuratedFavorite, readCuratedFavorites, toggleCuratedFavorite } from './curatedFavorites';

const values = new Map<string, string>();

beforeEach(() => {
  values.clear();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  });
  vi.stubGlobal('window', new EventTarget());
});

test('salva, restaura e remove filmes e séries sem misturar IDs iguais', () => {
  const movie = { id: 42, title: 'Filme', type: 'movie', poster: '/filme.jpg' };
  const series = { id: 42, title: 'Série', type: 'series' };

  expect(toggleCuratedFavorite(movie)).toBe(true);
  expect(toggleCuratedFavorite(series)).toBe(true);
  expect(readCuratedFavorites()).toHaveLength(2);
  expect(isCuratedFavorite(movie)).toBe(true);
  expect(readCuratedFavorites()[0].poster).toBe('/filme.jpg');

  expect(toggleCuratedFavorite(movie)).toBe(false);
  expect(isCuratedFavorite(movie)).toBe(false);
  expect(isCuratedFavorite(series)).toBe(true);
});

test('ignora dados de favoritos inválidos no armazenamento', () => {
  values.set('cinepl-curated-favorites-v1', '{');
  expect(readCuratedFavorites()).toEqual([]);
});
