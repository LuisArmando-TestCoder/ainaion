/** @central The rules of every parkour move: when a jump, double jump or bullet jump launches, which move climbs a ledge of which height, and the path the body takes over it. The walker asks here and only applies the answer. */
import { FEATS, type Feat } from '../anim/acrobatics.ts';
import { SOMERSAULT } from '../anim/somersault.ts';
import { length, mix, normalize, scale, type Vec3 } from '../math/vec3.ts';

export const PARKOUR = {
  jump: { speed: 4.4, airJumps: 1, airSpeed: 4 },
  bullet: { launch: 7.5, perSpeed: 0.35, aboveAim: 0.75, flattest: 0.3, steepest: 1.25 },
  air: { control: 0.8 },
  slide: { boost: 2, cooldownSeconds: 1 },
  cutShort: { rightsItselfIn: 0.3 },
  ledge: { runningSpeed: 2.4, reach: 1, probes: [0.15, 0.3, 0.45, 0.6, 0.8, 1], riseDoneBy: 0.5, crossingFrom: 0.5, carriesDown: 0.55, clearsAt: 2 },
  ledgeMoves: [
    { feat: 'step', highest: 0.8, keeps: 1 },
    { feat: 'vault', highest: 1.3, keeps: 0.85 },
    { feat: 'mantle', highest: 2.2, keeps: 0.35 },
  ],
} as const;

export type LedgeMove = (typeof PARKOUR.ledgeMoves)[number];

export interface Ledge {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly over: number;
  readonly rim: number;
}

export interface Leap {
  readonly feat: Feat;
  readonly up: number;
  readonly ahead: number;
  readonly airJumps: number;
}

export interface Leaper {
  readonly grounded: boolean;
  readonly crouched: boolean;
  readonly speed: number;
  readonly airJumps: number;
}

export interface JumpAsk {
  readonly held: boolean;
  readonly pressed: boolean;
  readonly aim: number;
}

function bulletJump(body: Leaper, aim: number): Leap {
  const { launch, perSpeed, aboveAim, flattest, steepest } = PARKOUR.bullet;
  const elevation = Math.max(flattest, Math.min(steepest, aim + aboveAim));
  const power = launch + perSpeed * Math.max(0, body.speed);
  return { feat: 'bullet', up: power * Math.sin(elevation), ahead: Math.max(body.speed, power * Math.cos(elevation)), airJumps: 0 };
}

export function leapFor(body: Leaper, ask: JumpAsk): Leap | null {
  if (body.grounded && body.crouched && ask.pressed) return bulletJump(body, ask.aim);
  if (body.grounded && ask.held) return { feat: 'none', up: PARKOUR.jump.speed, ahead: body.speed, airJumps: 0 };
  if (!body.grounded && ask.pressed && body.airJumps < PARKOUR.jump.airJumps) return { feat: 'flip', up: PARKOUR.jump.airSpeed, ahead: body.speed, airJumps: body.airJumps + 1 };
  return null;
}

export function ledgeMoveFor(height: number): LedgeMove | null {
  return height > 0 ? (PARKOUR.ledgeMoves.find((move) => height <= move.highest) ?? null) : null;
}

const smooth = (value: number): number => {
  const share = Math.max(0, Math.min(1, value));
  return share * share * (3 - 2 * share);
};

const shareAcross = (progress: number): number => smooth((progress - PARKOUR.ledge.crossingFrom) / (1 - PARKOUR.ledge.crossingFrom));

export const fallsAway = (from: number, floor: number): boolean => floor < from - PARKOUR.ledge.carriesDown;

export const isPastItsRim = (ledge: Ledge, progress: number): boolean => shareAcross(progress) > ledge.rim;

export function ledgePoint(ledge: Ledge, progress: number): Vec3 {
  const risen = smooth(progress / PARKOUR.ledge.riseDoneBy);
  const across = shareAcross(progress);
  const radius = length(ledge.from) + (ledge.over - length(ledge.from)) * risen + (length(ledge.to) - ledge.over) * across;
  return scale(normalize(mix(ledge.from, ledge.to, across)), radius);
}

export function featProgress(feat: Feat, progress: number, seconds: number, landsIn = Infinity): number {
  if (feat === 'none') return 0;
  const natural = seconds / FEATS[feat].seconds;
  const hurried = feat === 'flip' && progress > SOMERSAULT.kicked ? ((1 - progress) * seconds) / Math.max(seconds, landsIn) : 0;
  return progress + Math.max(natural, hurried);
}

interface FeatInProgress {
  readonly feat: Feat;
  readonly featProgress: number;
}

export function isCutShort(before: FeatInProgress, after: FeatInProgress, seconds: number): boolean {
  const goesOn = after.feat === before.feat && after.featProgress > before.featProgress;
  return before.feat !== 'none' && !goesOn && featProgress(before.feat, before.featProgress, seconds) < 1;
}
