/** @central The body of whoever became human: the being's own, whole. It is a second simulation of the same body, so everything a body can do, walking, running, stumbling, falling, climbing, swimming, hands on walls, breath and effort, is there without being written again. It shares the wind and the rings on the water, and has no company of its own. A mind lends it wishes through `legs` and is told where the body really came to. Far from the being and from any door it could look through, where nobody could tell, nothing is simulated and the mind glides on. What stops the way is jumped at, so the body vaults it or pulls itself up as the being would. `HUMAN_BODY` says how far and how soon. */
import { type BodyPose, SIDES } from '../body/anatomy.ts';
import type { BodyName } from '../body/bodies.ts';
import { capsulesOf } from '../body/shapes.ts';
import { createWardrobe, hangsNow, laidOn } from '../body/wardrobe.ts';
import type { Capsule } from '../life/creature-shape.ts';
import { type Legs, type Monster, smoothLegs, type Stance } from '../life/monster.ts';
import { buriedMetres, type Sole } from '../life/wendigo-body.ts';
import type { Restore } from '../math/restore.ts';
import { distanceBetween, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { Passage } from '../world/portal.ts';
import { carriedPose } from './gateway.ts';
import { intentToward } from './heading-for.ts';
import { throughDoor } from './monster-door.ts';
import type { Noise } from './noises.ts';
import { createSimulation, type Shared, type Simulation } from './simulation.ts';
import { type Ground, WALK_SPEED } from './walker.ts';

export const HUMAN_BODY = { standsAnewBeyond: 1, wholeWithin: 250, jumps: { after: 0.4, holdsFor: 0.3, againAfter: 2.5 } } as const;

export interface HumanWorld extends Shared {
  readonly ground: Ground;
  readonly seconds: () => number;
  readonly stormHeart?: Vec3;
}

export interface HumanBody {
  readonly legs: Legs;
  readonly settle: (monster: Monster) => void;
  readonly capsules: (worn: BodyName) => readonly Capsule[];
  readonly bonesOf: (worn: BodyName, through: Passage | null, out: Float32Array) => Float32Array;
  readonly soles: (worn: BodyName) => readonly Sole[];
  readonly noises: () => readonly Noise[];
  readonly keep: () => Restore;
}

const NO_COLOUR: Vec3 = [0, 0, 0];

const isSeenFrom = (stranger: Vec3, { at, door }: Monster): boolean => [at, ...(door ? [door.here.ground, door.there.ground] : [])].some((place) => distanceBetween(place, stranger) < HUMAN_BODY.wholeWithin);

const jumpsAt = (blockedFor: number): boolean => {
  const { after, holdsFor, againAfter } = HUMAN_BODY.jumps;
  return blockedFor >= after && (blockedFor - after) % againAfter < holdsFor;
};

const lowered = (pose: BodyPose, by: Vec3): BodyPose => Object.fromEntries(Object.entries(pose).map(([joint, at]) => [joint, sub(at, by)])) as unknown as BodyPose;

export function createHumanBody({ ground, wind, ripples, seconds: now, stormHeart }: HumanWorld): HumanBody {
  const wardrobe = createWardrobe();
  const shared: Shared = { wind, ripples };
  let being: Simulation | undefined;
  let isWhole = false;
  let hangs = 0;
  let blockedFor = 0;
  let sunk: Vec3 | undefined;
  let fitted: { readonly of: BodyPose; readonly sunk: Vec3 | undefined; readonly worn: BodyName; readonly pose: BodyPose } | undefined;

  const born = ({ at, heading }: Stance): Simulation => createSimulation(ground, normalize(at), heading, stormHeart, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, shared);
  const bodyAt = (monster: Monster): Simulation => {
    if (!being) return (being = born(monster));
    if (distanceBetween(being.walker().position, monster.at) < HUMAN_BODY.standsAnewBeyond) return being;
    if (isWhole && monster.errand === 'leave' && monster.door) being.carry(throughDoor({ ...monster.door, here: monster.door.there, there: monster.door.here }));
    if (distanceBetween(being.walker().position, monster.at) > HUMAN_BODY.standsAnewBeyond) being.teleport(normalize(monster.at), monster.heading);
    return being;
  };
  const stand = (monster: Monster): Simulation => {
    const body = bodyAt(monster);
    body.skip(now() - body.seconds());
    return body;
  };
  const poseOn = (worn: BodyName): BodyPose | undefined => {
    if (!being) return undefined;
    const of = being.body();
    if (fitted?.of !== of || fitted.worn !== worn || fitted.sunk !== sunk) {
      const pose = laidOn(wardrobe[worn], of, being.hands(), hangs);
      fitted = { of, sunk, worn, pose: sunk ? lowered(pose, sunk) : pose };
    }
    return fitted.pose;
  };

  return {
    legs: (monster, plan, world, seconds) => {
      if (!isSeenFrom(world.stranger, monster)) {
        isWhole = false;
        return smoothLegs(monster, plan, world, seconds);
      }
      const body = stand(monster);
      isWhole = true;
      const { toward, speed, gaze } = plan;
      const walker = body.walker();
      body.looksToward(gaze && sub(gaze, body.body().head));
      const goes = toward !== null && speed > 0;
      blockedFor = goes && walker.hold === null && (walker.blocked || blockedFor > HUMAN_BODY.jumps.after) && Math.abs(walker.speed) < speed / 2 ? blockedFor + seconds : 0;
      const intent = toward ? { ...intentToward(normalize(tangentPart(toward, normalize(walker.position))), speed / WALK_SPEED, walker), jump: jumpsAt(blockedFor) } : { forward: 0, turn: 0 };
      body.step(intent, seconds);
      hangs = hangsNow(hangs, body.walker().hold !== null || body.falling.isFalling(), seconds);
      const { position, forward, speed: pace } = body.walker();
      return { at: position, heading: forward, speed: Math.max(0, pace) };
    },
    settle: (monster) => {
      if (!isWhole) stand(monster);
      const buried = buriedMetres(monster);
      sunk = buried > 0 ? scale(normalize(monster.at), buried) : undefined;
    },
    capsules: (worn) => {
      const pose = poseOn(worn);
      return pose ? capsulesOf(pose).map(({ from, to, radiusFrom, radiusTo }) => ({ from, to, fromRadius: radiusFrom, toRadius: radiusTo, fromColor: NO_COLOUR, toColor: NO_COLOUR })) : [];
    },
    bonesOf: (worn, through, out) => {
      const pose = poseOn(worn);
      if (!pose || !being) return out;
      const { skinning, fitHands } = wardrobe[worn];
      return skinning.boneDualQuaternions(through ? carriedPose(pose, through) : pose, being.headTurn(), being.chestSwell(), fitHands(being.hands()), out);
    },
    soles: (worn) => {
      const pose = poseOn(worn);
      if (!pose || !being) return [];
      const planted = being.plantedFeet();
      return SIDES.map((side) => ({ toe: pose[`toe${side}`], ankle: pose[`ankle${side}`], isPlanted: planted.includes(side) }));
    },
    noises: () => (being && isWhole && !sunk ? being.noises().map((noise) => ({ ...noise, own: false })) : []),
    keep: () => {
      const kept = { being, isWhole, hangs, blockedFor, sunk };
      const restore = being?.keep();
      return () => {
        ({ being, isWhole, hangs, blockedFor, sunk } = kept);
        restore?.();
      };
    },
  };
}
