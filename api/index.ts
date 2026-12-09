import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApp } from '../app.ts';

const appPromise = createApp();

export default async function handler(request: IncomingMessage, response: ServerResponse) {
  const url = new URL(request.url || '/', 'http://localhost');
  const route = url.searchParams.get('__cinepl_path');

  if (route !== null) {
    url.searchParams.delete('__cinepl_path');
    request.url = `/api/${route.replace(/^\/+/, '')}${url.search}`;
  }

  const app = await appPromise;
  await new Promise<void>((resolve, reject) => {
    response.once('finish', resolve);
    response.once('close', resolve);
    try {
      app(request, response);
    } catch (error) {
      reject(error);
    }
  });
}
