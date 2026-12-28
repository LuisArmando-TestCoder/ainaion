/** @central The bark of the jungle and the moss on it. Bark is dry and matte: long ridges run with the grain of each limb, split by dark furrows and frayed by fibres, so it reads as wood and never as skin. The moss is the very moss of the first planet, moss.wgsl.ts, only thicker here and climbing higher. Far off the broad ridges and colours are left. */
import { GRADIENT_NOISE_WGSL } from '../../world/world.wgsl.ts';
import { BULGED_WGSL } from './bulged.wgsl.ts';
import { MOSS_WGSL } from '../../techniques/index.ts';
import { f, vec3 } from './wgsl-values.ts';

export const BARK_LOOK = {
  wood: { deep: [0.022, 0.015, 0.01], lit: [0.17, 0.128, 0.09], grey: [0.155, 0.142, 0.118] },
  ridges: { across: 1.5, along: 0.16, frays: 0.55 },
  plates: { across: 5.2, along: 0.75 },
  fibres: { across: 17, along: 0.9 },
  relief: { reach: 60, fineReach: 22, deep: 0.2 },
  moss: { paint: [0.062, 0.076, 0.018], everywhere: 0.34, atFoot: 0.3, climbs: 16, stretches: 0.16, cushions: 0.8, relief: 0.05 },
} as const;

const { wood, ridges, plates, fibres, relief, moss } = BARK_LOOK;
const grained = ({ across, along }: { readonly across: number; readonly along: number }): string => `vec3f(${f(across)}, ${f(across)}, ${f(along)})`;

export const BARK_WGSL = `
${GRADIENT_NOISE_WGSL}
${MOSS_WGSL}
${BULGED_WGSL}
struct Bark {
  paint: vec3f,
  normal: vec3f,
}

fn barkAt(world: vec3f, local: vec3f, grown: vec3f, n: vec3f, over: f32, away: f32) -> Bark {
  let near = 1.0 - smoothstep(${f(relief.reach * 0.3)}, ${f(relief.reach)}, away);
  let fine = 1.0 - smoothstep(${f(relief.fineReach * 0.3)}, ${f(relief.fineReach)}, away);
  let frayed = grown + vec3f(gradientNoise3(grown * vec3f(0.7, 0.7, 0.35), 87u), gradientNoise3(grown.yxz * vec3f(0.7, 0.7, 0.35), 88u), 0.0) * ${f(ridges.frays)};
  let broad = 0.5 + 0.5 * gradientNoise3(frayed * 0.33, 83u);
  let ridge = 1.0 - abs(gradientNoise3(frayed * ${grained(ridges)}, 84u)) * 2.2;
  var rough = 0.62 * ridge + 0.3 * broad;
  if (near > 0.01) {
    let plate = 1.0 - abs(gradientNoise3(frayed * ${grained(plates)}, 85u)) * 2.0;
    rough += near * 0.3 * (plate - 0.4);
  }
  if (fine > 0.01) {
    rough += fine * 0.16 * gradientNoise3(frayed * ${grained(fibres)}, 86u);
  }
  let greyed = smoothstep(0.35, 0.75, 0.5 + 0.5 * gradientNoise3(local * 0.21, 89u));
  let bark = mix(${vec3([...wood.deep])}, mix(${vec3([...wood.lit])}, ${vec3([...wood.grey])}, greyed), smoothstep(0.05, 0.95, rough));
  let mossy = ${f(moss.everywhere)} + ${f(moss.atFoot)} * exp(-max(over, 0.0) / ${f(moss.climbs)}) + 0.35 * gradientNoise3(local * 0.13, 90u);
  let cover = mossOver(local * ${f(moss.cushions)}, n.y, over * ${f(moss.stretches)}, mossy + 0.12 * (0.5 - rough), fine, ${vec3([...moss.paint])});
  let raised = rough * (1.0 - cover.share) * ${f(relief.deep)} * near + cover.relief * ${f(moss.relief)} * fine;
  return Bark(mix(bark, cover.paint, cover.share), bulged(world, n, raised));
}
`;
