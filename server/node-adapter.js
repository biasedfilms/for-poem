import { Readable } from 'node:stream';

export function nodeAdapter(handle) {
  return async (incoming, outgoing) => {
    try {
      const method = incoming.method ?? 'GET';
      const headers = new Headers();
      for (const [key, value] of Object.entries(incoming.headers)) {
        if (value !== undefined) headers.set(key, Array.isArray(value) ? value.join(', ') : value);
      }
      const pathname = incoming.url ?? '/';
      const hasBody = method !== 'GET' && method !== 'HEAD';
      const body = hasBody ? Readable.toWeb(incoming) : undefined;
      const request = new Request(new URL(pathname, 'http://Local'), { method, headers, body, duplex: 'half' });
      const result = await handle(request);
      outgoing.writeHead(result.status, Object.fromEntries(result.headers));
      outgoing.end(result.body ? Buffer.from(await result.arrayBuffer()) : undefined);
    } catch {
      if (outgoing.headersSent) {
        outgoing.destroy();
        return;
      }
      outgoing.writeHead(503, { 'Cache-Control': 'no-store', 'Content-Type': 'application/json; charset=utf-8' });
      outgoing.end('{"code":"unavailable","messageKey":"api.unavailable"}');
    }
  };
}
