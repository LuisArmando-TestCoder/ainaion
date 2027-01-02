/** @central The other people who have this world open, as the game knows them: when to be among them, which of them to draw and where to stand to meet one. Whoever looks away from the page, walks alone by choice or is elsewhere than in the open world gives up the seat. Whoever is so far away that the difference is less than a point of the picture walks with baked steps (engine/anim/people-motion.ts) instead of a skeleton; those steps are worked out once somebody else is there. Everyone keeps an arm's length in the picture: whoever stands on the very spot of the being, as two windows of one browser do, is shown beside it. Whoever stands in a doorway is drawn as two halves, one at each end, and distances are counted from every place one looks from, so somebody beyond an open portal is as near as they look. On foot people are solid to each other, and `push` tells how far the being has to give way. */
import { type BodyPose, createWardrobe, DRAWN_BONES, UNDRESSED } from '../engine/body/index.ts';
import { type Likeness, type PeopleMotion } from '../engine/anim/index.ts';
import type { FarPerson, FrameView } from '../engine/gpu/index.ts';
import { add, cross, distanceBetween, DUAL_QUATERNION_FLOATS, length, normalize, scale, sub, tangentPart, type Vec3 } from '../engine/math/index.ts';
import { createGathering, type Dial, NO_COLOUR, NO_PUSH, type Own, type OwnedBoard, type OwnedVessel, RELAY, type SharedWay, STANDING_APART, type Person, type ThingsHere, webDial } from '../engine/net/index.ts';
import { metresFromNearest, type PortalPair } from '../engine/world/index.ts';
import type { OtherOnFire } from './fires.ts';
import { gatesAt, type Half, halvesOf } from './half-through.ts';
import { boardCasting, boardOnThisSide, boardRowOf } from './shared-boards.ts';
import { shadowCasters } from './shadow-casters.ts';

export const OTHERS = { mostShown: 12, mostCasting: 4, farthest: 400, closest: STANDING_APART.metres, coated: 0, meetsAt: 1.4, bakedBeyond: 35, unseenRadians: 0.0015 } as const;
export const LIVE_RELAY = 'wss://ainaion-server.onrender.com';

const AT_HOME = ['localhost', '127.0.0.1'];

export const relayAddress = ({ hostname, host }: Pick<Location, 'hostname' | 'host'>, live: string = LIVE_RELAY): string | undefined => {
  if (AT_HOME.includes(hostname)) return `ws://${host}${RELAY.path}`;
  return live ? `${live}${RELAY.path}` : undefined;
};

export interface CompanyShown extends Pick<FrameView, 'visitors' | 'crowd' | 'casting' | 'dressed'> {
  readonly boards: readonly Float32Array[];
  readonly onFire: readonly OtherOnFire[];
}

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
  readonly step: (own: Own, isInWorld: boolean, seconds: number, ways?: readonly PortalPair[]) => void;
  readonly push: () => Vec3;
  readonly vessels: () => readonly OwnedVessel[];
  readonly boards: () => readonly OwnedBoard[];
  readonly ways: () => ReadonlyMap<number, SharedWay>;
  readonly places: () => readonly Vec3[];
  readonly shown: (eyes: readonly Vec3[], being: Standpoint) => CompanyShown;
  readonly meetingPlace: (from: Vec3) => Standpoint | undefined;
}

export const ALONE: CompanyShown = { visitors: [], crowd: undefined, casting: [], dressed: [], boards: [], onFire: [] };
const lowestOf = (pose: BodyPose, from: Vec3): number => Math.min(...Object.values(pose).map((joint) => distanceBetween(joint, from)));
const CENTRE: Vec3 = [0, 0, 0];
const NO_WAYS: ReadonlyMap<number, SharedWay> = new Map();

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

export function createCompany(dial: Dial | undefined, page: Document, signal: AbortSignal, farSteps?: FarSteps, things?: ThingsHere): Company {
  let ways: readonly PortalPair[] = [];
  const gathering = dial && createGathering(dial, (place) => gatesAt(ways, place), things);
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
    step: (own, isInWorld, seconds, known = []) => {
      ways = known;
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
    boards: () => (isAmongOthers && gathering ? gathering.boards() : []),
    ways: () => (isAmongOthers && gathering ? gathering.ways() : NO_WAYS),
    places: () => (isAmongOthers && gathering ? gathering.places() : []),
    shown: (eyes, being) => {
      if (!gathering || !isAmongOthers) return ALONE;
      const metresOff = ({ pose }: Person): number => metresFromNearest(eyes, pose.pelvis);
      const inSight = gathering.others().filter((person) => metresOff(person) < OTHERS.farthest).toSorted((a, b) => metresOff(a) - metresOff(b)).map((person) => ({ ...person, pose: besideOf(being, person.pose) }));
      const halves = inSight.flatMap((person) => halvesOf(person, ways));
      const posed: Half[] = [];
      const people: FarPerson[] = [];
      halves.forEach((half) => {
        const { person, clip } = half;
        const { body, pose, forward, colour = NO_COLOUR } = person;
        const metres = metresOff(person);
        const isFull = posed.length === OTHERS.mostShown;
        const likeness = steps && (isFull || metres > OTHERS.bakedBeyond) ? steps.likenessOf(body, pose, forward) : undefined;
        if (likeness && (isFull || isUnseen(likeness, metres))) people.push({ ...likeness, body, clip, coated: OTHERS.coated, colour });
        else if (!isFull) posed.push(half);
      });
      const visitors = posed.map(({ person: { body, pose, hands, headTurn, chestSwell, colour = NO_COLOUR, outfit = UNDRESSED }, clip }, index) => ({ bones: wardrobe[body].skinning.boneDualQuaternions(pose, headTurn, chestSwell, wardrobe[body].fitHands(hands), bones[index]), clip, coated: OTHERS.coated, body, colour, outfit }));
      return {
        crowd: steps && { steps, people },
        visitors,
        dressed: posed.flatMap(({ person: { outfit = UNDRESSED, seat = 0, pose } }, index) => (outfit.size > 0 ? [{ ...visitors[index]!, outfit, pose, who: seat, isOwn: false }] : [])),
        casting: halves.slice(0, OTHERS.mostCasting).map(({ person: { pose, board } }) => [...shadowCasters(pose), ...(board ? boardCasting(board) : [])]),
        boards: halves.flatMap((half) => boardOnThisSide(half) ?? []).map(boardRowOf),
        onFire: halves.flatMap(({ person: { pose, burning } }) => (burning ? [{ pose, burning }] : [])),
      };
    },
    meetingPlace: (from) => {
      const nearest = gathering?.nearest(from);
      return nearest && besideFeet(nearest);
    },
  };
}

export const companyOf = (page: Document, signal: AbortSignal, farSteps: FarSteps, things: ThingsHere): Company => {
  const address = relayAddress(page.location);
  return createCompany(address === undefined ? undefined : webDial(address), page, signal, farSteps, things);
};
