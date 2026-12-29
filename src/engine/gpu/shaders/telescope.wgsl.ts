/** @central How the world looks through the telescope and its flying lens. In the lens the picture stands inside a ring: near it both sides bend by the very law of a wormhole's ring, `ringShare`, and are wound round it, slowly to and fro, so nobody forgets whose eye this is. While the view changes over, the opening draws in to the far end of a tube and out again. The wall of that tube is a cylinder seen from within: a pixel's angle is the place round it and one over its distance from the middle is the depth along it, so what is laid out on its wall as a flat board of circuits is seen as rings and lines that run away to the end. The board is folded into mirrored sectors like a kaleidoscope. Its tracks are decided edge by edge, so every track meets the next one; where one ends alone lies a pad, where three meet a via, where none run sometimes a chip, and light runs along them. Lines thinner than a pixel melt into their mean light. */
import { ringShareWgsl } from '../../techniques/index.ts';
import { RING } from '../../world/wormhole.ts';
import { defineStruct } from '../struct-layout.ts';
import { COVER_WGSL } from './screen.wgsl.ts';

export const TELESCOPE_GLASS = defineStruct('TelescopeGlass', [
  { name: 'shown', type: 'vec4f' },
  { name: 'picture', type: 'vec4f' },
]);

export const TELESCOPE_VIEW = {
  rim: 0.93,
  narrowest: 0.15,
  ringWidth: 0.24,
  bends: 0.22,
  winds: 0.55,
  sways: { by: 0.4, perSecond: 0.55 },
  splits: 0.012,
  sectors: 6,
  tracksEach: 5,
  deep: 3.4,
  wired: 0.56,
  track: 0.055,
  pad: { radius: 0.2, line: 0.055 },
  via: 0.13,
  chip: { share: 0.3, half: 0.3 },
  hoops: { every: 5, line: 0.07 },
  runs: { perSecond: 0.45, apart: 0.09, sharp: 9 },
  copper: [1.5, 0.62, 0.16],
  pads: [0.2, 1.35, 1.25],
  runners: [3.2, 2.4, 1.3],
  wall: [0.006, 0.012, 0.018],
  flash: [2.6, 2.3, 1.8],
  mirrorsWorld: 0.3,
  lip: 0.007,
  outsideRing: 0.4,
  fadesPerDepth: 0.16,
} as const;

const T = TELESCOPE_VIEW;
const f = (value: number): string => value.toFixed(4);
const rgb = (colour: readonly number[]): string => `vec3f(${colour.map(f).join(', ')})`;

export const TELESCOPE_WGSL = `
${TELESCOPE_GLASS.wgsl}
@group(0) @binding(0) var<uniform> glass: TelescopeGlass;
@group(0) @binding(1) var picture: texture_2d<f32>;
@group(0) @binding(2) var smoothSampler: sampler;
${COVER_WGSL}
${ringShareWgsl(T.ringWidth)}
const TURN = 6.2831853;

fn chanceOf(cell: vec2f) -> f32 {
  let mixed = fract(vec3f(cell.xyx) * 0.1031);
  let folded = mixed + dot(mixed, mixed.yzx + 33.33);
  return fract((folded.x + folded.y) * folded.z);
}

fn isWired(cell: vec2f, side: f32) -> bool {
  return chanceOf(cell * 2.0 + vec2f(1.0 - side, side) + 17.0) < ${f(T.wired)};
}

fn foldedInto(far: f32, most: f32) -> f32 {
  return most * (1.0 - abs(1.0 - (far / most) % 2.0));
}

fn inked(away: f32, blur: f32) -> f32 {
  return 1.0 - smoothstep(-0.5 * blur, 0.5 * blur, away);
}

fn trackAway(at: vec2f, runs: bool) -> f32 {
  return select(1.0, select(length(at), abs(at.y), at.x > 0.0), runs);
}

fn circuitAt(board: vec2f, blur: f32) -> vec3f {
  let cell = floor(board);
  let at = fract(board) - 0.5;
  let right = isWired(cell, 0.0);
  let left = isWired(cell - vec2f(1.0, 0.0), 0.0);
  let onward = isWired(cell, 1.0);
  let back = isWired(cell - vec2f(0.0, 1.0), 1.0);
  let joined = u32(right) + u32(left) + u32(onward) + u32(back);
  let isCorner = joined == 2u && right != left;
  let turned = at * vec2f(select(-1.0, 1.0, right), select(-1.0, 1.0, onward));
  let straight = min(min(trackAway(at, right), trackAway(-at, left)), min(trackAway(at.yx, onward), trackAway(-at.yx, back)));
  let track = select(straight, abs(turned.x + turned.y - 0.5) * 0.7071, isCorner) - ${f(T.track)};
  let middle = length(at);
  let pad = select(1.0, abs(middle - ${f(T.pad.radius)}) - ${f(T.pad.line)}, joined == 1u);
  let via = select(1.0, middle - ${f(T.via)}, joined > 2u);
  let isChip = joined == 0u && chanceOf(cell + 91.0) < ${f(T.chip.share)};
  let chip = select(1.0, abs(max(abs(at.x), abs(at.y)) - ${f(T.chip.half)}) - ${f(T.track)}, isChip);
  let isInPad = joined == 1u && middle < ${f(T.pad.radius)};
  let lane = chanceOf(vec2f(cell.x, 5.0));
  let run = fract(board.y * ${f(T.runs.apart)} + lane - glass.picture.y * ${f(T.runs.perSecond)} * (0.6 + lane));
  let runner = pow(run, ${f(T.runs.sharp)});
  let hoop = abs(abs(fract(board.y / ${f(T.hoops.every)}) - 0.5) - 0.5) * ${f(T.hoops.every)} - ${f(T.hoops.line)};
  let thin = clamp(1.6 - blur, 0.0, 1.0);
  let drawn = select(inked(track, blur), 0.0, isInPad) * (${rgb(T.copper)} + ${rgb(T.runners)} * runner)
    + max(inked(pad, blur), max(inked(via, blur), inked(chip, blur))) * ${rgb(T.pads)} * (0.55 + 0.45 * sin(glass.picture.y * 1.7 + lane * TURN))
    + inked(hoop, blur) * ${rgb(T.pads)} * 0.7;
  return mix(${rgb(T.copper)} * 0.16, drawn, thin);
}

fn wallAt(away: vec2f, radius: f32) -> vec3f {
  let depth = 1.0 / max(radius, 0.02);
  let about = atan2(away.y, away.x) / TURN + 0.5 + glass.shown.z * 0.02;
  let sector = abs(fract(about * ${f(T.sectors)}) - 0.5) * 2.0;
  let board = vec2f(sector * ${f(T.tracksEach)}, depth * ${f(T.deep)} + glass.shown.z);
  let pixel = 2.0 / f32(textureDimensions(picture).y);
  let blur = max(pixel * depth * depth * ${f(T.deep)}, pixel * depth * ${f((2 * T.sectors * T.tracksEach) / (2 * Math.PI))}) * 1.5;
  let fades = exp(-max(depth - 1.0, 0.0) * ${f(T.fadesPerDepth)});
  return ${rgb(T.wall)} + circuitAt(board, max(blur, 0.01)) * fades;
}

fn worldAt(at: vec2f, opening: f32, wide: f32) -> vec4f {
  let place = at / opening * ${f(T.rim)} / vec2f(wide, 1.0);
  return textureSampleLevel(picture, smoothSampler, 0.5 + 0.5 * place, 0.0);
}

fn throughGlass(at: vec2f) -> vec4f {
  let ring = glass.shown.x;
  let tube = glass.shown.y;
  let wide = mix(1.0, glass.picture.x, tube);
  let opening = mix(${f(T.rim)}, ${f(T.narrowest)}, tube);
  let spot = at * vec2f(wide, 1.0);
  let radius = max(length(spot), 1e-4);
  let impact = radius / opening;
  let share = ringShare(impact) * ring;
  let isOutside = impact > 1.0;
  let bent = select(impact, mix(impact, 1.0 / impact, ring), isOutside) + share * ${f(T.bends * RING.turnsAtRim)};
  let far = foldedInto(bent, mix(8.0, 1.0, ring)) * opening;
  let sway = ${f(T.winds)} + ${f(T.sways.by)} * sin(glass.picture.y * ${f(T.sways.perSecond)});
  let wound = share * sway * select(1.0, -1.0, isOutside);
  let along = spot / radius;
  let turned = vec2f(along.x * cos(wound) - along.y * sin(wound), along.x * sin(wound) + along.y * cos(wound));
  let split = share * ${f(T.splits)} * opening;
  let seen = worldAt(turned * far, opening, wide);
  let world = vec3f(worldAt(turned * (far + split), opening, wide).r, seen.g, worldAt(turned * max(far - split, 0.0), opening, wide).b);
  let lip = inked(abs(impact - 1.0) - ${f(T.lip)}, 0.006) * share * ${rgb(T.copper)};
  let inTube = world + lip + ${rgb(T.flash)} * glass.shown.w * (1.0 - 0.5 * min(impact, 1.0));
  if (!isOutside) {
    return vec4f(max(inTube, vec3f(0.0)), seen.a);
  }
  let past = smoothstep(1.0, 1.06, impact) * ring;
  let lit = exp(-(impact - 1.0) * mix(1.0, 0.5, tube)) * mix(1.0 - ${f(T.outsideRing)}, ${f(T.mirrorsWorld)}, tube);
  let wall = wallAt(spot, radius) * mix(${f(T.outsideRing)}, 1.0, tube) + max(inTube, vec3f(0.0)) * lit;
  return vec4f(mix(max(world, vec3f(0.0)), wall, past), seen.a);
}

@fragment
fn fragmentMain(@builtin(position) clip: vec4f) -> @location(0) vec4f {
  let size = vec2f(textureDimensions(picture));
  let at = clip.xy / size * 2.0 - 1.0;
  let untouched = length(at) < ${f(T.rim * Math.exp(-T.ringWidth))} && glass.shown.y <= 0.0;
  if (untouched || glass.shown.x <= 0.0) {
    return textureLoad(picture, vec2i(clip.xy), 0);
  }
  let pixel = 0.5 / size;
  return (throughGlass(at + pixel * vec2f(0.5, 1.0)) + throughGlass(at + pixel * vec2f(-1.0, 0.5)) + throughGlass(at + pixel * vec2f(-0.5, -1.0)) + throughGlass(at + pixel * vec2f(1.0, -0.5))) * 0.25;
}
`;
