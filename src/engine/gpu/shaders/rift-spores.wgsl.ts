/** @central The spores of the rift, the same that drift in the giant hallway of the caves. They float through the open air between the walls and show only where light finds them: a shaft of the sun that comes between arches and crowns, the lamp of a room, the day that falls through the holes of the great cave. The haze takes them as it takes the stone. */
import { SPORE_LIGHT_WGSL, SPORE_PLACE_WGSL } from '../../techniques/index.ts';
import { GORGE } from '../../world/roots/gorge.ts';
import type { Room } from '../../world/roots/rooms.ts';
import { RIFT_HAZE_WGSL } from './rift-haze.wgsl.ts';
import { roomsWgsl } from './rooms.wgsl.ts';
import { LAMP_COLOUR, ROOTS_COMMON_WGSL } from './roots.wgsl.ts';
import { SCREEN_WGSL } from './screen.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const RIFT_SPORES = {
  grains: 6000, box: [20, 13, 20], size: 0.009, rises: 0.05, drift: 0.5, nearest: [0.5, 1.4],
  tint: [1, 0.62, 0.3], sun: 0.05, againstSun: 0.3, narrow: 5, lamp: 0.8, cave: 0.16, underRim: [4, 22], gain: 1.1,
} as const;

const S = RIFT_SPORES;
const [WIDE, TALL] = [Math.min(S.box[0], S.box[2]), S.box[1]];

export const riftSporesWgsl = (rooms: readonly Room[]): string => `
${ROOTS_COMMON_WGSL}
@group(1) @binding(1) var sceneDepth: texture_depth_2d;
${SCREEN_WGSL}
${roomsWgsl(rooms)}
${RIFT_HAZE_WGSL}
${SPORE_PLACE_WGSL}
${SPORE_LIGHT_WGSL}

struct SporeOut {
  @builtin(position) clip: vec4f,
  @location(0) spot: vec2f,
  @location(1) @interpolate(flat) light: vec4f,
}

const CORNERS = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));

fn lightInRift(local: vec3f, toward: vec3f) -> vec3f {
  let against = pow(max(dot(toward, roots.sunWay.xyz), 0.0), ${f(S.narrow)});
  let sun = roots.sunlight.rgb * sunAt(local) * (${f(S.sun)} + ${f(S.againstSun)} * against);
  let lamps = ${vec3([...LAMP_COLOUR])} * lampOn(local, vec3f(0.0, 1.0, 0.0)) * ${f(S.lamp)};
  let cave = greatLit(local, vec3f(0.0, 1.0, 0.0), 0.0) * greatShare(local) * ${f(S.cave)};
  return sun + lamps + cave;
}

@vertex
fn sporeVertex(@builtin(vertex_index) vertex: u32, @builtin(instance_index) index: u32) -> SporeOut {
  let corner = CORNERS[vertex];
  let seconds = frame.camera.w;
  let own = sporeOwn(index);
  let start = sporeFromEye(own, roots.eye.xyz, -${f(S.rises)} * seconds, ${f(S.drift)}, seconds, ${vec3([...S.box])});
  let local = roots.eye.xyz + start;
  let world = rootsWorld(local);
  let away = distance(world, frame.camera.xyz);
  let facing = (frame.camera.xyz - world) / max(away, 1e-3);
  let right = normalize(cross(roots.up.xyz, facing));
  let over = cross(facing, right);
  let size = max(${f(S.size)} * (0.6 + 0.8 * own.z), away / frame.screen.y * 0.9);
  let near = smoothstep(${S.nearest.map(f).join(', ')}, away) * (1.0 - smoothstep(${f(WIDE * 0.3)}, ${f(WIDE * 0.5)}, length(start.xz))) * (1.0 - smoothstep(${f(TALL * 0.4)}, ${f(TALL * 0.5)}, abs(start.y)));
  let shown = near * inRift(local) * (1.0 - smoothstep(${f(GORGE.rim - S.underRim[1])}, ${f(GORGE.rim - S.underRim[0])}, local.y)) * sporeTwinkle(own, seconds) * exp(-hazeBefore(local)) * select(1.0, 0.0, cutAway(world));
  var light = vec3f(0.0);
  if (shown > 0.0) {
    light = sporeLit(lightInRift(local, normalize(start))) * ${vec3([...S.tint])} * ${f(S.gain)} * shown;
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
