/** @central Where the first lesson is held: at the edge of the great temple's terrace, where a stone thrown level has the summit below it and nothing in its way all around the world. The places are told on the temple's own floor plan. tests/classroom.test.ts throws the stone around and fails when anything is ever built in its way. */
import { add, dot, length, normalize, scale, sub, type Vec3 } from '../../engine/math/index.ts';
import { circleSeconds, circleSpeed, escapeSpeed, gravityAt, type StoneLand } from '../../engine/physics/index.ts';
import { SEA_RADIUS, type Temple, templePlace } from '../../engine/world/index.ts';
import type { Facts } from './first-lesson.ts';

export const LESSON_PLACE = { ahead: -19, stands: -18.6, light: -40, hand: 1.6, highest: 505 } as const;

export interface LessonPlace {
  readonly feet: Vec3;
  readonly hand: Vec3;
  readonly up: Vec3;
  readonly toward: Vec3;
  readonly light: Vec3;
  readonly facts: Facts;
}

const P = LESSON_PLACE;

export const landOver = (topAt: (direction: Vec3) => number): StoneLand => ({ topAt, highest: P.highest });

export function lessonPlaceOn(temple: Temple, topAt: (direction: Vec3) => number): LessonPlace {
  const standing = (aside: number): Vec3 => {
    const up = normalize(templePlace(temple, [P.ahead, 0, aside]));
    return scale(up, topAt(up));
  };
  const [feet, light] = [standing(P.stands), standing(P.light)];
  const up = normalize(feet);
  const hand = add(feet, scale(up, P.hand));
  const across = sub(light, scale(up, dot(light, up)));
  const handRadius = length(hand);
  return {
    feet,
    hand,
    up,
    toward: normalize(across),
    light,
    facts: {
      handRadius,
      gravity: gravityAt(handRadius),
      seaGravity: gravityAt(SEA_RADIUS),
      drop: handRadius - length(light),
      away: Math.atan2(length(across), dot(light, up)) * length(light),
      circleSpeed: circleSpeed(handRadius),
      circleSeconds: circleSeconds(handRadius),
      escapeSpeed: escapeSpeed(handRadius),
    },
  };
}
