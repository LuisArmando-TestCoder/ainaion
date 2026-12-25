import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { recordInBrowser } from './record.mjs';

const ROUNDS = ['round', 'round-back'];
const journeys = await recordInBrowser('verify/music-journey.ts', 'recordRound', ROUNDS.map((name) => ({ output: join(tmpdir(), `music-${name}.wav`), args: [name] })));
journeys.forEach((notes, index) => {
  const songs = new Set(notes.map(({ song }) => song));
  const voices = new Set(notes.map(({ voice }) => voice));
  console.log(`ok ${ROUNDS[index]}: ${notes.length} notes of ${songs.size} songs in ${voices.size} voices play without an error`);
});
