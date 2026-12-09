import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import handler from '../../api/index.ts';

test('Vercel adapter serves guest auth and curated catalog paths', async () => {
  const server = createServer((request, response) => {
    void handler(request, response).catch((error) => {
      response.statusCode = 500;
      response.end(String(error));
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    assert.ok(address && typeof address !== 'string');
    const base = `http://127.0.0.1:${address.port}`;

    const auth = await fetch(`${base}/api/index?__cinepl_path=auth/guest`, { method: 'POST' });
    assert.equal(auth.status, 200);
    assert.equal((await auth.json()).token, 'cinepl-curated-local');

    const catalog = await fetch(`${base}/api/index?__cinepl_path=live-tv/catalog&limit=2`);
    assert.equal(catalog.status, 200);
    const payload = await catalog.json();
    assert.equal(payload.items.length, 2);
    assert.ok(payload.categories.length > 0);

    const [first, second] = payload.items;
    const favorites = await fetch(`${base}/api/index?__cinepl_path=live-tv/catalog&ids=${second.id},${first.id}`);
    assert.equal(favorites.status, 200);
    assert.deepEqual((await favorites.json()).items.map((item: { id: number }) => item.id), [second.id, first.id]);

    assert.equal(typeof payload.counts.futebol, 'number');
  } finally {
    server.closeAllConnections();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
