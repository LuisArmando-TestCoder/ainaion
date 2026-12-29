/** @central The other people who have this world open, as the game knows them: when to be among them, which of them to draw and where to stand to meet one. Whoever looks away from the page, walks alone by choice or is elsewhere than in the open world gives up the seat. Whoever stands inside the being is not drawn, so that everyone who arrives at the same spot does not see a knot of limbs. */
import { type BodyPose, createWardrobe, DRAWN_BONES } from '../engine/body/index.ts';
import type { FrameView } from '../engine/gpu/index.ts';
import { add, distanceBetween, DUAL_QUATERNION_FLOATS, scale, type Vec3 } from '../engine/math/index.ts';
import { createGathering, type Dial, nearestFirst, type Person, RELAY, webDial } from '../engine/net/index.ts';
import { OPEN_SPACE } from '../engine/world/index.ts';
import { shadowCasters } from './shadow-casters.ts';

export const OTHERS = { mostShown: 12, mostCasting: 4, farthest: 400, closest: 0.45, coated: 1, meetsAt: 1.4 } as const;
export const LIVE_RELAY = '';

const AT_HOME = ['localhost', '127.0.0.1'];

export const relayAddress = ({ hostname, host }: Pick<Location, 'hostname' | 'host'>, live: string = LIVE_RELAY): string | undefined => {
  if (AT_HOME.includes(hostname)) return `ws://${host}${RELAY.path}`;
  return live ? `${live}${RELAY.path}` : undefined;
};

export type CompanyShown = Pick<FrameView, 'humans' | 'casting'>;

export interface MeetingPlace {
  readonly at: Vec3;
  readonly facing: Vec3;
}

export interface Company {
  readonly setOn: (isOn: boolean) => void;
  readonly step: (own: () => Person, isInWorld: boolean, seconds: number) => void;
  readonly shown: (from: Vec3) => CompanyShown;
  readonly meetingPlace: (from: Vec3) => MeetingPlace | undefined;
}

export const ALONE: CompanyShown = { humans: [], casting: [] };
const lowestOf = (pose: BodyPose, from: Vec3): number => Math.min(...Object.values(pose).map((joint) => distanceBetween(joint, from)));
const CENTRE: Vec3 = [0, 0, 0];

function besideFeet({ pose, forward }: Person): MeetingPlace {
  const { pelvis } = pose;
  const feet = scale(pelvis, lowestOf(pose, CENTRE) / distanceBetween(pelvis, CENTRE));
  return { at: add(feet, scale(forward, -OTHERS.meetsAt)), facing: forward };
}

export function createCompany(dial: Dial | undefined, page: Document, signal: AbortSignal): Company {
  const gathering = dial && createGathering(dial);
  const wardrobe = createWardrobe();
  const bones = Array.from({ length: OTHERS.mostShown }, () => new Float32Array(DRAWN_BONES.length * DUAL_QUATERNION_FLOATS));
  let isOn = true;
  let isAmongOthers = false;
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
    },
    shown: (from) => {
      if (!gathering || !isAmongOthers) return ALONE;
      const inSight = nearestFirst(gathering.others(), from).filter(({ pose }) => {
        const metres = distanceBetween(pose.pelvis, from);
        return metres > OTHERS.closest && metres < OTHERS.farthest;
      }).slice(0, OTHERS.mostShown);
      return {
        humans: inSight.map(({ body, pose, hands, headTurn, chestSwell }, index) => ({ bones: wardrobe[body].skinning.boneDualQuaternions(pose, headTurn, chestSwell, wardrobe[body].fitHands(hands), bones[index]), clip: OPEN_SPACE, coated: OTHERS.coated, body })),
        casting: inSight.slice(0, OTHERS.mostCasting).map(({ pose }) => shadowCasters(pose)),
      };
    },
    meetingPlace: (from) => {
      const nearest = gathering?.nearest(from);
      return nearest && besideFeet(nearest);
    },
  };
}

export const companyOf = (page: Document, signal: AbortSignal): Company => {
  const address = relayAddress(page.location);
  return createCompany(address === undefined ? undefined : webDial(address), page, signal);
};
