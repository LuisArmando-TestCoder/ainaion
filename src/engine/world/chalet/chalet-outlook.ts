/** @central What an eye inside a chalet sees of the world outside: the glazed gable, the skylight and the windows, as one part of the picture, null when it looks at none of them, and the whole picture to an eye that stands outside. */
import { add, scale, type Vec3 } from '../../math/vec3.ts';
import { type Opening, outlookThrough } from '../outlook.ts';
import { type ScreenRegion, WHOLE_SCREEN } from '../portal.ts';
import type { House } from './chalet-measures.ts';
import { type Chalet, localIn } from './chalet-site.ts';
import type { Pane } from './chalet-solids.ts';

const gableOf = ({ plan: { room }, underAt, halfAt }: House): Pane['corners'] => [[room.front, 0, -halfAt(0)], [room.front, 0, halfAt(0)], [room.front, underAt(0), 0]];

export function openingsOf(chalet: Chalet): readonly Opening[] {
  const { house, pieces, foot, ahead, up, aside } = chalet;
  const outward = [gableOf(house), ...pieces.flatMap(({ panes }) => panes.filter(({ isInRoom }) => !isInRoom).map(({ corners }) => corners))];
  return outward.map((corners) => corners.map(([x, y, z]) => add(foot, add(scale(ahead, x), add(scale(up, y), scale(aside, z))))));
}

export function standsInChalet(chalet: Chalet, eye: Vec3): boolean {
  const { plan: { room }, underAt } = chalet.house;
  const [x, y, z] = localIn(chalet, eye);
  return x > room.back && x < room.front && y > 0 && y < underAt(z) && Math.abs(z) < room.half;
}

export const chaletOutlook = (chalet: Chalet, openings: readonly Opening[], eye: Vec3, viewProjection: ArrayLike<number>): ScreenRegion | null =>
  standsInChalet(chalet, eye) ? outlookThrough(openings, viewProjection) : WHOLE_SCREEN;
