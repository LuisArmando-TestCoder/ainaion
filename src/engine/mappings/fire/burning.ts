/** @central How anything made of limbs burns. A flame lights the limb it touches, and its power decides the rest: a candle's fire stays on the hand, a camp fire climbs from the feet over whatever is joined to them. Every limb burns for a while, dies down, and does not catch again until the whole has gone out. Water puts out the limbs it covers, and rolling on the ground smothers all of them. Each flame has an air of its own on a spring: it trails behind a limb that moves, comes back without swinging past when the limb stops, and leans with the wind. The pattern of the whole fire stands on the ground under the middle of the body (`standsOn`), which neither a stride nor a lean moves, so walking never makes it run. What burns for how long, `TAKES_FIRE` says; what is not there does not burn. */
import { add, dot, length, mix, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { type Sprung, sprungToward } from '../rigging/springs.ts';
import { type Flame, FLAME, STILL } from './fire-grammar.ts';
import { FIRE_LAWS, flameHeight, gasSpeed } from './fire-laws.ts';

export interface TakesFire {
  readonly seconds: number;
  readonly catchesIn: number;
  readonly climbsIn: number;
  readonly sinksIn: number;
  readonly kilowatts: readonly [least: number, most: number];
  readonly standsHigh: number;
  readonly across: number;
}

export const TAKES_FIRE = {
  person: { seconds: 9, catchesIn: 0.35, climbsIn: 0.28, sinksIn: 1, kilowatts: [21, 73], standsHigh: 0.9, across: 0.5 },
} as const satisfies Readonly<Record<string, TakesFire>>;

export const BURNING = {
  spreadsFrom: 0.25,
  keepsPower: 0.93,
  diesOver: 2.2,
  reachOfHeat: 0.045,
  heatPerWide: 1.8,
  plume: 1.3,
  doused: 9,
  smothered: 7,
  strongest: 1,
  air: { rate: 3.2, damping: 1 },
  tail: { rate: 2.4, damping: 1 },
  flares: { by: 0.5, over: 0.45 },
  leastHeat: 0.01,
  leaps: 1.5,
} as const;

export interface Limb {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly wide: number;
  readonly joins: readonly number[];
}

interface LimbBurns {
  readonly heat: number;
  readonly fuel: number;
  readonly power: number;
  readonly hasCaught: boolean;
  readonly air: Sprung<Vec3>;
  readonly tail: Sprung<Vec3>;
  readonly since: number;
  readonly middle: Vec3 | null;
}

export interface Burning {
  readonly limbs: readonly LimbBurns[];
}

export interface BurningAir {
  readonly wind: Vec3;
  readonly isWet: (limb: number) => boolean;
  readonly isRolling: boolean;
}

const COLD: LimbBurns = { heat: 0, fuel: 0, power: 0, hasCaught: false, air: { value: STILL, speed: STILL }, tail: { value: STILL, speed: STILL }, since: 0, middle: null };
export const nothingBurns: Burning = { limbs: [] };

export const isBurning = ({ limbs }: Burning): boolean => limbs.some(({ heat }) => heat > 0);

const middleOf = ({ from, to }: Limb): Vec3 => mix(from, to, 0.5);

const clampShare = (share: number): number => Math.max(0, Math.min(1, share));

export function metresFromFlame({ from, to, tall }: Pick<Flame, 'from' | 'to' | 'tall'>, point: Vec3): number {
  const up = normalize(from);
  const line = sub(to, from);
  const off = sub(point, from);
  const climbs = dot(line, up);
  const square = dot(line, line);
  const flat = square - climbs * climbs;
  const share = clampShare(flat < square * 0.06 + 1e-7 ? dot(off, line) / Math.max(square, 1e-7) : (dot(off, line) - climbs * dot(off, up)) / flat);
  const left = sub(off, scale(line, share));
  const risen = Math.max(0, Math.min(tall * BURNING.plume, dot(left, up)));
  return length(sub(left, scale(up, risen)));
}

export const isTouchedBy = (flame: Flame, limb: Limb): boolean =>
  [limb.from, middleOf(limb), limb.to].some((point) => metresFromFlame(flame, point) < flame.wide + limb.wide + Math.min(BURNING.reachOfHeat, flame.wide * BURNING.heatPerWide));

const powerOn = (limb: Limb, fires: readonly Flame[]): number => fires.reduce((most, fire) => (fire.power > most && isTouchedBy(fire, limb) ? fire.power : most), 0);

function caught(limb: LimbBurns, power: number, seconds: number, fuel: number): LimbBurns {
  return { ...limb, heat: Math.min(1, limb.heat + seconds), fuel: Math.max(limb.fuel, fuel), power: Math.max(limb.power, Math.min(BURNING.strongest, power)), hasCaught: true };
}

function climbedOnto(nth: number, limbs: readonly Limb[], burns: readonly LimbBurns[], taker: TakesFire, seconds: number): LimbBurns {
  const own = burns[nth]!;
  const up = normalize(limbs[nth]!.from);
  const sources = limbs[nth]!.joins.map((joined) => ({ ...burns[joined]!, isBelow: dot(sub(middleOf(limbs[joined]!), middleOf(limbs[nth]!)), up) < 0 })).filter(({ heat, power }) => heat > 0.6 && power > BURNING.spreadsFrom);
  if (sources.length === 0 || own.heat >= 1) return own;
  if (own.hasCaught && own.fuel < taker.seconds * 0.9) return own;
  const quickest = Math.min(...sources.map(({ isBelow }) => (isBelow ? taker.climbsIn : taker.sinksIn)));
  return caught(own, Math.max(...sources.map(({ power }) => power)) * BURNING.keepsPower, seconds / quickest, taker.seconds);
}

const leanOf = (wind: Vec3, moved: Vec3, climbs: number): Vec3 => {
  const lean = scale(sub(wind, moved), 1 / climbs);
  const much = length(lean);
  return much > FLAME.leansMost ? scale(lean, FLAME.leansMost / much) : lean;
};

const flaresBy = ({ since }: LimbBurns): number => 1 + BURNING.flares.by * Math.exp(-since / BURNING.flares.over);

const heatOf = ({ kilowatts: [least, most] }: TakesFire, { power }: LimbBurns): number => least + (most - least) * (power / BURNING.strongest);
const tallOf = (taker: TakesFire, own: LimbBurns): number => flameHeight({ across: taker.across, kilowatts: heatOf(taker, own) });

function burnedDown(own: LimbBurns, limb: Limb, taker: TakesFire, { wind, isRolling }: BurningAir, isWet: boolean, seconds: number): LimbBurns {
  const fuel = isWet ? 0 : Math.max(0, own.fuel - seconds * (isRolling ? BURNING.smothered : 1));
  const fades = isWet ? BURNING.doused : 1 / BURNING.diesOver;
  const heat = Math.max(0, own.heat - (fuel < BURNING.diesOver ? fades * seconds : 0));
  const middle = middleOf(limb);
  const leapt = own.middle ? sub(middle, own.middle) : STILL;
  const moved = length(leapt) < BURNING.leaps ? scale(leapt, 1 / seconds) : STILL;
  const air = sprungToward(own.air, leanOf(wind, moved, FIRE_LAWS.edge * gasSpeed(tallOf(taker, own), heatOf(taker, own))), BURNING.air, seconds);
  return { ...own, fuel, heat: heat < BURNING.leastHeat ? 0 : heat, middle, air, tail: sprungToward(own.tail, air.value, BURNING.tail, seconds), since: heat > 0 ? own.since + seconds : 0 };
}

export function stepBurning(burning: Burning, limbs: readonly Limb[], fires: readonly Flame[], taker: TakesFire, air: BurningAir, seconds: number): Burning {
  if (fires.length === 0 && !isBurning(burning)) return nothingBurns;
  const before = limbs.map((_, nth) => burning.limbs[nth] ?? COLD);
  const touched = before.map((own, nth) => {
    const power = air.isWet(nth) ? 0 : powerOn(limbs[nth]!, fires);
    return power > 0 ? caught(own, power, seconds / taker.catchesIn, taker.seconds * (0.55 + 0.45 * Math.min(1, power))) : own;
  });
  const next = touched.map((_, nth) => burnedDown(air.isWet(nth) ? touched[nth]! : climbedOnto(nth, limbs, touched, taker, seconds), limbs[nth]!, taker, air, air.isWet(nth), seconds));
  return next.some(({ heat }) => heat > 0) ? { limbs: next } : nothingBurns;
}

function standsOn(limbs: readonly Limb[], { standsHigh }: TakesFire): Vec3 {
  const whole = limbs.reduce((sum, { wide }) => sum + wide, 0);
  const middle = limbs.reduce<Vec3>((sum, limb) => add(sum, scale(middleOf(limb), limb.wide / whole)), STILL);
  return sub(middle, scale(normalize(middle), standsHigh));
}

export function flamesOf({ limbs: burns }: Burning, limbs: readonly Limb[], taker: TakesFire): readonly Flame[] {
  const stands = standsOn(limbs, taker);
  return burns.flatMap((own, nth): readonly Flame[] => {
  const limb = limbs[nth];
  if (!limb || own.heat <= 0) return [];
  const grown = Math.sqrt(own.heat);
  return [{ from: limb.from, to: limb.to, wide: limb.wide * (0.75 + 0.45 * grown), tall: tallOf(taker, own) * (0.35 + 0.65 * grown) * flaresBy(own), across: taker.across, power: own.power * own.heat, lean: own.air.value, curl: own.tail.value, heat: grown, own: (nth * 0.618034 + 0.37) % 1, stands, grown: flameHeight({ across: taker.across, kilowatts: taker.kilowatts[1] }), kilowatts: taker.kilowatts[1], isWorn: true }];
  });
}

export interface FireLight {
  readonly at: Vec3;
  readonly strength: number;
  readonly within: number;
}

export function lightOfFlames(flames: readonly Flame[]): FireLight | null {
  const shares = flames.map(({ tall, wide, heat, from, to }) => heat * tall * (wide + length(sub(to, from))));
  const whole = shares.reduce((sum, share) => sum + share, 0);
  if (whole <= 0) return null;
  const middles = flames.map(({ from, to, tall }) => add(mix(from, to, 0.5), scale(normalize(from), tall * 0.4)));
  const at = middles.reduce((sum, middle, nth) => add(sum, scale(middle, shares[nth]! / whole)), STILL);
  return { at, strength: Math.sqrt(whole), within: Math.max(...middles.map((middle) => length(sub(middle, at)))) };
}

const TOLD = { steps: 3, each: 4, seenFrom: 0.15 } as const;

const levelOf = ({ heat, power }: LimbBurns): number => Math.max(heat > TOLD.seenFrom ? 1 : 0, Math.round(Math.sqrt(heat * Math.min(1, power)) * TOLD.steps));

export const toldBurning = ({ limbs }: Burning): number => limbs.reduce((told, limb, nth) => told + levelOf(limb) * TOLD.each ** nth, 0);

export const burnsAsTold = (told: number): Burning => {
  const limbs: LimbBurns[] = [];
  for (let left = told; left > 0; left = Math.floor(left / TOLD.each)) {
    const strong = (left % TOLD.each) / TOLD.steps;
    limbs.push({ ...COLD, heat: strong, power: strong, hasCaught: strong > 0, since: BURNING.flares.over * 9 });
  }
  return { limbs };
};
