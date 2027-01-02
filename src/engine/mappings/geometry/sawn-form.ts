/** @central The worn shape of anything sawn or hewn, such as a plank, a beam, a post or a seat, and of laid rope. A stick is a box with its grain along z, and `SawnForm` a list of what years took from it: its edges go round and chip, its sides waver, it cups, it is trodden hollow where somebody says so, and its ends fray. Each layer fades by its own height (stands-out.ts), so with a wide pixel the stick is exactly its box again and a level can be swapped unseen. The mesh of a rope winds with its strands, so their lobes need few corners, and a rope too thin for that stays round. `turnedShare` is how far its strands have turned by some length, so that the pieces of one long rope meet. Ten corners go round a stick, three over each broad face and two up each edge, and `stationsFor` says how many such rings a pixel asks for. `wornStick` lays one on the processor, for a mesh, a hand or a foot; `sawnFormWgsl` writes the same formulas for a vertex stage that lays it out of nothing but a number, and there the shader names `troddenAt(across, along)` itself. `own` is the dice of the stick, `GRAIN_WAYS` turns one whose grain runs along another axis. */
import { f, vec3 } from '../../math/wgsl-values.ts';
import { normalize, type Vec3 } from '../../math/vec3.ts';
import { STANDS_OUT, stillStands } from './stands-out.ts';

interface Loss {
  readonly like: string;
  readonly stands: number;
  readonly ofHalf: number;
}

export interface SawnForm {
  readonly arris: Loss & { readonly chips: number; readonly every: number };
  readonly wane: Loss & { readonly every: number };
  readonly cup: Loss;
  readonly trod: Loss;
  readonly frays: Loss & { readonly every: number };
}

export interface RopeForm {
  readonly like: string;
  readonly strands: number;
  readonly climbs: number;
  readonly cuts: number;
}

export interface Stick {
  readonly half: Vec3;
  readonly own: number;
}

export type Trodden = (across: number, along: number) => number;

export interface StickAsked {
  readonly pixel: number;
  readonly trodden?: Trodden;
}

export interface StickCorner {
  readonly at: Vec3;
  readonly normal: Vec3;
}

export const GRAIN_WAYS = {
  x: ([x, y, z]: Vec3): Vec3 => [z, y, -x],
  y: ([x, y, z]: Vec3): Vec3 => [x, z, -y],
  z: (at: Vec3): Vec3 => at,
} as const;

const RING = [[1, 1, 0], [0, 1, 0], [-1, 1, 0], [-1, 1, 1], [-1, -1, 1], [-1, -1, 0], [0, -1, 0], [1, -1, 0], [1, -1, 1], [1, 1, 1]] as const;
export const STICK_RING = RING.length;
export const STICK_STATIONS = { least: 4, most: 9, every: 0.17, settles: 0.0016 } as const;

const ROPE_FOLLOWS = 0.8;
const WANDERS = [[2.1, 6.283, 0.55], [5.3, 17, 0.3], [12.7, 41, 0.15]] as const;
const STEP = 0.01;
const UNTRODDEN: Trodden = () => 0;

const wander = (at: number, own: number): number => WANDERS.reduce((sum, [often, apart, by]) => sum + by * Math.sin(at * often + own * apart), 0);
const taken = (at: number, own: number): number => 0.5 + 0.5 * wander(at, own);

export const stationsFor = (long: number, pixel: number): number => (pixel > STICK_STATIONS.settles ? STICK_STATIONS.least : Math.min(STICK_STATIONS.most, Math.max(STICK_STATIONS.least, 3 + Math.ceil((2 * long) / STICK_STATIONS.every))));

const standing = ({ stands, ofHalf }: Loss, half: number, pixel: number): number => {
  const height = Math.min(stands, ofHalf * half);
  return height * stillStands(height, pixel);
};

export function stickCorner(form: SawnForm, { half, own }: Stick, { pixel, trodden = UNTRODDEN }: StickAsked, side: number, station: number, stations: number): StickCorner {
  const [hx, hy, hz] = half;
  const thin = Math.min(hx, hy);
  const [sx, sy, upright] = RING[side]!;
  const [arris, wane, cup, trod, frays] = [form.arris, form.wane, form.cup, form.trod, form.frays].map((loss) => standing(loss, thin, pixel)) as [number, number, number, number, number];
  const end = station === 0 ? -1 : station === stations - 1 ? 1 : 0;
  const near = station < stations / 2 ? -1 : 1;
  const reach = hz - frays * taken((sx * hx) / form.frays.every, own + 0.37 * near) - (end === 0 ? arris : 0);
  const z = station < 2 || station > stations - 3 ? near * reach : (hz - arris) * ((2 * (station - 1)) / (stations - 3) - 1);
  const round = arris * (1 + form.arris.chips * Math.max(0, wander(z / form.arris.every, own + 0.25 * sx + 0.125 * sy)));
  const narrows = (along: number): number => wane * taken(along / form.wane.every, own + 0.3 * sx);
  const x = sx * (hx - narrows(z) - (upright === 0 || end !== 0 ? round : 0));
  const sinks = (across: number, along: number): number => cup * (own > 0.5 ? 1 - (across / hx) ** 2 : (across / hx) ** 2) + (sy > 0 ? trod * trodden(across, along) : 0);
  const y = sy * (hy - (upright === 1 || end !== 0 ? round : 0)) - sinks(x, z) + (sy < 0 ? cup : 0);
  const face: Vec3 = upright === 1
    ? [sx, 0, (narrows(z + STEP) - narrows(z - STEP)) / (2 * STEP)]
    : [(sy * (sinks(x + STEP, z) - sinks(x - STEP, z))) / (2 * STEP), sy, (sy * (sinks(x, z + STEP) - sinks(x, z - STEP))) / (2 * STEP)];
  return { at: [x, y, z], normal: normalize([face[0], face[1], face[2] + end]) };
}

export interface LaidStick {
  readonly corners: readonly StickCorner[];
  readonly triangles: readonly number[];
}

export function wornStick(form: SawnForm, stick: Stick, asked: StickAsked): LaidStick {
  const stations = stationsFor(stick.half[2], asked.pixel);
  const rings = Array.from({ length: stations }, (_, station) => RING.map((_side, side) => stickCorner(form, stick, asked, side, station, stations)));
  const ends = [rings[0]!, rings[stations - 1]!].map((ring, which) => ring.map(({ at }): StickCorner => ({ at, normal: [0, 0, which === 0 ? -1 : 1] })));
  const around = (ring: number, side: number): number => ring * STICK_RING + (side % STICK_RING);
  const walls = Array.from({ length: (stations - 1) * STICK_RING }, (_, face) => {
    const [ring, side] = [Math.floor(face / STICK_RING), face % STICK_RING];
    const [a, b, c, d] = [around(ring, side), around(ring, side + 1), around(ring + 1, side), around(ring + 1, side + 1)];
    return [a, b, c, c, b, d];
  });
  const lids = [0, 1].map((which) => Array.from({ length: STICK_RING - 2 }, (_, step) => {
    const fan = [0, step + 1, step + 2].map((side) => around(stations + which, side)) as [number, number, number];
    return which === 0 ? [fan[0], fan[2], fan[1]] : fan;
  }));
  return { corners: [...rings, ...ends].flat(), triangles: [...walls, ...lids.flat()].flat() };
}

export const stickPoints = (stations: number): number => (stations - 1) * STICK_RING * 6 + 2 * (STICK_RING - 2) * 3;
export const wornUntil = ({ arris, wane, cup, trod, frays }: SawnForm): number => Math.max(...[arris, wane, cup, trod, frays].map(({ stands }) => stands)) / (STANDS_OUT.settles[0] * STANDS_OUT.pixel);
export const lobedUntil = ({ cuts }: RopeForm, radius: number): number => (cuts * radius) / (STANDS_OUT.settles[0] * STANDS_OUT.pixel);
export const turnedShare = ({ strands, climbs }: RopeForm, radius: number, along: number): number => ((((strands * climbs * along) / (2 * Math.PI * radius)) % 1) + 1) % 1;
export const ropePoints = (sides: number, stations: number): number => (stations - 1) * sides * 6;

const wanderWgsl = WANDERS.map(([often, apart, by]) => `${f(by)} * sin(at * ${f(often)} + own * ${f(apart)})`).join(' + ');
const [GONE, WHOLE] = STANDS_OUT.settles;
const lossWgsl = (name: string, { stands, ofHalf }: Loss): string => `let ${name} = standingLoss(${f(stands)}, ${f(ofHalf)} * thin, pixel);`;

export const sawnFormWgsl = ({ arris, wane, cup, trod, frays }: SawnForm, { strands, climbs, cuts }: RopeForm): string => `
const STICK_RING = array<vec3f, ${STICK_RING}>(${RING.map(vec3).join(', ')});
const QUAD = array<u32, 6>(0u, 1u, 2u, 2u, 1u, 3u);

struct StickCorner {
  at: vec3f,
  normal: vec3f,
}

fn wanderAt(at: f32, own: f32) -> f32 {
  return ${wanderWgsl};
}

fn takenAt(at: f32, own: f32) -> f32 {
  return 0.5 + 0.5 * wanderAt(at, own);
}

fn standingLoss(stands: f32, most: f32, pixel: f32) -> f32 {
  let height = min(stands, most);
  return height * smoothstep(${f(GONE)}, ${f(WHOLE)}, height / pixel);
}

fn stickSinks(across: f32, along: f32, half: vec3f, own: f32, cup: f32, trod: f32) -> f32 {
  let out = across * across / (half.x * half.x);
  return cup * select(out, 1.0 - out, own > 0.5) + trod * troddenAt(across, along);
}

fn stickCorner(half: vec3f, own: f32, pixel: f32, side: u32, station: u32, stations: u32) -> StickCorner {
  let thin = min(half.x, half.y);
  let s = STICK_RING[side % ${STICK_RING}u];
  ${lossWgsl('arris', arris)}
  ${lossWgsl('wane', wane)}
  ${lossWgsl('cup', cup)}
  ${lossWgsl('trod', trod)} 
  ${lossWgsl('frays', frays)}
  let end = select(select(0.0, 1.0, station == stations - 1u), -1.0, station == 0u);
  let near = select(1.0, -1.0, 2u * station < stations);
  let reach = half.z - frays * takenAt(s.x * half.x / ${f(frays.every)}, own + 0.37 * near) - select(0.0, arris, end == 0.0);
  let isLast = station < 2u || station + 3u > stations;
  let z = select((half.z - arris) * (2.0 * (f32(station) - 1.0) / max(f32(stations) - 3.0, 1.0) - 1.0), near * reach, isLast);
  let round_ = arris * (1.0 + ${f(arris.chips)} * max(0.0, wanderAt(z / ${f(arris.every)}, own + 0.25 * s.x + 0.125 * s.y)));
  let x = s.x * (half.x - wane * takenAt(z / ${f(wane.every)}, own + 0.3 * s.x) - select(0.0, round_, s.z == 0.0 || end != 0.0));
  let top = select(0.0, trod, s.y > 0.0);
  let y = s.y * (half.y - select(0.0, round_, s.z == 1.0 || end != 0.0)) - stickSinks(x, z, half, own, cup, top) + select(0.0, cup, s.y < 0.0);
  var face: vec3f;
  if (s.z == 1.0) {
    face = vec3f(s.x, 0.0, wane * (takenAt((z + ${f(STEP)}) / ${f(wane.every)}, own + 0.3 * s.x) - takenAt((z - ${f(STEP)}) / ${f(wane.every)}, own + 0.3 * s.x)) * ${f(0.5 / STEP)});
  } else {
    let goes = vec2f(stickSinks(x + ${f(STEP)}, z, half, own, cup, top) - stickSinks(x - ${f(STEP)}, z, half, own, cup, top), stickSinks(x, z + ${f(STEP)}, half, own, cup, top) - stickSinks(x, z - ${f(STEP)}, half, own, cup, top)) * ${f(0.5 / STEP)};
    face = vec3f(s.y * goes.x, s.y, s.y * goes.y);
  }
  return StickCorner(vec3f(x, y, z), normalize(face + vec3f(0.0, 0.0, end)));
}

fn stickPoint(index: u32, half: vec3f, own: f32, pixel: f32, stations: u32) -> StickCorner {
  let walls = (stations - 1u) * ${STICK_RING}u * 6u;
  if (index < walls) {
    let quad = index / 6u;
    let corner = QUAD[index % 6u];
    return stickCorner(half, own, pixel, quad % ${STICK_RING}u + (corner & 1u), quad / ${STICK_RING}u + (corner >> 1u), stations);
  }
  let lid = index - walls;
  let isFar = lid >= ${(STICK_RING - 2) * 3}u;
  let step = (lid % ${(STICK_RING - 2) * 3}u) / 3u;
  let corner = lid % 3u;
  let side = select(step + corner, 0u, corner == 0u);
  return StickCorner(stickCorner(half, own, pixel, side, select(0u, stations - 1u, isFar), stations).at, vec3f(0.0, 0.0, select(-1.0, 1.0, isFar)));
}

fn ropePoint(index: u32, radius: f32, long: f32, sides: u32, stations: u32, pixel: f32, turned: f32) -> StickCorner {
  let quad = index / 6u;
  let corner = QUAD[index % 6u];
  let z = long * (2.0 * f32(quad / sides + (corner >> 1u)) / f32(stations - 1u) - 1.0);
  let winds = ${f(climbs)} / radius;
  let follows = select(0.0, 1.0, winds * 2.0 * long < ${f(ROPE_FOLLOWS)} * f32(stations - 1u));
  let round_ = f32(quad % sides + (corner & 1u)) * ${f(2 * Math.PI)} / f32(sides);
  let angle = round_ + follows * (winds * z + turned * ${f((2 * Math.PI) / strands)});
  let way = vec2f(sin(angle), -cos(angle));
  let cut = 0.5 * follows * standingLoss(${f(cuts)} * radius, radius, pixel) * (1.0 - cos(${f(strands)} * round_));
  return StickCorner(vec3f(way * (radius - cut), z), vec3f(way, 0.0));
}
`;
