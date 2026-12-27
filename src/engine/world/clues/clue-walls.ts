/** @central The clues that are not on a stone: on the broad stone root, on the white walls of the gallery, one of them near its opening, and inside the great ship. */
import { add, type Vec3 } from '../../math/vec3.ts';
import { ceilingOver, FAR_HALL, GALLERY, type GalleryPlan } from '../cave/gallery-plan.ts';
import type { WallSign } from '../cave/cave-writing.ts';
import type { RootPlan, Spot } from '../roots/root-plan.ts';
import { CLUE_MESSAGES, type ClueName } from '../script/clue-messages.ts';
import { fittedTo, type FlatPlace, writeFlat } from './flat-writing.ts';

export const GALLERY_CLUES = { letter: 0.2, widest: 3.2, eyeHeight: 1.6, proud: 0.012, clearOfWorks: 4, far: { letter: 0.42, widest: 9, height: 2.6 } } as const;

function emptyWallNear([x, z]: readonly [x: number, z: number], { walls, slots }: GalleryPlan): FlatPlace {
  const { cell, wall, clearOfWorks, eyeHeight, proud } = { ...GALLERY, ...GALLERY_CLUES };
  const faces = walls.filter(({ fromX, toX, toZ }) => fromX === toX && Math.abs(fromX) < cell * (GALLERY.side / 2 - 1) && toZ < FAR_HALL.from).flatMap(({ fromX, fromZ, toZ }) =>
    Array.from({ length: Math.round((toZ - fromZ) / cell) }, (_, step) => fromZ + (step + 0.5) * cell).flatMap((z) => [1, -1].map((side) => ({ x: fromX + side * (wall / 2 + proud), z, side }))));
  const isEmpty = (face: (typeof faces)[number]): boolean => slots.every(({ at, facing }) => facing[0] !== face.side || Math.hypot(at[0] - face.x, at[2] - face.z) > clearOfWorks);
  const nearest = faces.filter(isEmpty).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
  if (!nearest) throw new Error('No wall of the gallery is empty');
  return { at: [nearest.x, eyeHeight, nearest.z], up: [0, 1, 0], out: [nearest.side, 0, 0] };
}

export function writeInGallery(plan: GalleryPlan, origin: Vec3): readonly WallSign[] {
  const { letter, widest, proud, far } = GALLERY_CLUES;
  const end: FlatPlace = { at: [0, Math.min(far.height, ceilingOver(FAR_HALL.to) - 1), FAR_HALL.to - GALLERY.wall / 2 - proud], up: [0, 1, 0], out: [0, 0, -1] };
  const hung = (place: FlatPlace): FlatPlace => ({ ...place, at: add(origin, place.at) });
  const onEmptyWall = (clue: ClueName, near: readonly [x: number, z: number]): readonly WallSign[] => writeFlat(fittedTo(CLUE_MESSAGES[clue], letter, widest), hung(emptyWallNear(near, plan)));
  return [...onEmptyWall('mostBeautiful', [0, 0]), ...onEmptyWall('noVoice', [0, FAR_HALL.from / 2]), ...writeFlat(fittedTo(CLUE_MESSAGES.allWhite, far.letter, far.widest), hung(end))];
}

export const ROOT_CLUE = { along: 0.2, letter: 0.72, widest: 5.4, bare: 4.4, reach: 7 } as const;

export function clueOnRoot({ way }: Pick<RootPlan, 'way'>): FlatPlace & { readonly at: Spot } {
  const index = Math.round(ROOT_CLUE.along * (way.points.length - 1));
  const [here, next] = [way.points[index]!, way.points[index + 1]!];
  const [x, z] = [next.at[0] - here.at[0], next.at[2] - here.at[2]];
  const metres = Math.hypot(x, z);
  return { at: [here.at[0], here.at[1] + here.girth * (way.lawn ?? 1), here.at[2]], up: [x / metres, 0, z / metres], out: [0, 1, 0] };
}

export const writeOnRoot = (plan: Pick<RootPlan, 'way'>): readonly WallSign[] => writeFlat(fittedTo(CLUE_MESSAGES.followMyHand, ROOT_CLUE.letter, ROOT_CLUE.widest), clueOnRoot(plan));

interface ShipClue extends FlatPlace {
  readonly clue: ClueName;
  readonly letter: number;
  readonly widest: number;
  readonly inFlight?: true;
}

const turnedIn = (side: 1 | -1): Vec3 => [-side, 0, 0];

const SEAT_BACK_LEAN = 0.0567;
const SEAT_BACK: FlatPlace = { at: [0, 1, 5.448], up: [0, Math.sqrt(1 - SEAT_BACK_LEAN ** 2), -SEAT_BACK_LEAN], out: [0, -SEAT_BACK_LEAN, -Math.sqrt(1 - SEAT_BACK_LEAN ** 2)] };

export const SHIP_CLUES: readonly ShipClue[] = [
  { clue: 'nineDays', at: [-0.695, 0.735, -0.625], up: [0, 1, 0], out: turnedIn(-1), letter: 0.04, widest: 0.76 },
  { clue: 'byNumber', at: [0.695, 0.735, -0.625], up: [0, 1, 0], out: turnedIn(1), letter: 0.04, widest: 0.76 },
  { clue: 'doYouHear', ...SEAT_BACK, letter: 0.045, widest: 0.4 },
  { clue: 'distracted', at: [0, 1.76, 7], up: [0, 1, 0], out: [0, 0, -1], letter: 0.05, widest: 0.9, inFlight: true },
];

export const writeInShip = (isInFlight: boolean): readonly WallSign[] =>
  SHIP_CLUES.filter(({ inFlight }) => (inFlight ?? false) === isInFlight).flatMap(({ clue, letter, widest, ...place }) => writeFlat(fittedTo(CLUE_MESSAGES[clue], letter, widest), place));
