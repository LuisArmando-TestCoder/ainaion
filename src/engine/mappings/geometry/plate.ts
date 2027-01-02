/** @central A flat thing cut out of a board: a gear, a wheel's rim, the lid of a piano, a cell of honeycomb. `plateFaces` is told the outline as places in space and how thick the board is, as a way; with an `inner` outline of as many places it is a ring. One that is `backed` by a wall has no back, and one that is `inlaid` shows its face alone. Its rim is round where the outline bends softly and sharp where it turns a corner. The outlines themselves come from `ringOf` and `toothedOf`, flat and counted in metres. */
import { cross, dot, normalize, scale, sub, add, type Vec3 } from '../../math/vec3.ts';
import type { SweptCorner } from './swept.ts';

export interface Plate {
  readonly outer: readonly Vec3[];
  readonly inner?: readonly Vec3[];
  readonly thick: Vec3;
  readonly shows?: 'whole' | 'backed' | 'inlaid';
}

const CORNER = Math.cos(0.7);
const TURN = 2 * Math.PI;

export const ringOf = (radius: number, count: number, starts = 0): readonly (readonly [number, number])[] => Array.from({ length: count }, (_, nth) => [radius * Math.cos(starts + (nth / count) * TURN), radius * Math.sin(starts + (nth / count) * TURN)] as const);

const TOOTH = [[0, 0], [0.16, 1], [0.42, 1], [0.58, 0]] as const;

export const toothedOf = (radius: number, teeth: number, tall: number): readonly (readonly [number, number])[] => Array.from({ length: teeth }, (_, nth) => TOOTH.map(([along, out]) => {
  const turn = ((nth + along) / teeth) * TURN;
  return [(radius + tall * out) * Math.cos(turn), (radius + tall * out) * Math.sin(turn)] as const;
})).flat();

const middleOf = (spots: readonly Vec3[]): Vec3 => spots.reduce((sum, at) => add(sum, scale(at, 1 / spots.length)), [0, 0, 0] as Vec3);

const windingOf = (spots: readonly Vec3[], way: Vec3): number => {
  const middle = middleOf(spots);
  return Math.sign(spots.reduce((sum, at, nth) => sum + dot(cross(sub(at, middle), sub(spots[(nth + 1) % spots.length]!, middle)), way), 0));
};

function rimFaces(outline: readonly Vec3[], thick: Vec3, leans: number, lay: (corners: readonly SweptCorner[]) => void): void {
  const facings = outline.map((at, nth) => normalize(scale(cross(sub(outline[(nth + 1) % outline.length]!, at), thick), leans)));
  const softened = (nth: number, beside: number): Vec3 => {
    const [one, other] = [facings[nth]!, facings[(beside + facings.length) % facings.length]!];
    return dot(one, other) > CORNER ? normalize(add(one, other)) : one;
  };
  outline.forEach((at, nth) => {
    const after = outline[(nth + 1) % outline.length]!;
    const [here, there] = [softened(nth, nth - 1), softened(nth, nth + 1)];
    lay([{ at, normal: here }, { at: after, normal: there }, { at: add(after, thick), normal: there }, { at: add(at, thick), normal: here }]);
  });
}

export function plateFaces({ outer, inner, thick, shows = 'whole' }: Plate, lay: (corners: readonly SweptCorner[]) => void): void {
  const way = normalize(thick);
  const middle = middleOf(outer);
  for (const [shift, normal] of [[[0, 0, 0], scale(way, -1)], [thick, way]] as const) if (shift === thick || shows === 'whole') outer.forEach((at, nth) => {
    const next = (nth + 1) % outer.length;
    const within = inner === undefined ? [middle] : [inner[next]!, inner[nth]!];
    lay([at, outer[next]!, ...within].map((spot) => ({ at: add(spot, shift), normal })));
  });
  if (shows === 'inlaid') return;
  rimFaces(outer, thick, windingOf(outer, way), lay);
  if (inner !== undefined) rimFaces(inner, thick, -windingOf(inner, way), lay);
}
