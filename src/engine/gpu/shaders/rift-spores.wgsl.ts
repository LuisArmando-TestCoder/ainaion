/** @central The spores of the rift, the same that drift in the giant hallway of the caves. They float through the open air between the walls. By day they show only inside the rays, near the eyes and in every beam far off, of the sun between arches and crowns or of the day through the holes of the great cave, and in the colour of that light; the patches between stay empty. As midnight comes all of them show, in the blue of midnight. The pillars of day in the great cave keep spores of their own, so these show from the far end of it. The haze takes them as it takes the stone. */
import { FARTHEST_SHELL, SPORE_LOOK_WGSL, SPORE_PLACE_WGSL } from '../../techniques/index.ts';
import { MIDNIGHT_INKS } from '../../world/midnight-look.ts';
import { linearOf } from '../../world/colour.ts';
import { GREAT_CAVE } from '../../world/roots/great-cave.ts';
import { GORGE } from '../../world/roots/gorge.ts';
import type { Room } from '../../world/roots/rooms.ts';
import { RIFT_HAZE_WGSL } from './rift-haze.wgsl.ts';
import { GREAT_CAVE_LOOK } from './great-cave.wgsl.ts';
import { roomsWgsl } from './rooms.wgsl.ts';
import { ROOTS_COMMON_WGSL } from './roots.wgsl.ts';
import { SCREEN_WGSL } from './screen.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

const PILLARS = { grains: 1100, tall: 104, wide: 6, begins: 2.4, ends: 0.06 } as const;

export const RIFT_SPORES = {
  pillars: PILLARS,
  grains: FARTHEST_SHELL.until + PILLARS.grains * GREAT_CAVE.skylights.length, pierces: 0.6, size: 0.025, rises: 0.05, drift: 0.5,
  inRay: [0.35, 0.8], sun: 0.5, againstSun: 1, narrow: 5, cave: 0.25, beam: 1.1, inShaft: [0.06, 0.2], midnight: { paler: 0.25, glows: 0.5 }, underRim: [4, 22], gain: 2,
} as const;

const S = RIFT_SPORES;
const [, BLUE, PALE] = MIDNIGHT_INKS.water.map(linearOf);
export const MIDNIGHT_SPORE = BLUE!.map((channel, at) => (channel + (PALE![at]! - channel) * S.midnight.paler) * S.midnight.glows);

export const riftSporesWgsl = (rooms: readonly Room[]): string => `
${ROOTS_COMMON_WGSL}
@group(1) @binding(1) var sceneDepth: texture_depth_2d;
${SCREEN_WGSL}
${roomsWgsl(rooms)}
${RIFT_HAZE_WGSL}
${SPORE_PLACE_WGSL}
${SPORE_LOOK_WGSL}

struct SporeOut {
  @builtin(position) clip: vec4f,
  @location(0) spot: vec2f,
  @location(1) @interpolate(flat) light: vec4f,
}

const CORNERS = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));

fn lightInRift(local: vec3f, toward: vec3f) -> vec3f {
  let against = pow(max(dot(toward, roots.sunWay.xyz), 0.0), ${f(S.narrow)});
  let sun = roots.sunlight.rgb * smoothstep(${S.inRay.map(f).join(', ')}, sunAt(local)) * (${f(S.sun)} + ${f(S.againstSun)} * against);
  let shaft = deepLit(local, vec3f(0.0, 1.0, 0.0), 0.0) * deepShare(local);
  let cave = shaft * smoothstep(${S.inShaft.map(f).join(', ')}, max(shaft.r, max(shaft.g, shaft.b))) * ${f(S.cave)} + greatDay() * greatBeam(local) * greatShare(local) * ${f(S.beam)};
  return sun + cave + ${vec3(MIDNIGHT_SPORE)} * roots.sunWay.w;
}

fn sporeInPillar(own: vec3f, index: u32, seconds: f32) -> vec4f {
  let hole = HOLES[index % ${GREAT_CAVE.skylights.length}u];
  let sunk = fract(own.y - ${f(S.rises / PILLARS.tall)} * seconds);
  let down = sunk * ${f(PILLARS.tall)};
  let turn = own.x * 6.2831853;
  let wander = ${f(S.drift)} * vec2f(sin(seconds * 0.23 + own.x * 40.0), cos(seconds * 0.19 + own.z * 40.0));
  let level = greatPillarHeart(hole, down) + vec2f(cos(turn), sin(turn)) * sqrt(dice(index, 4u)) * greatPillarWide(hole, down) + wander;
  let whole = smoothstep(0.0, ${f(PILLARS.ends)}, sunk) * (1.0 - smoothstep(${f(1 - PILLARS.ends)}, 1.0, sunk));
  return vec4f(level.x, ${f(GREAT_CAVE_LOOK.shows[0] - 6)} - down, level.y, whole);
}

@vertex
fn sporeVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> SporeOut {
  let corner = CORNERS[vertex];
  let seconds = frame.camera.w;
  let own = sporeOwn(index);
  let isInPillar = index >= ${FARTHEST_SHELL.until}u;
  let wide = select(sporeWide(index), ${f(PILLARS.wide)}, isInPillar);
  let begins = select(sporeBegins(index), ${f(PILLARS.begins)}, isInPillar);
  var start = sporeFromEye(own, roots.eye.xyz, -${f(S.rises)} * seconds, ${f(S.drift)}, seconds, wide);
  let pillar = sporeInPillar(own, index, seconds);
  if (isInPillar) {
    start = pillar.xyz - roots.eye.xyz;
  }
  let local = roots.eye.xyz + start;
  let world = rootsWorld(local);
  let away = distance(world, frame.camera.xyz);
  let facing = (frame.camera.xyz - world) / max(away, 1e-3);
  let right = normalize(cross(roots.up.xyz, facing));
  let over = cross(facing, right);
  let size = sporeSize(${f(S.size)}, own, wide, away, frame.screen.y);
  let shown = select(sporeFades(start, away, wide), pillar.w, isInPillar) * sporeTakesOver(away, begins) * max(inRift(local), farShare(local)) * (1.0 - smoothstep(${f(GORGE.rim - S.underRim[1])}, ${f(GORGE.rim - S.underRim[0])}, local.y)) * sporeTwinkle(own, seconds) * sporeFaint(${f(S.size)}, own, wide, away, frame.screen.y) * exp(-${f(S.pierces)} * hazeBefore(local) - ${f(GREAT_CAVE_LOOK.mist.thick)} * deepShare(local) * away) * select(1.0, 0.0, cutAway(world));
  var light = vec3f(0.0);
  if (shown > 0.0) {
    light = lightInRift(local, normalize(start)) * ${f(S.gain)} * shown;
  }
  let clip = select(vec4f(0.0, 0.0, -1.0, 1.0), frame.viewProjection * vec4f(world + (right * corner.x + over * corner.y) * size, 1.0), any(light > vec3f(0.0)));
  return SporeOut(clip, corner, vec4f(light, away));
}

@fragment
fn sporeFragment(in: SporeOut) -> @location(0) vec4f {
  let soft = max(1.0 - dot(in.spot, in.spot), 0.0);
  let before = textureLoad(sceneDepth, vec2i(in.clip.xy), 0) < in.clip.z;
  return vec4f(in.light.rgb * soft * soft * select(0.0, 1.0, before), 0.0);
}
`;
