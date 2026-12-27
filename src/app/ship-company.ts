/** @central The ship as company: sent up empty once it is whole, it stays high over the being wherever he goes, and called it comes down beside him with its tail toward him, so he can walk straight in. A ship left standing far away comes too. This decides where it should be; physics/ship-company.ts flies it there. */
import { distanceBetween, dot, length, normalize, sub, tangentPart, type Vec3 } from '../engine/math/index.ts';
import { approachAim, beginLanding, circlingAim, COMPANY, type Craft, flownAlone, type FlightSpace, groundMetres, HANDS_OFF, isReadyToLand, keptNear, stepCraft } from '../engine/physics/index.ts';
import { GREAT_SHIP, groundNormal, type Landing, landingAt, type LandingWorld, ringAround } from '../engine/world/index.ts';
import { standingPose } from './ship-journey.ts';

export const SHIP_COMPANY = {
  sentWithin: 45,
  landsAway: [27, 34, 42, 52, 64, 78, 94, 112],
  bearings: 24,
  asideCosts: 110,
  asksAgainWithin: 15,
  asksAgainBeyond: 125,
  aboveTheBeing: 130,
  isUpWithin: 12,
  toldSeconds: 7,
  sorrySeconds: 3,
  hushes: 0.5,
} as const;

export type CompanyStage = 'ground' | 'rising' | 'above' | 'coming';

export interface CompanyHands {
  readonly calls: boolean;
  readonly mayCall: boolean;
  readonly being: Vec3;
  readonly forward: Vec3;
  readonly hatch: number;
}

export interface ShipCompany {
  readonly stage: () => CompanyStage;
  readonly stageFor: () => number;
  readonly foundNoGround: () => boolean;
  readonly loudness: () => number;
  readonly wasSent: () => boolean;
  readonly isNear: (craft: Craft | null, being: Vec3) => boolean;
  readonly landingNear: (being: Vec3, forward: Vec3) => { readonly landing: Landing; readonly normal: Vec3 } | null;
  readonly step: (craft: Craft, hands: CompanyHands, seconds: number) => Craft;
  readonly rest: () => void;
  readonly resume: (stage: CompanyStage) => void;
}

const LIFTING = { ...HANDS_OFF, lifts: true };

export function createShipCompany(land: LandingWorld, space: FlightSpace): ShipCompany {
  let stage: CompanyStage = 'ground';
  let stageFor = 0;
  let sorry = 0;
  let loudness = 1;
  let wasSent = false;
  let spot: { readonly at: Vec3; readonly normal: Vec3; readonly ahead: Vec3 } | null = null;

  const landingNear: ShipCompany['landingNear'] = (being, forward) => {
    const up = normalize(being);
    const spots = SHIP_COMPANY.landsAway.flatMap((metres) => ringAround(up, metres, SHIP_COMPANY.bearings).map((direction) => ({ direction, effort: metres + SHIP_COMPANY.asideCosts * (1 - dot(normalize(tangentPart(direction, up)), forward)) })));
    for (const { direction } of spots.sort((one, other) => one.effort - other.effort)) {
      const landing = landingAt(land, direction, GREAT_SHIP.room, false);
      if (landing) return { landing, normal: groundNormal(land.groundRadius, direction, GREAT_SHIP.room / 2) };
    }
    return null;
  };
  const isNear = (craft: Craft | null, being: Vec3): boolean => craft !== null && distanceBetween(craft.at, being) < SHIP_COMPANY.sentWithin;
  const turnTo = (next: CompanyStage): void => {
    [stage, stageFor] = [next, 0];
    wasSent ||= next !== 'ground';
  };
  const findSpot = ({ being, forward }: CompanyHands): boolean => {
    const found = landingNear(being, forward);
    if (!found) return false;
    const { landing, normal } = found;
    const ahead = normalize(tangentPart(sub(landing.direction, normalize(being)), normal));
    spot = { at: standingPose(landing, normal, ahead).at, normal, ahead };
    return true;
  };
  const call = (hands: CompanyHands): void => {
    if (hands.mayCall && findSpot(hands)) turnTo('coming');
    else sorry = SHIP_COMPANY.sorrySeconds;
  };
  const answer = (craft: Craft, hands: CompanyHands): void => {
    if (craft.mode === 'landing') return;
    if (stage === 'above') call(hands);
    else if (stage === 'coming') turnTo('rising');
    else if (stage === 'rising') {
      if (craft.mode === 'standing') turnTo('ground');
      else call(hands);
    } else if (isNear(craft, hands.being)) turnTo('rising');
    else call(hands);
  };
  const cruise = (being: Vec3): number => Math.max(space.seaRadius + COMPANY.height, length(being) + SHIP_COMPANY.aboveTheBeing);

  const comeDown = (craft: Craft, hands: CompanyHands, seconds: number): Craft => {
    const metres = groundMetres(spot!.at, hands.being);
    if (metres < SHIP_COMPANY.asksAgainWithin || metres > SHIP_COMPANY.asksAgainBeyond) {
      if (!hands.mayCall || !findSpot(hands)) turnTo('rising');
    }
    const aim = approachAim(craft, spot!.at, spot!.ahead, cruise(hands.being));
    return isReadyToLand(craft, aim) ? beginLanding(craft, spot!.at, spot!.normal, COMPANY.landsForSeconds) : flownAlone(craft, aim, space, seconds);
  };
  const flown = (standing: Craft, hands: CompanyHands, seconds: number): Craft => {
    if (stage === 'ground') return stepCraft(standing, HANDS_OFF, space, seconds);
    const craft = standing.mode === 'landing' ? standing : keptNear(standing, hands.being, cruise(hands.being));
    if (craft.mode === 'standing' || craft.mode === 'lifting') return stepCraft(craft, hands.hatch > 0 ? HANDS_OFF : LIFTING, space, seconds);
    if (craft.mode === 'landing') {
      const landed = stepCraft(craft, HANDS_OFF, space, seconds);
      if (landed.mode === 'standing') turnTo('ground');
      return landed;
    }
    if (stage === 'coming') return comeDown(craft, hands, seconds);
    const aim = circlingAim(craft, hands.being, cruise(hands.being));
    if (stage === 'rising' && Math.abs(length(craft.at) - aim.radius) < SHIP_COMPANY.isUpWithin) turnTo('above');
    return flownAlone(craft, aim, space, seconds);
  };

  return {
    stage: () => stage,
    stageFor: () => stageFor,
    foundNoGround: () => sorry > 0,
    loudness: () => loudness,
    wasSent: () => wasSent,
    isNear,
    landingNear,
    step: (craft, hands, seconds) => {
      stageFor += seconds;
      sorry = Math.max(0, sorry - seconds);
      loudness += ((stage === 'above' ? 0 : 1) - loudness) * (1 - Math.exp(-SHIP_COMPANY.hushes * seconds));
      if (hands.calls) answer(craft, hands);
      return flown(craft, hands, seconds);
    },
    resume: (kept) => {
      if (kept !== 'ground') turnTo('rising');
    },
    rest: () => {
      turnTo('ground');
      [spot, sorry, loudness] = [null, 0, 1];
    },
  };
}
