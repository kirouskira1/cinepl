import type { RequestHandler } from 'express';

export function createProxyConcurrencyLimit(perClient = 32, total = 256): RequestHandler {
  const clients = new Map<string, number>();
  let active = 0;
  return (req, res, next) => {
    const client = req.ip || req.socket.remoteAddress || 'unknown';
    const count = clients.get(client) || 0;
    if (count >= perClient || active >= total) {
      res.setHeader('Retry-After', '2');
      res.status(429).json({ error: 'Muitas conexões simultâneas. Tente novamente.' });
      return;
    }
    clients.set(client, count + 1);
    active++;
    let released = false;
    const release = () => {
      if (released) return;
      released = true;
      active--;
      const remaining = (clients.get(client) || 1) - 1;
      if (remaining) clients.set(client, remaining);
      else clients.delete(client);
      res.off('close', release);
      res.off('finish', release);
    };
    res.once('close', release);
    res.once('finish', release);
    next();
  };
}
