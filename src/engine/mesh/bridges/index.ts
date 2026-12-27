/** @central A bridge of any level as triangles, in its own space: ahead along it, up, and aside, from the middle of the gap. `whole` is seen from afar and `fine` only from near. */
import type { Bridge } from '../../world/bridges/index.ts';
import { finished } from '../work-shapes.ts';
import { stoneBridge } from './stone-bridges.ts';
import { timberBridge } from './timber-bridges.ts';

export interface BridgeMesh {
  readonly whole: Float32Array<ArrayBuffer>;
  readonly fine: Float32Array<ArrayBuffer>;
}

export function bridgeMesh(bridge: Bridge, seed: number): BridgeMesh {
  const [whole, fine] = [{ data: [] as number[] }, { data: [] as number[] }];
  if (bridge.level.name === 'stone' || bridge.level.name === 'fortress') stoneBridge({ whole, fine }, bridge, seed);
  else timberBridge(whole, bridge, seed);
  return { whole: finished(whole), fine: finished(fine) };
}
export * from './road.ts';
