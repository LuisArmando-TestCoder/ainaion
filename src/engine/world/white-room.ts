/** @central The white room in which the world opens: an endless floor of white tiles between walls and a ceiling that follow the being. A tile turns over once the opening, which spreads along the floor, up the walls and over the ceiling, has come from the being's feet to that tile. Lengths are metres, times are seconds. */
import type { Vec3 } from '../math/vec3.ts';

export const WHITE_ROOM = {
  halfWidth: 13.5,
  height: 9,
  tile: 0.75,
  line: 0.014,
  linesDrawnIn: 1.1,
  pulseEvery: 2.6,
  pulseSpeed: 9,
} as const;

export const WHITE_ROOM_OPENS = {
  within: 3,
  turning: 0.42,
  scatter: 0.3,
  spreading: 0.62,
  linesLinger: 0.55,
} as const;

export const WHITE_ROOM_LOOK = {
  line: [0.05, 0.2, 0.12],
  paper: [0.955, 0.965, 0.96],
  corner: [0.72, 0.77, 0.75],
  glow: [0.35, 0.95, 0.6],
} as const;

const { halfWidth, height, tile } = WHITE_ROOM;
const FARTHEST = halfWidth * Math.SQRT2 + height + halfWidth;

export function unfoldedMetres([x, y, z]: Vec3): number {
  const along = Math.hypot(x, z);
  const inward = y >= height ? Math.max(0, halfWidth - Math.max(Math.abs(x), Math.abs(z))) : 0;
  return Math.min(FARTHEST, y >= height ? halfWidth + height + inward : along + y);
}

export function turnsAt(metres: number, own: number): number {
  const { within, turning, scatter, spreading } = WHITE_ROOM_OPENS;
  return (within - turning - scatter) * (metres / FARTHEST) ** spreading + scatter * own;
}

export const isWholeRoomOpen = (seconds: number): boolean => seconds >= WHITE_ROOM_OPENS.within + WHITE_ROOM_OPENS.linesLinger;

export function tilesOfRoom(): readonly Vec3[] {
  const steps = (from: number, to: number): readonly number[] => Array.from({ length: Math.round((to - from) / tile) }, (_, index) => from + (index + 0.5) * tile);
  const across = steps(-halfWidth, halfWidth);
  const up = steps(0, height);
  const flat = [0, height].flatMap((y) => across.flatMap((x) => across.map((z): Vec3 => [x, y, z])));
  const walls = [-halfWidth, halfWidth].flatMap((wall) => across.flatMap((along) => up.flatMap((y): Vec3[] => [[wall, y, along], [along, y, wall]])));
  return [...flat, ...walls];
}

export const WHITE_ROOM_WGSL = `
const HALF_WIDTH = ${halfWidth.toFixed(4)};
const ROOM_HEIGHT = ${height.toFixed(4)};
const TILE = ${tile.toFixed(4)};
const LINE = ${WHITE_ROOM.line.toFixed(4)};
const FARTHEST = ${FARTHEST.toFixed(4)};

fn unfoldedMetres(at: vec3f) -> f32 {
  let isCeiling = at.y >= ROOM_HEIGHT;
  let inward = max(0.0, HALF_WIDTH - max(abs(at.x), abs(at.z)));
  return min(FARTHEST, select(length(at.xz) + at.y, HALF_WIDTH + ROOM_HEIGHT + inward, isCeiling));
}

fn turnsAt(metres: f32, own: f32) -> f32 {
  return ${(WHITE_ROOM_OPENS.within - WHITE_ROOM_OPENS.turning - WHITE_ROOM_OPENS.scatter).toFixed(4)} * pow(max(metres / FARTHEST, 0.0), ${WHITE_ROOM_OPENS.spreading.toFixed(4)}) + ${WHITE_ROOM_OPENS.scatter.toFixed(4)} * own;
}
`;
