/** @central The great ship: every piece of two broken ships, mounted anew. Two hulls fly side by side, four wings open like a cross and twelve engines burn in two rows, all held by a core that is forged in between, with the cockpit and an engine of its own. Where each piece goes, what it weighs as a shadow, and how the finished ship is painted is decided here. */
import type { Capsule } from '../math/capsule.ts';
import type { Pose } from '../math/pose.ts';
import { turnAbout } from '../math/quaternion.ts';
import type { Vec3 } from '../math/vec3.ts';
import { prismChain as chain, prismEnd as end, type Prism, withMirror } from './prism.ts';
import { type PaintLook, SHIP_BREAKS, SHIP_FLAMES, type ShipBreak, type ShipPaint } from './ship.ts';

type Part = Prism<ShipPaint>;

export const GREAT_PAINTS: Readonly<Record<ShipPaint, PaintLook>> = {
  hull: { color: [0.46, 0.43, 0.38], gloss: 0.6, glow: 0 },
  plate: { color: [0.05, 0.13, 0.16], gloss: 0.6, glow: 0 },
  metal: { color: [0.05, 0.05, 0.06], gloss: 0.9, glow: 0 },
  mark: { color: [0.78, 0.33, 0.035], gloss: 0.6, glow: 0 },
  glass: { color: [0.02, 0.035, 0.05], gloss: 1, glow: 0 },
  hot: { color: [0.1, 0.62, 1], gloss: 0, glow: 1.15 },
};

export const GREAT_SHIP = {
  size: 1,
  wreckSize: 0.8,
  standsAt: 3.75,
  room: 11,
  cockpit: [0, 1.75, 6.4],
  heart: [0, 0.35, -8.1],
} as const satisfies Record<string, number | Vec3>;

const core: readonly Part[] = [
  ...chain('block', 'x', 'hull', [end(0, -0.15, 17, 0.06, 0.05), end(0, 0, 10, 0.55, 0.36), end(0, 0.2, 3, 1.15, 0.7), end(0, 0.35, -5.4, 1.1, 0.8)]),
  ...chain('block', 'x', 'glass', [end(0, 0.36, 9.4, 0.2, 0.06), end(0, 0.98, 6, 0.55, 0.3), end(0, 1.25, 2.6, 0.42, 0.2)]),
  ...chain('block', 'x', 'mark', [end(0, 0.12, 13, 0.2, 0.09), end(0, 0.33, 10, 0.34, 0.1)]),
  ...chain('block', 'x', 'plate', [end(0, 1.05, 2.4, 0.34, 0.2), end(0, 1.4, -2, 0.42, 0.26), end(0, 1.2, -5.8, 0.24, 0.12)]),
  ...chain('tube', 'x', 'metal', [end(0, 0.35, -5.2, 0.98), end(0, 0.35, -6.6, 1.16)]),
  ...chain('tube', 'x', 'plate', [end(0, 0.35, -6.4, 1.3), end(0, 0.35, -6.95, 1.2)]),
  ...chain('tube', 'x', 'hot', [end(0, 0.35, -6.8, 0.92), end(0, 0.35, -7.9, 0.8)]),
  ...withMirror([
    ...chain('block', 'z', 'metal', [end(0.7, 0.2, 2.4, 1.1, 0.16), end(2.2, 0.15, 1.6, 0.8, 0.12)]),
    ...chain('block', 'z', 'metal', [end(0.7, 0.3, -3.2, 1.4, 0.2), end(2.2, 0.25, -3.2, 1.2, 0.16)]),
    ...chain('block', 'z', 'mark', [end(1.1, 0.62, -1.2, 0.5, 0.06), end(2, 0.75, -1.8, 0.3, 0.05)]),
  ]),
];

const legs: readonly Part[] = [
  ...chain('block', 'z', 'metal', [end(0, -0.1, 7.2, 0.3, 0.14), end(0, -3.35, 8, 0.16, 0.1)]),
  ...chain('block', 'x', 'plate', [end(0, -3.45, 7.3, 0.34, 0.08), end(0, -3.45, 8.7, 0.24, 0.08)]),
  ...withMirror([
    ...chain('block', 'z', 'metal', [end(2.5, -0.3, -2, 0.36, 0.16), end(3.1, -3.35, -2.6, 0.18, 0.11)]),
    ...chain('block', 'x', 'plate', [end(3.1, -3.45, -3.4, 0.36, 0.08), end(3.1, -3.45, -1.9, 0.26, 0.08)]),
  ]),
];

const KINDS: Readonly<Record<ShipBreak, { readonly centre: Vec3; readonly reach: number; readonly solid: readonly Capsule[] }>> = {
  hull: { centre: [0, 0.3, 1.2], reach: 3.2, solid: [{ from: [0, 0.3, -4.2], to: [0, 0.1, 4], radius: 0.85 }, { from: [0, 0.1, 4], to: [0, -0.1, 9.6], radius: 0.35 }] },
  engines: { centre: [0, -0.4, -3.2], reach: 4.4, solid: [{ from: [-4.1, -0.6, -3.6], to: [4.1, -0.6, -3.6], radius: 0.42 }] },
  port: { centre: [4.4, 0, -2.4], reach: 4.2, solid: [{ from: [1.4, 0, -1.8], to: [4.9, -0.5, -2.9], radius: 0.4 }, { from: [4.9, -0.5, -2.9], to: [8.4, 0.7, -4.9], radius: 0.24 }] },
  starboard: { centre: [-4.4, 0, -2.4], reach: 4.2, solid: [{ from: [-1.4, 0, -1.8], to: [-4.9, -0.5, -2.9], radius: 0.4 }, { from: [-4.9, -0.5, -2.9], to: [-8.4, 0.7, -4.9], radius: 0.24 }] },
};

const MOUNTS: Readonly<Record<'one' | 'other', Readonly<Record<ShipBreak, { readonly shift: Vec3; readonly roll: number }>>>> = {
  one: {
    hull: { shift: [2.6, 0, 0], roll: 0 },
    engines: { shift: [0, 1.55, -1.1], roll: 0 },
    port: { shift: [2.6, 0.2, -0.4], roll: 0.44 },
    starboard: { shift: [-2.6, 0.2, -0.4], roll: -0.44 },
  },
  other: {
    hull: { shift: [-2.6, 0, 0], roll: 0 },
    engines: { shift: [0, -1.15, -0.6], roll: Math.PI },
    port: { shift: [2.6, -0.2, 0.9], roll: -0.28 },
    starboard: { shift: [-2.6, -0.2, 0.9], roll: 0.28 },
  },
};

export interface GreatPiece {
  readonly name: ShipBreak | 'core' | 'legs';
  readonly from: 'one' | 'other' | 'forged';
  readonly shapes: readonly Part[];
  readonly centre: Vec3;
  readonly reach: number;
  readonly solid: readonly Capsule[];
  readonly mount: Pose;
}

const rolled = ([x, y, z]: Vec3, roll: number): Vec3 => [x * Math.cos(roll) - y * Math.sin(roll), x * Math.sin(roll) + y * Math.cos(roll), z];

const broken = (Object.keys(MOUNTS) as readonly ('one' | 'other')[]).flatMap((from) =>
  (Object.keys(SHIP_BREAKS) as readonly ShipBreak[]).map((name): GreatPiece => {
    const { shift, roll } = MOUNTS[from][name];
    const [x, y, z] = rolled(KINDS[name].centre, roll);
    return { name, from, shapes: SHIP_BREAKS[name], ...KINDS[name], mount: { at: [x + shift[0], y + shift[1], z + shift[2]], turn: turnAbout([0, 0, 1], roll), size: 1 } };
  }),
);

const forged = (name: 'core' | 'legs', shapes: readonly Part[], reach: number, solid: readonly Capsule[]): GreatPiece => ({ name, from: 'forged', shapes, centre: [0, 0, 0], reach, solid, mount: { at: [0, 0, 0], turn: turnAbout([0, 0, 1], 0), size: 1 } });

export const GREAT_PIECES: readonly GreatPiece[] = [
  ...broken,
  forged('core', core, 9, [{ from: [0, 0.3, -6.4], to: [0, 0.2, 4], radius: 1 }, { from: [0, 0.2, 4], to: [0, -0.1, 15], radius: 0.4 }]),
  forged('legs', legs, 5, []),
];

export const BROKEN_PIECES = broken.length;
export const CORE_PIECE = broken.length;
export const LEGS_PIECE = broken.length + 1;

const flamesOf = (from: 'one' | 'other'): readonly Vec3[] =>
  SHIP_FLAMES.map((flame) => {
    const { shift, roll } = MOUNTS[from].engines;
    const [x, y, z] = rolled(flame, roll);
    return [x + shift[0], y + shift[1], z + shift[2]];
  });

export const GREAT_FLAMES: readonly { readonly at: Vec3; readonly wide: number }[] = [...[...flamesOf('one'), ...flamesOf('other')].map((at) => ({ at, wide: 0.3 })), { at: GREAT_SHIP.heart, wide: 0.8 }];
