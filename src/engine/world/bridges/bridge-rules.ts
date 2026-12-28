/** @central What makes a bridge a good bridge, as rules that are checked and not hoped for. Each entry of BRIDGE_RULES looks at one bridge, at those that already stand, and at the land, and says whether the rule is kept; `brokenRules` names the ones that are not. The paths ask before they accept a loop (trails/trail-land.ts), and the tests ask again about every bridge of the world, so a bridge that breaks a rule is never built. The bridge over the great rift stands where it is told to and has its own tests; here it is only a neighbour. A new rule is one more entry here. BRIDGE_LIMITS holds the measures in metres. */
import type { Patient } from '../../math/patience.ts';
import { add, dot, length, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import { type Bridge, deckAt } from './bridge-levels.ts';

export const BRIDGE_LIMITS = {
  steps: 24,
  hangs: 0.35,
  keepsApart: 30,
  fromFalls: 24,
  longerThanGap: 1.7,
  leansAside: 0.22,
  pathHalf: 0.9,
  arrives: { within: 5, aside: 1.1 },
  liesOver: 0.02,
} as const;

export interface BridgeLand {
  readonly radiusAt: (up: Vec3) => number;
  readonly toWater: (up: Vec3) => number;
  readonly toRim: (up: Vec3) => number;
  readonly falls: readonly Vec3[];
  readonly paths: readonly (readonly Vec3[])[];
}

type Rule = (bridge: Bridge, others: readonly Bridge[], land: BridgeLand) => boolean;

const L = BRIDGE_LIMITS;

const placeOn = ({ foot, ahead, aside }: Bridge, front: number, side = 0): Vec3 => add(foot, add(scale(ahead, front), scale(aside, side)));
const alongDeck = ({ long }: Bridge): readonly number[] => Array.from({ length: L.steps + 1 }, (_, step) => (step / L.steps - 0.5) * long);
const deckOver = (bridge: Bridge, land: BridgeLand, front: number, side = 0): number => {
  const place = placeOn(bridge, front, side);
  return length(place) + deckAt(bridge, front) - land.radiusAt(normalize(place));
};
const isMine = (bridge: Bridge, { foot }: Bridge): boolean => bridge.foot === foot;
const outline = (bridge: Bridge): readonly [number, number] => [bridge.long / 2 + bridge.level.beside, bridge.level.half + bridge.level.beside];

function isApart(one: Bridge, other: Bridge): boolean {
  const way = other.foot.map((value, axis) => value - one.foot[axis]!) as unknown as Vec3;
  const [mine, its] = [outline(one), outline(other)];
  return [one.ahead, one.aside, other.ahead, other.aside].some((axis) => {
    const reach = mine[0] * Math.abs(dot(one.ahead, axis)) + mine[1] * Math.abs(dot(one.aside, axis)) + its[0] * Math.abs(dot(other.ahead, axis)) + its[1] * Math.abs(dot(other.aside, axis));
    return Math.abs(dot(way, axis)) > reach + L.keepsApart;
  });
}

function crossesWaterOnce(bridge: Bridge, { toWater }: BridgeLand): boolean {
  const isWet = alongDeck(bridge).map((front) => toWater(normalize(placeOn(bridge, front))) < 0);
  return !isWet[0] && !isWet.at(-1) && isWet.filter((wet, step) => wet && !isWet[step - 1]).length === 1;
}

const shortestGap = (bridge: Bridge, { toRim }: BridgeLand): number => 2 * Math.abs(Math.min(...alongDeck(bridge).map((front) => toRim(normalize(placeOn(bridge, front))))));

const flatOn = (bridge: Bridge, at: Vec3): readonly [front: number, side: number] => {
  const level = scale(at, length(bridge.foot) / dot(at, bridge.up));
  return [dot(level, bridge.ahead), dot(level, bridge.aside)];
};
const isNear = ({ up, foot, long }: Bridge, at: Vec3): boolean => dot(at, up) > 1 - ((long + L.fromFalls) / length(foot)) ** 2 / 2;

export const keepsClearOfPath = (bridge: Bridge, paths: BridgeLand['paths']): boolean => paths.every((line) => line.every((at) => {
  if (!isNear(bridge, at)) return true;
  const [front, side] = flatOn(bridge, at);
  return Math.abs(front) > bridge.long / 2 - L.pathHalf || Math.abs(side) > bridge.level.half + bridge.level.beside + L.pathHalf;
}));

export const BRIDGE_RULES = {
  'spans water, and only once': (bridge, _, land) => crossesWaterOnce(bridge, land),
  'lands on opposite banks by a short way': (bridge, _, land) => bridge.long < shortestGap(bridge, land) * L.longerThanGap + 2 * L.arrives.within,
  'keeps apart from every other bridge': (bridge, others) => others.every((other) => isMine(bridge, other) || isApart(bridge, other)),
  'rests on the ground at both ends': (bridge, _, land) => [-0.5, 0.5].every((end) => Math.abs(deckOver(bridge, land, end * bridge.long)) < L.hangs),
  'is not swallowed by the ground': (bridge, _, land) => alongDeck(bridge).slice(1, -1).every((front) => [-1, 0, 1].every((side) => deckOver(bridge, land, front, side * bridge.level.half) > L.liesOver)),
  'stands on banks that are level from side to side': (bridge, _, land) => [-0.5, 0.5].every((end) => {
    const wide = bridge.level.half + bridge.level.beside;
    const [left, right] = [-wide, wide].map((side) => land.radiusAt(normalize(placeOn(bridge, end * bridge.long, side)))) as [number, number];
    return Math.abs(left - right) < 2 * wide * L.leansAside;
  }),
  'stays out of the spray of the falls': (bridge, _, land) => land.falls.every((lip) => !isNear(bridge, lip) || Math.hypot(...flatOn(bridge, lip)) > L.fromFalls + bridge.long / 2),
  'has no path running into its side': (bridge, _, land) => keepsClearOfPath(bridge, land.paths),
  'is met by its path at both ends': (bridge, _, land) => [-0.5, 0.5].every((end) => land.paths.some((line) => {
    const met = line.filter((at) => isNear(bridge, at)).map((at) => flatOn(bridge, at)).filter(([front, side]) => front * end > 0 && Math.abs(front) - bridge.long / 2 < L.arrives.within && Math.abs(side) < bridge.level.half + L.arrives.within);
    return met.length > 0 && met.every(([, side]) => Math.abs(side) < bridge.level.half + L.arrives.aside);
  })),
} as const satisfies Readonly<Record<string, Rule>>;

export type BridgeRule = keyof typeof BRIDGE_RULES;

export const brokenRules = (bridge: Bridge, others: readonly Bridge[], land: BridgeLand): readonly BridgeRule[] =>
  (Object.keys(BRIDGE_RULES) as BridgeRule[]).filter((name) => !BRIDGE_RULES[name](bridge, others, land));

export function* keepsRulesPatiently(bridge: Bridge, others: readonly Bridge[], land: BridgeLand): Patient<boolean> {
  for (const isKept of Object.values(BRIDGE_RULES)) {
    yield;
    if (!isKept(bridge, others, land)) return false;
  }
  return true;
}
