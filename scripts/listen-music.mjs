import { mkdir, writeFile } from 'node:fs/promises';
import { recordInBrowser } from './record.mjs';

const PLACES = ['meadow', 'butterflies', 'valley', 'dunes', 'snow', 'stone', 'water', 'boat', 'garden', 'sanctuary', 'tree', 'cave-rain', 'cave-lagoon', 'cave-spores', 'cave-ember', 'cave-frost', 'sky', 'gathering', 'ships', 'formation', 'medusas', 'sun', 'sunrise', 'wendigo', 'white-room', 'laboratory', 'giant', 'giant-butterflies', 'giant-medusas', 'giant-flock', 'ship-parked', 'ship-takeoff', 'ship-planet', 'ship-space', 'ship-adrift', 'ship-hyperdrive', 'ship-landing'];
const JOURNEYS = { day: 96, tired: 100, sunrise: 70, cave: 86, fear: 72, giant: 84, temple: 70, flight: 146 };
const PLACE_SECONDS = 36;
const PAGES = 4;

const [folder = 'music', ...wanted] = process.argv.slice(2);
await mkdir(folder, { recursive: true });
const all = [...PLACES.map((place) => [place, PLACE_SECONDS]), ...Object.entries(JOURNEYS).map(([name, seconds]) => [`journey-${name}`, seconds])];
const chosen = all.filter(([name]) => wanted.length === 0 || wanted.includes(name));
for (let from = 0; from < chosen.length; from += PAGES) {
  const batch = chosen.slice(from, from + PAGES);
  const notes = await recordInBrowser('verify/music-journey.ts', 'recordMusic', batch.map(([name, seconds]) => ({ output: `${folder}/${name}.wav`, args: [name.replace('journey-', ''), seconds] })));
  await Promise.all(batch.map(([name], index) => writeFile(`${folder}/${name}.json`, JSON.stringify(notes[index]))));
  console.log(batch.map(([name]) => `${folder}/${name}.wav`).join('\n'));
}
