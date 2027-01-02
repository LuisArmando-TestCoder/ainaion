/** @central A bridge of any level as triangles, in its own space: ahead along it, up, and aside, from the middle of the gap. Of a bridge of stone, `whole` is seen from afar, `fine` only from near, and `inside` only from close to its towers or within them. */
import type { Bridge } from '../../world/bridges/index.ts';
import { finished } from '../work-shapes.ts';
import { timberBridge } from './timber-bridges.ts';

export function timberMesh(bridge: Bridge, seed: number): Float32Array<ArrayBuffer> {
  const works = { data: [] as number[] };
  timberBridge(works, bridge, seed);
  return finished(works);
}
export * from './masonry-mesh.ts';
export * from './road.ts';
export { createRoadFlesh } from './road-flesh.ts';
