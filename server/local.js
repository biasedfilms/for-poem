import { createServer } from 'node:http';
import { createServer as createViteServer } from 'vite';
import api from '../api/bridge.js';

const origin = new URL(process.env.APP_ORIGIN ?? 'http://127.0.0.1:4174');
if (origin.protocol !== 'http:' || origin.hostname !== '127.0.0.1' || !origin.port) throw new Error('Set APP_ORIGIN to http://127.0.0.1:PORT for the local development server');
const server = createServer();
const vite = await createViteServer({ server: { middlewareMode: true, hmr: { server } } });
server.on('request', (request, response) => {
  const path = new URL(request.url ?? '/', origin).pathname;
  if (path.startsWith('/api/')) {
    api(request, response);
    return;
  }
  if (path === '/studio' || path.startsWith('/studio/')) {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }
  vite.middlewares(request, response);
});
server.listen(Number(origin.port), origin.hostname, () => {
  process.stdout.write(`For Poem development server: ${origin.origin}\n`);
});
