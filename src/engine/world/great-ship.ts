/** @central The great ship: every piece of two broken fighters, mounted anew. A long core with a glazed cockpit is forged in the middle; the two fighter hulls lie against its flanks with their canopies turned outward as gun blisters, four wings open like a cross with a cannon at every tip, and four engines burn around the great one of its own. Any piece can be the first to rise, for the eight broken ones hold each other along `GREAT_JOINTS` before the core is there. Where each piece goes, which it is joined to, what it weighs as a shadow, what stands in its cockpit, and how the finished ship is painted is decided here. */
import type { Capsule } from '../math/capsule.ts';
import type { Pose } from '../math/pose.ts';
import { turnAbout } from '../math/quaternion.ts';
import type { Vec3 } from '../math/vec3.ts';
import { prismBand as band, prismChain as chain, prismEnd as end, type PrismEnd, withMirror } from './prism.ts';
import { box, CANNON, type PaintLook, type Part, SHIP_BREAKS, SHIP_FLAMES, type ShipBreak, type ShipPaint } from './ship.ts';

export const GREAT_PAINTS: Readonly<Record<ShipPaint, PaintLook>> = {
  hull: { color: [0.52, 0.5, 0.455], gloss: 0.3, glow: 0 },
  plate: { color: [0.2, 0.21, 0.215], gloss: 0.35, glow: 0 },
  metal: { color: [0.11, 0.108, 0.105], gloss: 0.6, glow: 0 },
  mark: { color: [0.55, 0.2, 0.022], gloss: 0.3, glow: 0 },
  glass: { color: [0.012, 0.016, 0.022], gloss: 1, glow: 0 },
  hot: { color: [0.1, 0.62, 1], gloss: 0, glow: 1.15 },
  board: { color: [0.03, 0.032, 0.036], gloss: 0.3, glow: 0 },
};

export const GREAT_SHIP = {
  size: 1,
  wreckSize: 0.8,
  standsAt: 3.75,
  room: 11,
  cockpit: [0, 1.42, 5.95],
  heart: [0, 0.1, -7.5],
} as const satisfies Record<string, number | Vec3>;

const WINDOWS: readonly PrismEnd[] = [end(0, 1.02, 9, 0.5, 0.42), end(0, 1.1, 7.4, 0.92, 0.88), end(0, 1.1, 5.2, 1, 0.98)];
const CORNERS = 8;
const FRAME = { half: 0.035, rails: [0, 1, 2, 3, 4, 7], bars: [7, 0, 1, 2, 3] } as const;

const windowCorner = ({ at: [x, y, z], half: [wide, high] }: PrismEnd, corner: number): Vec3 => {
  const angle = ((corner + 0.5) * 2 * Math.PI) / CORNERS;
  const reach = 1 / Math.cos(Math.PI / CORNERS);
  return [x + Math.cos(angle) * reach * wide, y + Math.sin(angle) * reach * high, z];
};

const bar = (across: 'x' | 'z', from: Vec3, to: Vec3): readonly Part[] => chain('block', across, 'plate', [end(...from, FRAME.half), end(...to, FRAME.half)]);

const cockpit: readonly Part[] = [
  ...chain('hull', 'x', 'glass', WINDOWS),
  ...WINDOWS.flatMap((window) => FRAME.bars.flatMap((corner) => bar('z', windowCorner(window, corner), windowCorner(window, (corner + 1) % CORNERS)))),
  ...WINDOWS.slice(1).flatMap((window, index) => FRAME.rails.flatMap((corner) => bar('x', windowCorner(WINDOWS[index]!, corner), windowCorner(window, corner)))),
  ...chain('block', 'x', 'board', [end(0, 0.66, 6.95, 0.7, 0.08), end(0, 0.94, 7.7, 0.74, 0.08)]),
  ...chain('block', 'x', 'metal', [end(0, 0.96, 7.68, 0.8, 0.12), end(0, 0.94, 7.95, 0.72, 0.1)]),
  ...chain('block', 'x', 'board', [end(0, 2, 5.8, 0.3, 0.05), end(0, 1.97, 6.6, 0.28, 0.05)]),
  ...chain('hull', 'x', 'plate', [end(0, 1.05, 5.3, 0.97, 0.95), end(0, 1.05, 5.1, 0.97, 0.95)]),
  ...chain('hull', 'x', 'metal', [end(0, 1.18, 5.33, 0.44, 0.72), end(0, 1.18, 5.2, 0.44, 0.72)]),
  ...chain('hull', 'x', 'hull', [end(0, 1.18, 5.37, 0.36, 0.64), end(0, 1.18, 5.2, 0.36, 0.64)]),
  ...withMirror([
    ...box('board', 0.68, 1.3, 5.26, 0.15, 0.3, 0.09),
    ...chain('block', 'x', 'board', [end(0.76, 0.72, 5.4, 0.16, 0.1), end(0.74, 0.76, 6.95, 0.14, 0.1)]),
    ...chain('block', 'x', 'metal', [end(0.05, 0.72, 6.9, 0.04, 0.03), end(0.12, 0.98, 6.72, 0.035, 0.03)]),
    ...chain('block', 'x', 'plate', [end(0.12, 0.98, 6.74, 0.03, 0.04), end(0.15, 1.1, 6.74, 0.028, 0.03)]),
  ]),
];

const body = chain('hull', 'x', 'hull', [end(0, -0.42, 16.5, 0.32, 0.18), end(0, -0.38, 15.6, 0.6, 0.36), end(0, -0.18, 9.4, 1, 0.66), end(0, -0.28, 5, 1.35, 0.92), end(0, -0.1, -5.4, 1.35, 1)]);
const [nose, waist] = [body[1]!, body[3]!];
const back = chain('hull', 'x', 'hull', [end(0, 1, 5.2, 1.06, 1.04), end(0, 0.95, 1, 1.02, 0.86), end(0, 0.7, -5, 0.8, 0.6)]);

const core: readonly Part[] = [
  ...body,
  ...back,
  ...cockpit,
  ...chain('hull', 'x', 'metal', [end(0, -0.42, 16.66, 0.16, 0.08), end(0, -0.42, 16.4, 0.26, 0.13)]),
  band(nose, 'mark', 0.14, 0.24, 0.014),
  band(nose, 'mark', 0.27, 0.29, 0.014),
  band(nose, 'plate', 0.7, 0.82, 0.02),
  band(waist, 'plate', 0.04, 0.12, 0.02),
  band(waist, 'metal', 0.42, 0.56, 0.03),
  band(waist, 'plate', 0.86, 0.94, 0.03),
  band(back[0]!, 'mark', 0.16, 0.26, 0.014),
  ...chain('block', 'x', 'mark', [end(0, 1.81, 1, 0.2, 0.025), end(0, 1.3, -4.9, 0.2, 0.025)]),
  ...chain('tube', 'x', 'plate', [end(0, 1.45, -1.2, 0.62), end(0, 1.82, -1.2, 0.54)]),
  ...chain('tube', 'x', 'metal', [end(0, 1.82, -1.2, 0.42), end(0, 2.06, -1.2, 0.3)]),
  ...box('metal', 0, 1.55, -3.2, 0.26, 0.12, 0.5),
  ...box('plate', 0.1, 1.5, -4.2, 0.4, 0.1, 0.26),
  ...chain('block', 'z', 'metal', [end(-0.62, 1.6, 2.7, 0.07, 0.07), end(-0.62, 2.24, 2.7, 0.05, 0.05)]),
  ...chain('tube', 'x', 'plate', [end(-0.62, 2.24, 2.62, 0.1), end(-0.62, 2.34, 2.84, 0.46)]),
  ...chain('tube', 'x', 'metal', [end(-0.62, 2.34, 2.85, 0.06), end(-0.62, 2.48, 3.2, 0.03)]),
  ...box('metal', 0, -1.14, 1.5, 0.62, 0.12, 2.2),
  ...box('plate', 0, -1.14, -3, 0.8, 0.12, 1.2),
  ...box('metal', 0, -0.72, 11.6, 0.34, 0.1, 1.4),
  ...chain('tube', 'x', 'metal', [end(0, 0.1, -5.2, 1.02), end(0, 0.1, -6.2, 1.1)]),
  ...chain('tube', 'x', 'plate', [end(0, 0.1, -5.9, 1.24), end(0, 0.1, -6.35, 1.2)]),
  ...chain('tube', 'x', 'metal', [end(0, 0.1, -6.3, 0.94), end(0, 0.1, -7.1, 1.06)]),
  ...chain('tube', 'x', 'hot', [end(0, 0.1, -7.05, 0.88), end(0, 0.1, -7.36, 0.82)]),
  ...chain('tube', 'x', 'metal', [end(0, 0.1, -7.2, 0.34), end(0, 0.1, -7.75, 0.08)]),
  ...withMirror([
    ...chain('tube', 'x', 'metal', [end(0.17, 1.96, -1, 0.07), end(0.17, 2.06, 0.9, 0.05)]),
    ...chain('tube', 'x', 'plate', [end(0.17, 2.05, 0.75, 0.085), end(0.17, 2.07, 1.05, 0.08)]),
    ...box('metal', 0.86, 1.2, -2.6, 0.12, 0.2, 1.7),
    ...box('plate', 0.98, 1.25, 0.6, 0.12, 0.16, 0.6),
    ...box('metal', 0.96, 1.05, 3.4, 0.14, 0.12, 0.9),
    ...box('metal', 0.78, -0.3, 12.6, 0.05, 0.14, 1.5),
    ...box('plate', 0.98, -0.2, 9.1, 0.08, 0.2, 0.7),
    ...chain('tube', 'x', 'metal', [end(0.5, -0.78, 13.6, 0.08), end(0.66, -0.86, 8, 0.1)]),
    ...chain('block', 'z', 'metal', [end(1.1, 0, 1.4, 1.3, 0.3), end(2.1, 0, 1, 1, 0.24)]),
    ...chain('block', 'z', 'metal', [end(1.1, 0, -3.4, 1.4, 0.4), end(2.1, 0, -3.6, 1.2, 0.3)]),
  ]),
];

const legs: readonly Part[] = [
  ...chain('block', 'z', 'metal', [end(0, -0.7, 9.4, 0.22, 0.14), end(0, -3.35, 9.9, 0.13, 0.09)]),
  ...chain('block', 'z', 'plate', [end(0, -0.8, 10, 0.08, 0.06), end(0, -2.6, 9.8, 0.06, 0.05)]),
  ...chain('block', 'x', 'plate', [end(0, -3.45, 9.3, 0.42, 0.08), end(0, -3.45, 10.5, 0.28, 0.08)]),
  ...chain('block', 'x', 'plate', [end(0, -1.05, 1.6, 0.62, 0.07), end(0, -3.46, 4.9, 0.62, 0.05)]),
  ...withMirror([
    ...chain('block', 'x', 'metal', [end(0.64, -0.98, 1.6, 0.05, 0.13), end(0.64, -3.42, 4.9, 0.05, 0.1)]),
    ...chain('block', 'z', 'metal', [end(2.9, -0.5, -2.4, 0.32, 0.18), end(3.5, -3.35, -2.8, 0.17, 0.12)]),
    ...chain('block', 'z', 'plate', [end(2.6, -0.6, -1.6, 0.09, 0.07), end(3.36, -2.5, -2.6, 0.07, 0.06)]),
    ...chain('block', 'x', 'plate', [end(3.5, -3.45, -3.7, 0.4, 0.08), end(3.5, -3.45, -2.1, 0.3, 0.08)]),
  ]),
];

const KINDS: Readonly<Record<ShipBreak, { readonly centre: Vec3; readonly reach: number; readonly solid: readonly Capsule[] }>> = {
  hull: { centre: [0, 0.1, 2], reach: 3.6, solid: [{ from: [0, 0.1, -3.9], to: [0, 0.1, 3.4], radius: 0.8 }, { from: [0, 0.1, 3.4], to: [0, -0.17, 9.8], radius: 0.4 }] },
  engines: { centre: [0, 0, -2], reach: 3.4, solid: [{ from: [-1.95, 0, -4.3], to: [-1.95, 0, 0.5], radius: 0.72 }, { from: [1.95, 0, -4.3], to: [1.95, 0, 0.5], radius: 0.72 }] },
  port: { centre: [4.6, 0, -2], reach: 4.2, solid: [{ from: [1, 0, -1.8], to: [8.2, 0, -2.5], radius: 0.5 }, { from: [8.45, 0, -4], to: [8.45, 0, 1.4], radius: 0.2 }] },
  starboard: { centre: [-4.6, 0, -2], reach: 4.2, solid: [{ from: [-1, 0, -1.8], to: [-8.2, 0, -2.5], radius: 0.5 }, { from: [-8.45, 0, -4], to: [-8.45, 0, 1.4], radius: 0.2 }] },
};

const MOUNTS: Readonly<Record<'one' | 'other', Readonly<Record<ShipBreak, { readonly shift: Vec3; readonly roll: number }>>>> = {
  one: {
    hull: { shift: [2.15, 0, -3.2], roll: -Math.PI / 2 },
    engines: { shift: [0, 1.62, -1.5], roll: 0 },
    port: { shift: [2.1, 0.3, -1.3], roll: 0.3 },
    starboard: { shift: [-2.1, 0.3, -1.3], roll: -0.3 },
  },
  other: {
    hull: { shift: [-2.15, 0, -3.2], roll: Math.PI / 2 },
    engines: { shift: [0, -1.5, -1.5], roll: Math.PI },
    port: { shift: [2.1, -0.3, -1.3], roll: -0.24 },
    starboard: { shift: [-2.1, -0.3, -1.3], roll: 0.24 },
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
  forged('core', core, 9, [{ from: [0, 0.4, -5.8], to: [0, 0.5, 7.6], radius: 1.25 }, { from: [0, -0.2, 7.6], to: [0, -0.4, 16], radius: 0.6 }]),
  forged('legs', legs, 5, []),
];

export const BROKEN_PIECES = broken.length;
export const CORE_PIECE = broken.length;
export const LEGS_PIECE = broken.length + 1;

const mounted = (from: 'one' | 'other', name: ShipBreak, point: Vec3): Vec3 => {
  const { shift, roll } = MOUNTS[from][name];
  const [x, y, z] = rolled(point, roll);
  return [x + shift[0], y + shift[1], z + shift[2]];
};

const enginesAt = (['one', 'other'] as const).flatMap((from) => SHIP_FLAMES.map((flame) => ({ at: mounted(from, 'engines', flame), wide: 0.5 })));

export const GREAT_FLAMES: readonly { readonly at: Vec3; readonly wide: number }[] = [...enginesAt, { at: GREAT_SHIP.heart, wide: 0.85 }];
export const GREAT_MUZZLES: readonly Vec3[] = [mounted('one', 'starboard', [-CANNON.x, CANNON.y, CANNON.to]), mounted('one', 'port', [CANNON.x, CANNON.y, CANNON.to])];

export interface GreatJoint {
  readonly pieces: readonly [number, number];
  readonly at: Vec3;
}

const pieceAt = (from: GreatPiece['from'], name: GreatPiece['name']): number => GREAT_PIECES.findIndex((piece) => piece.from === from && piece.name === name);
const onLeft = (side: 1 | -1): 'one' | 'other' => (side > 0 ? 'one' : 'other');
const SIDES = [1, -1] as const;

export const GREAT_JOINTS: readonly GreatJoint[] = [
  ...(['one', 'other'] as const).flatMap((from) => SIDES.flatMap((side): GreatJoint[] => {
    const upward = from === 'one' ? 1 : -1;
    const hull = pieceAt(onLeft(side), 'hull');
    return [
      { pieces: [hull, pieceAt(from, 'engines')], at: [side * 2.05, upward * 0.9, -4.2] },
      { pieces: [hull, pieceAt(from, side > 0 ? 'port' : 'starboard')], at: [side * 2.85, upward * 0.5, -3.1] },
    ];
  })),
  ...SIDES.map((side): GreatJoint => ({ pieces: [CORE_PIECE, pieceAt(onLeft(side), 'hull')], at: [side * 1.4, 0, -1] })),
  { pieces: [CORE_PIECE, LEGS_PIECE], at: [0, -0.9, 1.6] },
];
