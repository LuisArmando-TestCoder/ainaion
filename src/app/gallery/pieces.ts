/** @central What hangs in the white rooms, in the order one meets it on the way in. Replace any entry to hang something else: either a painted one, with a style from WORK_STYLES, a seed and four inks, or a picture of your own as `{ picture, width, height }`, where `picture` is an imported .webp file or an address and the size is in metres. Rooms take up to sixty-four works; when there are fewer than places on the walls, the list starts over. */
import type { GalleryWork } from '../../engine/gpu/index.ts';

const tall = { width: 1.2, height: 1.5 } as const;
const wide = { width: 2, height: 1.35 } as const;
const square = { width: 1.4, height: 1.4 } as const;
const small = { width: 0.72, height: 0.9 } as const;

export const GALLERY_PIECES: readonly GalleryWork[] = [
  { style: 'ringed planet', seed: 3, inks: ['#0b0d14', '#a4764a', '#f7e3bd', '#e8c48a'], ...tall },
  { style: 'dunes', seed: 8, inks: ['#e9c9a4', '#6b2f1a', '#fbe8cc', '#d8502a'], ...wide },
  { style: 'maze', seed: 5, inks: ['#f4f2ec', '#14151a', '#f4f2ec', '#e0402b'], ...square },
  { style: 'aurora', seed: 12, inks: ['#05070f', '#0e2038', '#b6ffe1', '#1fd18a'], ...wide },
  { style: 'jelly', seed: 4, inks: ['#070a1c', '#1b2a6b', '#d6f4ff', '#4f8dff'], ...tall },
  { style: 'ridges', seed: 21, inks: ['#0d0d0f', '#efece4', '#efece4', '#ffffff'], ...tall },
  { style: 'square', seed: 2, inks: ['#e6a21b', '#d98a12', '#f6cf4a', '#efb62a'], ...square },
  { style: 'orbits', seed: 9, inks: ['#f1ede4', '#1d1d22', '#c23b22', '#1b3f8f'], ...square },
  { style: 'moss', seed: 6, inks: ['#041410', '#0c4a37', '#e4ffd0', '#2de58f'], ...tall },
  { style: 'bands', seed: 7, inks: ['#5b1a16', '#2a0c0f', '#d8562a', '#8f2418'], ...tall },
  { style: 'drops', seed: 13, inks: ['#0b1c2c', '#2b6c8f', '#eafaff', '#7cc7e0'], ...wide },
  { style: 'tree', seed: 11, inks: ['#0a0a0d', '#221c12', '#fff3cf', '#ffb84a'], ...tall },
  { style: 'dunes', seed: 31, inks: ['#1a1430', '#0a0716', '#8f7bd8', '#f5e8ff'], ...wide },
  { style: 'maze', seed: 17, inks: ['#101216', '#e9e6dd', '#e9e6dd', '#35d0ff'], ...tall },
  { style: 'ringed planet', seed: 19, inks: ['#eee9dd', '#29344a', '#93a7c4', '#c9803f'], ...square },
  { style: 'jelly', seed: 23, inks: ['#14040f', '#6b1b50', '#ffe0f3', '#ff5fb4'], ...small },
  { style: 'bands', seed: 29, inks: ['#e8e2d2', '#1f3d5a', '#f0c96a', '#c4d3d6'], ...wide },
  { style: 'square', seed: 14, inks: ['#22303a', '#2f4753', '#a9c2c4', '#5f8a92'], ...square },
  { style: 'moss', seed: 33, inks: ['#150410', '#53204d', '#ffd6f4', '#f05fd0'], ...square },
  { style: 'ridges', seed: 37, inks: ['#f3efe6', '#22242a', '#22242a', '#c5341f'], ...tall },
  { style: 'aurora', seed: 41, inks: ['#0a0512', '#281040', '#ffd1f0', '#a64bff'], ...tall },
  { style: 'orbits', seed: 43, inks: ['#0a0c12', '#7f8aa0', '#ffe9b8', '#ffb02e'], ...tall },
  { style: 'drops', seed: 47, inks: ['#efece6', '#9da7ab', '#ffffff', '#c8ced0'], ...small },
  { style: 'tree', seed: 53, inks: ['#f2eee5', '#2a2621', '#3c3730', '#b3472c'], ...square },
  { style: 'dunes', seed: 59, inks: ['#0f2a33', '#06141a', '#6fb3b8', '#f2d7a0'], ...wide },
  { style: 'jelly', seed: 61, inks: ['#0c0a05', '#5a3a10', '#fff0c4', '#ffb648'], ...tall },
  { style: 'maze', seed: 67, inks: ['#d9402a', '#f6ead8', '#f6ead8', '#14151a'], ...square },
  { style: 'bands', seed: 71, inks: ['#0f1f1a', '#1f4a3a', '#8fb59a', '#2f6e54'], ...tall },
  { style: 'aurora', seed: 73, inks: ['#02080c', '#06263a', '#e8ffd8', '#8fe04a'], ...wide },
  { style: 'ringed planet', seed: 79, inks: ['#1c0a14', '#c0425a', '#ffd9c2', '#ff9a6a'], ...tall },
  { style: 'ridges', seed: 83, inks: ['#101a2c', '#cfe3ff', '#cfe3ff', '#ffffff'], ...square },
  { style: 'moss', seed: 89, inks: ['#0a0f02', '#4b6b10', '#f8ffd0', '#c4f03a'], ...small },
  { style: 'square', seed: 97, inks: ['#efe9df', '#e3dace', '#fbf8f2', '#d5c8b8'], ...square },
  { style: 'orbits', seed: 101, inks: ['#e8b23a', '#1a1a1e', '#f6f1e6', '#b8301e'], ...tall },
  { style: 'drops', seed: 103, inks: ['#120a24', '#5a3c9c', '#efe4ff', '#a98cf0'], ...wide },
  { style: 'tree', seed: 107, inks: ['#07140f', '#0d241a', '#d6ffe9', '#4de8a4'], ...tall },
  { style: 'dunes', seed: 109, inks: ['#f0ece6', '#8c8680', '#ffffff', '#c9c3bb'], ...wide },
  { style: 'bands', seed: 113, inks: ['#f2efe8', '#e2c9c0', '#c7d6d8', '#dfe0cf'], ...square },
  { style: 'jelly', seed: 127, inks: ['#eef1f2', '#9fb6c4', '#5d7f95', '#c4d6df'], ...tall },
  { style: 'maze', seed: 131, inks: ['#0a0c10', '#2a6cff', '#8fb8ff', '#ff5a36'], ...tall },
];
