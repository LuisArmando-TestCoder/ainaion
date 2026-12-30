/** @central The other people who have this world open, as the game knows them: when to be among them, which of them to draw and where to stand to meet one. Whoever looks away from the page, walks alone by choice or is elsewhere than in the open world gives up the seat. Whoever is so far away that the difference is less than a point of the picture walks with baked steps (engine/anim/people-motion.ts) instead of a skeleton; those steps are worked out once somebody else is there. Everyone keeps an arm's length in the picture: whoever stands on the very spot of the being, as two windows of one browser do, is shown beside it. On foot people are solid to each other, and `push` tells how far the being has to give way. */
import { type BodyPose, createWardrobe, DRAWN_BONES } from '../engine/body/index.ts';
import { type Likeness, type PeopleMotion } from '../engine/anim/index.ts';
import type { FarPerson, FrameView } from '../engine/gpu/index.ts';
import { add, cross, distanceBetween, DUAL_QUATERNION_FLOATS, length, normalize, scale, sub, tangentPart, type Vec3 } from '../engine/math/index.ts';
import { createGathering, type Dial, nearestFirst, NO_PUSH, type Own, type OwnedVessel, RELAY, STANDING_APART, type Person, webDial } from '../engine/net/index.ts';
import { OPEN_SPACE } from '../engine/world/index.ts';
import { shadowCasters } from './shadow-casters.ts';

export const OTHERS = { mostShown: 12, mostCasting: 4, farthest: 400, closest: STANDING_APART.metres, coated: 1, meetsAt: 1.4, bakedBeyond: 35, unseenRadians: 0.0015 } as const;
export const LIVE_RELAY = 'wss://ainaion-server.onrender.com';

const AT_HOME = ['localhost', '127.0.0.1'];

export const relayAddress = ({ hostname, host }: Pick<Location, 'hostname' | 'host'>, live: string = LIVE_RELAY): string | undefined => {
  if (AT_HOME.includes(hostname)) return `ws://${host}${RELAY.path}`;
  return live ? `${live}${RELAY.path}` : undefined;
};

export type CompanyShown = Pick<FrameView, 'visitors' | 'crowd' | 'casting'>;

export interface Standpoint {
  readonly at: Vec3;
  readonly facing: Vec3;
}

export interface FarSteps {
  readonly bake: () => Promise<PeopleMotion>;
  readonly failed: (error: unknown) => void;
}

export const isUnseen = ({ metresOff }: Likeness, metres: number): boolean => metres > OTHERS.bakedBeyond && metresOff < metres * OTHERS.unseenRadians;

export interface Company {
  readonly setOn: (isOn: boolean) => void;
  readonly step: (own: Own, isInWorld: boolean, seconds: number) => void;
  readonly push: () => Vec3;
  readonly vessels: () => readonly OwnedVessel[];
  readonly shown: (eye: Vec3, being: Standpoint) => CompanyShown;
  readonly meetingPlace: (from: Vec3) => Standpoint | undefined;
}

export const ALONE: CompanyShown = { visitors: [], crowd: undefined, casting: [] };
const lowestOf = (pose: BodyPose, from: Vec3): number => Math.min(...Object.values(pose).map((joint) => distanceBetween(joint, from)));
const CENTRE: Vec3 = [0, 0, 0];

const LEANS = 0.05;

export function besideOf({ at: being, facing }: Standpoint, pose: BodyPose): BodyPose {
  const up = normalize(being);
  const away = sub(pose.pelvis, being);
  const metres = length(away);
  if (metres >= OTHERS.closest) return pose;
  const aside = normalize(add(tangentPart(away, up), scale(cross(facing, up), LEANS)));
  const shift = scale(aside, OTHERS.closest - metres);
  return Object.fromEntries(Object.entries(pose).map(([joint, at]) => [joint, add(at, shift)])) as unknown as BodyPose;
}

function besideFeet({ pose, forward }: Person): Standpoint {
  const { pelvis } = pose;
  const feet = scale(pelvis, lowestOf(pose, CENTRE) / distanceBetween(pelvis, CENTRE));
  return { at: add(feet, scale(forward, -OTHERS.meetsAt)), facing: forward };
}

export function createCompany(dial: Dial | undefined, page: Document, signal: AbortSignal, farSteps?: FarSteps): Company {
  const gathering = dial && createGathering(dial);
  const wardrobe = createWardrobe();
  const bones = Array.from({ length: OTHERS.mostShown }, () => new Float32Array(DRAWN_BONES.length * DUAL_QUATERNION_FLOATS));
  let isOn = true;
  let isAmongOthers = false;
  let steps: PeopleMotion | undefined;
  let isBaking = false;
  const bakeSteps = (): void => {
    if (isBaking || !farSteps) return;
    isBaking = true;
    farSteps.bake().then((baked) => (steps = baked), farSteps.failed);
  };
  const rest = (): void => {
    if (isAmongOthers) gathering?.leave();
    isAmongOthers = false;
  };
  page.addEventListener('visibilitychange', () => {
    if (page.hidden) rest();
  }, { signal });
  signal.addEventListener('abort', rest, { once: true });
  return {
    setOn: (wanted) => {
      isOn = wanted;
      if (!isOn) rest();
    },
    step: (own, isInWorld, seconds) => {
      if (!isOn || !isInWorld || page.hidden) {
        rest();
        return;
      }
      isAmongOthers = true;
      gathering?.step(own, seconds);
      if (gathering && gathering.others().length > 0) bakeSteps();
    },
    push: () => gathering?.push() ?? NO_PUSH,
    vessels: () => (isAmongOthers && gathering ? gathering.vessels() : []),
    shown: (eye, being) => {
      if (!gathering || !isAmongOthers) return ALONE;
      const inSight = nearestFirst(gathering.others(), eye).filter(({ pose }) => distanceBetween(pose.pelvis, eye) < OTHERS.farthest).map((person) => ({ ...person, pose: besideOf(being, person.pose) }));
      const posed: Person[] = [];
      const people: FarPerson[] = [];
      inSight.forEach((person) => {
        const { body, pose, forward } = person;
        const metres = distanceBetween(pose.pelvis, eye);
        const isFull = posed.length === OTHERS.mostShown;
        const likeness = steps && (isFull || metres > OTHERS.bakedBeyond) ? steps.likenessOf(body, pose, forward) : undefined;
        if (likeness && (isFull || isUnseen(likeness, metres))) people.push({ ...likeness, body, clip: OPEN_SPACE, coated: OTHERS.coated });
        else if (!isFull) posed.push(person);
      });
      return {
        crowd: steps && { steps, people },
        visitors: posed.map(({ body, pose, hands, headTurn, chestSwell }, index) => ({ bones: wardrobe[body].skinning.boneDualQuaternions(pose, headTurn, chestSwell, wardrobe[body].fitHands(hands), bones[index]), clip: OPEN_SPACE, coated: OTHERS.coated, body })),
        casting: inSight.slice(0, OTHERS.mostCasting).map(({ pose }) => shadowCasters(pose)),
      };
    },
    meetingPlace: (from) => {
      const nearest = gathering?.nearest(from);
      return nearest && besideFeet(nearest);
    },
  };
}

export const companyOf = (page: Document, signal: AbortSignal, farSteps: FarSteps): Company => {
  const address = relayAddress(page.location);
  return createCompany(address === undefined ? undefined : webDial(address), page, signal, farSteps);
};
