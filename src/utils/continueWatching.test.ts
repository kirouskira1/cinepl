import { beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { getContinueWatching, readContinueWatching, removeContinueWatching, saveContinueWatching } from './continueWatching';

const values = new Map<string, string>();

beforeEach(() => {
  values.clear();
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  } });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: new EventTarget() });
});

test('salva a posição por perfil e episódio e remove conteúdo concluído', () => {
  const movie = { id: 42, type: 'movie' as const, title: 'Filme', progress: 80, duration: 100 };
  const series = { id: 42, type: 'series' as const, title: 'Série', episodeId: 9, progress: 35, duration: 100 };
  saveContinueWatching(1, movie);
  saveContinueWatching(1, series);
  saveContinueWatching(2, movie);

  assert.equal(readContinueWatching(1).length, 2);
  assert.equal(readContinueWatching(2).length, 1);
  assert.equal(getContinueWatching(1, 'series', 42)?.episodeId, 9);

  saveContinueWatching(1, { ...movie, progress: 96 });
  assert.equal(getContinueWatching(1, 'movie', 42), undefined);
  assert.equal(readContinueWatching(1).length, 1);

  removeContinueWatching(1, 'series', 42);
  assert.deepEqual(readContinueWatching(1), []);
});

test('ignora armazenamento inválido e posição curta', () => {
  values.set('cinepl-continue-watching-v1:1', '{');
  assert.deepEqual(readContinueWatching(1), []);
  saveContinueWatching(1, { id: 5, type: 'movie', title: 'Filme', progress: 5, duration: 100 });
  assert.deepEqual(readContinueWatching(1), []);
});

test('recupera progresso antigo por alias e remove a obra ao concluir por outro ID', () => {
  const old = { id: 10, title: '8 em Istambul - Bir Baskadir', type: 'series' as const, episodeId: 90, progress: 30, duration: 100 };
  saveContinueWatching(1, old);
  assert.equal(getContinueWatching(1, 'series', 20, '8 em Istambul')?.episodeId, 90);
  saveContinueWatching(1, { ...old, id: 20, title: '8 em Istambul', progress: 96 });
  assert.deepEqual(readContinueWatching(1), []);
});
