/** @central Lays the medusas of the great hall into the map of what they do to sunlight: the bell as the ellipse it shows to the sun, the arms as a fainter streak below it. A bell gathers light as a lens does, so what comes through is richer in its colour and not only darker. Colour is what comes through, and alpha is how far toward the sun the medusa nearest to it hangs, kept a little beyond its edge so that the edge is smooth. HALL_VEILS in temple-light.wgsl.ts holds the strengths. */
import { defineStruct } from '../struct-layout.ts';
import { HALL_VEILS, SHAFT_MAP_FORMAT, SUN_SHAFTS, SUN_SHAFTS_WGSL } from './temple-light.wgsl.ts';
import { f } from './wgsl-values.ts';

const V = HALL_VEILS;

export const VEIL = defineStruct('Veil', [
  { name: 'place', type: 'vec4f' },
  { name: 'axis', type: 'vec4f' },
  { name: 'through', type: 'vec4f' },
  { name: 'limbs', type: 'vec4f' },
]);

export const HALL_VEILS_WGSL = `
${SUN_SHAFTS_WGSL}
${VEIL.wgsl}
struct Veils {
  count: vec4f,
  bodies: array<Veil, ${V.most}>,
}

@group(0) @binding(0) var<uniform> sunShafts: SunShafts;
@group(0) @binding(1) var<uniform> veils: Veils;
@group(0) @binding(2) var laidVeils: texture_storage_2d<${SHAFT_MAP_FORMAT}, write>;

fn seenFromSun(v: vec3f) -> vec2f {
  return vec2f(dot(v, sunShafts.right.xyz), dot(v, sunShafts.over.xyz));
}

struct Cover {
  share: f32,
  isNear: bool,
}

fn coverOf(veil: Veil, spot: vec2f) -> Cover {
  let radius = veil.place.w;
  let up = seenFromSun(veil.axis.xyz);
  let lean = length(up);
  let upward = up / max(lean, 1e-4);
  let high = dot(spot, upward);
  let aside = dot(spot, vec2f(-upward.y, upward.x));
  let tall = radius * sqrt(max(1.0 - lean * lean, 0.0) + lean * lean * veil.axis.w * veil.axis.w);
  let rim = length(vec2f(aside / radius, high / max(tall, 1e-3)));
  let bell = 1.0 - smoothstep(0.8, ${f(V.wide)}, rim);
  let hangs = max(lean * veil.limbs.x * radius, 1e-3);
  let share = clamp(-high / hangs, 0.0, 1.0);
  let strays = length(vec2f(aside, high + share * hangs)) / (radius * mix(0.6, 0.25, share));
  let arms = (1.0 - smoothstep(0.4, 1.0, strays)) * (1.0 - 0.7 * share) * ${f(V.armsTint)};
  return Cover(max(bell, arms), min(rim, strays) < ${f(V.margin)});
}

@compute @workgroup_size(${SUN_SHAFTS.group}, ${SUN_SHAFTS.group})
fn layVeils(@builtin(global_invocation_id) texel: vec3u) {
  let flat = ((vec2f(texel.xy) + 0.5) / ${f(SUN_SHAFTS.size)} * 2.0 - 1.0) * ${f(SUN_SHAFTS.reach)};
  var through = vec3f(1.0);
  var toward = ${f(V.deepest)};
  for (var index = 0u; index < min(u32(veils.count.x), ${V.most}u); index++) {
    let veil = veils.bodies[index];
    let offset = veil.place.xyz - vec3f(0.0, ${f(SUN_SHAFTS.middle)}, 0.0);
    let spot = flat - seenFromSun(offset);
    if (length(spot) > veil.place.w * (veil.limbs.x + 1.0)) {
      continue;
    }
    let cover = coverOf(veil, spot);
    if (cover.isNear) {
      through *= mix(vec3f(1.0), veil.through.rgb * ${f(V.focuses)}, cover.share * veil.through.a * ${f(V.tints)});
      toward = max(toward, dot(offset, sunShafts.sun.xyz));
    }
  }
  textureStore(laidVeils, texel.xy, vec4f(through, toward));
}
`;
