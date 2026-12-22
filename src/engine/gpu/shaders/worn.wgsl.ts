/** @central Which skin the robe covers, shared by the robe and the body beneath it: the robe draws where `wornCover` passes ROBE.edge and the body stops just inside that line, so skin can never show through cloth. */
import { FIGURE_BONES } from '../../body/figure-rig.ts';
import { ROBE } from '../../body/robe-shape.ts';

const f = (value: number): string => value.toFixed(4);

export function wornWgsl(): string {
  const worn = FIGURE_BONES.map((bone) => (ROBE.clothed.includes(bone) ? '1.0' : '0.0')).join(', ');
  return `
const WORN = array<f32, ${FIGURE_BONES.length}>(${worn});
const ROBE_EDGE = ${f(ROBE.edge)};
const SKIN_TUCKED_UNDER = ${f(ROBE.edge + ROBE.tuck)};

fn wornCover(joints: vec4u, weights: vec4f) -> f32 {
  var cover = 0.0;
  for (var k = 0u; k < 4u; k++) {
    cover += WORN[joints[k]] * weights[k];
  }
  return cover;
}
`;
}
