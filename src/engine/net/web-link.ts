/** @central The line from a browser to the relay, over a WebSocket. It is clear only while hardly anything waits in it. Whoever speaks asks that first and stays silent otherwise, so old movements never queue up and the next word is the newest. Another way of sending, such as WebTransport, only has to be another `Dial`. */
import type { Dial } from './link.ts';

export const WEB_LINK = { mostWaiting: 1024 } as const;

export const webDial = (address: string): Dial => ({ opened, heard, closed }) => {
  const socket = new WebSocket(address);
  const line = new AbortController();
  const { signal } = line;
  const end = (): void => {
    if (signal.aborted) return;
    line.abort();
    socket.close();
    closed();
  };
  socket.binaryType = 'arraybuffer';
  socket.addEventListener('open', opened, { signal });
  socket.addEventListener('close', end, { signal });
  socket.addEventListener('error', end, { signal });
  socket.addEventListener('message', ({ data }: MessageEvent<unknown>) => {
    if (data instanceof ArrayBuffer) heard(new Uint8Array(data));
  }, { signal });
  return {
    isClear: () => socket.readyState === WebSocket.OPEN && socket.bufferedAmount < WEB_LINK.mostWaiting,
    say: (bytes) => socket.send(bytes),
    close: end,
  };
};
