/** @central The leaves that let go of the autumn crown. They are nowhere stored: each has its own place in a box that repeats through the world, sinks on the breeze, swings from side to side and turns over as a leaf does, with the veins, the dry rim and the bites of a leaf that has had its summer (living-leaf.wgsl.ts), and only the box around the lens is drawn, and none above the crowns that shed them. The sun shines through one that hangs before it. It is drawn over the picture, in the pass of the air, and hides behind whatever stands nearer. */
import { THROUGH_LIGHT_WGSL } from '../../techniques/index.ts';
import { LONE_LEAF_WGSL } from '../../mappings/textures/index.ts';
import { declaredWgsl, type PlanetPlan } from '../../world/planet-recipe.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { SUN_VISIBILITY_WGSL } from './passing-shade.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const LEAF_FALL = {
  leaves: 420, boxMetres: 26, fadesFrom: 0.34, nearest: [0.5, 1.2], size: [0.05, 0.085],
  drift: [0.42, 0.16], sinks: [0.45, 0.4], swing: { metres: 0.5, beats: 0.32 }, tumbles: 1.7,
  outline: { wide: 0.52, lobes: 3.4, deep: 0.42, uneven: 0.16, stalk: { long: 0.16, half: 0.022 } }, above: { thins: 35, ends: 70 }, through: 1.5, forward: 4, shade: 1.1, ages: [0.25, 0.8],
} as const;

const L = LEAF_FALL;
const { outline } = L;

export function leafFallWgsl(plan: PlanetPlan): string | undefined {
  const { leafFall } = plan.recipe;
  if (!leafFall) return undefined;
  const { where, paints, shelteredWgsl } = leafFall;
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${SUN_VISIBILITY_WGSL}
${THROUGH_LIGHT_WGSL}
${LONE_LEAF_WGSL}
${declaredWgsl([where], plan.seed)}
@group(1) @binding(0) var sceneDepth: texture_depth_2d;

${shelteredWgsl?.(plan.seed) ?? 'fn isSheltered(world: vec3f) -> bool { return false; }'}

struct Falling {
  @builtin(position) clip: vec4f,
  @location(0) local: vec2f,
  @location(1) world: vec3f,
  @location(2) @interpolate(flat) normal: vec3f,
  @location(3) @interpolate(flat) paint: vec4f,
  @location(4) @interpolate(flat) own: f32,
}

const CORNERS = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));
const PAINTS = array<vec3f, ${paints.length}>(${paints.map((paint) => vec3([...paint])).join(', ')});

fn chance(leaf: u32, which: i32) -> f32 {
  return f32(hash3(vec3i(i32(leaf), which, 11), 137u) & 0xffffu) / 65536.0;
}

fn halfAcross(blade: f32, side: f32) -> f32 {
  if (blade < 0.0) {
    return ${f(outline.stalk.half)};
  }
  let body = 1.95 * pow(blade, 0.6) * pow(max(1.0 - blade, 0.0), 0.4);
  let lobed = mix(${f(1 - outline.deep)}, 1.0, sqrt(abs(sin(${f(Math.PI)} * (${f(outline.lobes)} * blade + ${f(outline.uneven)} * side)))));
  return ${f(outline.wide)} * body * lobed;
}

@vertex
fn vertexMain(@builtin(vertex_index) vertex: u32, @builtin(instance_index) leaf: u32) -> Falling {
  let lens = frame.camera.xyz;
  let up = normalize(lens);
  let own = vec3f(chance(leaf, 0), chance(leaf, 1), chance(leaf, 2));
  let share = ${where.called}(up) * (1.0 - smoothstep(${f(L.above.thins)}, ${f(L.above.ends)}, length(lens) - PLANET_RADIUS - terrainHeight(up)));
  if (chance(leaf, 3) >= share) {
    return Falling(vec4f(0.0, 0.0, -1.0, 1.0), vec2f(0.0), vec3f(0.0), up, vec4f(0.0), 0.0);
  }
  let time = frame.camera.w;
  let ahead = normalize(cross(up, vec3f(0.31, 0.83, 0.47)));
  let aside = cross(up, ahead);
  let carried = (ahead * ${f(L.drift[0])} + aside * ${f(L.drift[1])} - up * (${f(L.sinks[0])} + ${f(L.sinks[1])} * own.x)) * time;
  let beat = (time * ${f(L.swing.beats)} * (0.7 + 0.6 * own.y) + own.z) * ${f(2 * Math.PI)};
  let swing = (ahead * sin(beat) + aside * cos(beat * 0.7) + up * 0.35 * cos(2.0 * beat)) * ${f(L.swing.metres)};
  let centre = lens + (fract(own + (carried - lens) / ${f(L.boxMetres)}) - 0.5) * ${f(L.boxMetres)} + swing;
  if (isSheltered(centre)) {
    return Falling(vec4f(0.0, 0.0, -1.0, 1.0), vec2f(0.0), vec3f(0.0), up, vec4f(0.0), 0.0);
  }
  let away = distance(centre, lens);
  let grown = mix(${L.size.map(f).join(', ')}, own.y) * (1.0 - smoothstep(${f(L.boxMetres * L.fadesFrom)}, ${f(L.boxMetres * 0.5)}, away)) * smoothstep(${L.nearest.map(f).join(', ')}, away);
  let roll = time * ${f(L.tumbles)} * (own.x - 0.5) * 2.0 + own.z * 20.0;
  let long = normalize(ahead * cos(roll) + aside * sin(roll) + up * 0.7 * sin(beat));
  let normal = normalize(cross(long, normalize(cross(up, long)) + up * 0.9 * cos(beat)));
  let wide = cross(normal, long);
  let corner = CORNERS[vertex];
  let world = centre + (long * corner.x + wide * corner.y) * grown;
  return Falling(frame.viewProjection * vec4f(world, 1.0), corner, world, normal, vec4f(PAINTS[leaf % ${paints.length}u] * (0.7 + 0.6 * own.z), grown), own.z);
}

@fragment
fn mistFragment(leaf: Falling) -> @location(0) vec4f {
  let blade = (0.5 + 0.5 * leaf.local.x - ${f(outline.stalk.long)}) / ${f(1 - outline.stalk.long)};
  let place = leafPlaceOf(vec2f(leaf.local.y / ${f(outline.wide)}, blade), leaf.world, leaf.normal, leaf.own);
  if (leaf.paint.a <= 0.0 || abs(leaf.local.y) > halfAcross(blade, sign(leaf.local.y)) || textureLoad(sceneDepth, vec2i(leaf.clip.xy), 0) > leaf.clip.z || cutAway(leaf.world)) {
    discard;
    return vec4f(0.0);
  }
  let skin = livingLeaf(place, mix(${L.ages.map(f).join(', ')}, leaf.own));
  if (skin.aged.isEaten) {
    discard;
    return vec4f(0.0);
  }
  let sun = frame.sun.xyz;
  let up = normalize(leaf.world);
  let against = shinesThrough(dot(normalize(leaf.world - frame.camera.xyz), sun), ${f(L.forward)});
  let sunLight = sunLightAt(leaf.world, sun, frame.sun.w) * frame.lightTint.rgb * treeShade(leaf.world) * cloudShade(leaf.world);
  let lit = sunLight * (0.25 + 0.75 * abs(dot(skin.normal, sun)) + ${f(L.through)} * against) + skyAmbient(up, sun) * frame.shadeTint.rgb * ${f(L.shade)};
  return vec4f(wornPaint(skin, leaf.paint.rgb) * lit, 1.0);
}
`;
}
