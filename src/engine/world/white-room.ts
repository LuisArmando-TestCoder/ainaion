/** @central The white room in which the world opens: an endless white floor of mesh under an empty white sky, without walls. A tile turns over once the opening, which spreads along the floor to the horizon and from there up the sky, has come from the being's feet to it; the sky turns over in pieces too, laid in rows around the horizon. A piece of sky is measured in radians. Lengths are metres, times are seconds, and a hair is a share of a pixel: no line is ever drawn wider than that. */
export const WHITE_ROOM = {
  tile: 0.5,
  line: 0.005,
  hair: 0.62,
  linesDrawnIn: 1.5,
  linesDrawnTo: 90,
  hazeMetres: 42,
} as const;

export const WHITE_ROOM_OPENS = {
  within: 3.7,
  turning: 0.42,
  scatter: 0.3,
  spreading: 0.62,
  linesLinger: 0.55,
  floorMetres: 40,
  skyMetres: 40,
  skyOpenAt: 0.5,
  skyPiece: 0.062,
} as const;

export const WHITE_ROOM_LOOK = {
  line: [0.03, 0.12, 0.08],
  paper: [0.935, 0.948, 0.944],
  haze: [0.982, 0.986, 0.985],
  zenith: [0.84, 0.872, 0.868],
  glow: [0.35, 0.95, 0.6],
} as const;

const { within, turning, scatter, spreading, linesLinger, floorMetres, skyMetres, skyOpenAt, skyPiece } = WHITE_ROOM_OPENS;
const FARTHEST = floorMetres + skyMetres;

export const floorSpread = (metresAway: number): number => floorMetres * (1 - Math.exp(-metresAway / floorMetres));
export const skySpread = (height: number): number => floorMetres + skyMetres * Math.min(1, Math.max(0, height / skyOpenAt));

export function turnsAt(spread: number, own: number): number {
  return (within - turning - scatter) * (spread / FARTHEST) ** spreading + scatter * own;
}

export const isWholeRoomOpen = (seconds: number): boolean => seconds >= within + linesLinger;

export const WHITE_ROOM_WGSL = `
const TILE = ${WHITE_ROOM.tile.toFixed(4)};
const LINE = ${WHITE_ROOM.line.toFixed(4)};
const HAIR = ${WHITE_ROOM.hair.toFixed(4)};
const HAZE_METRES = ${WHITE_ROOM.hazeMetres.toFixed(4)};
const LINES_PER_SECOND = ${(WHITE_ROOM.linesDrawnTo / WHITE_ROOM.linesDrawnIn).toFixed(4)};
const TURNING = ${turning.toFixed(4)};
const LINES_LINGER = ${linesLinger.toFixed(4)};
const SKY_PIECE = ${skyPiece.toFixed(4)};

fn floorSpread(metresAway: f32) -> f32 {
  return ${floorMetres.toFixed(4)} * (1.0 - exp(-metresAway / ${floorMetres.toFixed(4)}));
}

fn skySpread(height: f32) -> f32 {
  return ${floorMetres.toFixed(4)} + ${skyMetres.toFixed(4)} * clamp(height / ${skyOpenAt.toFixed(4)}, 0.0, 1.0);
}

fn turnsAt(spread: f32, own: f32) -> f32 {
  return ${(within - turning - scatter).toFixed(4)} * pow(max(spread / ${FARTHEST.toFixed(4)}, 0.0), ${spreading.toFixed(4)}) + ${scatter.toFixed(4)} * own;
}
`;
