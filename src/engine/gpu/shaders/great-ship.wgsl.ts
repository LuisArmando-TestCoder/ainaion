/** @central The look of the great ship and of the wrecks it is made from. Every prism belongs to a piece, and every piece has a pose, a tone, a heat and a power of its own: the tone carries the paint from the old ships to the great one as a bright line that sweeps along the piece, the heat is what the fall left glowing under the soot, and the power lights the engines. */
import { GREAT_PAINTS } from '../../world/great-ship.ts';
import { SHIP_PAINTS } from '../../world/ship.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { PRISM_SHAPE_WGSL } from './prism-shape.wgsl.ts';
import { spaceLightWgsl } from './space-light.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const GREAT_LOOK = { ownShadowFrom: 1.5, sweepWide: 0.7, sweepLight: 9, sweepReach: 11, soot: 0.8, embers: 7, hotLight: 7, jetLeast: 0.3, shine: 1.5, sheen: 0.5 } as const;
export const PAINTS_EACH = 8;

const [old, great] = [Object.values(SHIP_PAINTS), Object.values(GREAT_PAINTS)];
const colors = (looks: readonly { readonly color: readonly number[] }[]): string => looks.map(({ color }) => vec3(color)).join(', ');
const traits = (looks: readonly { readonly gloss: number; readonly glow: number }[]): string => looks.map(({ gloss, glow }) => `vec2f(${f(gloss)}, ${f(glow)})`).join(', ');

export function greatShipWgsl(seed: number): string {
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}
${LIT_SURFACE_WGSL}
${spaceLightWgsl()}
${PRISM_SHAPE_WGSL}
struct PiecePose {
  frame: mat4x4f,
  state: vec4f,
}
@group(1) @binding(0) var<storage, read> pieces: array<PiecePose>;
@group(1) @binding(1) var<storage, read> prisms: array<Prism>;
const OLD_COLORS = array<vec3f, ${old.length}>(${colors(old)});
const OLD_LOOKS = array<vec2f, ${old.length}>(${traits(old)});
const GREAT_COLORS = array<vec3f, ${great.length}>(${colors(great)});
const GREAT_LOOKS = array<vec2f, ${great.length}>(${traits(great)});

struct PieceOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) local: vec3f,
  @location(2) edges: vec4f,
  @location(3) @interpolate(flat) paint: u32,
  @location(4) @interpolate(flat) state: vec4f,
}

@vertex
fn pieceVertex(@builtin(vertex_index) index: u32, @builtin(instance_index) instance: u32) -> PieceOut {
  let prism = prisms[instance];
  let tag = u32(prism.rest.w);
  let piece = pieces[tag / ${PAINTS_EACH}u];
  var point = prismPoint(prism, index);
  let isJet = GREAT_LOOKS[tag % ${PAINTS_EACH}u].y > 0.0;
  if (isJet) {
    let mouth = max(prism.start.z, prism.stop.z);
    point.local.z = mouth + (point.local.z - mouth) * mix(${f(GREAT_LOOK.jetLeast)}, 1.0, clamp(piece.state.z, 0.0, 1.0));
  }
  var out: PieceOut;
  out.world = (piece.frame * vec4f(point.local, 1.0)).xyz;
  out.clip = frame.viewProjection * vec4f(out.world, 1.0);
  if (piece.state.w < 0.0) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.local = point.local;
  out.edges = point.edges;
  out.paint = tag % ${PAINTS_EACH}u;
  out.state = piece.state;
  return out;
}

@fragment
fn pieceFragment(in: PieceOut) -> @location(0) vec4f {
  let look = normalize(frame.camera.xyz - in.world);
  let slope = normalize(cross(dpdx(in.world), dpdy(in.world)));
  let pixel = max(length(fwidth(in.local)), 0.003);
  if (cutAway(in.world)) {
    discard;
  }
  let n = slope * sign(dot(slope, look));
  let up = normalize(in.world);
  let sun = frame.sun.xyz;
  let detail = 1.0 - smoothstep(0.08, 0.3, pixel);

  let sweepAt = mix(${f(-GREAT_LOOK.sweepReach)}, ${f(GREAT_LOOK.sweepReach * 1.7)}, in.state.x);
  let grain = gradientNoise3(in.local * 1.3, SEED + 401u);
  let ahead = in.local.z + grain * 1.2 - sweepAt;
  if (in.state.w > 1.5 && ahead > 0.0) {
    discard;
  }
  let isGreat = 1.0 - smoothstep(-0.05, 0.05, ahead);
  let sweeping = exp(-pow(max(abs(ahead) / ${f(GREAT_LOOK.sweepWide)}, 0.0), 1.5)) * step(0.001, in.state.x) * step(in.state.x, 0.999);
  let paint = mix(OLD_COLORS[in.paint], GREAT_COLORS[in.paint], isGreat);
  let traits = mix(OLD_LOOKS[in.paint], GREAT_LOOKS[in.paint], isGreat);

  let nearest = min(min(in.edges.x, in.edges.y), min(in.edges.z, in.edges.w));
  let worn = (1.0 - smoothstep(0.015, 0.015 + pixel, nearest)) * detail;
  let tile = vec2f(in.local.z / 0.9 + step(0.0, in.local.x) * 0.3, in.local.x / 0.7);
  let toSeam = abs(fract(tile) - 0.5) * vec2f(0.9, 0.7);
  let seam = (1.0 - smoothstep(0.01, 0.01 + pixel, min(toSeam.x, toSeam.y))) * detail;
  let patchwork = fract(sin(dot(floor(tile), vec2f(12.99, 78.23))) * 43758.5);
  let bolts = (1.0 - smoothstep(0.018, 0.018 + pixel, length(toSeam - vec2f(0.07)))) * detail;

  let burnt = gradientNoise3(in.local * 0.55 + 7.0, SEED + 402u) + 0.5 * gradientNoise3(in.local * 2.1, SEED + 403u);
  let soot = (1.0 - isGreat) * smoothstep(-0.25, 0.35, burnt) * ${f(GREAT_LOOK.soot)};
  let isJet = step(0.001, traits.y);
  let base = paint * mix(1.0, 0.04, isJet) * (1.0 - 0.5 * seam) * (1.0 - 0.3 * bolts) * mix(1.0, 0.84 + 0.32 * patchwork, detail) * (1.0 - soot) + 0.05 * worn * (1.0 - soot);
  let gloss = traits.x * (1.0 - 0.8 * soot) * mix(1.0, 0.75 + 0.5 * patchwork, detail);

  let start = in.world + n * 0.02;
  let open = standingVisibility(start, sun, SHADOW_STEPS_NEAR) * bodiesShadow(start + sun * ${f(GREAT_LOOK.ownShadowFrom)}, sun) * cloudShade(start);
  let shining = sunLightAt(in.world, sun, frame.sun.w);
  let sunLight = shining * open;
  let space = spaceLightAt(in.world);
  let height = length(in.world) - PLANET_RADIUS;
  let far = smoothstep(90.0, 320.0, height);
  let nearGround = mix(0.55, 1.0, smoothstep(0.0, 1.4, length(in.world) - PLANET_RADIUS - terrainHeight(up)));
  let air = skyFacing(n, up, sun) * (0.6 + 0.4 * dot(n, up)) * nearGround * (1.0 - 0.85 * far) + groundLight(n, up, sun, shining) * nearGround;
  let away = space.saturn * towardLight(n, SPACE_TO_SATURN) + space.hole * towardLight(n, SPACE_TO_HOLE) + STARLIGHT;
  let diffuse = base * (sunLight * max(dot(n, sun), 0.0) + air + away * mix(0.25, 1.0, far));

  let mirrored = reflect(-look, n);
  let fresnel = 0.05 + 0.95 * pow(max(1.0 - max(dot(n, look), 0.0), 0.0), 5.0);
  let halfway = normalize(sun + look);
  let glint = pow(max(dot(n, halfway), 0.0), mix(30.0, 260.0, gloss)) * gloss * (0.25 + 0.75 * fresnel) * ${f(GREAT_LOOK.shine)};
  let sheen = skyFacing(mirrored, up, sun) * mix(0.35, 1.0, smoothstep(-0.2, 0.5, dot(mirrored, up))) * (1.0 - 0.8 * far) + away * 0.5 * far;
  let shiny = (1.0 - isJet) * sunLight * glint + sheen * fresnel * gloss * ${f(GREAT_LOOK.sheen)} + paint * sheen * gloss * 0.25;

  let coals = gradientNoise3(in.local * 1.1, SEED + 404u) + 0.6 * gradientNoise3(in.local * 4.3 + vec3f(0.0, 0.0, frame.camera.w * 0.1), SEED + 405u) + 0.35 * gradientNoise3(in.local * 11.0, SEED + 406u) * detail;
  let ember = pow(smoothstep(0.62 - 0.55 * in.state.y, 1.05 - 0.45 * in.state.y, coals + 0.15 * worn), 2.0) * in.state.y * (1.0 - isGreat);
  let glowing = mix(vec3f(0.5, 0.03, 0.004), vec3f(1.7, 0.42, 0.06), ember) * ember * ${f(GREAT_LOOK.embers)};
  let core = pow(max(dot(n, look), 0.0), 1.6);
  let flicker = 0.9 + 0.1 * sin(frame.camera.w * 41.0 + in.local.x * 9.0);
  let burn = max(in.state.z, 0.0) * flicker;
  let engines = mix(OLD_COLORS[in.paint] * vec3f(1.6, 0.6, 0.5), mix(GREAT_COLORS[in.paint] * vec3f(0.5, 0.6, 1.0), vec3f(0.75, 0.95, 1.1), core), isGreat) * traits.y * burn * (0.35 + 1.4 * core) * ${f(GREAT_LOOK.hotLight)};
  let line = vec3f(0.35, 0.85, 1.0) * sweeping * ${f(GREAT_LOOK.sweepLight)};
  return vec4f(diffuse + shiny + glowing + engines + line, 1.0);
}
`;
}
