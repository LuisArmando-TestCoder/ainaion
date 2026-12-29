/** @central The Wendigo as it is seen and heard, in whichever form it has: steps the body of that form and its brea after the mind in the simulation has moved, says which copies to draw while it straddles a portal, and turns each footfall into a sound. Only with a `HumanParts` can it become human; `wears` is asked anew for every picture, and `legs` let the mind walk in a real body. */
import type { BodyName } from '../body/bodies.ts';
import type { Restore } from '../math/restore.ts';
import { type Blot, createBreaTrail } from '../life/brea.ts';
import { type Legs, type Monster, riseShare, smoothLegs } from '../life/monster.ts';
import { createWendigoBody, seatOf, type Sole } from '../life/wendigo-body.ts';
import type { WendigoAsset } from '../life/wendigo-rig.ts';
import { createHumanBody, type HumanWorld } from './human-body.ts';
import { bodiesShown, type ShownBody, throughDoor } from './monster-door.ts';
import { noiseAt, type Noise } from './noises.ts';
import type { Ground } from './walker.ts';

const TREAD = 0.8;
const BURST = 1;

export type ShownForm = 'wendigo' | BodyName;

export interface HumanParts extends Omit<HumanWorld, 'ground'> {
  readonly wears: () => BodyName;
}

export interface Wendigo {
  readonly legs: Legs;
  readonly step: (monster: Monster, seconds: number) => void;
  readonly form: () => ShownForm;
  readonly shown: () => readonly ShownBody[];
  readonly soles: () => readonly Sole[];
  readonly bonesOf: (shown: ShownBody, out: Float32Array) => Float32Array;
  readonly coated: () => number;
  readonly blots: () => readonly Blot[];
  readonly noises: () => readonly Noise[];
  readonly keep: () => Restore;
}

export const hasTurned = (before: Monster, now: Monster): boolean => before.errand === 'turn' && before.form !== now.form;

export function createWendigo(asset: WendigoAsset, start: Monster, ground: Ground, parts?: HumanParts): Wendigo {
  const body = createWendigoBody(asset, start);
  const human = parts && { ...createHumanBody({ ...parts, ground }), wears: parts.wears };
  const brea = createBreaTrail();
  const waters = { ground, waterRadius: ground.sea ?? 0 };
  let monster = start;
  let noises: readonly Noise[] = [];
  const humanNow = (): typeof human => (monster.form === 'human' ? human : undefined);
  return {
    legs: human?.legs ?? smoothLegs,
    step: (now, seconds) => {
      const isHuman = human !== undefined && now.form === 'human';
      if (isHuman) human.settle(now);
      const landed = isHuman ? [] : body.step(monster, now, ground, throughDoor, seconds);
      noises = [...landed.map((toe) => noiseAt('footstep', toe, TREAD, false, waters)), ...(isHuman ? human.noises() : []), ...(hasTurned(monster, now) ? [noiseAt('thud', now.at, BURST, false, waters)] : [])];
      brea.step(now, ground, seconds);
      monster = now;
    },
    form: () => humanNow()?.wears() ?? 'wendigo',
    shown: () => {
      if (riseShare(monster) <= 0) return [];
      const being = humanNow();
      return being ? bodiesShown(monster, seatOf(monster.at, monster.heading), being.capsules(being.wears())) : bodiesShown(monster, body.seat(), body.capsules());
    },
    soles: () => {
      if (riseShare(monster) < 1) return [];
      const being = humanNow();
      return being ? being.soles(being.wears()) : body.soles();
    },
    bonesOf: ({ seat, through }, out) => {
      const being = humanNow();
      return being ? being.bonesOf(being.wears(), through, out) : body.bonesOn(seat, out);
    },
    coated: () => 1 - Math.max(0, riseShare(monster) - 0.35) / 0.65,
    blots: brea.blots,
    noises: () => noises,
    keep: () => {
      const kept = monster;
      const restores = [body.keep(), brea.keep(), ...(human ? [human.keep()] : [])];
      return () => {
        [monster, noises] = [kept, []];
        restores.forEach((restore) => restore());
      };
    },
  };
}
