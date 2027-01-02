/** @central The box of air that a fire near the eye burns in, and what heats it. The box stands on the foot of the fire, as wide and high as its flames need, and is measured in units of its own, and as rich in fuel as its height asks for, since the air it draws in thins a tall flame most, so that one fluid (gpu/fire-fluid.ts) serves a hearth and a burning body alike. Every flame becomes a source: a rod that gives off heat and drags the air with it as it moves. `packTankAir` lays this out for the fluid. */
import { add, cross, dot, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { framedBy } from './fire-body.ts';
import { type Flame, FLAME } from './fire-grammar.ts';
import { flameHeight, gasAge, LIFTED, puffsPerSecond } from './fire-laws.ts';

export const FIRE_TANK = {
  grid: [32, 48, 32],
  least: [-1, -0.25, -1],
  most: [1, 2.75, 1],
  stepsPerSecond: 60,
  pressurePasses: 8,
  sources: 16,
  wornUnit: 0.95,
  roomAside: 0.4,
  roomAbove: 1.5,
  livesFor: 1.7,
  thinnest: 0.1,
  fills: 0.2,
  thinned: 0.85,
} as const;

const T = FIRE_TANK;
const HEAD_ROWS = 3;
export const SHOWN_ROW = 2;
export const TANK_AIR_FLOATS = (HEAD_ROWS + T.sources * 3) * 4;

export interface FireTank {
  readonly origin: Vec3;
  readonly axes: readonly [Vec3, Vec3, Vec3];
  readonly unit: number;
  readonly life: number;
  readonly rich: number;
  readonly puffs: number;
  readonly flames: readonly Flame[];
}

export function tankOf(flames: readonly Flame[]): FireTank {
  const largest = flames.reduce((one, other) => (other.kilowatts > one.kilowatts ? other : one));
  const up = normalize(flames[0]!.from);
  const axes = framedBy(up);
  const roots = flames.flatMap(({ from, to }) => [from, to]);
  const spans = axes.map((way) => {
    const along = roots.map((root) => dot(root, way));
    return [Math.min(...along), Math.max(...along)] as const;
  });
  const rooted = roots.reduce((sum, root) => sum + dot(root, up), 0) / roots.length - spans[1]![0];
  const tall = Math.max(...flames.map((flame) => flame.tall));
  const aside = Math.max(spans[0]![1] - spans[0]![0], spans[2]![1] - spans[2]![0]) / 2 + tall * T.roomAside;
  const above = (spans[1]![1] - spans[1]![0] + tall * T.roomAbove) / T.most[1];
  const foot: Vec3 = [(spans[0]![0] + spans[0]![1]) / 2, spans[1]![0], (spans[2]![0] + spans[2]![1]) / 2];
  const unit = flames[0]!.isWorn ? T.wornUnit : Math.max(aside, above);
  const reaches = flameHeight(largest);
  return {
    origin: axes.reduce<Vec3>((sum, way, nth) => add(sum, scale(way, foot[nth]!)), [0, 0, 0]),
    axes,
    unit,
    rich: Math.max(1, (reaches / largest.across) * T.thinned, reaches / unit),
    life: T.livesFor * (gasAge(rooted + reaches, largest.kilowatts) - gasAge(rooted, largest.kilowatts)),
    puffs: puffsPerSecond(largest.across),
    flames,
  };
}

const inTank = ({ axes }: FireTank, way: Vec3): Vec3 => axes.map((axis) => dot(way, axis)) as unknown as Vec3;

export const reachOfTank = ({ unit }: FireTank): Vec3 => T.most.map((most, axis) => ((most - T.least[axis]!) / 2) * unit) as unknown as Vec3;

export const middleOfTank = ({ origin, axes, unit }: FireTank): Vec3 => add(origin, scale(axes[1], ((T.most[1] + T.least[1]) / 2) * unit));

export const movedInTank = (tank: FireTank, before: FireTank): Vec3 => scale(inTank(tank, sub(tank.origin, before.origin)), 1 / tank.unit);

const movedBy = (flame: Flame, before: FireTank | undefined, seconds: number): Vec3 => {
  const was = before?.flames.find(({ own }) => own === flame.own);
  return was ? scale(sub(add(flame.from, flame.to), add(was.from, was.to)), 0.5 / seconds) : [0, 0, 0];
};

export const isSameAir = (now: FireTank, before: FireTank): boolean => now.unit === before.unit && length(sub(now.origin, before.origin)) < now.unit && length(cross(now.axes[1], before.axes[1])) < 0.01;

export function packTankAir(tank: FireTank, before: FireTank | undefined, clock: number, elapsed: number, pull: number, out: Float32Array): void {
  const { origin, unit, life, rich, puffs, flames } = tank;
  const step = 1 / T.stepsPerSecond;
  const slips = before ? scale(movedInTank(tank, before), -1 / elapsed) : ([0, 0, 0] as const);
  const sources = flames.slice(0, T.sources);
  out.fill(0);
  out.set([...slips, clock, (pull * LIFTED) / unit, step / life, sources.length, puffs]);
  sources.forEach((flame, nth) => {
    const ends = [flame.from, flame.to].map((end) => scale(inTank(tank, sub(end, origin)), 1 / unit));
    const moves = scale(inTank(tank, movedBy(flame, before, elapsed)), 1 / unit);
    out.set([...ends[0]!, Math.max(T.thinnest, Math.max(flame.wide, flame.across * T.fills) / unit), ...ends[1]!, flame.heat * rich, ...moves, flame.own], (HEAD_ROWS + nth * 3) * 4);
  });
}

export const isCarried = ({ tall }: Pick<Flame, 'tall'>): boolean => tall >= FLAME.wildFrom[0] * 2;
