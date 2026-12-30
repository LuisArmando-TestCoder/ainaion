/** @central A movement worked out once and then only read: where every corner of a small body is at each moment of one round of it, for each of its moods, such as beating or gliding, or walking slowly or fast. Many motions lie in one sheet, and there is one sheet for each of MOTION_TIERS: `players` for the people who play, `shown` for animals that are there to be looked at and that nobody has to follow, and `tracked` for animals that touch the world or the players and are followed one by one. Which sheet a motion belongs to is decided by that alone. A corner takes MOTION_SHEET.texels texels, its place and then its normal; techniques/baked-motion.wgsl.ts reads them back. */
import { hurried, type Patient } from './patience.ts';
import type { Vec3 } from './vec3.ts';

export const MOTION_TIERS = ['players', 'shown', 'tracked'] as const;
export type MotionTier = (typeof MOTION_TIERS)[number];

export const MOTION_SHEET = { width: 1024, texels: 2, channels: 4, cornersAtOnce: 64 } as const;

export interface MovedCorner {
  readonly place: Vec3;
  readonly normal: Vec3;
}

export interface MotionSize {
  readonly corners: number;
  readonly moments: number;
  readonly moods: number;
}

export interface Motion extends MotionSize {
  readonly poseAt: (turn: number, mood: number) => (corner: number) => MovedCorner;
}

export interface LaidMotion extends MotionSize {
  readonly first: number;
}

export interface MotionSheet {
  readonly tier: MotionTier;
  readonly height: number;
  readonly texels: Uint16Array<ArrayBuffer>;
}

const cornersIn = ({ corners, moments, moods }: MotionSize): number => corners * moments * moods;

export function laidInOrder<Name extends string>(motions: Readonly<Record<Name, MotionSize>>): Readonly<Record<Name, LaidMotion>> {
  let first = 0;
  return Object.fromEntries(Object.entries<MotionSize>(motions).map(([name, { corners, moments, moods }]) => {
    const laid = { first, corners, moments, moods };
    first += cornersIn(laid) * MOTION_SHEET.texels;
    return [name, laid];
  })) as Record<Name, LaidMotion>;
}

const asFloat = new Float32Array(1);
const asBits = new Uint32Array(asFloat.buffer);

export function halfOf(value: number): number {
  asFloat[0] = value;
  const sign = (asBits[0]! >>> 16) & 0x8000;
  const size = asBits[0]! & 0x7fffffff;
  if (size < 0x38800000) return sign | Math.round(Math.abs(value) * 0x1000000);
  if (size >= 0x477ff000) throw new RangeError(`${value} is too large for a motion sheet`);
  return sign | ((size - 0x38000000 + 0x1000) >>> 13);
}

export function* bakedPatiently(tier: MotionTier, motions: readonly Motion[]): Patient<MotionSheet> {
  const { width, texels: each, channels, cornersAtOnce } = MOTION_SHEET;
  const height = Math.max(1, Math.ceil((motions.reduce((sum, motion) => sum + cornersIn(motion), 0) * each) / width));
  const texels = new Uint16Array(width * height * channels);
  let at = 0;
  for (const { corners, moments, moods, poseAt } of motions) {
    for (let mood = 0; mood < moods; mood++) {
      for (let moment = 0; moment < moments; moment++) {
        const cornerAt = poseAt(moment / moments, moods > 1 ? mood / (moods - 1) : 0);
        for (let corner = 0; corner < corners; corner++) {
          const { place, normal } = cornerAt(corner);
          place.forEach((value, axis) => (texels[at + axis] = halfOf(value)));
          normal.forEach((value, axis) => (texels[at + channels + axis] = halfOf(value)));
          at += each * channels;
          if (corner % cornersAtOnce === cornersAtOnce - 1) yield;
        }
      }
    }
  }
  return { tier, height, texels };
}

export const baked = (tier: MotionTier, motions: readonly Motion[]): MotionSheet => hurried(bakedPatiently(tier, motions));
