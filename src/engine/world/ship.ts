/** @central The fighter as a list of prisms, in metres: nose along +z, up along +y. A long blunt nose, a framed canopy, one flat wing on each side with a long cannon at its tip, and one great round engine at each wing root, with machinery showing wherever the plates leave room. Every part, engine and paint of it is decided here. */
import type { Vec3 } from '../math/vec3.ts';
import { prismBand as band, prismChain as chain, prismEnd as end, prismTriangles, withMirror, type Prism } from './prism.ts';

export interface PaintLook {
  readonly color: Vec3;
  readonly gloss: number;
  readonly glow: number;
}

export const SHIP_PAINTS = {
  hull: { color: [0.4, 0.4, 0.385], gloss: 0.3, glow: 0 },
  plate: { color: [0.17, 0.18, 0.19], gloss: 0.35, glow: 0 },
  metal: { color: [0.1, 0.1, 0.105], gloss: 0.6, glow: 0 },
  mark: { color: [0.36, 0.028, 0.016], gloss: 0.3, glow: 0 },
  glass: { color: [0.012, 0.014, 0.02], gloss: 1, glow: 0 },
  hot: { color: [1, 0.012, 0.004], gloss: 0, glow: 1.15 },
  board: { color: [0.03, 0.032, 0.036], gloss: 0.3, glow: 0 },
} as const satisfies Record<string, PaintLook>;

export type ShipPaint = keyof typeof SHIP_PAINTS;
export const paintAt = (paint: ShipPaint): number => Object.keys(SHIP_PAINTS).indexOf(paint);
export type Part = Prism<ShipPaint>;

const ENGINE = { x: 1.95, y: 0, mouth: -5.2 } as const;
export const CANNON = { x: 8.45, y: 0, from: -4.3, to: 5.9 } as const;

export const box = (paint: ShipPaint, x: number, y: number, z: number, wide: number, high: number, long: number): readonly Part[] => chain('block', 'x', paint, [end(x, y, z - long, wide, high), end(x, y, z + long, wide, high)]);

const body = chain('hull', 'x', 'hull', [end(0, -0.2, 10.3, 0.26, 0.17), end(0, -0.17, 9.5, 0.42, 0.28), end(0, 0, 4.4, 0.76, 0.52), end(0, 0.05, 2, 0.95, 0.68), end(0, 0.05, -3.6, 0.95, 0.72), end(0, 0.05, -4.7, 0.72, 0.52)]);
const foreBody = body[1]!;

const fuselage: readonly Part[] = [
  ...body,
  ...chain('hull', 'x', 'metal', [end(0, -0.2, 10.42, 0.13, 0.08), end(0, -0.2, 10.2, 0.2, 0.12)]),
  band(foreBody, 'mark', 0.12, 0.2, 0.012),
  band(foreBody, 'mark', 0.23, 0.25, 0.012),
  band(foreBody, 'plate', 0.78, 0.9, 0.016),
  ...chain('hull', 'x', 'glass', [end(0, 0.42, 4.7, 0.3, 0.12), end(0, 0.7, 3.3, 0.5, 0.36), end(0, 0.76, 1.7, 0.54, 0.4)]),
  ...chain('hull', 'x', 'plate', [end(0, 0.7, 3.35, 0.52, 0.385), end(0, 0.7, 3.24, 0.525, 0.39)]),
  ...chain('hull', 'x', 'plate', [end(0, 0.735, 2.5, 0.545, 0.405), end(0, 0.74, 2.4, 0.55, 0.41)]),
  ...chain('block', 'x', 'plate', [end(0, 0.545, 4.68, 0.035, 0.02), end(0, 1.065, 3.3, 0.035, 0.03), end(0, 1.17, 1.7, 0.035, 0.03)]),
  ...chain('hull', 'x', 'hull', [end(0, 0.76, 1.75, 0.6, 0.45), end(0, 0.72, 1.2, 0.6, 0.42)]),
  ...chain('hull', 'x', 'hull', [end(0, 0.72, 0.4, 0.6, 0.38), end(0, 0.6, -2.4, 0.48, 0.3), end(0, 0.45, -4.4, 0.3, 0.2)]),
  ...box('plate', 0, 0.7, 0.8, 0.5, 0.2, 0.45),
  ...chain('tube', 'x', 'hull', [end(0, 0.85, 0.8, 0.33), end(0, 1.14, 0.8, 0.31)]),
  ...chain('tube', 'x', 'mark', [end(0, 1.14, 0.8, 0.32), end(0, 1.2, 0.8, 0.31)]),
  ...chain('tube', 'x', 'plate', [end(0, 1.2, 0.8, 0.3), end(0, 1.35, 0.8, 0.14)]),
  ...chain('hull', 'x', 'metal', [end(0, 0.05, -4.6, 0.56, 0.4), end(0, 0.05, -5, 0.5, 0.34)]),
  ...box('metal', 0, 0.92, -1.3, 0.12, 0.1, 0.7),
  ...box('plate', 0, 0.86, -2.5, 0.2, 0.1, 0.24),
  ...box('metal', 0, -0.68, 0.6, 0.36, 0.1, 1.5),
  ...box('plate', 0, -0.7, -2.4, 0.5, 0.08, 0.9),
];

const flanks: readonly Part[] = [
  ...box('metal', 0.95, 0.12, -0.9, 0.05, 0.2, 1.9),
  ...box('plate', 0.98, 0.2, 0.5, 0.06, 0.1, 0.3),
  ...box('plate', 0.98, 0.05, -1.9, 0.07, 0.16, 0.32),
  ...box('metal', 0.36, 0.78, -1.6, 0.05, 0.05, 1.1),
  ...box('plate', 0.4, 0.68, -0.4, 0.12, 0.09, 0.3),
  ...box('metal', 0.55, 0.5, -3.1, 0.14, 0.2, 0.34),
  ...box('metal', 0.62, -0.14, 6.1, 0.03, 0.1, 0.9),
  ...chain('tube', 'x', 'metal', [end(0.42, -0.5, 6.6, 0.07), end(0.42, -0.5, 3.2, 0.09)]),
];

const wing = chain('block', 'z', 'hull', [end(0.8, 0, -1.75, 2.25, 0.17), end(5.2, 0, -2.2, 1.75, 0.12), end(8.35, 0, -2.6, 1.25, 0.08)]);
const [innerWing, outerWing] = [wing[0]!, wing[1]!];
const cannon = (z: number, radius: number) => end(CANNON.x, CANNON.y, z, radius);

const wings: readonly Part[] = [
  ...wing,
  band(innerWing, 'mark', 0.66, 0.84, 0.012),
  band(innerWing, 'mark', 0.88, 0.91, 0.012),
  band(outerWing, 'plate', 0.78, 0.98, 0.014),
  ...chain('block', 'z', 'plate', [end(3, 0, 0.02, 0.16, 0.19), end(8.3, 0, -1.4, 0.1, 0.11)]),
  ...chain('block', 'z', 'metal', [end(3, 0, -3.9, 0.24, 0.12), end(8.3, 0, -3.78, 0.14, 0.09)]),
  ...chain('block', 'z', 'metal', [end(3.1, 0.13, -2.6, 0.32, 0.07), end(5.1, 0.1, -2.7, 0.24, 0.06)]),
  ...chain('block', 'z', 'metal', [end(3.1, -0.13, -2.2, 0.5, 0.07), end(5.6, -0.09, -2.5, 0.3, 0.06)]),
  ...box('plate', 5.9, 0.12, -3.1, 0.22, 0.06, 0.3),
  ...box('plate', 6.6, 0.1, -1.9, 0.14, 0.05, 0.5),
  ...box('metal', 7.3, 0.08, -2.9, 0.1, 0.06, 0.42),
  ...chain('tube', 'x', 'plate', [cannon(CANNON.from, 0.2), cannon(-3.8, 0.27), cannon(-0.6, 0.24)]),
  ...chain('tube', 'x', 'metal', [cannon(-0.6, 0.18), cannon(1.2, 0.14)]),
  ...chain('tube', 'x', 'hull', [cannon(1.2, 0.17), cannon(1.7, 0.15)]),
  ...chain('tube', 'x', 'metal', [cannon(1.7, 0.075), cannon(CANNON.to, 0.06)]),
  ...chain('tube', 'x', 'plate', [cannon(5.2, 0.13), cannon(5.4, 0.17)]),
];

const nacelle = (z: number, radius: number) => end(ENGINE.x, ENGINE.y, z, radius);

const engines: readonly Part[] = [
  ...chain('tube', 'x', 'metal', [nacelle(1.62, 0.07), nacelle(1.15, 0.22)]),
  ...chain('tube', 'x', 'metal', [nacelle(1.16, 0.56), nacelle(1, 0.58)]),
  ...chain('tube', 'x', 'plate', [nacelle(1.1, 0.7), nacelle(0.6, 0.78)]),
  ...chain('tube', 'x', 'hull', [nacelle(0.6, 0.74), nacelle(-1.7, 0.76)]),
  ...chain('tube', 'x', 'mark', [nacelle(-0.1, 0.765), nacelle(-0.5, 0.768)]),
  ...chain('tube', 'x', 'metal', [nacelle(-1.7, 0.6), nacelle(-3.3, 0.6)]),
  ...chain('tube', 'x', 'hull', [nacelle(-3.3, 0.76), nacelle(-4.2, 0.7)]),
  ...chain('tube', 'x', 'metal', [nacelle(-4.2, 0.58), nacelle(-5, 0.68)]),
  ...chain('tube', 'x', 'hot', [nacelle(-4.96, 0.54), nacelle(ENGINE.mouth, 0.5)]),
  ...chain('tube', 'x', 'metal', [nacelle(-5.1, 0.2), nacelle(-5.42, 0.05)]),
  ...box('plate', ENGINE.x, 0.64, -2.5, 0.16, 0.08, 0.95),
  ...box('plate', ENGINE.x, -0.64, -2.5, 0.16, 0.08, 0.95),
  ...box('metal', ENGINE.x + 0.62, 0.22, -2.5, 0.07, 0.07, 0.9),
  ...box('metal', ENGINE.x + 0.62, -0.22, -2.5, 0.07, 0.07, 0.9),
  ...box('plate', ENGINE.x, 0.76, 0.1, 0.24, 0.05, 0.35),
  ...chain('block', 'z', 'metal', [end(1.6, -0.3, -2.7, 0.5, 0.13), end(0.04, -0.3, -2.7, 0.5, 0.13)]),
];

export const SHIP: readonly Part[] = [...fuselage, ...withMirror([...flanks, ...wings, ...engines])];

const sideOf = (parts: readonly Part[], side: 0 | 1): readonly Part[] => withMirror(parts).filter((_, index) => index % 2 === side);

export const SHIP_BREAKS = {
  hull: [...fuselage, ...withMirror(flanks)],
  engines: withMirror(engines),
  port: sideOf(wings, 0),
  starboard: sideOf(wings, 1),
} as const satisfies Record<string, readonly Part[]>;

export type ShipBreak = keyof typeof SHIP_BREAKS;

export const SHIP_FLAMES: readonly Vec3[] = [
  [ENGINE.x, ENGINE.y, ENGINE.mouth - 0.12],
  [-ENGINE.x, ENGINE.y, ENGINE.mouth - 0.12],
];

export const SHIP_REACH = 12;

export const HULL_TRIANGLES = SHIP.reduce((sum, { form }) => sum + prismTriangles(form), 0);
