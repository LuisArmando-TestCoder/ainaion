/** @central What every body made of a drawn mesh asks of one triangle of it. `rayMeets` says after how many metres a ray goes through it: above nought where the ray leaves the body there, below nought where it enters, nought where they miss each other. `metresToTriangle` is the distance to its nearest point. Corners lie in one flat list, three numbers each, and a corner is named by where its numbers begin. */
import type { Vec3 } from '../../math/vec3.ts';

export const TRIANGLES = { edges: 1e-6 } as const;

export function rayMeets(corners: Float64Array, from: Vec3, way: Vec3, one: number, other: number, third: number): number {
  const [x, y, z] = [corners[one]!, corners[one + 1]!, corners[one + 2]!];
  const [sideX, sideY, sideZ] = [corners[other]! - x, corners[other + 1]! - y, corners[other + 2]! - z];
  const [edgeX, edgeY, edgeZ] = [corners[third]! - x, corners[third + 1]! - y, corners[third + 2]! - z];
  const acrossX = way[1] * edgeZ - way[2] * edgeY;
  const acrossY = way[2] * edgeX - way[0] * edgeZ;
  const acrossZ = way[0] * edgeY - way[1] * edgeX;
  const turned = sideX * acrossX + sideY * acrossY + sideZ * acrossZ;
  if (Math.abs(turned) < 1e-14) return 0;
  const [awayX, awayY, awayZ] = [from[0] - x, from[1] - y, from[2] - z];
  const aside = (awayX * acrossX + awayY * acrossY + awayZ * acrossZ) / turned;
  if (aside < -TRIANGLES.edges || aside > 1 + TRIANGLES.edges) return 0;
  const overX = awayY * sideZ - awayZ * sideY;
  const overY = awayZ * sideX - awayX * sideZ;
  const overZ = awayX * sideY - awayY * sideX;
  const along = (way[0] * overX + way[1] * overY + way[2] * overZ) / turned;
  if (along < -TRIANGLES.edges || aside + along > 1 + TRIANGLES.edges) return 0;
  const metres = (edgeX * overX + edgeY * overY + edgeZ * overZ) / turned;
  if (metres <= 0) return 0;
  return turned < 0 ? metres : -metres;
}

const clamped = (value: number): number => (value < 0 ? 0 : value > 1 ? 1 : value);

export function metresToTriangle(corners: Float64Array | Float32Array, x: number, y: number, z: number, one: number, other: number, third: number): number {
  const fromX = corners[one]!;
  const fromY = corners[one + 1]!;
  const fromZ = corners[one + 2]!;
  const sideX = corners[other]! - fromX;
  const sideY = corners[other + 1]! - fromY;
  const sideZ = corners[other + 2]! - fromZ;
  const edgeX = corners[third]! - fromX;
  const edgeY = corners[third + 1]! - fromY;
  const edgeZ = corners[third + 2]! - fromZ;
  const awayX = x - fromX;
  const awayY = y - fromY;
  const awayZ = z - fromZ;
  const sides = sideX * sideX + sideY * sideY + sideZ * sideZ;
  const edges = edgeX * edgeX + edgeY * edgeY + edgeZ * edgeZ;
  const both = sideX * edgeX + sideY * edgeY + sideZ * edgeZ;
  const onSide = awayX * sideX + awayY * sideY + awayZ * sideZ;
  const onEdge = awayX * edgeX + awayY * edgeY + awayZ * edgeZ;
  const away = awayX * awayX + awayY * awayY + awayZ * awayZ;
  const squareFrom = (aside: number, along: number): number => away + aside * (aside * sides - 2 * onSide) + along * (along * edges - 2 * onEdge) + 2 * aside * along * both;
  const whole = sides * edges - both * both;
  if (whole > 0) {
    const aside = (edges * onSide - both * onEdge) / whole;
    const along = (sides * onEdge - both * onSide) / whole;
    if (aside >= 0 && along >= 0 && aside + along <= 1) {
      const acrossX = sideY * edgeZ - sideZ * edgeY;
      const acrossY = sideZ * edgeX - sideX * edgeZ;
      const acrossZ = sideX * edgeY - sideY * edgeX;
      return Math.abs(awayX * acrossX + awayY * acrossY + awayZ * acrossZ) / Math.sqrt(whole);
    }
  }
  const across = sides + edges - 2 * both;
  const acrossShare = across > 0 ? clamped((edges - both + onSide - onEdge) / across) : 0;
  const onOne = squareFrom(sides > 0 ? clamped(onSide / sides) : 0, 0);
  const onOther = squareFrom(0, edges > 0 ? clamped(onEdge / edges) : 0);
  const onThird = squareFrom(acrossShare, 1 - acrossShare);
  return Math.sqrt(Math.max(0, Math.min(onOne, onOther, onThird)));
}
