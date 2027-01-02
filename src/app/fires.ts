/** @central Fire as the game plays it: the standing fires of the world meet the limbs of the being, whatever touches one burns for a while, and each picture is given the flames round the eye, the flames on every burning body, the light they throw and the smoke that leaves them. An open fire throws the same light; where a lamp already stands for it, only as far as midnight puts the lamps out. The body that burns is the worn one, so the flames stand on the limbs that are seen. Nothing is harmed by it. */
import { type BodyPose, burningLimbsOf } from '../engine/body/index.ts';
import { FIRES_DRAWN, type FiresShown, type ShownLight } from '../engine/gpu/index.ts';
import { type Blaze, blazePuffs, type Puff } from '../engine/life/index.ts';
import { fire } from '../engine/mappings/index.ts';
import { add, distanceBetween, length, mix, type Restore, scale, sub, type Vec3 } from '../engine/math/index.ts';
import type { LimbInWater } from '../engine/physics/index.ts';
import type { StandingFires } from '../engine/world/index.ts';

export const FIRE_PLAY = { touchWithin: 4, smoke: { size: 0.085, trails: 0.3, least: 0.2 }, visitorsWithin: 90, openFires: { apart: 4, most: 4 }, darkness: { hotel: 0.25, cave: 0.12, open: 0 } } as const;

export interface InFire {
  readonly body: BodyPose;
  readonly water: readonly LimbInWater[];
  readonly wind: Vec3;
  readonly mayCatch: boolean;
  readonly isRolling: boolean;
}

export interface OtherOnFire {
  readonly pose: BodyPose;
  readonly burning: number;
}

export interface FirePlay {
  readonly step: (being: InFire, seconds: number) => void;
  readonly isBurning: () => boolean;
  readonly told: () => number;
  readonly shown: (body: BodyPose, eyes: readonly Vec3[], others: readonly OtherOnFire[]) => FiresShown;
  readonly smoke: (body: BodyPose, now: number) => readonly Puff[];
  readonly keep: () => Restore;
}

const { burnsAsTold, FIRE_KINDS, flamesOf, isBurning, lightOfFlames, nothingBurns, stepBurning, STILL, TAKES_FIRE, toldBurning } = fire;
const PERSON = TAKES_FIRE.person;

function openFiresIn(nearestFirst: readonly fire.Flame[]): readonly (readonly fire.Flame[])[] {
  const { apart, most } = FIRE_PLAY.openFires;
  const fires: fire.Flame[][] = [];
  for (const flame of nearestFirst) {
    if (flame.power < FIRE_KINDS.campFire.power) continue;
    const own = fires.find(([first]) => distanceBetween(first!.from, flame.from) < apart);
    if (own) own.push(flame);
    else if (fires.length < most) fires.push([flame]);
  }
  return fires;
}

const waterRadiusIn = (water: readonly LimbInWater[]): number => {
  const wet = water.find(({ under }) => under > 0);
  return wet ? length(wet.position) : 0;
};

export function createFirePlay(standing: StandingFires, darknessAt: (at: Vec3) => number): FirePlay {
  let burning: fire.Burning = nothingBurns;
  let heading: Vec3 = STILL;
  let since = 0;
  let clock = 0;
  let before: Vec3 | undefined;
  const lightOf = (flames: readonly fire.Flame[], isLampLit = false): readonly ShownLight[] => {
    const light = lightOfFlames(flames);
    return light ? [{ ...light, around: darknessAt(light.at), isLampLit }] : [];
  };
  return {
    step: ({ body, water, wind, mayCatch, isRolling }, seconds) => {
      const limbs = burningLimbsOf(body);
      const fires = mayCatch ? standing.near(body.pelvis, FIRE_PLAY.touchWithin) : [];
      const surface = waterRadiusIn(water);
      const isDrenched = length(body.pelvis) < surface;
      const wasBurning = isBurning(burning);
      burning = stepBurning(burning, limbs, fires, PERSON, { wind, isRolling, isWet: (nth) => isDrenched || length(mix(limbs[nth]!.from, limbs[nth]!.to, 0.5)) < surface }, seconds);
      clock += seconds;
      if (!wasBurning) since = clock;
      heading = sub(wind, before ? scale(sub(body.pelvis, before), 1 / seconds) : STILL);
      before = body.pelvis;
    },
    isBurning: () => isBurning(burning),
    told: () => toldBurning(burning),
    shown: (body, eyes, others) => {
      const own = flamesOf(burning, burningLimbsOf(body), PERSON);
      const near = others.filter(({ burning: told, pose }) => told > 0 && eyes.some((eye) => distanceBetween(pose.pelvis, eye) < FIRE_PLAY.visitorsWithin));
      const worn = [own, ...near.map(({ pose, burning: told }) => flamesOf(burnsAsTold(told), burningLimbsOf(pose), PERSON))];
      const round = eyes.flatMap((eye) => standing.near(eye));
      return { flames: [...worn.flat(), ...new Set(round)].slice(0, FIRES_DRAWN.flames), lights: [...worn.flatMap((flames) => lightOf(flames)), ...openFiresIn(round).flatMap((flames) => lightOf(flames, flames[0]!.power < FIRE_KINDS.wreck.power))] };
    },
    smoke: (body, now) => {
      const heat = burning.limbs.reduce((sum, { heat: one, power }) => sum + one * power, 0) / Math.max(1, burning.limbs.length);
      if (heat < FIRE_PLAY.smoke.least) return [];
      const blaze: Blaze = { at: add(body.chest, scale(sub(body.chest, body.pelvis), 0.9)), since: now - (clock - since), size: FIRE_PLAY.smoke.size, own: 0.3, wind: scale(heading, FIRE_PLAY.smoke.trails), burns: false, fuel: () => heat };
      return blazePuffs(blaze, now);
    },
    keep: () => {
      const kept = { burning, heading, since, clock, before };
      return () => {
        ({ burning, heading, since, clock, before } = kept);
      };
    },
  };
}
