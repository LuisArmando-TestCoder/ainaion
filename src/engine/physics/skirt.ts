/** @central How the coat's skirt moves: a hanging grid of cloth nodes pinned at the hips, pulled by gravity and by the air it moves through, kept its length, kept off the legs, and never allowed further from where the hips carry it than a limit that grows toward the hem. It reports each node's drift from that carried place, which is what the drawn coat adds to its skirt. */
import type { BodyPose, Joint } from '../body/anatomy.ts';
import { SKIRT, SKIRT_NODES, SKIRT_NODE_FLOATS, downOfRow, skirtAnchor, skirtNode } from '../body/coat-skirt.ts';
import { add, cross, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';

export const SKIRT_CLOTH = {
  gravity: 9.8,
  keepsOfItsSpeed: 0.9,
  airDrag: 0.75,
  relaxations: 4,
  driftAtHem: 0.4,
  besideHolds: 0.5,
  thigh: 0.115,
  shin: 0.095,
  room: 0.01,
} as const;

const LEGS: readonly (readonly [Joint, Joint, number])[] = [
  ['hipL', 'kneeL', SKIRT_CLOTH.thigh],
  ['kneeL', 'ankleL', SKIRT_CLOTH.shin],
  ['hipR', 'kneeR', SKIRT_CLOTH.thigh],
  ['kneeR', 'ankleR', SKIRT_CLOTH.shin],
];

const LEGS_UNTIL_CLEAR = [...LEGS, ...LEGS, ...LEGS, ...LEGS];
const ANCHORS: readonly Vec3[] = Array.from({ length: SKIRT_NODES }, (_, node) => skirtAnchor(node % SKIRT.columns, Math.floor(node / SKIRT.columns)));
const lengthBetween = (a: number, b: number): number => distanceBetween(ANCHORS[a]!, ANCHORS[b]!);

export interface Skirt {
  readonly step: (pose: BodyPose, seconds: number) => void;
  readonly drift: () => Float32Array;
  readonly before: () => Float32Array;
  readonly carry: (through: (point: Vec3) => Vec3) => void;
}

export function carriedByTheHips(pose: BodyPose): Vec3[] {
  const right = normalize(sub(pose.hipR, pose.hipL));
  const rising = sub(pose.belly, pose.pelvis);
  const up = normalize(sub(rising, scale(right, dot(rising, right))));
  const forward = cross(right, up);
  return ANCHORS.map((anchor) => add(pose.pelvis, add(scale(right, anchor[0]), add(scale(up, anchor[1]), scale(forward, anchor[2])))));
}

function heldAt(point: Vec3, from: Vec3, reach: number): Vec3 {
  const away = sub(point, from);
  const gap = Math.sqrt(dot(away, away));
  return gap < 1e-9 ? point : add(from, scale(away, reach / gap));
}

function clearOfLeg(point: Vec3, top: Vec3, bottom: Vec3, reach: number): Vec3 {
  const along = sub(bottom, top);
  const share = Math.min(1, Math.max(0, dot(sub(point, top), along) / dot(along, along)));
  const nearest = add(top, scale(along, share));
  return distanceBetween(point, nearest) >= reach ? point : heldAt(point, nearest, reach);
}

function within(point: Vec3, carried: Vec3, reach: number): Vec3 {
  return distanceBetween(point, carried) <= reach ? point : heldAt(point, carried, reach);
}

export function createSkirt(pose: BodyPose): Skirt {
  let nodes = carriedByTheHips(pose);
  let carriedBefore = nodes;
  let swing: readonly Vec3[] = nodes.map(() => [0, 0, 0]);
  let drift = new Float32Array(SKIRT_NODES * SKIRT_NODE_FLOATS);
  let driftBefore = drift;
  const relaxed = (current: readonly Vec3[], carried: readonly Vec3[], body: BodyPose): Vec3[] => {
    const next = [...current];
    for (let row = 1; row < SKIRT.rows; row++) {
      for (let column = 0; column < SKIRT.columns; column++) {
        const node = skirtNode(column, row);
        const above = skirtNode(column, row - 1);
        let point = heldAt(next[node]!, next[above]!, lengthBetween(node, above));
        {
          const beside = skirtNode((column + SKIRT.columns - 1) % SKIRT.columns, row);
          const ideal = heldAt(point, next[beside]!, lengthBetween(node, beside));
          point = add(point, scale(sub(ideal, point), SKIRT_CLOTH.besideHolds));
        }
        point = LEGS_UNTIL_CLEAR.reduce((clear, [from, to, reach]) => clearOfLeg(clear, body[from], body[to], reach + SKIRT_CLOTH.room), point);
        next[node] = within(point, carried[node]!, SKIRT_CLOTH.driftAtHem * downOfRow(row));
      }
    }
    return next;
  };
  return {
    step: (body, seconds) => {
      const carried = carriedByTheHips(body);
      const fall = scale(normalize(body.pelvis), -SKIRT_CLOTH.gravity * seconds * seconds);
      const offsets = nodes.map((node, index) => sub(node, carriedBefore[index]!));
      const thrown = carried.map((at, index) => {
        if (index < SKIRT.columns) {
          return at;
        }
        const headwind = scale(sub(at, carriedBefore[index]!), -SKIRT_CLOTH.airDrag * seconds);
        return add(at, add(offsets[index]!, add(scale(swing[index]!, SKIRT_CLOTH.keepsOfItsSpeed), add(fall, headwind))));
      });
      let settled = thrown;
      for (let pass = 0; pass < SKIRT_CLOTH.relaxations; pass++) settled = relaxed(settled, carried, body);
      swing = settled.map((node, index) => sub(sub(node, carried[index]!), offsets[index]!));
      nodes = settled;
      carriedBefore = carried;
      driftBefore = drift;
      drift = new Float32Array(SKIRT_NODES * SKIRT_NODE_FLOATS);
      nodes.forEach((node, index) => drift.set(sub(node, carried[index]!), index * SKIRT_NODE_FLOATS));
    },
    drift: () => drift,
    before: () => driftBefore,
    carry: (through) => {
      swing = swing.map((moving, index) => sub(through(add(nodes[index]!, moving)), through(nodes[index]!)));
      nodes = nodes.map(through);
      carriedBefore = carriedBefore.map(through);
    },
  };
}
