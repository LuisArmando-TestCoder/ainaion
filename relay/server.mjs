/** @central The live relay, a server of its own that serves no page: it only passes on what visitors of the site say. render.yaml tells Render how to run it. */
import { createServer } from 'node:http';
import { relayOn } from './rooms.mjs';

const ANY_PORT = 0;
const { PORT = ANY_PORT, SITE } = process.env;
if (!SITE) throw new Error('Name the page that may use this relay in SITE.');

const server = createServer((_, response) => response.writeHead(200, { 'content-type': 'text/plain' }).end('ainaion'));
relayOn(server, (origin) => origin === SITE);
server.listen(Number(PORT), () => console.log(`relay on port ${server.address().port}`));
