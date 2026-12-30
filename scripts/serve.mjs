/** @central The local run: serves what was built and is the relay as well, so two windows on this machine meet. `npm run serve` after `npm run build`; another port goes in as a word. */
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { relayOn } from '../server/rooms.mjs';

const PORT = Number(process.argv[2] ?? 5173);
const HERE_ONLY = '127.0.0.1';
const SERVED = 'dist';
const KINDS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.wasm': 'application/wasm' };

const server = createServer(async (request, response) => {
  const wanted = normalize(decodeURIComponent(new URL(request.url, 'http://here').pathname)).replace(/\/$/, '/index.html');
  const file = join(SERVED, wanted);
  const isThere = await stat(file).then((found) => found.isFile(), () => false);
  if (!isThere) return response.writeHead(404).end();
  response.writeHead(200, { 'content-type': KINDS[extname(file)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
  return createReadStream(file).pipe(response);
});

relayOn(server);
server.listen(PORT, HERE_ONLY, () => console.log(`http://localhost:${PORT}`));
