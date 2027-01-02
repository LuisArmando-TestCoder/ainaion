/** @central Long trails of light on water after dark. A lamp of the game is far less bright beside its surroundings than a real one, and its light alone, drawn out so far, would be lost. So each place keeps how much of the trail's length shines apart from how bright that is: a small part already `fills` much of the trail, and many windows side by side hardly more, so a whole ship draws no block of light. Ripples tilt the water to and fro along the way one looks, so a lamp or a window is thrown back by many small faces, one below the other, and together they draw a streak toward the eye. All of it happens in the picture that the waters mirror (salt-mirror.ts), once, so every water that reads that picture shows the trail of every light that stands in it, and neither needs to know of the other. The open sea has no mirror picture and looks things up on the screen, so there the trails are drawn from the finished picture itself, where the sea lies open before whatever stands behind it. Stars draw none: the sky is left out. What shines is gathered into fewer rows, then drawn out along the way that points to the eye in two strides, a fine one and a coarse one, so a long trail costs as few looks as a short one. Where it is laid back, each place of the picture is found again on the water, and the ripples there break the trail into dashes, which lie flat and crowd together far away because the water does. A ripple finer than a few pixels is never asked for, so nothing flickers; close by they grow finer with the pixel (`ripples.near`), so the dashes are as small there as far away. A trail is long only because one looks along the water: whoever looks down at it steeply (`steep`) sees the thing itself mirrored and hardly a trail. */
import { GRADIENT_NOISE_WGSL } from '../../world/world.wgsl.ts';
import { FRAME } from '../frame-layout.ts';
import { CUT_WGSL } from './cut.wgsl.ts';
import { SALT_MIRROR } from './salt-mirror.wgsl.ts';
import { SCREEN_WGSL } from './screen.wgsl.ts';
import { f } from './wgsl-values.ts';

export const LIGHT_TRAILS = {
  fewerRows: 4,
  shines: { from: 0.14, half: 0.22 },
  reach: { toward: 0.62, away: 0.1 },
  strides: { coarse: 9, fine: 6 },
  fades: 1.7,
  fills: { by: 4, root: 0.45, eases: 0.5, most: 0.9 },
  whitest: 3,
  ripples: { metres: 0.28, finest: 3, near: { finer: 0.7, until: 2.5 }, pixels: 5, perSecond: 0.5, seed: 211 },
  breaks: { from: -0.16, full: 0.24, most: 0.85 },
  steep: { from: 0.3, full: 0.58, leaves: 0.03, breaks: 0.3 },
  sways: 0.007,
  widens: 0.01,
  open: { least: 0.02, by: 5 },
  seenBelow: 120,
} as const;

const T = LIGHT_TRAILS;
const SPAN = T.reach.toward + T.reach.away;

const PICTURE_WGSL = `
@group(0) @binding(1) var picture: texture_2d<f32>;
@group(0) @binding(2) var pictureSampler: sampler;
@group(0) @binding(3) var<uniform> trail: Trail;

struct Trail {
  toEye: vec2f,
  strength: f32,
  mirrored: f32,
}
`;

export const SHINING_WGSL = `
${FRAME.wgsl}
@group(0) @binding(0) var<uniform> frame: Frame;
${PICTURE_WGSL}
@group(0) @binding(4) var pictureDepth: texture_depth_2d;
${SCREEN_WGSL}
fn shiningIn(pixel: vec2i) -> vec4f {
  if (textureLoad(pictureDepth, pixel, 0) <= 0.0) {
    return vec4f(0.0);
  }
  let seen = max(textureLoad(picture, pixel, 0).rgb, vec3f(0.0));
  let most = max(max(seen.r, seen.g), seen.b);
  let over = max(most - ${f(T.shines.from)}, 0.0);
  return vec4f(seen / (1.0 + most / ${f(T.whitest)}), 1.0) * over / (over + ${f(T.shines.half)});
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let size = vec2i(textureDimensions(picture));
  var sum = vec4f(0.0);
  for (var row = 0; row < ${T.fewerRows}; row++) {
    sum += shiningIn(min(vec2i(i32(clip.x), i32(clip.y) * ${T.fewerRows} + row), size - 1));
  }
  return sum / ${f(T.fewerRows)};
}
`;

const drawnOutWgsl = (looks: number, from: number, to: number, weight: string, aside = '0.0'): string => `
${FRAME.wgsl}
@group(0) @binding(0) var<uniform> frame: Frame;
${PICTURE_WGSL}
${SCREEN_WGSL}
@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let place = clip.xy / vec2f(textureDimensions(picture));
  let beside = vec2f(trail.toEye.y, -trail.toEye.x);
  var sum = vec4f(0.0);
  var whole = 0.0;
  for (var look = 0; look < ${looks}; look++) {
    let along = mix(${f(from)}, ${f(to)}, (f32(look) + 0.5) / ${f(looks)});
    let weight = ${weight};
    sum += textureSampleLevel(picture, pictureSampler, place - trail.toEye * along + beside * ${aside}, 0.0) * weight;
    whole += weight;
  }
  return sum / whole;
}
`;

const STRIDE = SPAN / T.strides.coarse;

export interface TrailLooks {
  readonly from: number;
  readonly to: number;
  readonly aside: number;
}

const EDGE = 0.01;
export const TRAIL_LOOKS = {
  fine: { from: -STRIDE / 2, to: STRIDE / 2, aside: T.widens + EDGE },
  long: { from: -T.reach.away, to: T.reach.toward, aside: EDGE },
  laid: { from: 0, to: 0, aside: T.sways + EDGE },
} as const satisfies Readonly<Record<string, TrailLooks>>;

export const FINE_TRAIL_WGSL = drawnOutWgsl(T.strides.fine, -STRIDE / 2, STRIDE / 2, '1.0', `(fract(f32(look) * 0.618) - 0.5) * ${f(2 * T.widens)}`);
export const LONG_TRAIL_WGSL = drawnOutWgsl(T.strides.coarse, -T.reach.away, T.reach.toward, `pow(1.0 - select(-along / ${f(T.reach.away)}, along / ${f(T.reach.toward)}, along > 0.0), ${f(T.fades)})`);

export const LAID_TRAIL_WGSL = `
${FRAME.wgsl}
@group(0) @binding(0) var<uniform> frame: Frame;
${CUT_WGSL}
${PICTURE_WGSL}
${GRADIENT_NOISE_WGSL}
${SCREEN_WGSL}
@group(0) @binding(4) var pictureDepth: texture_depth_2d;

struct Met {
  at: vec3f,
  metres: f32,
  slant: f32,
}

fn eyeWayAt(place: vec2f) -> vec2f {
  let open = vec2f(2.0 * place.x - 1.0, 1.0 - 2.0 * place.y);
  return mix(open, open * vec2f(-1.0, 1.0) / ${f(SALT_MIRROR.widens)}, trail.mirrored);
}

fn waterSeen(ndc: vec2f) -> Met {
  let origin = frame.camera.xyz;
  let way = normalize(unproject(ndc, 0.0001) - origin);
  let up = normalize(origin);
  let falls = -dot(way, origin);
  let high = length(origin) - frame.mirror.y;
  let clears = falls * falls - high * (length(origin) + frame.mirror.y);
  let metres = select(-1.0, falls - sqrt(max(clears, 0.0)), clears > 0.0 && falls > 0.0);
  return Met(origin + way * metres, metres, max(-dot(way, up), 0.02));
}

fn throwsBack(water: Met, ndc: vec2f, pixel: vec2i) -> f32 {
  if (trail.mirrored > 0.5) {
    return 1.0;
  }
  let depth = textureLoad(pictureDepth, pixel, 0);
  let isOpen = depth <= 0.0 || distance(unproject(ndc, depth), frame.camera.xyz) > water.metres;
  return select(0.0, ${f(T.open.least)} + ${f(1 - T.open.least)} * pow(1.0 - min(water.slant, 1.0), ${f(T.open.by)}), isOpen);
}

fn rippleOn(water: Met, size: f32) -> vec2f {
  let lies = water.at / size;
  let runs = normalize(water.at) * frame.camera.w * ${f(T.ripples.perSecond)};
  return vec2f(gradientNoise3(lies + runs, ${T.ripples.seed}u), gradientNoise3(lies * 0.53 - runs, ${T.ripples.seed + 1}u));
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let place = clip.xy / (vec2f(textureDimensions(picture)) * vec2f(1.0, ${f(T.fewerRows)}));
  let ndc = eyeWayAt(place);
  let water = waterSeen(ndc);
  let thrown = throwsBack(water, ndc, vec2i(clip.xy));
  if (water.metres <= 0.0 || thrown <= 0.0 || cutAway(water.at)) {
    discard;
    return vec4f(0.0);
  }
  let pixel = water.metres * 2.0 / (frame.screen.y * water.slant);
  let wide = log2(pixel * ${f(T.ripples.pixels)} / ${f(T.ripples.metres)});
  let octave = max(wide - ${f(T.ripples.near.finer)} * (1.0 - smoothstep(0.0, ${f(T.ripples.near.until)}, wide)), ${f(-T.ripples.finest)});
  let steep = smoothstep(${f(T.steep.from)}, ${f(T.steep.full)}, water.slant);
  let size = ${f(T.ripples.metres)} * exp2(floor(octave));
  let ripple = mix(rippleOn(water, size), rippleOn(water, size * 2.0), smoothstep(0.0, 1.0, fract(octave)));
  let aside = vec2f(trail.toEye.y, -trail.toEye.x) * ripple.y * ${f(T.sways)};
  let strewn = textureSampleLevel(picture, pictureSampler, place + aside, 0.0);
  let filled = ${f(T.fills.by)} * pow(max(strewn.a, 0.0), ${f(T.fills.root)});
  let eased = filled / (1.0 + ${f(T.fills.eases)} * filled) / ${f(T.fills.most)};
  let lit = strewn.rgb / max(strewn.a, 1e-5) * ${f(T.fills.most)} * eased / sqrt(sqrt(1.0 + eased * eased * eased * eased));
  let broken = mix(1.0, 2.0 * smoothstep(${f(T.breaks.from)}, ${f(T.breaks.full)}, ripple.x), ${f(T.breaks.most)} * mix(1.0, ${f(T.steep.breaks)}, steep));
  return vec4f(lit * broken * thrown * trail.strength * mix(1.0, ${f(T.steep.leaves)}, steep), 0.0);
}
`;
