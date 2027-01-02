/** @central What people have built on the coloured ranges, as triangles: the fence and the log steps of one trail. The sizes come from world/sierra-trails.ts, which is also what stops and carries a walker. */
import { add, normalize, scale, sub } from '../math/vec3.ts';
import { FENCE, SIERRA_TRAIL, type SierraTrail } from '../world/sierra-trails.ts';
import { finished, type Paint, stick, WORK_PAINT, type Works } from './work-shapes.ts';

export function trailWorks({ posts, rails, logs }: Pick<SierraTrail, 'posts' | 'rails' | 'logs'>): Float32Array<ArrayBuffer> {
  const works: Works = { data: [] };
  const aged = (index: number): Paint => {
    const share = Math.abs(Math.sin(index * 7.77));
    return WORK_PAINT.timber.map((value, axis) => value + (WORK_PAINT.oldTimber[axis]! - value) * share) as unknown as Paint;
  };
  posts.forEach(({ foot, top }, index) => stick(works, foot, top, FENCE.thick * (0.85 + 0.3 * Math.abs(Math.sin(index * 3.1))), aged(index), 'wood', 6));
  rails.forEach(({ from, to, sag }, index) => {
    const middle = add(scale(add(from, to), 0.5), [0, -sag, 0]);
    const reach = scale(normalize(sub(to, from)), 0.14);
    stick(works, sub(from, reach), middle, FENCE.railThick, aged(index + 50), 'wood', 4);
    stick(works, middle, add(to, reach), FENCE.railThick * 0.9, aged(index + 50), 'wood', 4);
  });
  logs.forEach(([from, to], index) => stick(works, from, to, SIERRA_TRAIL.logThick, aged(index + 90), 'wood', 6));
  return finished(works);
}
