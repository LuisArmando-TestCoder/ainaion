/** @central A figure cut out of one block, for an eye within reach of it: a guardian, a capital, a face over a door. Its plain body is a soft solid (`blended-solid.ts`) that is drawn from any distance, and everything a chisel left on it is a layer that stands out of that body, `proud` (locks, brows, muscles) or `fine` (strands, lids, toes). `CARVED.stands` is the most each of the two may stand, so every figure sinks by one rule: first the fine cuts go, then the proud ones, until only the plain body under them is left. Their light lasts longer than their height, so every corner keeps three ways to face: the body's, the proud layers' and its own. `open` is how much sky a spot has, which is where soil gathers. A new figure is a new `Carving`, never a new mesh. */
import { add, cross, dot, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { type Skin, skinFacing, softSolid } from './blended-solid.ts';
import { CORNER_SETTLES } from './corner-settles.wgsl.ts';
import { STANDS_OUT } from './stands-out.ts';

export const CARVED = {
  stands: { proud: 0.045, fine: 0.014 },
  cells: { plain: 0.048, proud: 0.03, fine: 0.016 },
  lifts: 0.004,
  reach: 0.12,
  sky: 0.07,
} as const;

export type CarvedLevel = 'proud' | 'fine';

export interface CarvedLayer<Parts> {
  readonly name: string;
  readonly like: string;
  readonly made: CarvedLevel;
  readonly stands: number;
  readonly cut: (spot: Vec3, parts: Parts) => number;
}

export interface Carving<Parts> {
  readonly partsAt: (spot: Vec3) => Parts;
  readonly wholeOf: (parts: Parts) => number;
  readonly layers: readonly CarvedLayer<Parts>[];
  readonly low: Vec3;
  readonly high: Vec3;
}

export interface CarvedCorner {
  readonly at: Vec3;
  readonly rests: Vec3;
  readonly proud: Vec3;
  readonly normal: Vec3;
  readonly over: number;
  readonly fine: number;
  readonly open: number;
}

export interface Carved {
  readonly body: Skin;
  readonly skinOf: (level: CarvedLevel) => Skin;
  readonly openAt: (at: Vec3, facing: Vec3, skin: Skin) => number;
  readonly plain: () => readonly Omit<CarvedCorner, 'proud' | 'over' | 'fine'>[];
  readonly corners: (level: CarvedLevel) => readonly CarvedCorner[];
}

export const carvedLitUntil = (level: CarvedLevel): number => CARVED.stands[level] / (CORNER_SETTLES.lit[0] * STANDS_OUT.pixel);
export const carvedLevelAt = (away: number): CarvedLevel => (away < carvedLitUntil('fine') ? 'fine' : 'proud');

export function facedOutward<Corner extends { readonly at: Vec3; readonly normal: Vec3 }>(corners: readonly Corner[]): readonly Corner[] {
  return Array.from({ length: corners.length / 3 }, (_, nth) => corners.slice(3 * nth, 3 * nth + 3)).flatMap((triangle) => {
    const [a, b, c] = triangle as [Corner, Corner, Corner];
    return dot(cross(sub(b.at, a.at), sub(c.at, a.at)), add(a.normal, add(b.normal, c.normal))) < 0 ? [a, c, b] : triangle;
  });
}

function once<Key extends object, Value>(make: (key: Key) => Value): (key: Key) => Value {
  const known = new Map<Key, Value>();
  return (key) => {
    const value = known.get(key) ?? make(key);
    known.set(key, value);
    return value;
  };
}

export function carved<Parts>({ partsAt, wholeOf, layers, low, high }: Carving<Parts>): Carved {
  const body: Skin = (x, y, z) => wholeOf(partsAt([x, y, z]));
  const proudest = layers.filter(({ made }) => made === 'proud');
  const reliefBy = (chosen: typeof layers, spot: Vec3, parts: Parts): number => chosen.reduce((sum, { stands, cut }) => sum + stands * cut(spot, parts), 0);
  const skinOf = (level: CarvedLevel): Skin => (x, y, z) => {
    const spot: Vec3 = [x, y, z];
    const parts = partsAt(spot);
    const whole = wholeOf(parts);
    if (Math.abs(whole) > CARVED.reach) return whole;
    const proud = Math.min(CARVED.stands.proud, Math.max(0, reliefBy(proudest, spot, parts)));
    const fine = level === 'fine' ? reliefBy(layers.filter(({ made }) => made === 'fine'), spot, parts) : 0;
    return whole - CARVED.lifts - Math.max(0, proud + Math.min(CARVED.stands.fine, fine));
  };
  const openAt = (at: Vec3, facing: Vec3, skin: Skin): number => smoothstep(0, CARVED.sky, skin(...add(at, scale(facing, CARVED.sky))));
  const proudSkin = skinOf('proud');
  return {
    body,
    skinOf,
    openAt,
    plain: () => {
      const cornerOf = once(([at, normal]: readonly [Vec3, Vec3]) => ({ at, normal, rests: normal, open: openAt(at, normal, body) }));
      return facedOutward(softSolid(body, low, high, CARVED.cells.plain).corners.map(cornerOf));
    },
    corners: (level) => {
      const skin = skinOf(level);
      const probe = CARVED.cells[level] * 0.4;
      const cornerOf = once(([at, normal]: readonly [Vec3, Vec3]): CarvedCorner => {
        const over = Math.max(0, body(...at) - CARVED.lifts);
        const fine = level === 'fine' ? Math.min(over, Math.max(0, proudSkin(...at))) : 0;
        return { at, normal, over, fine, rests: skinFacing(body, at, CARVED.cells.plain * 0.4), proud: level === 'fine' ? skinFacing(proudSkin, at, CARVED.cells.proud * 0.4) : normal, open: openAt(at, skinFacing(proudSkin, at, probe), proudSkin) };
      });
      return facedOutward(softSolid(skin, low, high, CARVED.cells[level]).corners.map(cornerOf));
    },
  };
}
