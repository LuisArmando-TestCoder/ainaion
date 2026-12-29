/** @central The slide as a body with weight on a slope. Gravity pulls it down whichever way the ground falls, also sideways, so a slide across a slope bends downhill on its own. The feet can push back in two ways: `edge` is how hard they press sideways to carve a turn, and `dig` how far they stand across the way to brake. Both cost speed, and neither can hold more than the ground gives, which is less the steeper it is and the weaker the world pulls. On slick ground nothing rubs, a kick adds a little, and the slope alone says how fast it goes, up to what the ground allows. `felt` is the push of the ground on the body, sideways and ahead; anim/sliding.ts leans the body along it. */
import { GRAVITY } from '../gravity/pull.ts';
import { smoothstep } from '../math/smoothstep.ts';
import type { Side } from '../body/anatomy.ts';

export const SLIDE = {
  entrySpeed: 2,
  slowest: 0.9,
  fastest: 9,
  friction: 1.6,
  settleSeconds: 0.22,
  grip: 6.5,
  fullEdgeAt: 1.5,
  edgeSettles: 0.1,
  digs: 4.5,
  digSettles: 0.13,
  digsBelowPace: 1.2,
  coasting: 0.25,
  carvingCosts: 0.12,
  quickestTurn: 2.4,
  feltSettles: 0.09,
  kicks: 1,
} as const;

export interface Skid {
  readonly edge: number;
  readonly dig: number;
  readonly aside: number;
  readonly ahead: number;
  readonly lead: Side;
}

export interface Slick {
  readonly share: number;
  readonly swiftest: number;
}

export interface SlideAsk {
  readonly speed: number;
  readonly forward: number;
  readonly turn: number;
  readonly slope: number;
  readonly sideSlope: number;
  readonly gravity: number;
  readonly slick?: Slick;
}

export interface SlideStep {
  readonly skid: Skid;
  readonly speed: number;
  readonly turned: number;
}

export const NOT_SLICK: Slick = { share: 0, swiftest: 0 };
export const NO_SKID: Skid = { edge: 0, dig: 0, aside: 0, ahead: 0, lead: 'L' };

const toward = (from: number, to: number, settles: number, seconds: number): number => from + (to - from) * (1 - Math.exp(-seconds / settles));
const clamped = (value: number, most: number): number => Math.max(-most, Math.min(most, value));

function wantedDig({ forward, turn, slick }: SlideAsk): number {
  return forward === 0 && turn === 0 ? SLIDE.coasting * (1 - (slick?.share ?? 0)) : 1 - smoothstep(0, SLIDE.digsBelowPace, forward);
}

export function slideStep(skid: Skid, ask: SlideAsk, seconds: number): SlideStep {
  const { speed, slope, sideSlope, gravity, forward, slick = NOT_SLICK } = ask;
  const press = gravity / GRAVITY / Math.hypot(1, slope, sideSlope);
  const dig = toward(skid.dig, wantedDig(ask), SLIDE.digSettles, seconds);
  const edge = toward(skid.edge, clamped(ask.turn / SLIDE.fullEdgeAt, 1) * SLIDE.grip * press, SLIDE.edgeSettles, seconds);
  const drag = (SLIDE.friction * (1 - slick.share) + SLIDE.digs * dig) * press + SLIDE.carvingCosts * Math.abs(edge);
  const kick = forward > 0 ? SLIDE.kicks * slick.share : 0;
  const next = Math.max(0, Math.min(Math.max(SLIDE.fastest, slick.swiftest), speed - (GRAVITY * slope * press + drag - kick) * seconds));
  const turnRate = clamped((edge - GRAVITY * sideSlope * press) / Math.max(SLIDE.slowest, next), SLIDE.quickestTurn);
  const felt = { aside: turnRate * next, ahead: (next - speed) / seconds };
  return {
    skid: { ...skid, dig, edge, aside: toward(skid.aside, felt.aside, SLIDE.feltSettles, seconds), ahead: toward(skid.ahead, felt.ahead, SLIDE.feltSettles, seconds) },
    speed: next,
    turned: turnRate * seconds,
  };
}
