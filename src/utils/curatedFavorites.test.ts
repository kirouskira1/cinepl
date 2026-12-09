import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { isCuratedFavorite, readCuratedFavorites, toggleCuratedFavorite } from './curatedFavorites';

const values = new Map<string, string>();

beforeEach(() => {
  values.clear();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  } });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: new EventTarget() });
});

test('salva, restaura e remove filmes e séries sem misturar IDs iguais', () => {
  const movie = { id: 42, title: 'Filme', type: 'movie', poster: '/filme.jpg' };
  const series = { id: 42, title: 'Série', type: 'series' };

  assert.equal(toggleCuratedFavorite(movie), true);
  assert.equal(toggleCuratedFavorite(series), true);
  assert.equal(readCuratedFavorites().length, 2);
  assert.equal(isCuratedFavorite(movie), true);
  assert.equal(readCuratedFavorites()[0].poster, '/filme.jpg');

  assert.equal(toggleCuratedFavorite(movie), false);
  assert.equal(isCuratedFavorite(movie), false);
  assert.equal(isCuratedFavorite(series), true);
});

test('ignora dados de favoritos inválidos no armazenamento', () => {
  values.set('cinepl-curated-favorites-v1', '{');
  assert.deepEqual(readCuratedFavorites(), []);
});

test('preserva favoritos antigos e evita cartões duplicados para aliases confirmados', () => {
  values.set('cinepl-curated-favorites-v1', JSON.stringify([
    { id: 10, title: '8 em Istambul - Bir Baskadir', type: 'series' },
    { id: 20, title: '8 em Istambul', type: 'series' },
  ]));
  assert.equal(readCuratedFavorites().length, 1);
  assert.equal(readCuratedFavorites()[0].id, 10);
  assert.equal(isCuratedFavorite({ id: 20, title: '8 em Istambul', type: 'series' }), true);
  assert.equal(toggleCuratedFavorite({ id: 20, title: '8 em Istambul', type: 'series' }), false);
  assert.equal(readCuratedFavorites().length, 0);
});
