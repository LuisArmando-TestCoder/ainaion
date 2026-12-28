/** @central Presses the recording of O's own song for the caves: `npm run press:song -- <recording>`. */
import { press } from './pressing.mjs';

const [recording] = process.argv.slice(2);
if (!recording) throw new Error('Name the recording: npm run press:song -- <recording>');
console.log(press(recording, 'caves'));
