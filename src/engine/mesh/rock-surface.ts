/** @central Turns the table of a rock's shape into triangles. Faces that meet at a gentle angle share their light, faces that meet at a sharp one keep their edge, so cliffs stay crisp and lumps stay round. A coarser mesh reads every second or fourth ring and segment of the same table. */
import type { Vec3 } from '../math/vec3.ts';
import { cross, dot, normalize, sub } from '../math/vec3.ts';
import type { RockModel } from '../world/rock-shapes.ts';

export const ROCK_SURFACE = { sharpBeyondDegrees: 34, floats: 6 } as const;

const SHARP = Math.cos((ROCK_SURFACE.sharpBeyondDegrees * Math.PI) / 180);

const everyOther = (count: number, every: number): readonly number[] => Array.from({ length: Math.ceil((count - 1) / every) + 1 }, (_, index) => Math.min(count - 1, index * every));

export function rockSurface({ rings, segments, out, rise }: RockModel, every = 1): Float32Array<ArrayBuffer> {
  const levels = everyOther(rings, every);
  const across = segments / every;
  const points = levels.flatMap((ring) => Array.from({ length: across }, (_, index): Vec3 => {
    const segment = index * every;
    const [reached, angle] = [out[ring * segments + segment]!, (segment / segments) * 2 * Math.PI];
    return [Math.cos(angle) * reached, rise[ring * segments + segment]!, Math.sin(angle) * reached];
  }));
  const corners: number[] = [];
  for (let level = 0; level + 1 < levels.length; level++) {
    for (let index = 0; index < across; index++) {
      const beside = (index + 1) % across;
      const [a, b, c, d] = [level * across + index, level * across + beside, (level + 1) * across + index, (level + 1) * across + beside];
      corners.push(a, c, b);
      if (level + 2 < levels.length) corners.push(b, c, d);
    }
  }
  const faces = Array.from({ length: corners.length / 3 }, (_, face): Vec3 => {
    const [a, b, c] = [0, 1, 2].map((corner) => points[corners[face * 3 + corner]!]!) as [Vec3, Vec3, Vec3];
    return cross(sub(b, a), sub(c, a));
  });
  const units = faces.map(normalize);
  const meeting = points.map((): number[] => []);
  corners.forEach((point, corner) => meeting[point]!.push(Math.floor(corner / 3)));
  const data = new Float32Array(corners.length * ROCK_SURFACE.floats);
  corners.forEach((point, corner) => {
    const own = units[Math.floor(corner / 3)]!;
    let [x, y, z] = [0, 0, 0];
    for (const face of meeting[point]!) {
      if (dot(units[face]!, own) < SHARP) continue;
      x += faces[face]![0];
      y += faces[face]![1];
      z += faces[face]![2];
    }
    const normal = dot([x, y, z], own) > 0 ? normalize([x, y, z]) : own;
    data.set([...points[point]!, ...normal], corner * ROCK_SURFACE.floats);
  });
  return data;
}
