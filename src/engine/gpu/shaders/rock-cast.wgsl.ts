import { ROCK_PLACEMENT_WGSL } from './rock.wgsl.ts';
import { SUN_CAST_WGSL } from './sun-cast.wgsl.ts';

export const ROCK_CAST_WGSL = `
${SUN_CAST_WGSL}
${ROCK_PLACEMENT_WGSL}
@group(0) @binding(1) var<storage, read> rocks: array<RockInstance>;

@vertex
fn castVertex(@location(0) at: vec3f, @location(2) settled: vec3f, @builtin(instance_index) index: u32) -> @builtin(position) vec4f {
  let rock = rocks[index];
  return seenBySun(rock.foot.xyz + rockTurned(rock, mix(settled, at, rock.look.y) * rock.foot.w));
}
`;
