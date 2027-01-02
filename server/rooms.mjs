/** @central Turns any web server of Node into the relay of the open world. The live server and the local run both use it, so what O tries here is what runs there. All rooms tick together, and a line that still holds back unsent bytes is not clear. */
import { WebSocketServer } from 'ws';
import { wallClockSeconds } from '../src/engine/clock/stopwatch.ts';
import { colourOfLine } from './line-colour.ts';
import { createRelay, RELAY } from '../src/engine/net/relay.ts';

const LONGEST_MESSAGE = 1024;
const MOST_WAITING = 1024;
const MILLISECONDS = 1000;
const TRY_LATER = 1013;

export function relayOn(server, isWelcome = () => true) {
  const rooms = Array.from({ length: RELAY.mostRooms }, () => createRelay(wallClockSeconds));
  const ticking = setInterval(() => rooms.forEach((room) => room.tick()), MILLISECONDS / RELAY.ticksPerSecond);
  server.on('close', () => clearInterval(ticking));
  const lines = new WebSocketServer({ server, path: RELAY.path, maxPayload: LONGEST_MESSAGE, verifyClient: ({ origin }) => isWelcome(origin) });
  lines.on('connection', (socket, request) => {
    const seat = rooms.find((room) => room.hasRoom())?.enter({
      isClear: () => socket.readyState === socket.OPEN && socket.bufferedAmount < MOST_WAITING,
      say: (bytes) => socket.send(bytes),
      close: () => socket.close(),
    }, colourOfLine(request));
    if (!seat) return socket.close(TRY_LATER);
    socket.on('message', (bytes) => seat.hear(new Uint8Array(bytes)));
    socket.on('close', seat.leave);
    return socket.on('error', seat.leave);
  });
}
