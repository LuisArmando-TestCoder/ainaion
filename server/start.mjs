/** @central The live relay, a server of its own that serves no page: it only passes on what visitors of the site say. render.yaml tells Render how to run it. Without settings it answers this machine alone, for the page of the local run. */
import { createServer } from 'node:http';
import { relayOn } from './rooms.mjs';

const { PORT = '5174', HOST = '127.0.0.1', SITE = 'http://localhost:5173' } = process.env;

const server = createServer((_, response) => response.writeHead(200, { 'content-type': 'text/plain' }).end('ainaion'));
relayOn(server, (origin) => origin === SITE);
server.listen(Number(PORT), HOST, () => console.log(`The relay listens on ${HOST}:${PORT} for ${SITE}`));
