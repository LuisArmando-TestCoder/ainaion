/** @central Room round an eye that sits in a head, so a body pressed against stone never looks into it. The eye wants to be somewhere; `createHeldEye` says where it may be. A ball of `EYE_ROOM.metres` round it stays free of everything solid, which is wider than the near side of the picture with its corners, so nothing is cut open at the edge of the view either. An eye that wants to be behind a surface is stopped on the near side of it, on the way from the body, and one that is buried together with its body goes out along `out`, the free side of that body. It remembers how far the eye was moved last and lets it come back slowly, toward the place nearest to the wished one that the body can look from, so it slips under a low roof instead of staying behind at its edge. Only the last `EYE_ROOM.eases` metres are eased, and the ball is wider than that, so the easing itself never carries the eye into stone. It knows no land and no climbing: it asks an `EyeAir`. */
import { add, length, mix, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';

export const EYE_ROOM = { metres: 0.28, eases: 0.08, rounds: 4, settles: 0.004, returnsPerSecond: 8, easesPerSecond: 14, outAtMost: 1.5, outBy: 0.1 } as const;

export interface EyeAir {
  readonly isSolid: (at: Vec3) => boolean;
  readonly gap: (from: Vec3, toward: Vec3, reach: number) => number | null;
}

export interface EyeWish {
  readonly wanted: Vec3;
  readonly body: Vec3;
  readonly out: Vec3;
}

export interface HeldEye {
  readonly step: (wish: EyeWish, air: EyeAir, seconds: number) => Vec3;
  readonly carry: (direction: (world: Vec3) => Vec3) => void;
  readonly forget: () => void;
}

const SIDES: readonly Vec3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
const CORNERS: readonly Vec3[] = [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z) => normalize([x, y, z]))));
const ROUND_ABOUT: readonly Vec3[] = [...SIDES, ...CORNERS];
const NOWHERE: Vec3 = [0, 0, 0];

const atMost = (way: Vec3, metres: number): Vec3 => scale(way, Math.min(1, metres / Math.max(length(way), 1e-9)));

function pushedOff(eye: Vec3, { gap }: EyeAir): Vec3 {
  const { metres } = EYE_ROOM;
  const short = ROUND_ABOUT.map((way) => metres - (gap(eye, way, metres) ?? metres));
  const deepest = Math.max(...short);
  if (deepest < EYE_ROOM.settles) return NOWHERE;
  const against = ROUND_ABOUT.reduce<Vec3>((sum, way, index) => sub(sum, scale(way, short[index]!)), NOWHERE);
  return scale(against, deepest / short.reduce((sum, each) => sum + each, 0));
}

function dugOut(eye: Vec3, out: Vec3, { isSolid }: EyeAir): Vec3 {
  for (let metres = 0; metres <= EYE_ROOM.outAtMost; metres += EYE_ROOM.outBy) {
    const at = add(eye, scale(out, metres));
    if (!isSolid(at)) return at;
  }
  return eye;
}

function reachedFrom(body: Vec3, eye: Vec3, air: EyeAir): Vec3 {
  const way = sub(eye, body);
  const far = length(way);
  if (far === 0) return eye;
  const met = air.gap(body, scale(way, 1 / far), far);
  return met === null ? eye : add(body, scale(way, met / far));
}

const reachedIn = ({ body, out }: EyeWish, air: EyeAir): ((at: Vec3) => Vec3) => (air.isSolid(body) ? (at) => dugOut(at, out, air) : (at) => reachedFrom(body, at, air));

function clearedEye(start: Vec3, reached: (at: Vec3) => Vec3, air: EyeAir): Vec3 {
  let eye = reached(start);
  for (let round = 0; round < EYE_ROOM.rounds; round++) {
    const push = pushedOff(eye, air);
    if (push === NOWHERE) return eye;
    eye = reached(add(eye, push));
  }
  return eye;
}

export function createHeldEye(): HeldEye {
  let moved = NOWHERE;
  let trails = NOWHERE;
  return {
    step: (wish, air, seconds) => {
      const shownBefore = add(moved, trails);
      const reached = reachedIn(wish, air);
      const nearest = sub(reached(wish.wanted), wish.wanted);
      const comesBack = mix(nearest, moved, Math.exp(-EYE_ROOM.returnsPerSecond * seconds));
      moved = sub(clearedEye(add(wish.wanted, comesBack), reached, air), wish.wanted);
      trails = atMost(scale(sub(shownBefore, moved), Math.exp(-EYE_ROOM.easesPerSecond * seconds)), EYE_ROOM.eases);
      return add(wish.wanted, add(moved, trails));
    },
    carry: (direction) => {
      moved = direction(moved);
      trails = direction(trails);
    },
    forget: () => {
      moved = NOWHERE;
      trails = NOWHERE;
    },
  };
}
