/** @central Presses the recording of one of O's own songs: `npm run press:song -- <song> <recording>`. */
import { OWN_SONGS } from '../src/engine/music/index.ts';
import { press } from './pressing.mjs';

const [song, recording] = process.argv.slice(2);
if (!OWN_SONGS.includes(song) || !recording) throw new Error(`Name the song and its recording: npm run press:song -- <${OWN_SONGS.join('|')}> <recording>`);
console.log(press(recording, song));
