import { add, cross, dot, normalize, scale, tangentPart, type Vec3 } from '../engine/math/index.ts';
import { PACES, rightOf, upOf, type WalkerIntent, type WalkerState } from '../engine/physics/index.ts';

export interface MoveCommand {
  readonly ahead: number;
  readonly aside: number;
  readonly sprinting: boolean;
  readonly walking: boolean;
  readonly sliding: boolean;
  readonly jumping: boolean;
  readonly digging: boolean;
}

export interface Look {
  readonly aside: number;
  readonly up: number;
}

export const STILL: MoveCommand = { ahead: 0, aside: 0, sprinting: false, walking: false, sliding: false, jumping: false, digging: false };

export const STEERING = {
  deadZone: 0.18,
  strollTilt: 0.45,
  walkTilt: 0.8,
  turnGain: 4,
  quickestTurn: 2.2,
} as const;

export function withoutDeadZone(x: number, y: number): readonly [number, number] {
  const tilt = Math.hypot(x, y);
  if (tilt < STEERING.deadZone) return [0, 0];
  const live = Math.min(1, (tilt - STEERING.deadZone) / (1 - STEERING.deadZone));
  return [(x / tilt) * live, (y / tilt) * live];
}

function tiltPace(tilt: number): number {
  if (tilt <= STEERING.strollTilt) return (PACES.stroll * tilt) / STEERING.strollTilt;
  if (tilt <= STEERING.walkTilt) return PACES.stroll + ((PACES.walk - PACES.stroll) * (tilt - STEERING.strollTilt)) / (STEERING.walkTilt - STEERING.strollTilt);
  return PACES.walk + ((PACES.jog - PACES.walk) * (tilt - STEERING.walkTilt)) / (1 - STEERING.walkTilt);
}

export function paceOf(command: MoveCommand): number {
  const tilt = Math.min(1, Math.hypot(command.ahead, command.aside));
  if (tilt === 0) return 0;
  if (command.sprinting) return PACES.sprint;
  return command.walking ? Math.min(tiltPace(tilt), PACES.walk) : tiltPace(tilt);
}

export function intentToward(wanted: Vec3, pace: number, walker: WalkerState): Pick<WalkerIntent, 'forward' | 'turn'> {
  const error = Math.atan2(dot(wanted, rightOf(walker)), dot(wanted, walker.forward));
  const turn = Math.max(-STEERING.quickestTurn, Math.min(STEERING.quickestTurn, error * STEERING.turnGain));
  return { forward: pace * Math.max(0, Math.cos(error)), turn };
}

export function steerIntent(command: MoveCommand, cameraForward: Vec3, walker: WalkerState, bent: (wanted: Vec3) => Vec3 = (wanted) => wanted): WalkerIntent {
  const pace = paceOf(command);
  const up = upOf(walker);
  const acrobatics = { slide: command.sliding, jump: command.jumping, aim: Math.asin(Math.max(-1, Math.min(1, dot(normalize(cameraForward), up)))) };
  if (pace === 0) return { forward: 0, turn: 0, ...acrobatics };
  const ahead = normalize(tangentPart(cameraForward, up));
  const aside = cross(ahead, up);
  const wanted = normalize(add(scale(ahead, command.ahead), scale(aside, command.aside)));
  return { ...intentToward(bent(wanted), pace, walker), ...acrobatics };
}

export interface HeadingLatch {
  readonly reference: (command: MoveCommand, cameraForward: Vec3, up: Vec3) => Vec3;
  readonly carry: (through: (direction: Vec3) => Vec3) => void;
}

export const LATCH = { stickRadians: 0.2 } as const;

export function createHeadingLatch(): HeadingLatch {
  let held: { readonly stick: number; readonly forward: Vec3 } | null = null;
  return {
    carry: (through) => {
      held = held && { stick: held.stick, forward: through(held.forward) };
    },
    reference: (command, cameraForward, up) => {
      const seen = normalize(tangentPart(cameraForward, up));
      if (command.ahead === 0 && command.aside === 0) {
        held = null;
        return seen;
      }
      const stick = Math.atan2(command.aside, command.ahead);
      const turned = held === null ? Infinity : Math.abs(Math.atan2(Math.sin(stick - held.stick), Math.cos(stick - held.stick)));
      held = held === null || turned > LATCH.stickRadians ? { stick, forward: seen } : { stick: held.stick, forward: normalize(tangentPart(held.forward, up)) };
      return held.forward;
    },
  };
}
