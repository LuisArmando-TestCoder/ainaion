import type { BodyPose, Joint } from '../body/anatomy.ts';
import { frameOf } from '../body/frames.ts';
import { acrossOf, CAPE, CAPE_POINTS, capePoint, capeWidthAt, downOf } from '../body/cape-cloth.ts';
import { add, dot, length, mix, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';

export const CLOTH = {
  substeps: 2,
  relaxations: 5,
  collisionPasses: 2,
  gravity: 9.81,
  drag: 1.2,
  airDensity: 1.2,
  hardestPush: 140,
  skinDrag: 0.6,
  damping: 0.6,
  flutter: 0.3,
  flutterRate: 7,
  bendStiffness: 0.35,
  shearStiffness: 0.7,
  grip: 0.5,
  groundClearance: 0.02,
  lostMetres: 3,
  backRoom: 0.02,
} as const;

interface Capsule {
  readonly from: Joint;
  readonly to: Joint;
  readonly radius: number;
}

export const BODY_CAPSULES: readonly Capsule[] = [
  { from: 'pelvis', to: 'belly', radius: 0.14 },
  { from: 'belly', to: 'chest', radius: 0.155 },
  { from: 'chest', to: 'neck', radius: 0.152 },
  { from: 'neck', to: 'shoulderL', radius: 0.083 },
  { from: 'neck', to: 'shoulderR', radius: 0.083 },
  { from: 'neck', to: 'head', radius: 0.07 },
  { from: 'head', to: 'head', radius: 0.15 },
  { from: 'shoulderL', to: 'shoulderR', radius: 0.116 },
  { from: 'chest', to: 'shoulderL', radius: 0.13 },
  { from: 'chest', to: 'shoulderR', radius: 0.13 },
  { from: 'hipL', to: 'hipR', radius: 0.12 },
  { from: 'shoulderL', to: 'elbowL', radius: 0.061 },
  { from: 'shoulderR', to: 'elbowR', radius: 0.061 },
  { from: 'elbowL', to: 'wristL', radius: 0.052 },
  { from: 'elbowR', to: 'wristR', radius: 0.052 },
  { from: 'hipL', to: 'kneeL', radius: 0.123 },
  { from: 'hipR', to: 'kneeR', radius: 0.123 },
  { from: 'kneeL', to: 'ankleL', radius: 0.106 },
  { from: 'kneeR', to: 'ankleR', radius: 0.106 },
  { from: 'wristL', to: 'handL', radius: 0.089 },
  { from: 'wristR', to: 'handR', radius: 0.089 },
  { from: 'ankleL', to: 'toeL', radius: 0.107 },
  { from: 'ankleR', to: 'toeR', radius: 0.107 },
  { from: 'hipL', to: 'hipL', radius: 0.13 },
  { from: 'hipR', to: 'hipR', radius: 0.13 },
];

interface Link {
  readonly a: number;
  readonly b: number;
  readonly rest: number;
  readonly stiffness: number;
}

export interface CapeAir {
  readonly wind: Vec3;
  readonly floor: number;
}

export interface Cape {
  readonly step: (pose: BodyPose, air: CapeAir, seconds: number) => void;
  readonly positions: () => Float32Array;
  readonly before: () => Float32Array;
  readonly carry: (through: (point: Vec3) => Vec3) => void;
}

export function collarPoint(pose: BodyPose, across: number): Vec3 {
  const frame = frameOf(pose, 'chest');
  const round = Math.sin(Math.PI * across);
  const along = mix(pose.shoulderL, pose.shoulderR, across);
  return add(along, add(scale(frame.up, CAPE.collarLift), scale(frame.forward, -(CAPE.collarBack + CAPE.collarDrape * round))));
}

function restPoint(column: number, row: number): Vec3 {
  return [(acrossOf(column) - 0.5) * capeWidthAt(downOf(row)), -downOf(row) * CAPE.length, 0];
}

function links(): readonly Link[] {
  const made: Link[] = [];
  const link = (columnA: number, rowA: number, columnB: number, rowB: number, stiffness: number): void => {
    if (columnB < 0 || columnB >= CAPE.columns || rowB >= CAPE.rows) return;
    made.push({ a: capePoint(columnA, rowA), b: capePoint(columnB, rowB), rest: length(sub(restPoint(columnA, rowA), restPoint(columnB, rowB))), stiffness });
  };
  for (let row = 0; row < CAPE.rows; row++) {
    for (let column = 0; column < CAPE.columns; column++) {
      link(column, row, column + 1, row, 1);
      link(column, row, column, row + 1, 1);
      link(column, row, column + 1, row + 1, CLOTH.shearStiffness);
      link(column, row, column - 1, row + 1, CLOTH.shearStiffness);
      link(column, row, column + 2, row, CLOTH.bendStiffness);
      link(column, row, column, row + 2, CLOTH.bendStiffness);
    }
  }
  return made;
}

function nearestOnSegment(point: Vec3, from: Vec3, to: Vec3): Vec3 {
  const along = sub(to, from);
  const span = dot(along, along);
  const share = span < 1e-9 ? 0 : Math.min(1, Math.max(0, dot(sub(point, from), along) / span));
  return add(from, scale(along, share));
}

export function pushedOut(point: Vec3, pose: BodyPose): Vec3 {
  let moved = point;
  for (const capsule of BODY_CAPSULES) {
    const core = nearestOnSegment(moved, pose[capsule.from], pose[capsule.to]);
    const away = sub(moved, core);
    const gap = length(away);
    const reach = clothReach(capsule.radius);
    if (gap < reach && gap > 1e-6) moved = add(core, scale(away, reach / gap));
  }
  return moved;
}

interface Springs {
  readonly ends: Int32Array;
  readonly rests: Float64Array;
  readonly stiffness: Float64Array;
}

function springs(): Springs {
  const made = links();
  return {
    ends: Int32Array.from(made.flatMap((link) => [link.a * 3, link.b * 3])),
    rests: Float64Array.from(made.map((link) => link.rest)),
    stiffness: Float64Array.from(made.map((link) => link.stiffness)),
  };
}

const CAPSULE_FLOATS = 7;
export function sagOfRow(row: number): number {
  const wide = capeWidthAt(downOf(row)) / (CAPE.columns - 1);
  const above = downOf(row) - downOf(Math.max(0, row - 1));
  const below = downOf(Math.min(CAPE.rows - 1, row + 1)) - downOf(row);
  const tall = Math.max(above, below) * CAPE.length;
  return Math.sqrt(wide * wide + tall * tall) / 2;
}

const LOOSEST_SAG = sagOfRow(CAPE.rows - 1);

export function clothReach(radius: number, sag: number = LOOSEST_SAG): number {
  const skin = radius + CAPE.thickness;
  return Math.sqrt(skin * skin + sag * sag);
}

function reachTable(): Float64Array {
  const table = new Float64Array(CAPE.rows * BODY_CAPSULES.length);
  for (let row = 0; row < CAPE.rows; row++) BODY_CAPSULES.forEach((capsule, index) => (table[row * BODY_CAPSULES.length + index] = clothReach(capsule.radius, sagOfRow(row))));
  return table;
}

export interface BackPlane {
  readonly origin: Vec3;
  readonly forward: Vec3;
}

export function backPlaneOf(pose: BodyPose): BackPlane {
  const spine = normalize(sub(pose.neck, pose.pelvis));
  const facing = frameOf(pose, 'chest').forward;
  return { origin: pose.pelvis, forward: normalize(sub(facing, scale(spine, dot(facing, spine)))) };
}
const FIRST_FREE = CAPE.columns * 3;

function packedCapsules(pose: BodyPose, out: Float64Array): Float64Array {
  BODY_CAPSULES.forEach((capsule, index) => {
    out.set([...pose[capsule.from], ...pose[capsule.to], 0], index * CAPSULE_FLOATS);
  });
  return out;
}

export function createCape(pose: BodyPose): Cape {
  const now = new Float64Array(CAPE_POINTS * 3);
  const last = new Float64Array(CAPE_POINTS * 3);
  const normals = new Float64Array(CAPE_POINTS * 3);
  const shown = new Float32Array(CAPE_POINTS * 3);
  const before = new Float32Array(CAPE_POINTS * 3);
  const capsules = new Float64Array(BODY_CAPSULES.length * CAPSULE_FLOATS);
  const { ends, rests, stiffness } = springs();
  const back = new Float64Array(6);
  const reaches = reachTable();
  let elapsed = 0;

  const hang = (body: BodyPose): void => {
    const frame = frameOf(body, 'chest');
    const down = scale(normalize(body.chest), -1);
    for (let row = 0; row < CAPE.rows; row++) {
      for (let column = 0; column < CAPE.columns; column++) {
        const collar = collarPoint(body, acrossOf(column));
        const spread = scale(frame.right, (acrossOf(column) - 0.5) * (capeWidthAt(downOf(row)) - CAPE.collarWidth));
        const hung = add(collar, add(spread, add(scale(down, downOf(row) * CAPE.length), scale(frame.forward, -0.1 * downOf(row)))));
        now.set(hung, capePoint(column, row) * 3);
      }
    }
    last.set(now);
    shown.set(now);
    before.set(now);
  };

  const pin = (body: BodyPose): void => {
    for (let column = 0; column < CAPE.columns; column++) now.set(collarPoint(body, acrossOf(column)), column * 3);
  };

  const face = (): void => {
    for (let row = 0; row < CAPE.rows; row++) {
      for (let column = 0; column < CAPE.columns; column++) {
        const left = capePoint(Math.max(0, column - 1), row) * 3;
        const right = capePoint(Math.min(CAPE.columns - 1, column + 1), row) * 3;
        const above = capePoint(column, Math.max(0, row - 1)) * 3;
        const below = capePoint(column, Math.min(CAPE.rows - 1, row + 1)) * 3;
        const ax = now[right]! - now[left]!;
        const ay = now[right + 1]! - now[left + 1]!;
        const az = now[right + 2]! - now[left + 2]!;
        const bx = now[below]! - now[above]!;
        const by = now[below + 1]! - now[above + 1]!;
        const bz = now[below + 2]! - now[above + 2]!;
        const nx = ay * bz - az * by;
        const ny = az * bx - ax * bz;
        const nz = ax * by - ay * bx;
        const size = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        const at = capePoint(column, row) * 3;
        normals[at] = nx / size;
        normals[at + 1] = ny / size;
        normals[at + 2] = nz / size;
      }
    }
  };

  const blow = (air: CapeAir, seconds: number): void => {
    face();
    const push = (0.5 * CLOTH.airDensity * CLOTH.drag) / CAPE.arealDensity;
    const keep = Math.exp(-CLOTH.damping * seconds) / seconds;
    const square = seconds * seconds;
    for (let at = FIRST_FREE; at < now.length; at += 3) {
      const index = at / 3;
      const x = now[at]!;
      const y = now[at + 1]!;
      const z = now[at + 2]!;
      const vx = (x - last[at]!) * keep;
      const vy = (y - last[at + 1]!) * keep;
      const vz = (z - last[at + 2]!) * keep;
      const rx = air.wind[0] - vx;
      const ry = air.wind[1] - vy;
      const rz = air.wind[2] - vz;
      const speed = Math.sqrt(rx * rx + ry * ry + rz * rz);
      const row = Math.floor(index / CAPE.columns);
      const gusting = 1 + CLOTH.flutter * Math.sin(row * 0.9 + (index % CAPE.columns) * 0.6 - elapsed * (CLOTH.flutterRate + speed));
      const through = (rx * normals[at]! + ry * normals[at + 1]! + rz * normals[at + 2]!) * gusting;
      const pressure = Math.min(CLOTH.hardestPush, through * through * push) * Math.sign(through);
      const weight = -CLOTH.gravity / Math.sqrt(x * x + y * y + z * z);
      last[at] = x;
      last[at + 1] = y;
      last[at + 2] = z;
      now[at] = x + vx * seconds + (x * weight + normals[at]! * pressure + rx * CLOTH.skinDrag) * square;
      now[at + 1] = y + vy * seconds + (y * weight + normals[at + 1]! * pressure + ry * CLOTH.skinDrag) * square;
      now[at + 2] = z + vz * seconds + (z * weight + normals[at + 2]! * pressure + rz * CLOTH.skinDrag) * square;
    }
  };

  const tighten = (): void => {
    for (let spring = 0; spring < rests.length; spring++) {
      const a = ends[spring * 2]!;
      const b = ends[spring * 2 + 1]!;
      const pinnedA = a < FIRST_FREE;
      const pinnedB = b < FIRST_FREE;
      if (pinnedA && pinnedB) continue;
      const dx = now[b]! - now[a]!;
      const dy = now[b + 1]! - now[a + 1]!;
      const dz = now[b + 2]! - now[a + 2]!;
      const span = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (span < 1e-9) continue;
      const give = ((span - rests[spring]!) / span) * stiffness[spring]!;
      const shareA = pinnedA ? 0 : pinnedB ? 1 : 0.5;
      const shareB = 1 - shareA;
      now[a] = now[a]! + dx * give * shareA;
      now[a + 1] = now[a + 1]! + dy * give * shareA;
      now[a + 2] = now[a + 2]! + dz * give * shareA;
      now[b] = now[b]! - dx * give * shareB;
      now[b + 1] = now[b + 1]! - dy * give * shareB;
      now[b + 2] = now[b + 2]! - dz * give * shareB;
    }
  };

  const collide = (air: CapeAir): void => {
    const floor = air.floor + CLOTH.groundClearance;
    for (let at = FIRST_FREE; at < now.length; at += 3) {
      let x = now[at]!;
      let y = now[at + 1]!;
      let z = now[at + 2]!;
      let touched = false;
      const rowReaches = Math.floor(at / (CAPE.columns * 3)) * BODY_CAPSULES.length;
      for (let capsule = 0; capsule < capsules.length; capsule += CAPSULE_FLOATS) {
        const fx = capsules[capsule]!;
        const fy = capsules[capsule + 1]!;
        const fz = capsules[capsule + 2]!;
        const ax = capsules[capsule + 3]! - fx;
        const ay = capsules[capsule + 4]! - fy;
        const az = capsules[capsule + 5]! - fz;
        const reach = reaches[rowReaches + capsule / CAPSULE_FLOATS]!;
        const span = ax * ax + ay * ay + az * az;
        const share = span < 1e-9 ? 0 : Math.min(1, Math.max(0, ((x - fx) * ax + (y - fy) * ay + (z - fz) * az) / span));
        const ox = x - fx - ax * share;
        const oy = y - fy - ay * share;
        const oz = z - fz - az * share;
        const gap = Math.sqrt(ox * ox + oy * oy + oz * oz);
        if (gap >= reach || gap < 1e-6) continue;
        x += ox * (reach / gap - 1);
        y += oy * (reach / gap - 1);
        z += oz * (reach / gap - 1);
        touched = true;
      }
      const ahead = (x - back[0]!) * back[3]! + (y - back[1]!) * back[4]! + (z - back[2]!) * back[5]! + CLOTH.backRoom;
      if (ahead > 0) {
        x -= back[3]! * ahead;
        y -= back[4]! * ahead;
        z -= back[5]! * ahead;
        touched = true;
      }
      const height = Math.sqrt(x * x + y * y + z * z);
      if (height < floor) {
        x *= floor / height;
        y *= floor / height;
        z *= floor / height;
        touched = true;
      }
      if (!touched) continue;
      now[at] = x;
      now[at + 1] = y;
      now[at + 2] = z;
      last[at] = last[at]! + (x - last[at]!) * CLOTH.grip;
      last[at + 1] = last[at + 1]! + (y - last[at + 1]!) * CLOTH.grip;
      last[at + 2] = last[at + 2]! + (z - last[at + 2]!) * CLOTH.grip;
    }
  };

  hang(pose);
  return {
    step: (body, air, seconds) => {
      before.set(shown);
      const collar = collarPoint(body, 0);
      if (Math.sqrt((now[0]! - collar[0]) ** 2 + (now[1]! - collar[1]) ** 2 + (now[2]! - collar[2]) ** 2) > CLOTH.lostMetres) hang(body);
      packedCapsules(body, capsules);
      const plane = backPlaneOf(body);
      back.set(plane.origin, 0);
      back.set(plane.forward, 3);
      const slice = seconds / CLOTH.substeps;
      for (let substep = 0; substep < CLOTH.substeps; substep++) {
        elapsed += slice;
        blow(air, slice);
        pin(body);
        for (let pass = 0; pass < CLOTH.relaxations; pass++) {
          tighten();
          if (pass >= CLOTH.relaxations - CLOTH.collisionPasses) collide(air);
        }
      }
      shown.set(now);
    },
    positions: () => shown,
    before: () => before,
    carry: (through) => {
      [now, last, shown, before].forEach((points) => {
        for (let at = 0; at < points.length; at += 3) points.set(through([points[at]!, points[at + 1]!, points[at + 2]!]), at);
      });
    },
  };
}
