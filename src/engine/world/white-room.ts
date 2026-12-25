/** @central The white room in which everything begins: an endless white floor of mesh under an empty white sky, without walls. Lengths are metres, times are seconds, and a hair is a share of a pixel: no line is ever drawn wider than that. */
export const WHITE_ROOM = {
  tile: 0.5,
  line: 0.005,
  hair: 0.62,
  linesDrawnIn: 1.5,
  linesDrawnTo: 90,
  hazeMetres: 42,
} as const;

export const WHITE_ROOM_LOOK = {
  line: [0.03, 0.12, 0.08],
  paper: [0.935, 0.948, 0.944],
  haze: [0.982, 0.986, 0.985],
  zenith: [0.84, 0.872, 0.868],
  glow: [0.35, 0.95, 0.6],
  doorLight: [0.02, 0.36, 0.98],
  doorInk: 0.55,
} as const;

export const WHITE_ROOM_WGSL = `
const TILE = ${WHITE_ROOM.tile.toFixed(4)};
const LINE = ${WHITE_ROOM.line.toFixed(4)};
const HAIR = ${WHITE_ROOM.hair.toFixed(4)};
const HAZE_METRES = ${WHITE_ROOM.hazeMetres.toFixed(4)};
const LINES_PER_SECOND = ${(WHITE_ROOM.linesDrawnTo / WHITE_ROOM.linesDrawnIn).toFixed(4)};
`;
