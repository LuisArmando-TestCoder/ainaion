/** @central Flames that stand close burn as one body. `joinedFires` finds which belong together, and `fireBodyOf` says where such a body stands, how far its tongues may reach, so that one box holds it and one walk through that box draws it. That box swings with every limb and lean; the pattern of the flames is therefore never measured from it, but from `stands` and in heights of `grown`, which stay as they are however a fire leans, flares or dies down, and whoever looks at it from where. */
import { add, cross, distanceBetween, dot, length, mix, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import { type Flame, FLAME } from './fire-grammar.ts';
import { puffsPerSecond, steadyHeight } from './fire-laws.ts';

export const FIRE_BODY_FLOATS = 20;
const WORN_OWN = 0.37;

export interface FireBody {
  readonly middle: Vec3;
  readonly half: Vec3;
  readonly wide: number;
  readonly tall: number;
  readonly stands: Vec3;
  readonly grown: number;
  readonly own: number;
  readonly puffs: number;
  readonly steady: number;
  readonly isWorn: boolean;
}

export const isCalmFire = ({ tall }: Pick<FireBody, 'tall'>): boolean => tall < FLAME.wildFrom[1];

export function cornersOf({ middle, half }: FireBody): readonly Vec3[] {
  const [along, up, aside] = framedBy(normalize(middle)).map((way, nth) => scale(way, half[nth]!)) as [Vec3, Vec3, Vec3];
  return [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => add(add(middle, scale(along, x)), add(scale(up, y), scale(aside, z))))));
}

const middleOf = ({ from, to }: Flame): Vec3 => mix(from, to, 0.5);
const touches = (one: Flame, other: Flame): boolean => distanceBetween(middleOf(one), middleOf(other)) < FLAME.joinsWithin * (one.tall + other.tall);

export function joinedFires(flames: readonly Flame[]): readonly (readonly Flame[])[] {
  let fires: readonly (readonly Flame[])[] = [];
  for (const flame of flames) {
    const near = fires.filter((fire) => fire.some((other) => touches(flame, other)));
    fires = [...fires.filter((fire) => !near.includes(fire)), [...near.flat(), flame]];
  }
  return fires;
}

export const framedBy = (up: Vec3): readonly [Vec3, Vec3, Vec3] => {
  const along = normalize(cross(up, Math.abs(up[0]) > 0.7 ? [0, 0, 1] : [1, 0, 0]));
  return [along, up, cross(along, up)];
};

const reachOf = ({ from, to, wide, tall, lean, curl }: Flame, way: Vec3, isUp: boolean): readonly [number, number] => {
  const ends = [dot(from, way), dot(to, way)];
  const room = wide * (FLAME.foot + FLAME.swells);
  if (isUp) return [Math.min(...ends) - room, Math.max(...ends) + tall];
  const bends = [0, dot(lean, way) * tall, dot(curl, way) * tall];
  const strays = room + tall * FLAME.straysAside;
  return [Math.min(...ends) + Math.min(...bends) - strays, Math.max(...ends) + Math.max(...bends) + strays];
};

export function fireBodyOf(flames: readonly Flame[]): FireBody {
  const axes = framedBy(normalize(flames[0]!.from));
  const reaches = axes.map((way, nth) => {
    const each = flames.map((flame) => reachOf(flame, way, nth === 1));
    return [Math.min(...each.map(([low]) => low)), Math.max(...each.map(([, high]) => high))] as const;
  });
  const meanOf = (of: (flame: Flame) => number): number => flames.reduce((sum, flame) => sum + of(flame), 0) / flames.length;
  return {
    middle: axes.reduce<Vec3>((sum, way, nth) => add(sum, scale(way, (reaches[nth]![0] + reaches[nth]![1]) / 2)), [0, 0, 0]),
    half: reaches.map(([low, high]) => (high - low) / 2) as unknown as Vec3,
    wide: meanOf(({ wide }) => wide),
    tall: Math.max(...flames.map(({ tall }) => tall)),
    stands: flames.reduce((one, other) => (other.own < one.own ? other : one)).stands,
    grown: Math.max(...flames.map(({ grown }) => grown)),
    own: flames[0]!.isWorn ? WORN_OWN : Math.min(...flames.map(({ own }) => own)),
    puffs: puffsPerSecond(Math.max(...flames.map(({ across }) => across))),
    steady: steadyHeight(Math.max(...flames.map(({ kilowatts }) => kilowatts))),
    isWorn: flames[0]!.isWorn,
  };
}

export const radiusOf = ({ half }: FireBody): number => length(half);

export function packFireBody({ middle, half, wide, tall, stands, grown, own, puffs, steady, isWorn }: FireBody, first: number, count: number, out: Float32Array, row: number): void {
  out.set([...middle, own, ...half, wide, first, count, tall, isWorn ? 1 : 0, ...stands, puffs, grown, steady, 0, 0], row * FIRE_BODY_FLOATS);
}
