import { existsSync } from 'node:fs';
import { takeTurn } from './one-at-a-time.mjs';

const PLACES = ['/usr/bin/google-chrome', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'];

const SOFTWARE_CARD = ['--no-sandbox', '--use-webgpu-adapter=swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-watchdog'];

export const browserArgs = ['--enable-unsafe-webgpu', ...(process.platform === 'darwin' ? [] : SOFTWARE_CARD)];

export function browserPath() {
  takeTurn();
  const found = PLACES.find((place) => existsSync(place));
  if (!found) throw new Error(`No Chrome found in ${PLACES.join(' or ')}`);
  return found;
}
