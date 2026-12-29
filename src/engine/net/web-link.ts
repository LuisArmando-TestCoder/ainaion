/** @central The line from a browser to the relay, over a WebSocket. A line that is still full of older words drops the newest one, because a newer one is always on its way. */
import type { Dial } from './link.ts';

export const WEB_LINK = { mostWaiting: 32_768 } as const;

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
    say: (bytes) => {
      if (socket.readyState === WebSocket.OPEN && socket.bufferedAmount < WEB_LINK.mostWaiting) socket.send(bytes);
    },
    close: end,
  };
};
