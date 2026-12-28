/** @central Writes a sound into assets/old-pieces at the rate and the size that OLD_PIECES gives its piece. */
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { OLD_PIECES } from '../src/engine/music/index.ts';

export const PRESSED_FOLDER = 'assets/old-pieces';

export function press(sound, name) {
  const { hertz, kilobits } = OLD_PIECES[name];
  const pressed = join(PRESSED_FOLDER, `${name}.mp3`);
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', sound, '-map', '0:a', '-map_metadata', '-1', '-ar', `${hertz}`, '-c:a', 'libmp3lame', '-compression_level', '0', '-b:a', `${kilobits}k`, pressed]);
  return pressed;
}
