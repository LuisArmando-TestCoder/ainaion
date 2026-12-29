/** @central The hide of a great being as something to touch: the very triangles that are drawn, kept once as the being stands at rest and sorted into cells, so the nearest piece of skin is found at once however fine the mesh is. A contact is a spot on that skin at rest. Where it is now, which way it faces and how it has turned come from the bones of the moment, so whatever holds on to a contact is carried by every breath, step and beat of a tail. It knows no being by name: any skinned mesh will do. */
import { type DualQuaternion, rotateByQuaternion, transformByDualQuaternion } from '../../math/dual-quaternion.ts';
import type { Patient } from '../../math/patience.ts';
import { undone } from '../../math/quaternion.ts';
import { carriageOf, heaviestBone, readSkinPatiently } from '../../math/skinned-mesh.ts';
import { add, distanceBetween, dot, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { Bones, Contact, Hide, Touched } from './hold.ts';

export const HIDE = { cellMetres: 1.25, cells: 1 << 15, trianglesAtOnce: 4000, looksWider: 1.5, settles: 2, facesAlike: -0.3, farthestRound: 0.55, farthestJump: 0.35 } as const;

const UP: Vec3 = [0, 1, 0];

export interface HideMaking {
  readonly vertices: Uint8Array;
  readonly indices: ArrayLike<number>;
  readonly metres: number;
  readonly bones: readonly { readonly at: Vec3 }[];
  readonly mayHold: (bone: number) => boolean;
}

interface SkinSpot {
  readonly triangle: number;
  readonly shares: Vec3;
}

export interface SkinHide extends Hide {
  readonly topOver: (across: number, along: number) => Contact | null;
}

const hashed = (x: number, y: number, z: number): number => (Math.imul(x, 73856093) ^ Math.imul(y, 19349663) ^ Math.imul(z, 83492791)) & (HIDE.cells - 1);
const cellOf = (metres: number): number => Math.floor(metres / HIDE.cellMetres);
const mixedBy = (shares: Vec3, corners: readonly [Vec3, Vec3, Vec3]): Vec3 => add(add(scale(corners[0], shares[0]), scale(corners[1], shares[1])), scale(corners[2], shares[2]));

const partOf = (part: number, whole: number): number => (whole > 0 ? part / whole : 0);

export function nearestShares(point: Vec3, a: Vec3, b: Vec3, c: Vec3): Vec3 {
  const [ab, ac, ap] = [sub(b, a), sub(c, a), sub(point, a)];
  const [d1, d2] = [dot(ab, ap), dot(ac, ap)];
  if (d1 <= 0 && d2 <= 0) return [1, 0, 0];
  const bp = sub(point, b);
  const [d3, d4] = [dot(ab, bp), dot(ac, bp)];
  if (d3 >= 0 && d4 <= d3) return [0, 1, 0];
  const vc = d1 * d4 - d3 * d2;
  if (vc <= 0 && d1 >= 0 && d3 <= 0) return [1 - partOf(d1, d1 - d3), partOf(d1, d1 - d3), 0];
  const cp = sub(point, c);
  const [d5, d6] = [dot(ab, cp), dot(ac, cp)];
  if (d6 >= 0 && d5 <= d6) return [0, 0, 1];
  const vb = d5 * d2 - d1 * d6;
  if (vb <= 0 && d2 >= 0 && d6 <= 0) return [1 - partOf(d2, d2 - d6), 0, partOf(d2, d2 - d6)];
  const va = d3 * d6 - d5 * d4;
  const [onward, back] = [d4 - d3, d5 - d6];
  if (va <= 0 && onward >= 0 && back >= 0) return [0, 1 - partOf(onward, onward + back), partOf(onward, onward + back)];
  const whole = va + vb + vc;
  if (whole <= 0) return [1, 0, 0];
  return [va / whole, vb / whole, vc / whole];
}

export function* createHidePatiently({ vertices, indices, metres, bones, mayHold }: HideMaking): Patient<SkinHide> {
  const mesh = yield* readSkinPatiently(vertices, metres);
  const { places, normals } = mesh;
  const vertexAt = (from: Float32Array, vertex: number): Vec3 => [from[vertex * 3]!, from[vertex * 3 + 1]!, from[vertex * 3 + 2]!];
  const corner = (triangle: number, which: number): number => indices[triangle * 3 + which]!;
  const cornersIn = (from: Float32Array, triangle: number): readonly [Vec3, Vec3, Vec3] => [vertexAt(from, corner(triangle, 0)), vertexAt(from, corner(triangle, 1)), vertexAt(from, corner(triangle, 2))];

  const seats = bones.map(({ at }) => scale(at, metres));
  const spans = new Float32Array(bones.length);
  const holding: number[] = [];
  const counts = new Uint32Array(HIDE.cells + 1);
  const eachCell = (triangle: number, visit: (cell: number) => void): void => {
    const [a, b, c] = cornersIn(places, triangle);
    const least = [0, 1, 2].map((axis) => cellOf(Math.min(a[axis]!, b[axis]!, c[axis]!)));
    const most = [0, 1, 2].map((axis) => cellOf(Math.max(a[axis]!, b[axis]!, c[axis]!)));
    for (let x = least[0]!; x <= most[0]!; x++) for (let y = least[1]!; y <= most[1]!; y++) for (let z = least[2]!; z <= most[2]!; z++) visit(hashed(x, y, z));
  };
  for (let triangle = 0; triangle < indices.length / 3; triangle++) {
    const heaviest = [0, 1, 2].map((which) => heaviestBone(mesh, corner(triangle, which)));
    if (heaviest.every(mayHold)) {
      holding.push(triangle);
      eachCell(triangle, (cell) => (counts[cell + 1]! += 1));
      heaviest.forEach((bone, which) => (spans[bone] = Math.max(spans[bone]!, distanceBetween(vertexAt(places, corner(triangle, which)), seats[bone]!))));
    }
    if (triangle % HIDE.trianglesAtOnce === 0) yield;
  }
  for (let cell = 0; cell < HIDE.cells; cell++) counts[cell + 1]! += counts[cell]!;
  const filled = counts.slice();
  const sorted = new Uint32Array(counts[HIDE.cells]!);
  for (const [index, triangle] of holding.entries()) {
    eachCell(triangle, (cell) => (sorted[filled[cell]!++] = triangle));
    if (index % HIDE.trianglesAtOnce === 0) yield;
  }

  const lookedAt = new Uint32Array(indices.length / 3);
  let look = 0;
  const normalOf = (contact: SkinSpot): Vec3 => normalize(mixedBy(contact.shares, cornersIn(normals, contact.triangle)));

  const contactAt = (spot: SkinSpot): Contact => {
    const contact: Contact = { rest: { at: mixedBy(spot.shares, cornersIn(places, spot.triangle)), normal: normalOf(spot) }, bone: heaviestBone(mesh, corner(spot.triangle, spot.shares.indexOf(Math.max(...spot.shares)))), nowOn: (now) => touched(spot, contact, now) };
    return contact;
  };

  const nearestAtRest = (at: Vec3, within: number, facing?: Vec3): Contact | null => {
    look += 1;
    let [best, metresToBest]: [SkinSpot | null, number] = [null, within];
    const [least, most] = [at.map((value) => cellOf(value - within)), at.map((value) => cellOf(value + within))];
    for (let x = least[0]!; x <= most[0]!; x++) for (let y = least[1]!; y <= most[1]!; y++) for (let z = least[2]!; z <= most[2]!; z++) {
      const cell = hashed(x, y, z);
      for (let slot = counts[cell]!; slot < counts[cell + 1]!; slot++) {
        const triangle = sorted[slot]!;
        if (lookedAt[triangle] === look) continue;
        lookedAt[triangle] = look;
        const corners = cornersIn(places, triangle);
        const shares = nearestShares(at, ...corners);
        const away = distanceBetween(mixedBy(shares, corners), at);
        if (away >= metresToBest) continue;
        const contact = { triangle, shares };
        if (facing && dot(normalOf(contact), facing) < HIDE.facesAlike) continue;
        [best, metresToBest] = [contact, away];
      }
    }
    return best && contactAt(best);
  };

  const highest = holding.reduce((most, triangle) => Math.max(most, ...cornersIn(places, triangle).map(([, y]) => y)), -Infinity);
  const topOver = (across: number, along: number): Contact | null => {
    for (let height = highest; height > -highest; height -= HIDE.cellMetres) {
      const found = nearestAtRest([across, height, along], HIDE.cellMetres, UP);
      if (found) return found;
    }
    return null;
  };

  const touched = (spot: SkinSpot, contact: Contact, now: Bones): Touched => {
    const carriages = [0, 1, 2].map((which) => carriageOf(mesh, corner(spot.triangle, which), now)) as [DualQuaternion, DualQuaternion, DualQuaternion];
    const [spots, faces] = [cornersIn(places, spot.triangle), cornersIn(normals, spot.triangle)];
    const heaviest = spot.shares.indexOf(Math.max(...spot.shares));
    return {
      contact,
      at: mixedBy(spot.shares, spots.map((corner, which) => transformByDualQuaternion(carriages[which]!, corner)) as unknown as [Vec3, Vec3, Vec3]),
      normal: normalize(mixedBy(spot.shares, faces.map((face, which) => rotateByQuaternion(carriages[which]!.real, face)) as unknown as [Vec3, Vec3, Vec3])),
      turn: carriages[heaviest]!.real,
    };
  };

  const beside = (from: Touched, moved: Vec3, within: number, now: Bones): Touched | null => {
    const { rest } = from.contact;
    const contact = nearestAtRest(add(rest.at, rotateByQuaternion(undone(from.turn), moved)), within, rest.normal);
    return contact && contact.nowOn(now);
  };

  const settledOn = (at: Vec3, first: Touched, within: number, now: Bones): Touched => {
    let best = first;
    for (let round = 0; round < HIDE.settles; round++) {
      const next = beside(best, sub(at, best.at), within, now);
      if (!next || distanceBetween(next.at, at) >= distanceBetween(best.at, at)) return best;
      best = next;
    }
    return best;
  };

  return {
    farthestRound: HIDE.farthestRound,
    farthestJump: HIDE.farthestJump,
    topOver,
    isInside: () => false,
    beside,
    nearest: (at, within, now) => {
      let best: Touched | null = null;
      now.forEach((bone, index) => {
        if (spans[index] === 0) return;
        const seat = transformByDualQuaternion(bone, seats[index]!);
        if (distanceBetween(seat, at) > spans[index]! + within) return;
        const contact = nearestAtRest(add(seats[index]!, rotateByQuaternion(undone(bone.real), sub(at, seat))), within * HIDE.looksWider);
        const found = contact && contact.nowOn(now);
        if (found && (!best || distanceBetween(found.at, at) < distanceBetween(best.at, at))) best = found;
      });
      if (!best) return null;
      const settled = settledOn(at, best, within * HIDE.looksWider, now);
      return distanceBetween(settled.at, at) <= within ? settled : null;
    },
  };
}
