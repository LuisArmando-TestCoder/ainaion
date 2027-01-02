/** @central The tree of light and everything that lives on it. The leaves are the lamp of the hall: they shine from within, palest at the rim of the crown, and a slow wave of light runs outward through them. The bark is the bark of the jungle in the colours of the deep, overgrown with its moss, and sap of light climbs from the ground through its veins. Ferns let the light of the crown through, moss carries sparks on its tips, beards of lichen glow at their ends, and flowers are the only warm lights on it. */
import { SWAYING_WGSL } from '../../mappings/swaying/index.ts';
import { ASIDE_STEPS, JUNGLE_MATTER, MATTER_STEP, TREE_SWAYS } from '../../mesh/roots/plant-body.ts';
import { LIGHT_TREE, LIGHT_TREE_SEEN } from '../../world/roots/light-tree.ts';
import { SETTLES_WGSL } from '../../mappings/geometry/index.ts';
import { livingTreeWgsl } from '../../mappings/textures/index.ts';
import { GRADIENT_NOISE_WGSL } from '../../world/world.wgsl.ts';
import { giantBarkWgsl } from './jungle-wood.ts';
import { ROOTS_COMMON_WGSL } from './roots.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const LIGHT_TREE_LOOK = {
  leaf: { deep: [0.004, 0.12, 0.42], pale: [0.2, 0.85, 1.2], gain: 2.4, wave: { metres: 13, seconds: 5, by: 0.3 }, sparkle: 1.5 },
  bark: {
    wood: { deep: [0.012, 0.016, 0.026], lit: [0.13, 0.15, 0.17], grey: [0.2, 0.21, 0.22] },
    moss: { paint: [0.05, 0.085, 0.035], everywhere: 0.16, stretches: 0.3 },
    size: 2,
    habit: 'stringy',
    lives: { damp: [0.2, -0.25], dries: 26, shaded: 0.55, age: 1 },
  },
  light: { gain: 1.7, wood: 1.5, through: 0.55 },
  bounce: { colour: [0.12, 0.5, 0.95], gain: 0.55, tall: 5 },
  sap: { colour: [0.08, 0.6, 1], gain: 2.6, vein: 0.014, flattest: 0.7, halo: { sharp: 17, share: 0.2 }, climbs: 1.6, metres: 9, strands: [0.46, 0.68] },
  rim: { colour: [0.15, 0.55, 0.85], gain: 0.22, sharp: 4 },
  fern: { deep: [0.02, 0.06, 0.03], lit: [0.09, 0.2, 0.06], tip: [0.1, 0.75, 0.6] },
  moss: { tip: [0.35, 1, 0.6], gain: 0.5 },
  beard: { paint: [0.12, 0.17, 0.13], tip: [0.12, 0.75, 0.85], gain: 0.32 },
  petal: { hues: [[1, 0.3, 0.62], [0.62, 0.32, 1], [1, 0.55, 0.22]], gain: 1.5 },
  breeze: { toward: [0.8, 0, 0.6], strength: 0.3, tall: 40 },
} as const;

const L = LIGHT_TREE_LOOK;
const { bark, leaf, petal, fern, moss } = JUNGLE_MATTER;
const FOOT = [LIGHT_TREE.at[0], LIGHT_TREE.foot, LIGHT_TREE.at[1]] as const;

export const LIGHT_TREE_WGSL = `
${ROOTS_COMMON_WGSL}
${GRADIENT_NOISE_WGSL}
${livingTreeWgsl({ sampler: 'grainSampler' })}
${giantBarkWgsl(L.bark)}
${SETTLES_WGSL}
${SWAYING_WGSL}
struct TreeOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) local: vec3f,
  @location(2) normal: vec3f,
  @location(3) paint: vec3f,
  @location(4) grown: vec3f,
  @location(5) @interpolate(flat) matter: u32,
  @location(6) aside: f32,
}

@vertex
fn treeVertex(@location(0) at: vec3f, @location(1) out: vec3f, @location(2) normal: vec4f, @location(3) paint: vec4f) -> TreeOut {
  let packed = u32(paint.x * 255.0 + 0.5);
  let matter = packed / ${MATTER_STEP}u;
  let isBark = matter == ${bark}u;
  let metres = distance(roots.eye.xz, ${vec3([...FOOT])}.xz);
  let breeze = Breeze(${vec3([...L.breeze.toward])}, ${f(L.breeze.strength)}, vec3f(0.0, 1.0, 0.0), swayBeat(frame.camera.w, ${f(L.breeze.tall)}, 0.0), swaySeen(${f(L.breeze.strength)}, distance(roots.eye.xyz, ${vec3([...FOOT])} + at)));
  let blown = swayedBy(at, normal.w * ${f(TREE_SWAYS.span)}, breeze);
  let relief = select(1.0, standsBefore(${f(LIGHT_TREE_SEEN.nearWithin)}, metres), metres < ${f(LIGHT_TREE_SEEN.nearWithin)});
  let local = ${vec3([...FOOT])} + at + select(out, -normal.xyz * sinksIn(paint.y) * (1.0 - relief), isBark) + blown;
  let world = rootsWorld(local);
  return TreeOut(frame.viewProjection * vec4f(world, 1.0), world, local, normal.xyz, paint.yzw * vec3f(select(1.0, 0.0, isBark), 1.0, 1.0), out, matter, f32(packed % ${MATTER_STEP}u) / ${f(ASIDE_STEPS)} - 1.0);
}

fn leafShine(local: vec3f, shade: f32, along: f32, folded: f32) -> vec3f {
  let outward = local - ${vec3([FOOT[0], FOOT[1] + LIGHT_TREE.heart, FOOT[2]])};
  let wave = 0.5 + 0.5 * sin(length(outward) * ${f((2 * Math.PI) / L.leaf.wave.metres)} - frame.camera.w * ${f((2 * Math.PI) / L.leaf.wave.seconds)});
  let own = grainAt(local * 0.37);
  let glint = pow(max(grainAt(local * 1.9 + 0.3), 0.0), 5.0) * ${f(L.leaf.sparkle)} * 6.0;
  let pale = clamp(shade * 1.25 - 0.35 + 0.35 * along + 0.7 * (own - 0.5), 0.0, 1.0);
  let rib = 1.0 - 0.3 * smoothstep(0.0, 0.3, folded);
  return rib * mix(${vec3([...L.leaf.deep])}, ${vec3([...L.leaf.pale])}, pale) * ${f(L.leaf.gain)} * (${f(1 - L.leaf.wave.by)} + ${f(2 * L.leaf.wave.by)} * wave) * (0.35 + 0.9 * shade + glint * pale) * treeBreath();
}

fn shoneOn(local: vec3f, n: vec3f, open: f32) -> vec3f {
  let bounce = ${vec3([...L.bounce.colour])} * ${f(L.bounce.gain)} * exp(-max(local.y - ${f(FOOT[1])}, 0.0) / ${f(L.bounce.tall)}) * (0.65 - 0.35 * n.y);
  return (farLit(local, n, open, UNSHADED) * ${f(L.light.gain)} + bounce) * open;
}

@diagnostic(off, derivative_uniformity)
fn sapAt(local: vec3f, grown: vec3f) -> vec3f {
  let high = local.y - ${f(FOOT[1])};
  let drawn = gradientNoise3(grown * vec3f(1.5, 1.5, 0.06) + 0.18 * gradientNoise3(grown * vec3f(1.6, 1.6, 0.35), 95u), 92u);
  let steep = max(length(vec2f(dpdxFine(drawn), dpdyFine(drawn))) / max(pixelOf(dpdxFine(local), dpdyFine(local)), 1e-5), ${f(L.sap.flattest)});
  let beside = abs(drawn) / steep;
  let vein = 1.0 - smoothstep(0.0, ${f(L.sap.vein)}, beside) + ${f(L.sap.halo.share)} * exp(-beside * ${f(L.sap.halo.sharp)});
  let strands = smoothstep(${L.sap.strands.map(f).join(', ')}, 0.5 + 0.5 * gradientNoise3(grown * vec3f(0.9, 0.9, 0.07), 93u) + 0.2 * exp(-max(high, 0.0) / 6.0));
  let climbs = 0.5 + 0.5 * sin((high - frame.camera.w * ${f(L.sap.climbs)}) * ${f((2 * Math.PI) / L.sap.metres)} + 3.0 * gradientNoise3(local * 0.2, 94u));
  return ${vec3([...L.sap.colour])} * ${f(L.sap.gain)} * vein * strands * (0.2 + 0.8 * climbs * climbs);
}

@diagnostic(off, derivative_uniformity)
@fragment
fn treeFragment(in: TreeOut) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0);
  }
  let view = normalize(roots.eye.xyz - in.local);
  var n = normalize(in.normal);
  let glow = in.paint.x;
  let shade = in.paint.y;
  let along = in.paint.z;
  if (in.matter == ${leaf}u) {
    let worn = livingLeaf(leafPlaceOf(vec2f(in.aside, along), in.world, n, shade), 0.0);
    return vec4f(leafShine(in.local, shade, along, dot(worn.normal, vec3f(0.6, 0.35, 0.72))) * worn.tone, 1.0);
  }
  if (in.matter == ${bark}u) {
    let high = in.local.y - ${f(FOOT[1])};
    let skin = giantBark(in.world, in.grown, n, high, GiantLives(mix(${L.bark.lives.damp.map(f).join(', ')}, clamp(high / ${f(L.bark.lives.dries)}, 0.0, 1.0)), ${f(L.bark.lives.shaded)}, ${f(L.bark.lives.age)}));
    let rim = pow(1.0 - clamp(dot(skin.normal, view), 0.0, 1.0), ${f(L.rim.sharp)}) * (0.5 + 0.5 * skin.normal.y);
    return vec4f(skin.paint * shoneOn(in.local, skin.normal, shade * skin.open) * ${f(L.light.wood)} + sapAt(in.local, in.grown) * (1.0 - skin.moss) + ${vec3([...L.rim.colour])} * ${f(L.rim.gain)} * rim * shade, 1.0);
  }
  n = select(n, -n, dot(n, view) < 0.0);
  let speckle = grainAt(in.local * 0.8) * 0.5 + grainAt(in.local.zxy * 2.9) * 0.5;
  if (in.matter == ${petal}u) {
    let worn = livingPetal(leafPlaceOf(vec2f(in.aside, along), in.world, n, shade), 0.0);
    let own = grainAt(floor(in.local * 0.45) * 0.137 + 0.21);
    let hue = select(select(${vec3([...L.petal.hues[0]])}, ${vec3([...L.petal.hues[1]])}, own > 0.5), ${vec3([...L.petal.hues[2]])}, own > 0.62);
    return vec4f(hue * worn.tone * (0.1 * shoneOn(in.local, worn.normal, shade) + (0.12 + glow) * (0.4 + 0.6 * along) * ${f(L.petal.gain)}), 1.0);
  }
  let light = shoneOn(in.local, n, shade) + shoneOn(in.local, -n, shade) * ${f(L.light.through)};
  if (in.matter == ${fern}u) {
    let paint = livingNeedle(leafPlaceOf(vec2f(in.aside, along), in.world, n, 0.0), 0.0).tone * mix(${vec3([...L.fern.deep])}, ${vec3([...L.fern.lit])}, clamp(0.2 + 0.6 * shade + 0.6 * (speckle - 0.5), 0.0, 1.0));
    return vec4f(paint * light + ${vec3([...L.fern.tip])} * glow * (0.3 + along), 1.0);
  }
  if (in.matter == ${moss}u) {
    let paint = ${vec3([...L.bark.moss.paint])} * mix(vec3f(0.35, 0.42, 0.35), vec3f(1.3, 1.25, 0.9), along) * (0.7 + 0.6 * speckle);
    return vec4f(paint * light + ${vec3([...L.moss.tip])} * ${f(L.moss.gain)} * glow * along * along, 1.0);
  }
  return vec4f(${vec3([...L.beard.paint])} * (0.7 + 0.6 * speckle) * light + ${vec3([...L.beard.tip])} * ${f(L.beard.gain)} * glow * glow, 1.0);
}
`;
