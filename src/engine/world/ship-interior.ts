/** @central What is inside the great ship, prism by prism, in the ship's own metres. It comes in sections, so that whoever draws it can build what is looked at first and the rest after: `shell` is the plain room seen through the open hatch, the others are laid over it. `passage` is not a place aboard: it is the skin of the ship cut into its layers, plates, frames, pipes, cables and circuits, which the eye flies through on its way in. Paints, moving parts, lamps and what throws a shadow are listed here too. */
import type { Vec3 } from '../math/vec3.ts';
import { DECK } from './ship-deck.ts';
import { type Prism, prismChain, prismEnd as end, type PrismEnd, type PrismForm, withMirror } from './prism.ts';

export interface InteriorLook {
  readonly color: Vec3;
  readonly gloss: number;
  readonly pattern: 'plain' | 'panel' | 'tread' | 'brushed' | 'cloth' | 'cable' | 'circuit' | 'foil' | 'lamp' | 'crate' | 'jar' | 'buttons' | 'captions' | 'horizon' | 'engines' | 'radar' | 'systems' | 'telemetry';
  readonly glow?: number;
}

export const INTERIOR_PAINTS = {
  wall: { color: [0.36, 0.365, 0.35], gloss: 0.25, pattern: 'panel' },
  dark: { color: [0.085, 0.09, 0.095], gloss: 0.3, pattern: 'panel' },
  frame: { color: [0.17, 0.178, 0.18], gloss: 0.35, pattern: 'panel' },
  white: { color: [0.62, 0.61, 0.57], gloss: 0.35, pattern: 'panel' },
  hull: { color: [0.52, 0.5, 0.455], gloss: 0.3, pattern: 'panel' },
  floor: { color: [0.12, 0.124, 0.128], gloss: 0.35, pattern: 'tread' },
  steel: { color: [0.36, 0.36, 0.35], gloss: 0.8, pattern: 'brushed' },
  copper: { color: [0.55, 0.26, 0.12], gloss: 0.8, pattern: 'brushed' },
  black: { color: [0.022, 0.023, 0.025], gloss: 0.15, pattern: 'plain' },
  mark: { color: [0.62, 0.23, 0.028], gloss: 0.3, pattern: 'panel' },
  red: { color: [0.42, 0.035, 0.025], gloss: 0.5, pattern: 'plain' },
  leather: { color: [0.16, 0.078, 0.04], gloss: 0.3, pattern: 'cloth' },
  cloth: { color: [0.38, 0.31, 0.21], gloss: 0.05, pattern: 'cloth' },
  blanket: { color: [0.2, 0.062, 0.05], gloss: 0.05, pattern: 'cloth' },
  crate: { color: [0.24, 0.23, 0.14], gloss: 0.2, pattern: 'crate' },
  chest: { color: [0.09, 0.15, 0.19], gloss: 0.3, pattern: 'crate' },
  cable: { color: [0.035, 0.036, 0.04], gloss: 0.4, pattern: 'cable' },
  cableRed: { color: [0.36, 0.05, 0.035], gloss: 0.4, pattern: 'cable' },
  cableGold: { color: [0.5, 0.33, 0.06], gloss: 0.4, pattern: 'cable' },
  cableBlue: { color: [0.05, 0.14, 0.3], gloss: 0.4, pattern: 'cable' },
  circuit: { color: [0.012, 0.075, 0.045], gloss: 0.5, pattern: 'circuit' },
  foil: { color: [0.72, 0.46, 0.14], gloss: 0.9, pattern: 'foil' },
  lampWarm: { color: [1, 0.8, 0.55], gloss: 0, pattern: 'lamp', glow: 4 },
  lampCool: { color: [0.6, 0.85, 1], gloss: 0, pattern: 'lamp', glow: 3 },
  lampAmber: { color: [1, 0.42, 0.06], gloss: 0, pattern: 'lamp', glow: 2.2 },
  lampRed: { color: [1, 0.06, 0.03], gloss: 0, pattern: 'lamp', glow: 2 },
  reactor: { color: [0.16, 0.6, 1], gloss: 0, pattern: 'jar', glow: 3.2 },
  jarBlue: { color: [0.08, 0.5, 0.75], gloss: 0.9, pattern: 'jar', glow: 0.8 },
  jarGold: { color: [0.8, 0.45, 0.08], gloss: 0.9, pattern: 'jar', glow: 0.7 },
  jarGreen: { color: [0.15, 0.65, 0.25], gloss: 0.9, pattern: 'jar', glow: 0.7 },
  buttons: { color: [0.05, 0.053, 0.057], gloss: 0.3, pattern: 'buttons' },
  captions: { color: [0.03, 0.032, 0.035], gloss: 0.4, pattern: 'captions' },
  horizon: { color: [0.01, 0.012, 0.015], gloss: 0.7, pattern: 'horizon' },
  engines: { color: [0.01, 0.012, 0.015], gloss: 0.7, pattern: 'engines' },
  radar: { color: [0.01, 0.012, 0.015], gloss: 0.7, pattern: 'radar' },
  systems: { color: [0.01, 0.012, 0.015], gloss: 0.7, pattern: 'systems' },
  telemetry: { color: [0.01, 0.012, 0.015], gloss: 0.7, pattern: 'telemetry' },
} as const satisfies Record<string, InteriorLook>;

export type InteriorPaint = keyof typeof INTERIOR_PAINTS;
export const INTERIOR_MOVERS = ['fixed', 'ramp', 'slide', 'yoke', 'throttle', 'passage'] as const;
export type InteriorMover = (typeof INTERIOR_MOVERS)[number];
export const YOKE_AT: Vec3 = [0, 0.5, 6.62];
export const THROTTLE_AT: Vec3 = [0.72, 0.62, 6.42];
export const PASSAGE = { starts: -1.3, layers: [0, 0.75, 1.5, 2.2, 2.9, 3.5], ends: 4.4, opensFrom: 1.15, opensBy: 0.2, wide: 1.5 } as const;

type Shape = Prism<InteriorPaint>;
type Shapes = readonly Shape[];
type Moving = Partial<Record<InteriorMover, () => Shapes>>;

export const INTERIOR_SECTIONS = ['shell', 'panel', 'cockpit', 'consoles', 'stairs', 'fore', 'mid', 'aft', 'overhead', 'passage'] as const;
export type InteriorSection = (typeof INTERIOR_SECTIONS)[number];

const chain = (form: PrismForm, across: 'x' | 'z', paint: InteriorPaint, ends: readonly PrismEnd[]): Shapes => prismChain(form, across, paint, ends);
const box = (paint: InteriorPaint, x: number, y: number, z: number, wide: number, high: number, long: number): Shapes => chain('block', 'x', paint, [end(x, y, z - long, wide, high), end(x, y, z + long, wide, high)]);
const rod = (paint: InteriorPaint, from: Vec3, to: Vec3, radius: number, tip = radius): Shapes => chain('tube', Math.abs(to[0] - from[0]) > Math.abs(to[2] - from[2]) + Math.abs(to[1] - from[1]) ? 'z' : 'x', paint, [end(...from, radius), end(...to, tip)]);
const stood = (paint: InteriorPaint, x: number, y: number, z: number, radius: number, high: number, tip = radius): Shapes => rod(paint, [x, y, z], [x, y + high, z], radius, tip);

function draped(paint: InteriorPaint, from: Vec3, to: Vec3, sag: number, radius: number, pieces = 6): Shapes {
  const at = (share: number): Vec3 => [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share - sag * 4 * share * (1 - share), from[2] + (to[2] - from[2]) * share];
  return Array.from({ length: pieces }, (_, piece) => rod(paint, at(piece / pieces), at((piece + 1) / pieces), radius)).flat();
}

const LINING: readonly (readonly [x: number, y: number])[] = [[0.86, -0.78], [1.2, -0.48], [1.2, 0.22], [0.76, 0.56], [0.74, 0.95], [0.46, 1.18]];

const lined = (paint: InteriorPaint, first: number, from: number, to: number, thick: number, inward = 0, margin = 0): Shapes => {
  const [[ax, ay], [bx, by]] = [LINING[first]!, LINING[first + 1]!];
  const far = Math.hypot(bx - ax, by - ay);
  const [ux, uy] = [(bx - ax) / far, (by - ay) / far];
  const [nx, ny] = [-uy * inward, ux * inward];
  return withMirror(chain('block', 'z', paint, [end(ax + ux * margin + nx, ay + uy * margin + ny, (from + to) / 2, (to - from) / 2, thick), end(bx - ux * margin + nx, by - uy * margin + ny, (from + to) / 2, (to - from) / 2, thick)]));
};

const everyFace = [0, 1, 2, 3, 4] as const;

function shell(): Shapes {
  const { hatch, floor, aft } = DECK;
  return [
    ...everyFace.flatMap((face) => lined(face === 4 ? 'dark' : 'frame', face, aft - 0.02, 3.36, 0.02)),
    ...box('dark', 0, 1.2, (aft + 3.36) / 2, 0.5, 0.025, (3.38 - aft) / 2),
    ...box('floor', 0, floor - 0.05, (hatch.hinge + 3.4) / 2, 0.9, 0.05, (3.4 - hatch.hinge) / 2),
    ...withMirror([...box('steel', 0.84, floor - 0.16, (hatch.hinge + aft) / 2, 0.09, 0.17, (hatch.hinge - aft) / 2), ...box('mark', 0.79, floor + 0.004, (hatch.hinge + aft) / 2, 0.04, 0.008, (hatch.hinge - aft) / 2)]),
    ...box('dark', 0, floor - 0.2, hatch.hinge + 0.06, 0.8, 0.16, 0.05),
    ...box('frame', 0, 0.25, aft - 0.04, 1.26, 1.02, 0.04),
    ...box('dark', 0, floor + 0.02, (aft + hatch.hullEnds) / 2, 0.82, 0.03, (aft - hatch.hullEnds) / 2),
    ...chain('tube', 'x', 'steel', [end(0, 0.32, aft - 0.02, 0.42), end(0, 0.32, aft + 0.06, 0.38)]),
    ...chain('tube', 'x', 'reactor', [end(0, 0.32, aft, 0.3), end(0, 0.32, aft + 0.075, 0.29)]),
    ...withMirror(box('frame', 0.84, 0.25, 3.38, 0.42, 1.06, 0.04)),
    ...box('frame', 0, 1.5, 3.38, 1, 0.33, 0.04),
    ...withMirror([
      ...box('wall', 0.68, 0.35, 4.24, 0.03, 1.18, 0.85),
      ...chain('block', 'z', 'frame', [end(0.68, 1.5, 4.24, 0.85, 0.02), end(0.42, 1.9, 4.24, 0.85, 0.02)]),
      ...box('frame', 0.74, 1.05, 5.12, 0.36, 0.95, 0.04),
    ]),
    ...chain('block', 'x', 'dark', [end(0, 1.76, 3.36, 0.5, 0.02), end(0, 1.98, 5.12, 0.5, 0.02)]),
    ...box('dark', 0, -0.4, 3.42, 0.68, 0.42, 0.03),
    ...[-3.7, -0.9, 1.9].flatMap((z) => box('lampWarm', 0, 1.165, z, 0.1, 0.012, 0.42)),
    ...box('crate', -0.98, -0.28, -3.9, 0.2, 0.19, 0.34),
    ...box('chest', -0.98, -0.3, -3.1, 0.18, 0.17, 0.28),
    ...steps(),
  ];
}

function steps(): Shapes {
  const { from, tread, steps: count } = DECK.stairs;
  const rise = (DECK.cockpitFloor - DECK.floor) / count;
  return Array.from({ length: count }, (_, step) => {
    const top = DECK.floor + rise * (step + 1);
    const z = from + tread * step;
    const long = step === count - 1 ? 0.16 : tread / 2;
    return [...box('floor', 0, top - 0.02, z + long, 0.66, 0.02, long), ...box('dark', 0, top - rise / 2 - 0.02, z + 0.02, 0.66, rise / 2, 0.012), ...box('lampAmber', 0, top - 0.055, z + 0.005, 0.3, 0.008, 0.004)];
  }).flat();
}

function ramp(): Shapes {
  const { hinge, long, half } = DECK.hatch;
  const middle = hinge - long / 2;
  const cleats = Array.from({ length: 9 }, (_, cleat) => box('steel', 0, DECK.floor + 0.006, hinge - 0.25 - cleat * 0.32, half - 0.12, 0.008, 0.014)).flat();
  return [
    ...box('floor', 0, DECK.floor - 0.03, middle, half, 0.03, long / 2),
    ...box('dark', 0, DECK.floor - 0.11, middle, half - 0.05, 0.05, long / 2 - 0.02),
    ...box('hull', 0, DECK.floor - 0.21, middle, half, 0.05, long / 2),
    ...cleats,
    ...withMirror([
      ...box('steel', half - 0.03, DECK.floor + 0.03, middle, 0.03, 0.05, long / 2),
      ...box('lampAmber', half - 0.075, DECK.floor + 0.012, middle, 0.012, 0.008, long / 2 - 0.1),
      ...box('mark', half - 0.2, DECK.floor + 0.003, hinge - long + 0.12, 0.08, 0.004, 0.08),
    ]),
  ];
}

function slide(): Shapes {
  const { hinge, long, half } = DECK.hatch;
  const middle = hinge - long / 2;
  const cleats = Array.from({ length: 9 }, (_, cleat) => box('steel', 0, DECK.floor - 0.058, hinge - 0.3 - cleat * 0.32, half - 0.18, 0.008, 0.014)).flat();
  return [
    ...box('floor', 0, DECK.floor - 0.085, middle, half - 0.07, 0.025, long / 2),
    ...box('mark', 0, DECK.floor - 0.08, hinge - long + 0.03, half - 0.07, 0.03, 0.03),
    ...withMirror(box('steel', half - 0.1, DECK.floor - 0.06, middle, 0.025, 0.045, long / 2)),
    ...cleats,
  ];
}

const FACE = { from: [0, 0.7, 6.66], to: [0, 1.06, 7.06] } as const;
const FACE_LONG = Math.hypot(FACE.to[1] - FACE.from[1], FACE.to[2] - FACE.from[2]);
const FACE_UP: Vec3 = [0, (FACE.to[1] - FACE.from[1]) / FACE_LONG, (FACE.to[2] - FACE.from[2]) / FACE_LONG];
const FACE_OUT: Vec3 = [0, FACE_UP[2], -FACE_UP[1]];
const onFace = (across: number, over: number, out = 0): Vec3 => [across, FACE.from[1] + FACE_UP[1] * over + FACE_OUT[1] * out, FACE.from[2] + FACE_UP[2] * over + FACE_OUT[2] * out];
const laid = (paint: InteriorPaint, across: number, over: number, wide: number, high: number, out: number, thick: number): Shapes => chain('block', 'x', paint, [end(...onFace(across, over - high, out), wide, thick), end(...onFace(across, over + high, out), wide, thick)]);
const knobOnFace = (paint: InteriorPaint, across: number, over: number, radius: number, tall = 0.026): Shapes => [...rod('black', onFace(across, over, 0.01), onFace(across, over, 0.026), radius * 1.35), ...rod(paint, onFace(across, over, 0.02), onFace(across, over, 0.02 + tall), radius, radius * 0.86)];

const screen = (paint: InteriorPaint, across: number, over: number, wide: number, high: number): Shapes => [
  ...laid('black', across, over, wide + 0.022, high + 0.022, 0.024, 0.012),
  ...laid(paint, across, over, wide, high, 0.03, 0.009),
  ...[-1, 1].flatMap((side) => laid('frame', across, over + side * (high + 0.03), wide + 0.03, 0.007, 0.024, 0.02)),
  ...[-1, 1].flatMap((side) => laid('frame', across + side * (wide + 0.03), over, 0.007, high + 0.036, 0.024, 0.02)),
];

function panel(): Shapes {
  const between = [0.2, -0.2].flatMap((across) => [0.2, 0.27, 0.34, 0.41].flatMap((over, index) => knobOnFace(index % 2 === 0 ? 'steel' : 'dark', across, over, 0.013)));
  const switches = [0.54, 0.47, 0.4, 0.33, -0.33, -0.4, -0.47, -0.54].flatMap((across) => [...laid('steel', across, 0.055, 0.016, 0.022, 0.02, 0.006), ...rod('steel', onFace(across, 0.055, 0.02), onFace(across, 0.068, 0.062), 0.0045, 0.0065)]);
  const guarded = [0.62, -0.62].flatMap((across) => [...laid('red', across, 0.06, 0.02, 0.03, 0.03, 0.016), ...laid('mark', across, 0.06, 0.03, 0.04, 0.018, 0.004)]);
  return [
    ...laid('dark', 0, FACE_LONG / 2, 0.88, FACE_LONG / 2, 0, 0.016),
    ...screen('horizon', 0, 0.315, 0.15, 0.135),
    ...screen('engines', 0.385, 0.315, 0.14, 0.12),
    ...screen('radar', -0.385, 0.315, 0.14, 0.12),
    ...screen('systems', 0.7, 0.3, 0.1, 0.12),
    ...screen('telemetry', -0.7, 0.3, 0.1, 0.12),
    ...laid('captions', 0, 0.49, 0.2, 0.018, 0.02, 0.008),
    ...laid('captions', 0.4, 0.49, 0.15, 0.018, 0.02, 0.008),
    ...laid('captions', -0.4, 0.49, 0.15, 0.018, 0.02, 0.008),
    ...laid('buttons', 0, 0.105, 0.17, 0.042, 0.02, 0.008),
    ...laid('buttons', 0.44, 0.135, 0.15, 0.028, 0.02, 0.008),
    ...laid('buttons', -0.44, 0.135, 0.15, 0.028, 0.02, 0.008),
    ...laid('buttons', 0.72, 0.1, 0.07, 0.05, 0.02, 0.008),
    ...laid('buttons', -0.72, 0.1, 0.07, 0.05, 0.02, 0.008),
    ...between,
    ...switches,
    ...guarded,
    ...chain('hull', 'x', 'black', [end(0, 1.105, 6.93, 0.86, 0.022), end(0, 1.125, 7.02, 0.9, 0.04), end(0, 1.1, 7.2, 0.88, 0.035)]),
    ...chain('block', 'x', 'black', [end(0, 1.085, 7.15, 0.88, 0.02), end(0, 0.66, 8.95, 0.44, 0.02)]),
    ...laid('lampCool', 0, 0.528, 0.8, 0.003, 0.02, 0.004),
    ...chain('tube', 'x', 'black', [end(0.3, 1.18, 7.02, 0.035), end(0.3, 1.18, 7.1, 0.03)]),
    ...chain('tube', 'x', 'jarGold', [end(0.3, 1.18, 7.015, 0.027), end(0.3, 1.18, 7.03, 0.027)]),
    ...box('black', 0.3, 1.145, 7.06, 0.012, 0.02, 0.02),
    ...withMirror([...rod('steel', [0.62, 1.13, 6.95], [0.62, 1.2, 6.98], 0.008), ...rod('steel', [0.82, 1.13, 6.95], [0.82, 1.2, 6.98], 0.008), ...rod('steel', [0.61, 1.2, 6.98], [0.83, 1.2, 6.98], 0.011)]),
    ...box('black', 0, 0.42, 6.86, 0.86, 0.3, 0.16),
  ];
}

const WINDOWS: readonly PrismEnd[] = [end(0, 1.02, 9, 0.5, 0.42), end(0, 1.1, 7.4, 0.92, 0.88), end(0, 1.1, 5.17, 1, 0.98)];
const paneCorner = ({ at: [x, y, z], half: [wide, high] }: PrismEnd, corner: number): Vec3 => {
  const angle = ((corner + 0.5) * Math.PI) / 4;
  const reach = 0.985 / Math.cos(Math.PI / 8);
  return [x + Math.cos(angle) * reach * wide, y + Math.sin(angle) * reach * high, z];
};
const strut = (across: 'x' | 'z', from: Vec3, to: Vec3, half: number, paint: InteriorPaint = 'frame'): Shapes => chain('block', across, paint, [end(...from, half), end(...to, half)]);

function cockpit(): Shapes {
  const hoops = WINDOWS.flatMap((window) => [7, 0, 1, 2, 3].flatMap((corner) => strut('z', paneCorner(window, corner), paneCorner(window, (corner + 1) % 8), 0.042)));
  const rails = WINDOWS.slice(1).flatMap((window, index) => [0, 1, 2, 3, 4, 7].flatMap((corner) => strut('x', paneCorner(WINDOWS[index]!, corner), paneCorner(window, corner), 0.04)));
  return [
    ...hoops,
    ...rails,
    ...box('floor', 0, DECK.cockpitFloor - 0.03, 5.95, 0.7, 0.03, 0.95),
    ...withMirror([
      ...box('frame', 0.98, 0.45, 6.1, 0.025, 0.3, 1),
      ...chain('block', 'x', 'frame', [end(0.955, 0.42, 7.05, 0.03, 0.33), end(0.5, 0.4, 8.95, 0.03, 0.27)]),
      ...chain('block', 'z', 'steel', [end(0.955, 0.735, 6.05, 0.9, 0.02), end(0.985, 0.75, 6.05, 0.9, 0.02)]),
      ...rod('steel', [0.95, 1.52, 5.4], [0.9, 1.5, 6.5], 0.014),
      ...box('steel', 0.3, 0.215, 6.55, 0.07, 0.012, 0.12),
      ...box('black', 0.3, 0.27, 6.62, 0.06, 0.05, 0.012),
    ]),
    ...seat(),
    ...withMirror([...box('dark', 0.72, 1.35, 5.18, 0.2, 0.3, 0.025), ...box('buttons', 0.72, 1.47, 5.21, 0.14, 0.1, 0.012), ...box('captions', 0.72, 1.25, 5.21, 0.14, 0.05, 0.012)]),
    ...stood('red', -0.55, 0.78, 5.25, 0.05, 0.3),
    ...stood('black', -0.55, 1.08, 5.25, 0.025, 0.06),
  ];
}

function seat(): Shapes {
  return [
    ...chain('hull', 'x', 'leather', [end(0, 0.62, 5.7, 0.25, 0.07), end(0, 0.64, 6.05, 0.27, 0.075), end(0, 0.63, 6.24, 0.25, 0.05)]),
    ...chain('hull', 'x', 'leather', [end(0, 0.66, 5.68, 0.24, 0.07), end(0, 1.05, 5.62, 0.26, 0.075), end(0, 1.34, 5.57, 0.2, 0.06)]),
    ...chain('hull', 'x', 'leather', [end(0, 1.4, 5.57, 0.13, 0.05), end(0, 1.6, 5.56, 0.12, 0.05)]),
    ...chain('block', 'x', 'frame', [end(0, 0.5, 5.52, 0.27, 0.035), end(0, 1.38, 5.47, 0.2, 0.03)]),
    ...box('frame', 0, 0.5, 5.92, 0.24, 0.05, 0.3),
    ...stood('steel', 0, 0.2, 5.9, 0.09, 0.28),
    ...box('dark', 0, 0.22, 5.9, 0.26, 0.02, 0.34),
    ...withMirror([
      ...chain('hull', 'x', 'black', [end(0.31, 0.86, 5.7, 0.035, 0.022), end(0.31, 0.88, 6.08, 0.035, 0.025)]),
      ...box('frame', 0.31, 0.7, 5.74, 0.018, 0.15, 0.03),
      ...chain('block', 'x', 'mark', [end(0.1, 0.75, 5.755, 0.022, 0.005), end(0.09, 1.3, 5.645, 0.022, 0.005)]),
    ]),
    ...box('steel', 0, 0.76, 5.78, 0.035, 0.03, 0.012),
  ];
}

function yoke(): Shapes {
  const [, y, z] = YOKE_AT;
  return [
    ...rod('black', [0, y - 0.3, z + 0.02], [0, y + 0.36, z - 0.1], 0.03, 0.026),
    ...box('dark', 0, y + 0.38, z - 0.11, 0.06, 0.045, 0.035),
    ...box('captions', 0, y + 0.385, z - 0.148, 0.035, 0.025, 0.004),
    ...withMirror([
      ...rod('dark', [0.04, y + 0.38, z - 0.11], [0.17, y + 0.36, z - 0.11], 0.018),
      ...rod('black', [0.17, y + 0.34, z - 0.11], [0.185, y + 0.5, z - 0.13], 0.02, 0.022),
      ...box('red', 0.183, y + 0.51, z - 0.14, 0.008, 0.008, 0.012),
    ]),
  ];
}

function consoles(): Shapes {
  const dials = [5.45, 5.55, 5.65].flatMap((z) => [0.66, 0.74, 0.82].flatMap((x) => [...stood('black', x, 0.72, z, 0.02, 0.012), ...stood('steel', x, 0.73, z, 0.013, 0.022, 0.011)]));
  return [
    ...withMirror([
      ...box('dark', 0.75, 0.45, 6.05, 0.2, 0.26, 0.85),
      ...box('buttons', 0.74, 0.715, 5.92, 0.14, 0.012, 0.16),
      ...box('captions', 0.74, 0.715, 6.14, 0.14, 0.012, 0.035),
      ...box('steel', 0.545, 0.5, 6.05, 0.006, 0.012, 0.8),
      ...dials,
    ]),
    ...box('frame', 0.72, 0.735, 6.42, 0.09, 0.03, 0.16),
    ...box('lampAmber', 0.625, 0.768, 6.42, 0.004, 0.003, 0.14),
    ...screen2('radar', -0.74, 0.725, 6.42, 0.11, 0.15),
    ...draped('cableRed', [0.56, 0.6, 5.3], [0.56, 0.62, 6.7], 0.12, 0.01),
    ...draped('cable', [-0.56, 0.62, 5.25], [-0.56, 0.6, 6.7], 0.16, 0.013),
    ...draped('cableGold', [-0.555, 0.55, 5.3], [-0.555, 0.58, 6.7], 0.1, 0.008),
  ];
}

const screen2 = (paint: InteriorPaint, x: number, y: number, z: number, wide: number, long: number): Shapes => [...box('black', x, y - 0.004, z, wide + 0.015, 0.01, long + 0.015), ...box(paint, x, y, z, wide, 0.01, long)];

function throttle(): Shapes {
  const [x, y, z] = THROTTLE_AT;
  return [-0.035, 0.035].flatMap((aside) => [...rod('steel', [x + aside, y, z], [x + aside, y + 0.26, z], 0.009), ...chain('hull', 'x', aside > 0 ? 'mark' : 'black', [end(x + aside, y + 0.27, z - 0.03, 0.026, 0.024), end(x + aside, y + 0.27, z + 0.03, 0.026, 0.02)])]);
}

function overhead(): Shapes {
  const toggles = [5.72, 5.84, 5.96, 6.08].flatMap((z) => [-0.18, -0.06, 0.06, 0.18].flatMap((x) => [...box('steel', x, 1.852, z, 0.016, 0.004, 0.02), ...rod('steel', [x, 1.852, z], [x, 1.818, z + 0.01], 0.005, 0.007)]));
  return [
    ...chain('hull', 'x', 'dark', [end(0, 1.92, 5.3, 0.26, 0.06), end(0, 1.91, 6.45, 0.27, 0.055), end(0, 1.92, 6.6, 0.2, 0.03)]),
    ...toggles,
    ...box('buttons', 0, 1.858, 6.28, 0.2, 0.008, 0.09),
    ...box('captions', 0, 1.858, 6.42, 0.2, 0.008, 0.03),
    ...box('lampRed', 0, 1.856, 5.5, 0.1, 0.006, 0.03),
    ...withMirror([...rod('steel', [0.32, 1.86, 5.35], [0.32, 1.86, 6.3], 0.012), ...rod('steel', [0.32, 1.86, 5.4], [0.3, 1.94, 5.4], 0.008), ...rod('steel', [0.32, 1.86, 6.25], [0.3, 1.94, 6.25], 0.008)]),
  ];
}

const RIBS = [-4.9, -3.95, -3, -2.05, -1.1, -0.15, 0.8, 1.75, 2.7, 3.28] as const;

function bay(from: number, to: number): Shapes {
  const ribs = RIBS.filter((z) => z >= from && z < to);
  return ribs.flatMap((z) => {
    const next = RIBS.find((other) => other > z + 0.01);
    const frames = everyFace.flatMap((face) => lined('dark', face, z - 0.045, z + 0.045, 0.045));
    if (next === undefined) return frames;
    const plates = [0, 1, 2, 3].flatMap((face) => lined('wall', face, z + 0.07, next - 0.07, 0.014, 0.03, 0.03));
    return [...frames, ...plates, ...withMirror(box('lampAmber', 0.8, DECK.floor + 0.03, (z + next) / 2, 0.006, 0.01, (next - z) / 2 - 0.2))];
  });
}

const overheadRuns = (from: number, to: number): Shapes => withMirror([
  ...rod('steel', [0.4, 1.06, from], [0.4, 1.06, to], 0.016),
  ...rod('copper', [0.56, 1.05, from], [0.56, 1.05, to], 0.024),
  ...rod('cable', [0.63, 0.98, from], [0.63, 0.98, to], 0.03),
  ...rod('cableGold', [0.69, 0.9, from], [0.69, 0.9, to], 0.012),
  ...RIBS.filter((z) => z >= from && z < to).flatMap((z) => [...box('steel', 0.4, 1.12, z, 0.012, 0.06, 0.012), ...box('steel', 0.6, 1.02, z + 0.2, 0.09, 0.012, 0.02)]),
]);

function stairs(): Shapes {
  return [
    ...withMirror([
      ...[0.1, 0.62, 1.14].flatMap((y) => box('white', 0.645, y, 4.24, 0.012, 0.23, 0.72)),
      ...rod('steel', [0.56, 0.12, 3.5], [0.56, 1.1, 4.95], 0.018),
      ...rod('steel', [0.56, 0.12, 3.5], [0.64, 0.12, 3.5], 0.01),
      ...rod('steel', [0.56, 1.1, 4.95], [0.64, 1.1, 4.95], 0.01),
      ...box('mark', 0.43, 0.2, 3.32, 0.02, 0.96, 0.02),
      ...box('dark', 0.44, 1.05, 5.07, 0.05, 0.9, 0.03),
    ]),
    ...box('mark', 0, 1.15, 3.32, 0.45, 0.02, 0.02),
    ...box('lampWarm', 0, 1.82, 4.1, 0.08, 0.012, 0.2),
    ...box('captions', 0, 1.225, 3.325, 0.16, 0.035, 0.012),
    ...draped('cable', [0.62, 1.5, 3.5], [0.62, 1.52, 5], 0.05, 0.014),
    ...draped('cableBlue', [-0.62, 1.48, 3.5], [-0.62, 1.52, 5], 0.07, 0.012),
  ];
}

function fore(): Shapes {
  return [
    ...bay(0.8, 3.4),
    ...overheadRuns(0.8, 3.3),
    ...box('floor', 0, DECK.floor + 0.004, 2, 0.34, 0.006, 0.5),
    ...box('steel', 0, DECK.floor + 0.012, 1.62, 0.07, 0.006, 0.02),
    ...box('dark', 0.96, -0.35, 2.05, 0.2, 0.32, 0.62),
    ...box('steel', 0.95, -0.015, 2.05, 0.22, 0.015, 0.64),
    ...[1.65, 2.05, 2.45].flatMap((z) => [...box('frame', 0.752, -0.32, z, 0.01, 0.25, 0.17), ...box('steel', 0.738, -0.16, z, 0.006, 0.01, 0.06)]),
    ...stood('black', 0.95, 0, 1.75, 0.09, 0.02),
    ...stood('copper', 0.95, 0.02, 1.75, 0.075, 0.12, 0.05),
    ...stood('black', 0.95, 0.14, 1.75, 0.018, 0.025),
    ...rod('copper', [0.89, 0.07, 1.75], [0.83, 0.12, 1.75], 0.014, 0.008),
    ...[2.1, 2.22].flatMap((z) => stood('white', 0.86, 0, z, 0.033, 0.08, 0.036)),
    ...stood('jarGreen', 1, 0, 2.38, 0.05, 0.17),
    ...stood('steel', 1, 0.17, 2.38, 0.052, 0.02),
    ...box('dark', 0.9, 0.36, 2.1, 0.1, 0.012, 0.5),
    ...[1.75, 1.88, 2.01, 2.3, 2.42].flatMap((z, index) => stood(index % 2 === 0 ? 'cloth' : 'chest', 0.88, 0.372, z, 0.05, 0.12)),
    ...box('lampCool', 0.86, 0.342, 2.1, 0.02, 0.006, 0.35),
    ...box('crate', -0.97, -0.3, 1.35, 0.21, 0.26, 0.3),
    ...box('chest', -0.98, 0.07, 1.33, 0.17, 0.11, 0.24),
    ...stood('mark', -0.95, -0.56, 1.95, 0.17, 0.48),
    ...stood('steel', -0.95, -0.44, 1.95, 0.175, 0.03),
    ...stood('steel', -0.95, -0.2, 1.95, 0.175, 0.03),
    ...stood('dark', -0.95, -0.56, 2.35, 0.17, 0.48),
    ...stood('steel', -0.95, -0.44, 2.35, 0.175, 0.03),
    ...stood('steel', -0.95, -0.2, 2.35, 0.175, 0.03),
    ...box('steel', -1.02, 0.1, 2.15, 0.012, 0.02, 0.45),
    ...box('white', -0.83, 0.42, 2.95, 0.07, 0.12, 0.15),
    ...box('red', -0.756, 0.42, 2.95, 0.004, 0.015, 0.05),
    ...box('red', -0.756, 0.42, 2.95, 0.004, 0.05, 0.015),
    ...stood('red', -0.95, -0.35, 2.95, 0.07, 0.42),
    ...stood('black', -0.95, 0.07, 2.95, 0.03, 0.09, 0.022),
    ...rod('black', [-0.95, 0.12, 2.95], [-0.87, -0.05, 2.97], 0.012),
    ...coat(-0.74, 2.45),
    ...helmet(-0.92, 0.27, 1.32),
  ];
}

function coat(x: number, z: number): Shapes {
  return [
    ...rod('steel', [x - 0.03, 0.86, z], [x + 0.05, 0.86, z], 0.008),
    ...chain('hull', 'z', 'cloth', [end(x + 0.04, 0.84, z, 0.05, 0.025), end(x + 0.03, 0.74, z, 0.17, 0.045), end(x + 0.03, 0.3, z, 0.15, 0.04), end(x + 0.02, 0.02, z, 0.18, 0.045)]),
    ...chain('hull', 'z', 'leather', [end(x + 0.075, 0.72, z - 0.1, 0.02, 0.012), end(x + 0.08, 0.32, z + 0.09, 0.02, 0.012)]),
  ];
}

function helmet(x: number, y: number, z: number): Shapes {
  return [
    ...chain('hull', 'x', 'white', [end(x, y - 0.085, z, 0.1, 0.12), end(x, y + 0.03, z, 0.105, 0.125), end(x, y + 0.08, z - 0.01, 0.06, 0.075)]),
    ...box('black', x + 0.09, y + 0.005, z, 0.02, 0.028, 0.075),
    ...box('mark', x, y + 0.045, z, 0.108, 0.008, 0.02),
  ];
}

function mid(): Shapes {
  const tools = [-1.45, -1.32, -1.2, -1.05].flatMap((z, index) => [...box(index % 2 === 0 ? 'red' : 'black', -0.82, 0.46, z, 0.02, 0.06, 0.018), ...box('steel', -0.86, 0.34, z, 0.01, 0.07, 0.01)]);
  const jar = (z: number, paint: InteriorPaint): Shapes => [...stood('dark', -0.96, -0.09, z, 0.08, 0.03), ...stood(paint, -0.96, -0.06, z, 0.065, 0.22), ...stood('steel', -0.96, 0.16, z, 0.075, 0.035)];
  return [
    ...bay(-2, 0.8),
    ...overheadRuns(-2, 0.8),
    ...box('dark', 0.98, -0.62, -0.75, 0.2, 0.1, 1),
    ...chain('hull', 'x', 'cloth', [end(0.98, -0.43, -1.72, 0.2, 0.07), end(0.98, -0.43, 0.22, 0.2, 0.07)]),
    ...chain('hull', 'x', 'white', [end(0.98, -0.33, -1.68, 0.16, 0.035), end(0.98, -0.32, -1.4, 0.17, 0.05)]),
    ...chain('hull', 'x', 'blanket', [end(0.98, -0.38, -1.1, 0.215, 0.06), end(0.98, -0.37, 0.05, 0.22, 0.065), end(0.98, -0.41, 0.24, 0.215, 0.05)]),
    ...box('blanket', 0.77, -0.5, -0.4, 0.012, 0.09, 0.5),
    ...box('steel', 0.79, -0.36, 0.3, 0.015, 0.18, 0.015),
    ...rod('steel', [1.1, 0.1, -1.6], [0.98, 0.14, -1.55], 0.01),
    ...box('lampWarm', 0.96, 0.13, -1.55, 0.035, 0.01, 0.05),
    ...box('dark', 0.88, 0.36, -0.6, 0.1, 0.012, 0.85),
    ...[-1.3, -0.95, -0.5, -0.1].flatMap((z, index) => box(index % 2 === 0 ? 'crate' : 'leather', 0.87, 0.45, z, 0.075, 0.075, 0.12)),
    ...rod('steel', [0.79, 0.43, -1.45], [0.79, 0.43, 0.2], 0.007),
    ...box('dark', -0.96, -0.38, -0.55, 0.2, 0.24, 0.95),
    ...box('steel', -0.95, -0.115, -0.55, 0.23, 0.02, 1),
    ...[-1.2, -0.75, -0.3, 0.15].flatMap((z) => [...box('frame', -0.75, -0.26, z, 0.012, 0.09, 0.19), ...box('steel', -0.735, -0.26, z, 0.006, 0.01, 0.07), ...box('frame', -0.75, -0.48, z, 0.012, 0.11, 0.19), ...box('steel', -0.735, -0.48, z, 0.006, 0.01, 0.07)]),
    ...jar(-0.1, 'jarBlue'),
    ...jar(0.1, 'jarGold'),
    ...jar(0.3, 'jarGreen'),
    ...box('dark', -0.88, 0.42, -1.25, 0.012, 0.13, 0.3),
    ...tools,
    ...box('steel', -0.9, -0.05, -1.3, 0.05, 0.045, 0.07),
    ...box('steel', -0.83, -0.02, -1.3, 0.02, 0.05, 0.06),
    ...rod('steel', [-0.8, -0.04, -1.36], [-0.8, -0.04, -1.24], 0.006),
    ...stood('black', -1.05, -0.09, -0.8, 0.05, 0.015),
    ...rod('steel', [-1.05, -0.08, -0.8], [-1.06, 0.2, -0.72], 0.008),
    ...rod('steel', [-1.06, 0.2, -0.72], [-0.92, 0.26, -0.62], 0.008),
    ...rod('mark', [-0.92, 0.27, -0.62], [-0.9, 0.2, -0.6], 0.025, 0.05),
    ...rod('lampWarm', [-0.902, 0.206, -0.602], [-0.899, 0.196, -0.599], 0.04),
    ...screen2('telemetry', -0.9, -0.09, -0.62, 0.09, 0.07),
    ...draped('cableRed', [-0.86, -0.09, -0.52], [-0.99, -0.07, -0.22], -0.02, 0.006),
    ...box('floor', 0, DECK.floor + 0.004, -0.6, 0.34, 0.006, 0.9),
    ...box('crate', -0.8, 0.8, 0.35, 0.06, 0.1, 0.25),
  ];
}

function aft(): Shapes {
  const perch = (z: number): Shapes => [
    ...chain('hull', 'x', 'leather', [end(0.98, -0.32, z - 0.2, 0.18, 0.04), end(0.98, -0.32, z + 0.2, 0.18, 0.04)]),
    ...chain('hull', 'z', 'leather', [end(1.15, -0.25, z, 0.2, 0.035), end(1.14, 0.16, z, 0.18, 0.03)]),
    ...box('steel', 0.82, -0.36, z, 0.012, 0.015, 0.2),
    ...rod('steel', [0.84, -0.37, z], [1.1, -0.55, z], 0.012),
    ...[-0.09, 0.09].flatMap((aside) => chain('block', 'z', 'mark', [end(1.105, 0.2, z + aside, 0.018, 0.005), end(1.1, -0.27, z + aside * 0.6, 0.018, 0.005)])),
    ...box('steel', 1.09, -0.12, z, 0.01, 0.025, 0.03),
  ];
  return [
    ...bay(-5, -2),
    ...overheadRuns(-5, -2),
    ...perch(-4.3),
    ...perch(-3.75),
    ...perch(-3.2),
    ...box('steel', -0.98, -0.49, -3.5, 0.2, 0.02, 0.85),
    ...[-3.9, -3.1].flatMap((z) => [...box('mark', -0.98, -0.09, z, 0.205, 0.006, 0.03), ...box('mark', -0.775, -0.28, z, 0.006, 0.2, 0.03)]),
    ...box('dark', -0.81, 0.4, -2.35, 0.05, 0.13, 0.14),
    ...box('captions', -0.758, 0.47, -2.35, 0.006, 0.03, 0.1),
    ...box('buttons', -0.758, 0.37, -2.35, 0.006, 0.05, 0.1),
    ...rod('red', [-0.75, 0.3, -2.2], [-0.69, 0.42, -2.2], 0.012, 0.018),
    ...withMirror([
      ...rod('steel', [0.82, 0.1, -2.15], [0.82, -0.5, -3.1], 0.035),
      ...rod('black', [0.82, 0.16, -2.05], [0.82, -0.12, -2.5], 0.05),
      ...box('dark', 0.82, 0.18, -2.02, 0.05, 0.07, 0.07),
      ...box('lampRed', 0.72, 0.99, -4.6, 0.03, 0.03, 0.05),
      ...rod('copper', [0.62, -0.1, -5], [0.62, 0.85, -5], 0.04),
      ...rod('cable', [0.52, 0.72, -5], [1.1, 0.5, -5], 0.03),
      ...box('frame', 0.78, 0.2, -5, 0.1, 0.2, 0.04),
      ...box('captions', 0.78, 0.2, -4.955, 0.07, 0.05, 0.006),
    ]),
    ...Array.from({ length: 10 }, (_, bolt) => {
      const angle = (bolt * Math.PI) / 5;
      return rod('steel', [Math.cos(angle) * 0.36, 0.32 + Math.sin(angle) * 0.36, -5], [Math.cos(angle) * 0.36, 0.32 + Math.sin(angle) * 0.36, -4.975], 0.018);
    }).flat(),
    ...draped('cableGold', [-0.6, 0.98, -4.9], [-0.6, 0.98, -2.2], 0.16, 0.014, 8),
  ];
}

const scatter = (index: number, salt: number): number => {
  const mixed = Math.sin(index * 12.9898 + salt * 78.233) * 43758.5453;
  return mixed - Math.floor(mixed);
};

const backed = (paint: InteriorPaint, z: number): Shapes => box(paint, 0, 0, z, 5, 3.4, 0.02);

function passage(): Shapes {
  const [plates, frames, pipes, cables, boards, lining] = PASSAGE.layers;
  const tiled = (paints: readonly InteriorPaint[], z: number, wide: number, high: number, gap: number, thick: number): Shapes =>
    Array.from({ length: 35 }, (_, index) => {
      const [column, row] = [(index % 7) - 3, Math.floor(index / 7) - 2];
      return box(paints[Math.floor(scatter(index, 1) * paints.length)]!, (column + (row % 2) * 0.5) * wide, row * high, z + scatter(index, 2) * 0.03, wide / 2 - gap, high / 2 - gap, thick);
    }).flat();
  const loom = (index: number): Shapes => {
    const paint = (['cable', 'cableRed', 'cableGold', 'cableBlue', 'cable'] as const)[index % 5]!;
    const at = (scatter(index, 3) - 0.5) * 3.2;
    const z = cables + (scatter(index, 4) - 0.6) * 0.24;
    const radius = 0.018 + 0.035 * scatter(index, 5);
    const lean = (scatter(index, 6) - 0.5) * 0.9;
    return index % 3 === 0 ? draped(paint, [at, -2, z], [at + lean, 2, z], 0.02, radius, 4) : draped(paint, [-3.2, at * 0.6, z], [3.2, at * 0.6 + lean, z], 0.12 * scatter(index, 7), radius, 8);
  };
  const chip = (index: number): Shapes => {
    const [x, y] = [(scatter(index, 8) - 0.5) * 3.4, (scatter(index, 9) - 0.5) * 2];
    const [wide, high] = [0.03 + 0.08 * scatter(index, 10), 0.03 + 0.06 * scatter(index, 11)];
    return index % 6 === 0 ? rod(index % 12 === 0 ? 'copper' : 'cableBlue', [x, y, boards - 0.09], [x, y, boards], 0.035) : [...box('black', x, y, boards - 0.045, wide, high, 0.018), ...box('steel', x, y, boards - 0.032, wide + 0.012, high * 0.8, 0.004)];
  };
  return [
    ...tiled(['hull', 'hull', 'hull', 'white', 'dark'], plates, 1.1, 0.72, 0.008, 0.03),
    ...backed('dark', plates + 0.07),
    ...[-2.2, -1.1, 0, 1.1, 2.2].flatMap((x) => [...box('steel', x, 0, frames - 0.05, 0.06, 3, 0.02), ...box('frame', x, 0, frames, 0.02, 3, 0.06)]),
    ...[-1.2, -0.4, 0.4, 1.2].flatMap((y) => box('steel', 0, y, frames - 0.02, 4, 0.04, 0.025)),
    ...tiled(['foil'], frames + 0.09, 1.1, 0.8, 0.012, 0.03),
    ...backed('dark', frames + 0.16),
    ...Array.from({ length: 13 }, (_, index) => rod(index % 3 === 0 ? 'copper' : index % 3 === 1 ? 'steel' : 'mark', [-4, (index - 6) * 0.21, pipes - 0.12 * (index % 2)], [4, (index - 6) * 0.21 + 0.1 * (index % 2), pipes - 0.12 * (index % 2)], 0.035 + 0.045 * scatter(index, 12))).flat(),
    ...[-1.5, -0.45, 0.6, 1.65].flatMap((x) => [...rod('steel', [x, -2.4, pipes - 0.2], [x, 2.4, pipes - 0.2], 0.05), ...rod('dark', [x, 0.16, pipes - 0.2], [x, 0.36, pipes - 0.2], 0.075)]),
    ...backed('frame', pipes + 0.14),
    ...Array.from({ length: 40 }, (_, index) => loom(index)).flat(),
    ...backed('black', cables + 0.14),
    ...tiled(['circuit'], boards, 0.9, 0.6, 0.014, 0.008),
    ...Array.from({ length: 64 }, (_, index) => chip(index)).flat(),
    ...backed('dark', boards + 0.06),
    ...tiled(['wall', 'wall', 'white'], lining, 1.1, 0.8, 0.012, 0.02),
    ...backed('dark', lining + 0.05),
  ];
}

const FIXED: Readonly<Record<InteriorSection, () => Shapes>> = { shell, panel, cockpit, consoles, stairs, fore, mid, aft, overhead, passage: () => [] };
const MOVING: Readonly<Partial<Record<InteriorSection, Moving>>> = { shell: { ramp, slide }, panel: { yoke }, consoles: { throttle }, passage: { passage } };

const SECTION_MIDDLES: Readonly<Record<Exclude<InteriorSection, 'shell' | 'passage'>, Vec3>> = {
  panel: [0, 1.2, 6.9],
  cockpit: [0, 1.3, 7.1],
  consoles: [0, 0.7, 6.1],
  overhead: [0, 1.9, 6],
  stairs: [0, 0.5, 4.2],
  fore: [0, 0, 2.1],
  mid: [0, 0, -0.6],
  aft: [0, 0, -3.5],
};

export interface InteriorShape extends Shape {
  readonly mover: InteriorMover;
}

export function* interiorShapes(section: InteriorSection): Generator<undefined, readonly InteriorShape[], undefined> {
  const shapes: InteriorShape[] = FIXED[section]().map((shape) => ({ ...shape, mover: 'fixed' }));
  for (const [mover, build] of Object.entries(MOVING[section] ?? {}) as [InteriorMover, () => Shapes][]) {
    yield;
    shapes.push(...build().map((shape) => ({ ...shape, mover })));
  }
  return shapes;
}

export function inOrderOfSight(eye: Vec3, looking: Vec3): readonly InteriorSection[] {
  const far = ([x, y, z]: Vec3): number => {
    const away: Vec3 = [x - eye[0], y - eye[1], z - eye[2]];
    const metres = Math.hypot(...away) || 1;
    const ahead = (away[0] * looking[0] + away[1] * looking[1] + away[2] * looking[2]) / metres;
    return metres * (1.6 - ahead);
  };
  return (Object.entries(SECTION_MIDDLES) as [InteriorSection, Vec3][]).sort(([, one], [, other]) => far(one) - far(other)).map(([name]) => name);
}

export interface InteriorLamp {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly color: Vec3;
  readonly power: number;
}

export const INTERIOR_LAMPS: readonly InteriorLamp[] = [
  { from: [0, 1.1, -4.1], to: [0, 1.1, -3.3], color: [1, 0.8, 0.56], power: 0.55 },
  { from: [0, 1.1, -1.3], to: [0, 1.1, -0.5], color: [1, 0.8, 0.56], power: 0.55 },
  { from: [0, 1.1, 1.5], to: [0, 1.1, 2.3], color: [1, 0.8, 0.56], power: 0.55 },
  { from: [0, 1.74, 3.9], to: [0, 1.76, 4.3], color: [1, 0.82, 0.6], power: 0.35 },
  { from: [-0.5, 1.12, 6.78], to: [0.5, 1.12, 6.78], color: [0.45, 0.8, 1], power: 0.075 },
  { from: [0, 1.8, 5.45], to: [0, 1.8, 5.55], color: [1, 0.42, 0.22], power: 0.03 },
  { from: [0, 0.32, -4.85], to: [0, 0.32, -4.85], color: [0.2, 0.6, 1], power: 0.16 },
  { from: [0.8, 0.28, 2.1], to: [0.8, 0.28, 2.1], color: [0.6, 0.85, 1], power: 0.05 },
  { from: [-0.88, 0.15, -0.58], to: [-0.88, 0.15, -0.58], color: [1, 0.76, 0.45], power: 0.05 },
  { from: [-0.84, 0.03, 0.1], to: [-0.84, 0.03, 0.1], color: [0.5, 0.65, 0.5], power: 0.02 },
];

export const INTERIOR_BLOCKERS: readonly (readonly [least: Vec3, most: Vec3])[] = [
  [[0.44, -0.8, 3.35], [1.3, 1.3, 3.41]],
  [[-1.3, -0.8, 3.35], [-0.44, 1.3, 3.41]],
  [[0.45, 0.1, 5.09], [1.1, 2, 5.15]],
  [[-1.1, 0.1, 5.09], [-0.45, 2, 5.15]],
  [[-0.24, 0.6, 5.5], [0.24, 1.58, 5.68]],
  [[-0.25, 0.44, 5.55], [0.25, 0.66, 6.2]],
  [[0.75, -0.76, 1.43], [1.18, -0.02, 2.67]],
  [[-1.17, -0.56, 1.05], [-0.76, 0.17, 1.65]],
  [[-1.11, -0.56, 1.8], [-0.79, -0.1, 2.5]],
  [[0.78, -0.72, -1.72], [1.18, -0.36, 0.24]],
  [[-1.17, -0.62, -1.5], [-0.74, -0.12, 0.42]],
  [[-1.18, -0.48, -4.24], [-0.78, -0.1, -2.82]],
  [[0.8, -0.37, -4.5], [1.18, -0.28, -3]],
  [[0.78, 0.35, -1.45], [0.98, 0.52, 0.25]],
];
