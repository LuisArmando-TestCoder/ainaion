/** @central The ship as a list of prisms, in metres: nose along +z, up along +y. Every part, engine and paint of it is decided here. */
import type { Vec3 } from '../math/vec3.ts';
import { prismChain as chain, prismEnd as end, prismTriangles, withMirror, type Prism } from './prism.ts';

export interface PaintLook {
  readonly color: Vec3;
  readonly gloss: number;
  readonly glow: number;
}

export const SHIP_PAINTS = {
  hull: { color: [0.04, 0.062, 0.105], gloss: 0.55, glow: 0 },
  plate: { color: [0.075, 0.12, 0.185], gloss: 0.45, glow: 0 },
  metal: { color: [0.02, 0.021, 0.03], gloss: 0.8, glow: 0 },
  mark: { color: [0.42, 0.03, 0.012], gloss: 0.4, glow: 0 },
  glass: { color: [0.012, 0.012, 0.02], gloss: 1, glow: 0 },
  hot: { color: [1, 0.012, 0.004], gloss: 0, glow: 1.15 },
} as const satisfies Record<string, PaintLook>;

export type ShipPaint = keyof typeof SHIP_PAINTS;
type Part = Prism<ShipPaint>;

const ENGINE = { from: -1.4, collar: -4.1, throat: -4.7, mouth: -5.5, radius: 0.34 } as const;
const ENGINES_ONE_SIDE: readonly Vec3[] = [
  [1.55, -0.2, 0],
  [2.85, -0.42, -0.35],
  [4.15, -0.62, -0.7],
];

const TEETH: readonly (readonly [x: number, y: number, tip: number, root: number])[] = [
  [2.2, -0.2, 4.4, -0.4],
  [2.95, -0.32, 3.1, -0.9],
  [3.7, -0.44, 1.9, -1.4],
  [4.45, -0.55, 0.8, -1.9],
];

const spine: readonly Part[] = [
  ...chain('block', 'x', 'hull', [end(0, -0.1, 10.5, 0.07, 0.05), end(0, 0, 4.2, 0.62, 0.42), end(0, 0.2, -1.6, 1.15, 0.78), end(0, 0.25, -4.6, 0.85, 0.5)]),
  ...chain('block', 'x', 'glass', [end(0, 0.3, 5.4, 0.16, 0.05), end(0, 0.72, 2.6, 0.4, 0.2), end(0, 0.95, 0.6, 0.3, 0.12)]),
  ...chain('block', 'z', 'hull', [end(0, 0.7, -2, 2.5, 0.2), end(0, 2, -3.6, 1.2, 0.11), end(0, 3.3, -5.1, 0.35, 0.03)]),
  ...chain('block', 'z', 'metal', [end(0, -0.4, -1.4, 2.2, 0.24), end(0, -1.35, -2.6, 0.7, 0.05)]),
  ...chain('block', 'x', 'metal', [end(0, 0.25, -4.5, 0.62, 0.34), end(0, 0.25, -5, 0.5, 0.26)]),
];

const prongs: readonly Part[] = [
  ...chain('block', 'x', 'plate', [end(1.15, -0.2, 7.6, 0.05, 0.05), end(1.4, -0.12, 2.4, 0.28, 0.24), end(1.5, -0.05, -3.6, 0.42, 0.36)]),
  ...chain('block', 'x', 'mark', [end(1.38, 0.1, 2.5, 0.12, 0.05), end(1.48, 0.3, -1.2, 0.2, 0.06)]),
];

const wings: readonly Part[] = [
  ...chain('block', 'z', 'hull', [end(0.9, 0, -1.7, 2.7, 0.34), end(4.9, -0.55, -2.9, 1.35, 0.15), end(8.4, 0.75, -4.9, 0.6, 0.06)]),
  ...chain('block', 'z', 'plate', [end(5.2, -0.3, -2.9, 0.8, 0.06), end(7.6, 0.58, -4.35, 0.4, 0.05)]),
  ...chain('block', 'z', 'plate', [end(8.2, -0.7, -5.7, 0.3, 0.04), end(8.4, 0.75, -4.9, 1.05, 0.11), end(8.95, 2.5, -6.5, 0.3, 0.03)]),
  ...chain('block', 'z', 'mark', [end(8.53, 1.05, -5.17, 0.98, 0.12), end(8.62, 1.35, -5.45, 0.85, 0.11)]),
];

const teeth: readonly Part[] = TEETH.flatMap(([x, y, tip, root]) => chain('block', 'x', 'plate', [end(x, y, tip, 0.03), end(x, y, root, 0.17, 0.13)]));

const ribs: readonly Part[] = [0, 1, 2, 3, 4].flatMap((step) => chain('block', 'z', 'metal', [end(0.5, 0.92 - step * 0.05, -1.7 - step * 0.55, 0.11, 0.1), end(1.3, 0.42 - step * 0.05, -1.7 - step * 0.55, 0.11, 0.06)]));

const engines: readonly Part[] = ENGINES_ONE_SIDE.flatMap(([x, y, shift]) => {
  const at = (z: number, radius: number) => end(x, y, z + shift, radius);
  const r = ENGINE.radius;
  return [
    ...chain('tube', 'x', 'metal', [at(ENGINE.from + 1.2, r * 0.45), at(ENGINE.from, r * 1.05), at(ENGINE.collar, r * 1.05)]),
    ...chain('tube', 'x', 'plate', [at(ENGINE.collar + 0.12, r * 1.3), at(ENGINE.collar - 0.3, r * 1.2)]),
    ...chain('tube', 'x', 'hot', [at(ENGINE.collar - 0.2, r * 0.85), at(ENGINE.throat, r * 0.7), at(ENGINE.mouth, r * 0.8)]),
  ];
});

export const SHIP: readonly Part[] = [...spine, ...withMirror([...prongs, ...wings, ...teeth, ...ribs, ...engines])];

const sideOf = (parts: readonly Part[], side: 0 | 1): readonly Part[] => withMirror(parts).filter((_, index) => index % 2 === side);

export const SHIP_BREAKS = {
  hull: [...spine, ...withMirror([...prongs, ...ribs])],
  engines: withMirror(engines),
  port: sideOf([...wings, ...teeth], 0),
  starboard: sideOf([...wings, ...teeth], 1),
} as const satisfies Record<string, readonly Part[]>;

export type ShipBreak = keyof typeof SHIP_BREAKS;

export const SHIP_FLAMES: readonly Vec3[] = ENGINES_ONE_SIDE.flatMap(([x, y, shift]): Vec3[] => [
  [x, y, ENGINE.mouth + shift - 0.12],
  [-x, y, ENGINE.mouth + shift - 0.12],
]);

export const SHIP_REACH = 12;

export const HULL_TRIANGLES = SHIP.reduce((sum, { form }) => sum + prismTriangles(form), 0);
