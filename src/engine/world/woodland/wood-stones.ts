/** @central The shape of every stone in the woods, as one function that the mesh is laid from and that feet ask, so what is seen is what is stood on. A stone is a lump with sides broken off, and the layers of its stone (mappings/geometry/forms/stone.ts) are laid on it along the way out from its heart, so it never folds. `reachToward` gives how far it reaches, as a share of `reach`, and how `deep` that spot lies among the layers, from 0 in a cut to 1 on a crest. `topOver` gives how high it stands over a place, in metres of a stone of size one. WOOD_STONES holds the kinds: `lies` is how high its heart is over the ground, `laid` how finely it is laid. */
import { keptByCourses, courseAt, type Relief, STONE_FORMS, stoneRelief } from '../../mappings/geometry/index.ts';
import { dot, normalize, type Vec3 } from '../../math/vec3.ts';

interface StoneKind {
  readonly reach: Vec3;
  readonly lies: number;
  readonly broken: number;
  readonly keeps: number;
  readonly laid: readonly [rows: number, columns: number];
}

const LYING: StoneKind = { reach: [1, 0.8, 0.84], lies: 0.06, broken: 11, keeps: 0.76, laid: [24, 36] };

export const WOOD_STONES = {
  stone: LYING,
  wetStone: { ...LYING, broken: 6, keeps: 0.88 },
  boulder: LYING,
  stack: { reach: [9, 24, 9], lies: -1, broken: 7, keeps: 0.8, laid: [48, 60] },
} as const satisfies Readonly<Record<string, StoneKind>>;

export type WoodStoneKind = keyof typeof WOOD_STONES;
export const isWoodStone = (kind: string): kind is WoodStoneKind => kind in WOOD_STONES;

const FORM = STONE_FORMS.boulder;
const WIDEST = 1.02;
const DEEPENS = 1.1;
const JUTS = 1.5;
const SEEKS = { steps: 24, halvings: 6 } as const;
const SEEN = { first: 0, last: 0.012 } as const;
const MOST = FORM.layers.reduce((sum, { stands }) => sum + stands, 0);

interface Reached {
  readonly far: number;
  readonly deep: number;
}

export interface WoodStone extends StoneKind {
  readonly reachToward: (way: Vec3) => Reached;
  readonly topOver: (ahead: number, aside: number) => number;
}

const sidesOf = (broken: number, own: number): readonly Vec3[] => Array.from({ length: broken }, (_, index) => normalize([Math.sin(index * 2.4 + own * 9), Math.cos(index * 1.7 + own * 5) * 0.9, Math.cos(index * 3.1 + own * 7)]));

function shaped(kind: StoneKind, own: number): WoodStone {
  const { reach, lies, broken, keeps, laid } = kind;
  const sides = sidesOf(broken, own);
  const relief = stoneRelief(keptByCourses(FORM, (2 * Math.PI) / laid[1]), SEEN);
  const felt: Relief = { whole: 0, lasting: 0 };
  const plainToward = (way: Vec3): number => sides.reduce((least, side) => {
    const toward = dot(way, side);
    return toward > 0.05 ? Math.min(least, keeps / toward) : least;
  }, 1);
  const reachToward = (way: Vec3): Reached => {
    const plain = plainToward(way);
    const at: Vec3 = [way[0] * plain, way[1] * plain, way[2] * plain];
    const { whole } = relief({ at, course: courseAt(FORM.courses, at, own), own }, felt);
    return { far: Math.min(WIDEST, plain + JUTS * (whole - FORM.sunk)), deep: Math.min(1, Math.max(0, 0.5 + (DEEPENS * whole) / MOST)) };
  };
  const topOver = (ahead: number, aside: number): number => {
    const [x, z] = [ahead / reach[0], aside / reach[2]];
    const holds = (y: number): boolean => {
      const far = Math.hypot(x, y, z);
      return far < 1e-6 || far <= reachToward([x / far, y / far, z / far]).far;
    };
    if (Math.hypot(x, z) >= WIDEST) return -Infinity;
    const step = (2 * WIDEST) / SEEKS.steps;
    let above = WIDEST;
    while (above > -WIDEST && !holds(above - step)) above -= step;
    if (above <= -WIDEST) return -Infinity;
    let below = above - step;
    for (let halving = 0; halving < SEEKS.halvings; halving++) {
      const middle = (above + below) / 2;
      if (holds(middle)) below = middle;
      else above = middle;
    }
    return lies + below * reach[1];
  };
  return { ...kind, reachToward, topOver };
}

const known = new Map<string, WoodStone>();

export function woodStone(kind: WoodStoneKind, variant: number): WoodStone {
  const name = `${kind} ${variant}`;
  const stone = known.get(name) ?? shaped(WOOD_STONES[kind], (Object.keys(WOOD_STONES).indexOf(kind) * 5 + variant) / 37);
  known.set(name, stone);
  return stone;
}
