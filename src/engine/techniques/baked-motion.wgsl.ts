/** @central How a movement that was worked out beforehand is read on the card (math/baked-motion.ts lays the sheet). `movedPlace` gives where a corner is and `movedCorner` also which way it faces, at any `turn` of its round, of which only the part after the point counts, and at any `mood` from 0 to 1; both slide between the baked moments and moods, so nothing jumps. `motionWgsl` writes down where a motion lies in its sheet. */
import { MOTION_SHEET as S, type LaidMotion } from '../math/baked-motion.ts';

export const motionWgsl = (name: string, { first, corners, moments, moods }: LaidMotion): string => `const ${name} = Motion(${first}u, ${corners}u, ${moments}u, ${moods}u);`;

export const bakedMotionWgsl = (group: number): string => `
@group(${group}) @binding(0) var motions: texture_2d<f32>;

struct Motion {
  first: u32,
  corners: u32,
  moments: u32,
  moods: u32,
}

struct Moved {
  place: vec3f,
  normal: vec3f,
}

fn motionTexel(at: u32) -> vec3f {
  return textureLoad(motions, vec2u(at % ${S.width}u, at / ${S.width}u), 0).xyz;
}

fn movedIn(motion: Motion, corner: u32, turn: f32, mood: u32, part: u32) -> vec3f {
  let place = fract(turn) * f32(motion.moments);
  let moment = u32(place) % motion.moments;
  let start = motion.first + (mood * motion.moments * motion.corners + corner) * ${S.texels}u + part;
  let stride = motion.corners * ${S.texels}u;
  return mix(motionTexel(start + moment * stride), motionTexel(start + (moment + 1u) % motion.moments * stride), fract(place));
}

fn movedPart(motion: Motion, corner: u32, turn: f32, mood: f32, part: u32) -> vec3f {
  let place = clamp(mood, 0.0, 1.0) * f32(motion.moods - 1u);
  let calm = movedIn(motion, corner, turn, u32(place), part);
  if (fract(place) == 0.0) {
    return calm;
  }
  return mix(calm, movedIn(motion, corner, turn, u32(place) + 1u, part), fract(place));
}

fn movedPlace(motion: Motion, corner: u32, turn: f32, mood: f32) -> vec3f {
  return movedPart(motion, corner, turn, mood, 0u);
}

fn movedCorner(motion: Motion, corner: u32, turn: f32, mood: f32) -> Moved {
  return Moved(movedPlace(motion, corner, turn, mood), normalize(movedPart(motion, corner, turn, mood, 1u)));
}
`;
