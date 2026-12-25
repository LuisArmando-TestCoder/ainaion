/** @central The Wendigo as it is seen and heard: steps its body and its brea after the mind in the simulation has moved, says which copies to draw while it straddles a portal, and turns each footfall into a sound. */
import type { Restore } from '../math/restore.ts';
import { type Blot, createBreaTrail } from '../life/brea.ts';
import { type Monster, riseShare } from '../life/monster.ts';
import { createWendigoBody, type Seat, type Sole } from '../life/wendigo-body.ts';
import type { WendigoAsset } from '../life/wendigo-rig.ts';
import { bodiesShown, type ShownBody, throughDoor } from './monster-door.ts';
import { noiseAt, type Noise } from './noises.ts';
import type { Ground } from './walker.ts';

const TREAD = 0.8;

export interface Wendigo {
  readonly step: (monster: Monster, seconds: number) => void;
  readonly shown: () => readonly ShownBody[];
  readonly soles: () => readonly Sole[];
  readonly bonesOn: (seat: Seat, out: Float32Array) => Float32Array;
  readonly coated: () => number;
  readonly blots: () => readonly Blot[];
  readonly noises: () => readonly Noise[];
  readonly keep: () => Restore;
}

export function createWendigo(asset: WendigoAsset, start: Monster, ground: Ground): Wendigo {
  const body = createWendigoBody(asset, start);
  const brea = createBreaTrail();
  const waters = { ground, waterRadius: ground.sea ?? 0 };
  let monster = start;
  let noises: readonly Noise[] = [];
  return {
    step: (now, seconds) => {
      noises = body.step(monster, now, ground, throughDoor, seconds).map((toe) => noiseAt('footstep', toe, TREAD, false, waters));
      brea.step(now, ground, seconds);
      monster = now;
    },
    shown: () => (riseShare(monster) > 0 ? bodiesShown(monster, body.seat(), body.capsules()) : []),
    soles: () => (riseShare(monster) >= 1 ? body.soles() : []),
    bonesOn: body.bonesOn,
    coated: () => 1 - Math.max(0, riseShare(monster) - 0.35) / 0.65,
    blots: brea.blots,
    noises: () => noises,
    keep: () => {
      const kept = monster;
      const restores = [body.keep(), brea.keep()];
      return () => {
        [monster, noises] = [kept, []];
        restores.forEach((restore) => restore());
      };
    },
  };
}
