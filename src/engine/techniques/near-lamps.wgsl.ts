/** @central The light of the lamps that stand near, on whatever lies round them: warm, falling with the square of the distance and gone at its reach. `soft` is how much of it comes round to what is turned away: little on stone, much among blades and leaves, which let it through, and nothing right at the lamp, so its own hood keeps a dark side. `lamps` names the list that world/near-lamps.ts has filled; its first dark place ends the loop. */
import { f, vec3 } from '../math/wgsl-values.ts';
import { NEAR_LAMPS } from '../world/near-lamps.ts';

const N = NEAR_LAMPS;

export const nearLampsWgsl = (lamps: string): string => `
fn lampsOn(p: vec3f, n: vec3f, soft: f32) -> vec3f {
  var light = 0.0;
  for (var nth = 0; nth < ${N.most}; nth++) {
    let lamp = ${lamps}[nth];
    if (lamp.w <= 0.0) {
      break;
    }
    let way = lamp.xyz - p;
    let square = dot(way, way);
    let edge = max(1.0 - square / ${f(N.reach ** 2)}, 0.0);
    if (edge <= 0.0) {
      continue;
    }
    light += lamp.w * edge * edge / (square + ${f(N.near)}) * mix(max(dot(n, way) / sqrt(max(square, 1e-6)), 0.0), 1.0, soft * min(square, 1.0));
  }
  return ${vec3(N.colour.map((channel) => channel * N.gain))} * light;
}
`;
