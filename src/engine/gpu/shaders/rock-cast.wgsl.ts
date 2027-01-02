import { ROCK_PLACEMENT_WGSL } from './rock.wgsl.ts';
import { SUN_CAST_WGSL } from './sun-cast.wgsl.ts';

const castWgsl = (corner: string, stands: string): string => `
${SUN_CAST_WGSL}
${ROCK_PLACEMENT_WGSL}
@group(0) @binding(1) var<storage, read> rocks: array<RockInstance>;

@vertex
fn castVertex(${corner}, @builtin(instance_index) index: u32) -> @builtin(position) vec4f {
  let rock = rocks[index];
  return seenBySun(rock.foot.xyz + rockTurned(rock, ${stands} * rock.foot.w));
}
`;

export const ROCK_CAST_WGSL = castWgsl('@location(0) at: vec3f, @location(2) settled: vec3f', 'mix(settled, at, rock.look.y)');
export const PLACED_CAST_WGSL = castWgsl('@location(0) at: vec3f', 'at');
