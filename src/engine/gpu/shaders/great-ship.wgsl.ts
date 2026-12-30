/** @central The look of the great ship and of the wrecks it is made from. Every prism belongs to a piece, and every piece has a pose, a tone, a heat and a power of its own: the tone carries the paint from the old ships to the great one as a bright line that sweeps along the piece, the heat is what the fall left glowing under the soot, and the power lights the engines. Panes of glass that face backwards are left out, so the pilot looks through one window after another. */
import type { PlanetPlan } from '../../world/planet-recipe.ts';
import { CORE_PIECE, GREAT_PAINTS, GREAT_PIECES, LOWER_ENGINES, SHIP_OPENED } from '../../world/great-ship.ts';
import { paintAt, SHIP_PAINTS } from '../../world/ship.ts';
import { DECK } from '../../world/ship-deck.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { PRISM_SHAPE_WGSL } from './prism-shape.wgsl.ts';
import { SHIP_SKIN_WGSL, SKIN_WEAR } from './ship-skin.wgsl.ts';
import { spaceLightWgsl } from './space-light.wgsl.ts';
import { terrainFieldWgsl } from './terrain-field.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const GREAT_LOOK = { ownShadowFrom: 1.5, sweepWide: 0.7, sweepLight: 9, sweepReach: 11, soot: 0.8, embers: 7, hotLight: 7, jetLeast: 0.3, shine: 2.2, sheen: 1.5 } as const;
export const PAINTS_EACH = 8;

export const PIECE_POSE_WGSL = `
struct PiecePose {
  frame: mat4x4f,
  state: vec4f,
}
@group(1) @binding(0) var<storage, read> pieces: array<PiecePose>;
`;

const [old, great] = [Object.values(SHIP_PAINTS), Object.values(GREAT_PAINTS)];
const colors = (looks: readonly { readonly color: readonly number[] }[]): string => looks.map(({ color }) => vec3(color)).join(', ');
const traits = (looks: readonly { readonly gloss: number; readonly glow: number }[]): string => looks.map(({ gloss, glow }) => `vec2f(${f(gloss)}, ${f(glow)})`).join(', ');

export function greatShipWgsl(plan: PlanetPlan): string {
  return `
${commonWgsl(plan)}
${WORLD_BINDINGS_WGSL}
${terrainFieldWgsl(plan)}
${LIT_SURFACE_WGSL}
${spaceLightWgsl()}
${PRISM_SHAPE_WGSL}
${SHIP_SKIN_WGSL}
${PIECE_POSE_WGSL}@group(1) @binding(1) var<storage, read> prisms: array<Prism>;
const OLD_COLORS = array<vec3f, ${old.length}>(${colors(old)});
const OLD_LOOKS = array<vec2f, ${old.length}>(${traits(old)});
const GREAT_COLORS = array<vec3f, ${great.length}>(${colors(great)});
const GREAT_LOOKS = array<vec2f, ${great.length}>(${traits(great)});

const CORE = ${CORE_PIECE}u;
const LOWER_ENGINES = ${LOWER_ENGINES}u;
const INSIDE = ${f(SHIP_OPENED.inside)};
const PLATE = ${paintAt('plate')}u;
const MARK = ${paintAt('mark')}u;
const GLASS = ${paintAt('glass')}u;
const BOARD = ${paintAt('board')}u;

struct PieceOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) local: vec3f,
  @location(2) edges: vec4f,
  @location(3) @interpolate(flat) paint: u32,
  @location(4) @interpolate(flat) state: vec4f,
  @location(5) @interpolate(flat) along: vec3f,
  @location(6) @interpolate(flat) normal: vec3f,
  @location(7) place: vec2f,
  @location(8) @interpolate(flat) about: vec2f,
  @location(9) ship: vec3f,
  @location(10) @interpolate(flat) opened: f32,
}

fn isWithinShip(at: vec3f, opened: f32) -> bool {
  let aside = abs(at.x);
  if (opened >= INSIDE) {
    return aside < 1.38 && at.y > -1.5 && at.y < 2.12 && at.z > -5.6 && at.z < 7.0;
  }
  let isInHold = aside < 1.18 && at.y > ${f(DECK.floor)} && at.y < 1.16 && at.z > ${f(DECK.aft)} && at.z < 3.34;
  let isInHatch = aside < ${f(DECK.hatch.half + 0.05)} && at.y > -1.4 && at.y < ${f(DECK.floor + 0.08)} && at.z > ${f(DECK.hatch.hullEnds)} && at.z < ${f(DECK.hatch.hinge)};
  let isOnStairs = aside < 0.6 && at.y > ${f(DECK.floor)} && at.y < 1.76 && at.z > 3.0 && at.z < 5.15;
  return isInHold || isInHatch || isOnStairs;
}

@vertex
fn pieceVertex(@builtin(vertex_index) index: u32, @builtin(instance_index) instance: u32) -> PieceOut {
  let prism = prisms[instance % arrayLength(&prisms)];
  let ship = instance / arrayLength(&prisms) * ${GREAT_PIECES.length}u;
  let tag = u32(prism.rest.w);
  let piece = pieces[ship + tag / ${PAINTS_EACH}u];
  var point = prismPoint(prism, index);
  let isJet = GREAT_LOOKS[tag % ${PAINTS_EACH}u].y > 0.0;
  if (isJet) {
    let mouth = max(prism.start.z, prism.stop.z);
    point.local.z = mouth + (point.local.z - mouth) * mix(${f(GREAT_LOOK.jetLeast)}, 1.0, clamp(piece.state.z, 0.0, 1.0));
  }
  let core = pieces[ship + CORE];
  let opened = select(0.0, core.state.y, core.state.w > 1.5 && core.state.x >= 1.0 && core.state.y >= 1.0);
  if (tag / ${PAINTS_EACH}u == LOWER_ENGINES && opened >= 1.0) {
    let parted = ${f(DECK.hatch.half + 0.14)} * clamp((opened - 1.0) * ${f(SHIP_OPENED.partsBy)}, 0.0, 1.0);
    point.local.x = select(1.0, -1.0, point.local.x < 0.0) * max(abs(point.local.x), parted);
  }
  var out: PieceOut;
  out.opened = opened;
  let fromCore = (piece.frame[3] - core.frame[3]).xyz + (piece.frame * vec4f(point.local, 0.0)).xyz;
  out.ship = fromCore * mat3x3f(core.frame[0].xyz, core.frame[1].xyz, core.frame[2].xyz);
  out.world = (piece.frame * vec4f(point.local, 1.0)).xyz;
  out.clip = frame.viewProjection * vec4f(out.world, 1.0);
  let isInnerPane = tag % ${PAINTS_EACH}u == GLASS && point.normal.z < -0.99;
  if (piece.state.w < 0.0 || isInnerPane) {
    out.clip = vec4f(0.0, 0.0, -1.0, 1.0);
  }
  out.local = point.local;
  out.edges = point.edges;
  out.paint = tag % ${PAINTS_EACH}u;
  out.state = piece.state;
  out.along = (piece.frame * vec4f(point.along, 0.0)).xyz;
  out.normal = (piece.frame * vec4f(point.normal, 0.0)).xyz;
  out.place = vec2f(dot(point.local, point.along), dot(point.local, cross(point.normal, point.along)));
  out.about = point.normal.xy * 3.0 + point.normal.z;
  return out;
}

@fragment
fn pieceFragment(in: PieceOut) -> @location(0) vec4f {
  let look = normalize(frame.camera.xyz - in.world);
  let pixel = max(length(fwidth(in.local)), 0.003);
  let placeDx = dpdx(in.place);
  let placeDy = dpdy(in.place);
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  if (in.opened >= 1.0 && isWithinShip(in.ship, in.opened)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let face = faceOf(in.along, in.normal);
  let up = normalize(in.world);
  let sun = frame.sun.xyz;
  let detail = 1.0 - smoothstep(0.08, 0.3, pixel);

  let sweepAt = mix(${f(-GREAT_LOOK.sweepReach)}, ${f(GREAT_LOOK.sweepReach * 1.7)}, in.state.x);
  let grain = gradientNoise3(in.local * 1.3, SEED + 401u);
  let ahead = in.local.z + grain * 1.2 - sweepAt;
  if (in.state.w > 1.5 && ahead > 0.0) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let isGreat = 1.0 - smoothstep(-0.05, 0.05, ahead);
  let sweeping = exp(-pow(max(abs(ahead) / ${f(GREAT_LOOK.sweepWide)}, 0.0), 1.5)) * step(0.001, in.state.x) * step(in.state.x, 0.999);
  let paint = mix(OLD_COLORS[in.paint], GREAT_COLORS[in.paint], isGreat);
  let traits = mix(OLD_LOOKS[in.paint], GREAT_LOOKS[in.paint], isGreat);

  let nearest = min(min(in.edges.x, in.edges.y), min(in.edges.z, in.edges.w));
  let worn = (1.0 - smoothstep(0.015, 0.015 + pixel, nearest)) * detail;
  let burnt = gradientNoise3(in.local * 0.55 + 7.0, SEED + 402u) + 0.5 * gradientNoise3(in.local * 2.1, SEED + 403u);
  let soot = (1.0 - isGreat) * smoothstep(-0.25, 0.35, burnt) * ${f(GREAT_LOOK.soot)};
  let isJet = step(0.001, traits.y);
  let skin = skinAt(in.place, placeDx, placeDy, in.local, nearest, detail, in.paint, in.about, paint, mix(OLD_COLORS[PLATE], GREAT_COLORS[PLATE], isGreat), mix(OLD_COLORS[MARK], GREAT_COLORS[MARK], isGreat));
  let n = offFace(face, skin.leans);
  let clean = 1.0 - soot;
  let base = skin.base * mix(1.0, 0.04, isJet) * clean + 0.05 * worn * clean;
  let gloss = traits.x * (1.0 - 0.8 * soot) * skin.shines;

  let start = in.world + face.normal * 0.02;
  let open = standingVisibility(start, sun, SHADOW_STEPS_NEAR) * bodiesShadow(start + sun * ${f(GREAT_LOOK.ownShadowFrom)}, sun) * cloudShade(start);
  let shining = sunLightAt(in.world, sun, frame.sun.w);
  let sunLight = shining * open;
  let space = spaceLightAt(in.world);
  let height = length(in.world) - PLANET_RADIUS;
  let far = smoothstep(90.0, 320.0, height);
  let nearGround = mix(0.55, 1.0, smoothstep(0.0, 1.4, length(in.world) - PLANET_RADIUS - terrainHeight(up)));
  let bounced = groundLight(n, up, sun, shining);
  let air = skyFacing(n, up, sun) * (0.6 + 0.4 * dot(n, up)) * nearGround * (1.0 - 0.85 * far) + mix(vec3f(dot(bounced, vec3f(0.3333))), bounced, ${f(SKIN_WEAR.groundTint)}) * nearGround;
  let away = space.saturn * towardLight(n, SPACE_TO_SATURN) + space.hole * towardLight(n, SPACE_TO_HOLE) + STARLIGHT;
  let diffuse = base * (sunLight * max(dot(n, sun), 0.0) + air + away * mix(0.25, 1.0, far));

  let mirrored = reflect(-look, n);
  let fresnel = 0.05 + 0.95 * pow(max(1.0 - max(dot(n, look), 0.0), 0.0), 5.0);
  let glint = pow(max(dot(n, normalize(sun + look)), 0.0), mix(18.0, 320.0, gloss)) * gloss * (0.25 + 0.75 * fresnel) * ${f(GREAT_LOOK.shine)};
  let sheen = skyFacing(mirrored, up, sun) * mix(0.4, 1.0 + 0.7 * exp(-6.0 * max(dot(mirrored, up), 0.0)), smoothstep(-0.08, 0.1, dot(mirrored, up))) * (1.0 - 0.8 * far) + away * 0.5 * far;
  let shiny = (1.0 - isJet) * sunLight * glint + sheen * fresnel * gloss * ${f(GREAT_LOOK.sheen)} + paint * sheen * gloss * 0.25;

  let coals = gradientNoise3(in.local * 1.1, SEED + 404u) + 0.6 * gradientNoise3(in.local * 4.3 + vec3f(0.0, 0.0, frame.camera.w * 0.1), SEED + 405u) + 0.35 * gradientNoise3(in.local * 11.0, SEED + 406u) * detail;
  let ember = pow(smoothstep(0.62 - 0.55 * in.state.y, 1.05 - 0.45 * in.state.y, coals + 0.15 * worn), 2.0) * in.state.y * (1.0 - isGreat);
  let glowing = mix(vec3f(0.5, 0.03, 0.004), vec3f(1.7, 0.42, 0.06), ember) * ember * ${f(GREAT_LOOK.embers)};
  let core = pow(max(dot(n, look), 0.0), 1.6);
  let flicker = 0.9 + 0.1 * sin(frame.camera.w * 41.0 + in.local.x * 9.0);
  let burn = max(in.state.z, 0.0) * flicker;
  let engines = mix(OLD_COLORS[in.paint] * vec3f(1.6, 0.6, 0.5), mix(GREAT_COLORS[in.paint] * vec3f(0.5, 0.6, 1.0), vec3f(0.75, 0.95, 1.1), core), isGreat) * traits.y * burn * (0.35 + 1.4 * core) * ${f(GREAT_LOOK.hotLight)};
  let line = vec3f(0.35, 0.85, 1.0) * sweeping * ${f(GREAT_LOOK.sweepLight)};
  var lamps = vec3f(0.0);
  if (in.paint == BOARD) {
    lamps = boardLamps(in.place, frame.camera.w) * detail * isGreat * clamp(in.state.z * 8.0, 0.25, 1.0) * ${f(SKIN_WEAR.lampLight)};
  }
  return vec4f(diffuse + lamps + shiny + glowing + engines + line, 1.0);
}
`;
}
