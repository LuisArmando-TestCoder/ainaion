/** @central A body whose muscles give way, but do not let go. Every loose part (`SEMI_RIGID`) is a weight on a sprung rod: it wants to point where the pose asks, and the jerk of the joint it hangs from throws it the other way, so the trunk whips, the head nods after it and the arms fly out and swing back. The legs stay firm, since they are what catches the body. `swung` hands back a pose whose joints all keep their range, and with nothing loosened it hands back the pose it was given. */
import { SIDES, type BodyPose, type Joint } from '../body/anatomy.ts';
import { enforceLimits, turnSubtree, type MutablePose } from '../body/joint-limits.ts';
import type { Loosened } from '../math/loosened.ts';
import type { Restore } from '../math/restore.ts';
import { add, dot, length, mix, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { Passage } from '../world/portal.ts';

export const SEMI_RIGID = {
  trunk: { quickness: 17, damping: 0.8, thrown: 0.8 },
  head: { quickness: 16, damping: 0.6, thrown: 0.8 },
  upperArm: { quickness: 12, damping: 0.5, thrown: 0.9 },
  forearm: { quickness: 15, damping: 0.55, thrown: 0.6 },
  hand: { quickness: 20, damping: 0.6, thrown: 0.4 },
  jerksAtMost: 40,
  turnsAtMost: 14,
} as const;

export type SemiRigidMeasures = Loosened<typeof SEMI_RIGID>;

type Part = 'trunk' | 'head' | 'upperArm' | 'forearm' | 'hand';

interface Rod {
  readonly part: Part;
  readonly pivot: Joint;
  readonly end: Joint;
}

const RODS: readonly Rod[] = [
  { part: 'trunk', pivot: 'belly', end: 'chest' },
  { part: 'head', pivot: 'neck', end: 'head' },
  ...SIDES.flatMap((side): Rod[] => [
    { part: 'upperArm', pivot: `shoulder${side}`, end: `elbow${side}` },
    { part: 'forearm', pivot: `elbow${side}`, end: `wrist${side}` },
    { part: 'hand', pivot: `wrist${side}`, end: `hand${side}` },
  ]),
];

interface Swinging {
  readonly at: Vec3;
  readonly moves: Vec3;
  readonly points: Vec3;
  readonly turns: Vec3;
}

export interface SemiRigid {
  readonly swung: (pose: BodyPose, loosened: number, seconds: number) => BodyPose;
  readonly carry: (passage: Passage) => void;
  readonly keep: () => Restore;
}

const ZERO: Vec3 = [0, 0, 0];
const across = (vector: Vec3, along: Vec3): Vec3 => sub(vector, scale(along, dot(vector, along)));

function noMoreThan(vector: Vec3, most: number): Vec3 {
  const far = length(vector);
  return far <= most ? vector : scale(vector, most / far);
}

export function createSemiRigid(measures: SemiRigidMeasures = SEMI_RIGID): SemiRigid {
  let swinging: Readonly<Partial<Record<Joint, Swinging>>> = {};

  const swungRod = ({ part, pivot, end }: Rod, pose: MutablePose, loosened: number, seconds: number): Swinging => {
    const { quickness, damping, thrown } = measures[part];
    const [at, aim] = [pose[pivot], normalize(sub(pose[end], pose[pivot]))];
    const was = swinging[end] ?? { at, moves: ZERO, points: aim, turns: ZERO };
    const moves = scale(sub(at, was.at), 1 / seconds);
    const jerk = noMoreThan(scale(sub(moves, was.moves), 1 / seconds), measures.jerksAtMost);
    const flung = scale(jerk, -thrown / length(sub(pose[end], pose[pivot])));
    const pulled = scale(sub(aim, was.points), quickness ** 2);
    const braked = scale(add(was.turns, scale(across(add(pulled, flung), was.points), seconds)), Math.exp(-2 * damping * quickness * seconds));
    const turns = noMoreThan(across(braked, was.points), measures.turnsAtMost);
    const points = normalize(mix(aim, normalize(add(was.points, scale(turns, seconds))), loosened));
    turnSubtree(pose, end, pivot, points);
    return { at, moves, points, turns };
  };

  return {
    swung: (pose, loosened, seconds) => {
      if (loosened <= 0) {
        swinging = {};
        return pose;
      }
      const loose: MutablePose = { ...pose };
      const swings = RODS.map((rod) => [rod, swungRod(rod, loose, loosened, seconds)] as const);
      enforceLimits(loose);
      swinging = Object.fromEntries(swings.map(([{ pivot, end }, swing]) => {
        const points = normalize(sub(loose[end], loose[pivot]));
        const isHeld = dot(points, swing.points) < 1 - 1e-6;
        return [end, { ...swing, points, turns: isHeld ? scale(sub(points, swinging[end]?.points ?? points), 1 / seconds) : swing.turns }];
      }));
      return loose;
    },
    carry: ({ point, direction }) => {
      swinging = Object.fromEntries(Object.entries(swinging).map(([end, { at, moves, points, turns }]) => [end, { at: point(at), moves: direction(moves), points: direction(points), turns: direction(turns) }]));
    },
    keep: () => {
      const kept = swinging;
      return () => {
        swinging = kept;
      };
    },
  };
}
