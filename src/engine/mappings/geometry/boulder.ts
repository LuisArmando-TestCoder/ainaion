/** @central A stone that nobody dressed: an egg of three half sizes, flattened by as many blows of a hammer as `blows` says, each at a place of its own. `reachOfBoulder` says how far it goes in any direction, for the mesh and for whoever touches it alike, and `boulderFaces` lays it on a cube blown up into a ball, with `steps` squares along each edge, leaving out what looks `away`. */
import { add, cross, dot, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { chanceOf } from './coursed.ts';

export interface Boulder {
  readonly at: Vec3;
  readonly half: Vec3;
  readonly axes: readonly [Vec3, Vec3, Vec3];
  readonly own: number;
}

export const BOULDER = { blows: 11, depth: [0.6, 0.97], bulge: 2.6 } as const;

const GOLDEN = Math.PI * (3 - Math.sqrt(5));
const HIDDEN = 0.3;

export function blowsOf(own: number): readonly { readonly way: Vec3; readonly until: number }[] {
  const { blows, depth } = BOULDER;
  return Array.from({ length: blows }, (_, nth) => {
    const up = 1 - (2 * (nth + 0.5)) / blows + 0.3 * (chanceOf(own, nth) - 0.5);
    const turn = nth * GOLDEN + own * 40 + chanceOf(own, nth, 2);
    const wide = Math.sqrt(Math.max(0, 1 - up * up));
    return { way: normalize([wide * Math.cos(turn), up, wide * Math.sin(turn)]), until: depth[0] + (depth[1] - depth[0]) * chanceOf(own, nth, 3) };
  });
}

export function reachOfBoulder(own: number): (way: Vec3) => number {
  const blows = blowsOf(own);
  const { bulge } = BOULDER;
  return ([x, y, z]) => {
    const egg = (Math.abs(x) ** bulge + Math.abs(y) ** bulge + Math.abs(z) ** bulge) ** (-1 / bulge);
    return blows.reduce((reach, { way, until }) => {
      const along = dot([x, y, z], way);
      return along <= 0 ? reach : Math.min(reach, until / along);
    }, egg);
  };
}

const SIDES: readonly (readonly [Vec3, Vec3, Vec3])[] = [0, 1, 2].flatMap((axis) => [-1, 1].map((sign) => {
  const unit = (which: number, size: number): Vec3 => [which === 0 ? size : 0, which === 1 ? size : 0, which === 2 ? size : 0];
  return [unit(axis, sign), unit((axis + 1) % 3, 1), unit((axis + 2) % 3, 1)] as const;
}));

export function boulderFaces({ at, half, axes, own }: Boulder, steps: number, away: Vec3, lay: (corners: readonly { readonly at: Vec3; readonly normal: Vec3 }[]) => void): void {
  const reach = reachOfBoulder(own);
  const placed = (way: Vec3): Vec3 => {
    const far = reach(way);
    return axes.reduce<Vec3>((sum, axis, nth) => add(sum, scale(axis, way[nth]! * far * half[nth]!)), at);
  };
  const wayAt = ([face, across, down]: (typeof SIDES)[number], u: number, v: number): Vec3 => normalize(add(face, add(scale(across, Math.tan((u * Math.PI) / 4)), scale(down, Math.tan((v * Math.PI) / 4)))));
  for (const side of SIDES) {
    if (dot(axes.reduce<Vec3>((sum, axis, nth) => add(sum, scale(axis, side[0][nth]!)), [0, 0, 0]), away) > 1 - HIDDEN) continue;
    const share = (step: number): number => (step / steps) * 2 - 1;
    const probe = 0.5 / steps;
    const cornerAt = (one: number, other: number): { readonly at: Vec3; readonly normal: Vec3 } => {
      const [u, v] = [share(one), share(other)];
      const spot = placed(wayAt(side, u, v));
      const slope = cross(sub(placed(wayAt(side, u + probe, v)), placed(wayAt(side, u - probe, v))), sub(placed(wayAt(side, u, v + probe)), placed(wayAt(side, u, v - probe))));
      const normal = normalize(slope);
      return { at: spot, normal: dot(normal, sub(spot, at)) < 0 ? scale(normal, -1) : normal };
    };
    const grid = Array.from({ length: steps + 1 }, (_, one) => Array.from({ length: steps + 1 }, (__, other) => cornerAt(one, other)));
    for (let one = 0; one < steps; one++) for (let other = 0; other < steps; other++) lay([grid[one]![other]!, grid[one + 1]![other]!, grid[one + 1]![other + 1]!, grid[one]![other + 1]!]);
  }
}
