/** @central The great temple as hands and feet meet it. Its stones are felt as they are laid for the eye (felt-walls.ts). Its wood, lacquer, bark and bronze are felt as thin faces, the very ones that are drawn (temple-felt.ts), worked out on a thread when somebody first comes near, and the walls of the hall are blocks with their doors cut out. `topAt` is how high a guardian stands over a place, for feet. */
import { add, distanceBetween, dot, length, scale, sub, type Vec3 } from '../math/vec3.ts';
import { ballOf, type BoxTree, carried, createNearMesh, drawnOf, hollowed, type LayeredBody, meshTops, type StandingMesh, type Tally, together } from '../mappings/collision/index.ts';
import { MOUNT } from '../world/mount.ts';
import type { Drape } from '../world/hangings.ts';
import { onTemple, type Temple } from '../world/temple.ts';
import { fromShrine, inShrine, SHRINE } from '../world/shrine.ts';
import { CARVINGS, type PlacedCarving, turnedWith } from './carvings.ts';
import type { FeltWalls, StoneFlesh } from './felt-walls.ts';
import { localIn } from '../world/bridges/index.ts';
import type { GiantSkin } from './giant-statue.ts';
import type { Raise } from './raised.ts';
import { guardianPlaces } from './temple-courts.ts';
import type { FeltTemple } from './temple-felt.ts';
import { inHall, outlineOf, type WallFace, wallsOf } from './temple-shell.ts';

export const TEMPLE_FLESH = { stairReaches: 1.5, middle: [0, 0.72, 0], reach: 1.15, thin: 0.004, asksWithin: 30, looksOn: 2, openingsStand: 1 } as const;

interface TempleWood extends StoneFlesh {
  readonly isFelt: () => boolean;
}

export interface TempleFlesh extends TempleWood {
  readonly topAt: (direction: Vec3) => number;
}

const frameWay = ({ ahead, up, aside }: Pick<Temple, 'ahead' | 'up' | 'aside'>, [x, y, z]: Vec3): Vec3 => add(scale(ahead, x), add(scale(up, y), scale(aside, z)));

const turnedBack = ({ at, ahead, up, aside }: PlacedCarving, point: Vec3): Vec3 => {
  const away = sub(point, at);
  return [dot(away, ahead), dot(away, up), dot(away, aside)];
};

function wallBody({ at, inner, thick, half, panes, isLow }: WallFace): LayeredBody {
  const { hall, well } = SHRINE;
  const [outward, along] = [at(1, 0, 0), at(0, 1, 0)];
  const [low, high] = isLow ? [0, hall.tall] : [hall.tall, well.tall];
  const [wide, heart] = [half + thick, inner + thick / 2];
  const whole = drawnOf([[-wide, low], [wide, low], [wide, high], [-wide, high]], thick / 2);
  const opened = panes.reduce((wall, pane) => hollowed(wall, drawnOf(outlineOf(pane, 0), thick / 2 + TEMPLE_FLESH.openingsStand)), whole);
  return carried(opened, { middle: at(heart, 0, (low + high) / 2), reach: whole.reach, shrinks: 1, back: (spot) => [dot(spot, along), spot[1], dot(spot, outward) - heart] });
}

const standsIn = (felt: BoxTree, forth: (at: Vec3) => Vec3, back: (at: Vec3) => Vec3): StandingMesh => {
  const { middle, reach } = ballOf(felt);
  return { felt, reaches: { middle: forth(middle), reach }, shrinks: 1, back, forth };
};

export interface TempleHands {
  readonly raise?: Raise;
  readonly skin?: GiantSkin;
  readonly cloths?: readonly Drape[];
  readonly tally?: Tally;
}

function createTempleWood(temple: Temple, { raise, skin, cloths, tally }: TempleHands): TempleWood {
  const { shrine, foot } = temple;
  const { asksWithin, looksOn, thin } = TEMPLE_FLESH;
  const walls = together(wallsOf(inHall).map(wallBody));
  let standing: readonly StandingMesh[] = [];
  let isAsked = false;
  const faces = createNearMesh((middle, within) => standing.filter(({ reaches }) => distanceBetween(middle, reaches.middle) - reaches.reach < within), tally, looksOn);
  const stand = ({ hall, courts }: FeltTemple): void => {
    standing = [standsIn(hall, (at) => fromShrine(shrine, at), (at) => inShrine(shrine, at)), standsIn(courts, (at) => add(foot, frameWay(temple, at)), (at) => localIn(temple, at))];
  };
  const ask = (): void => {
    isAsked = true;
    const { treads, landings } = temple;
    raise?.({ raises: 'feltTemple', temple: { treads, landings }, ...(skin && { skin }), ...(cloths && { cloths }) }).then(stand, () => undefined);
  };
  return {
    isFelt: () => standing.length > 0,
    outside: (at, within) => {
      if (!isAsked && distanceBetween(at, foot) < MOUNT.reach + asksWithin) ask();
      if (standing.length === 0) return Infinity;
      const wall = walls.outside(inShrine(shrine, at), within);
      return wall < 0 ? wall : Math.min(wall, Math.abs(faces.outside(at, within + thin)) - thin);
    },
  };
}

export function createTempleFlesh(temple: Temple, walls: Pick<FeltWalls, 'of'>, hands: TempleHands = {}): TempleFlesh {
  const wood = createTempleWood(temple, hands);
  const figures = guardianPlaces().map((placed) => {
    const carving = CARVINGS[placed.figure]();
    const topOver = meshTops(carving.plain().map(({ at }) => at));
    const middle = add(placed.at, turnedWith(placed, [...TEMPLE_FLESH.middle]));
    return { placed, topOver, middle };
  });
  return {
    isFelt: wood.isFelt,
    outside: (at, within) => {
      const stones = (distanceBetween(at, temple.foot) < TEMPLE_FLESH.stairReaches * MOUNT.reach ? walls.of(temple.foot)?.outside(localIn(temple, at), within) : undefined) ?? Infinity;
      return stones < 0 ? stones : Math.min(stones, wood.outside(at, Math.min(stones, within)));
    },
    topAt: (direction) => {
      const [x, z] = onTemple(temple, direction);
      const figure = figures.find(({ middle }) => Math.hypot(x - middle[0], z - middle[2]) < TEMPLE_FLESH.reach);
      if (!figure) return -Infinity;
      const { placed, topOver, middle } = figure;
      const over = localIn(temple, scale(direction, length(add(temple.foot, scale(temple.up, middle[1])))));
      const [front, , side] = turnedBack(placed, over);
      const high = topOver(front, side);
      if (high === -Infinity) return high;
      return length(add(temple.foot, add(add(scale(temple.ahead, placed.at[0]), add(scale(temple.up, placed.at[1]), scale(temple.aside, placed.at[2]))), frameWay(temple, turnedWith(placed, [front, high, side])))));
    },
  };
}

