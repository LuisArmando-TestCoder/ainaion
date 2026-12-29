/** @central The small temple on the mountain in the far caves, a little sister of the pavilions on the summit of the great temple: three steps, twelve fluted columns with lotus heads, a domed ceiling, two tiled roofs whose corners turn up, and a lantern over a carved table. FAR_TEMPLE holds every size in metres from its floor, and says where it stands, which way it looks and where its lamp hangs. `inTemple` turns a place of the far caves to its axes. `isBareInTemple` says where no grass grows: only its floor is a lawn, with room round the table and the columns, so nothing ever grows on the table, the steps or the roofs. */
import { FAR_CAVE } from './far-cave.ts';

const { mountain: { at, terrace }, low } = FAR_CAVE;
const FLOOR = low + terrace.level + 0.62;

export const FAR_TEMPLE = {
  at,
  floor: FLOOR,
  looks: [Math.SQRT1_2, Math.SQRT1_2],
  steps: [{ half: 4.2, top: 0 }, { half: 4.75, top: -0.24 }, { half: 5.3, top: -0.48 }],
  sunk: 3,
  columns: { row: 3.25, inner: 1.2, foot: 0.34, tall: 3.2 },
  beam: { inner: 2.95, half: 3.62, from: 3.2, to: 3.72 },
  roofs: [
    { from: 3.72, tall: 1.75, eaves: 5.3, top: 2.1, turnsUp: 0.62, rests: 3.6 },
    { from: 6.25, tall: 1.95, eaves: 3.35, top: 0.22, turnsUp: 0.5, rests: 1.8 },
  ],
  drum: { half: 1.75, from: 5.2, to: 6.35 },
  spire: { from: 8.2, to: 10 },
  altar: { half: 0.85, tall: 0.87 },
  solid: { column: 0.36, tableCorner: 0.4, tablePost: 0.58 },
  lamp: [at[0], FLOOR + 2.1, at[1]],
  lawn: { upTo: 4, roundTable: 0.45, roundColumns: 0.2, lies: 0.04 },
} as const;

const EAVES_CURL = 0.6;

type Place = readonly [x: number, y: number, z: number];

export const TEMPLE_COLUMNS: readonly (readonly [x: number, z: number])[] = [-1, 1].flatMap((sign) => {
  const { row, inner } = FAR_TEMPLE.columns;
  return [-row, -inner, inner, row].flatMap((along): (readonly [number, number])[] => (Math.abs(along) === row ? [[along, sign * row]] : [[along, sign * row], [sign * row, along]]));
});

export function inTemple([x, y, z]: Place): Place {
  const { at: [middleX, middleZ], floor, looks: [ahead, aside] } = FAR_TEMPLE;
  const [east, north] = [x - middleX, z - middleZ];
  return [east * aside - north * ahead, y - floor, east * ahead + north * aside];
}

export function isBareInTemple(place: Place): boolean {
  const { steps, sunk, spire, lawn, altar, columns, roofs } = FAR_TEMPLE;
  const [x, y, z] = inTemple(place);
  const out = Math.max(Math.abs(x), Math.abs(z));
  const reach = y > columns.tall ? roofs[0].eaves + EAVES_CURL : steps.at(-1)!.half;
  if (out > reach || y < -sunk || y > spire.to) return false;
  const isOnLawn = Math.abs(y) < lawn.lies && out < lawn.upTo && out > altar.half + lawn.roundTable;
  return !isOnLawn || TEMPLE_COLUMNS.some(([cx, cz]) => Math.max(Math.abs(x - cx), Math.abs(z - cz)) < columns.foot + lawn.roundColumns);
}

export function templePosts(): readonly (readonly [x: number, foot: number, z: number, girth: number])[] {
  const { at: [middleX, middleZ], floor, looks: [ahead, aside], solid } = FAR_TEMPLE;
  const corners = [-1, 1].flatMap((east) => [-1, 1].map((north) => [east * solid.tableCorner, north * solid.tableCorner, solid.tablePost] as const));
  return [...TEMPLE_COLUMNS.map(([x, z]) => [x, z, solid.column] as const), ...corners]
    .map(([x, z, girth]) => [middleX + x * aside + z * ahead, floor, middleZ - x * ahead + z * aside, girth] as const);
}
