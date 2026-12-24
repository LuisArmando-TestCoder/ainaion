/** @central How the temple is painted, outside and in. The place of a point decides which light it gets: beyond the glass it stands under the open sky, within it only what comes through the windows, the door, the lanterns and the candles reaches it. Bricks are worn into hollows where generations of monks have trained, beams carry the old blue and green patterns, and the walls hold a mountain landscape in ink. A point that is left out, such as the opening of a door or a window, returns at once: some browsers otherwise keep its depth without its colour, and the opening turns black. TEMPLE_LOOK holds the strengths. */
import { WORK_MATTERS, type WorkMatter } from '../../mesh/work-shapes.ts';
import { SHRINE } from '../../world/shrine.ts';
import { commonWgsl, WORLD_BINDINGS_WGSL } from './common.wgsl.ts';
import { LIT_SURFACE_WGSL } from './lit-surface.wgsl.ts';
import { ROCK_PLACEMENT_WGSL } from './rock.wgsl.ts';
import { INTERLEAVED_WGSL } from './screen.wgsl.ts';
import { HALL_LIGHT, TEMPLE_LIGHT_WGSL } from './temple-light.wgsl.ts';
import { TERRAIN_FIELD_WGSL } from './terrain-field.wgsl.ts';
import { CARVED_STAIR } from '../../world/stair-rock.ts';
import { f, vec3 } from './wgsl-values.ts';

export const TEMPLE_LOOK = {
  brick: 0.46,
  hollowGap: [1.35, 0.9],
  hollowReach: 0.36,
  flameGlow: 9,
  lanternGlow: 1.7,
  nightGlass: 0.55,
  goldShine: 1.1,
  dullAtMidnight: 0.85,
  goneByLens: 1.7,
  clearOfLens: 3,
} as const;

const { hall, well, floor } = SHRINE;
const matter = (name: WorkMatter): string => `${WORK_MATTERS.indexOf(name)}u`;
const [cos, sin] = [Math.cos(SHRINE.faces), Math.sin(SHRINE.faces)].map(f);

export function templeWgsl(seed: number): string {
  return `
${commonWgsl(seed)}
${WORLD_BINDINGS_WGSL}
${TERRAIN_FIELD_WGSL}
${LIT_SURFACE_WGSL}
${ROCK_PLACEMENT_WGSL}
${INTERLEAVED_WGSL}
@group(1) @binding(0) var<storage, read> works: array<RockInstance>;
@group(1) @binding(1) var stained: texture_2d_array<f32>;
@group(1) @binding(2) var clean: sampler;
${TEMPLE_LIGHT_WGSL}
struct TempleOut {
  @builtin(position) clip: vec4f,
  @location(0) world: vec3f,
  @location(1) normal: vec3f,
  @location(2) paint: vec3f,
  @location(3) at: vec3f,
  @location(4) @interpolate(flat) matter: u32,
  @location(5) @interpolate(flat) front: vec3f,
  @location(6) @interpolate(flat) side: vec3f,
  @location(7) @interpolate(flat) ground: vec3f,
}

fn onRock(p: vec3f) -> vec3f {
  return vec3f(p.x * ${cos} - p.z * ${sin}, p.y, p.x * ${sin} + p.z * ${cos});
}

@vertex
fn templeVertex(@location(0) at: vec3f, @location(1) normal: vec3f, @location(2) paint: vec4f, @builtin(instance_index) index: u32) -> TempleOut {
  let work = works[index];
  let made = u32(paint.w);
  var p = at;
  if (made == ${matter('silk')} && at.y > 1.5) {
    p.x += 0.012 * sin(frame.camera.w * 0.7 + at.y * 2.3 + at.z * 3.0);
  } else if (made == ${matter('flame')}) {
    p.x += 0.006 * sin(frame.camera.w * 9.0 + at.z * 40.0) * fract(at.y * 7.0);
  }
  let ground = work.foot.xyz + rockTurned(work, vec3f(0.0, ${f(CARVED_STAIR.tall + floor)}, 0.0));
  let world = ground + rockTurned(work, onRock(p));
  return TempleOut(frame.viewProjection * vec4f(world, 1.0), world, normal, paint.rgb, at, made, rockTurned(work, onRock(vec3f(1.0, 0.0, 0.0))), rockTurned(work, onRock(vec3f(0.0, 0.0, 1.0))), ground);
}

fn brickAt(p: vec3f, near: f32) -> vec4f {
  let laid = vec2f(p.x / ${f(TEMPLE_LOOK.brick)} + 0.5 * floor(p.z / ${f(TEMPLE_LOOK.brick)}), p.z / ${f(TEMPLE_LOOK.brick)});
  let edge = min(fract(laid), 1.0 - fract(laid));
  let joint = 1.0 - smoothstep(0.008, 0.022, min(edge.x, edge.y));
  let own = f32(hash3(vec3i(vec2i(floor(laid)), 5), 77u) & 255u) / 255.0;
  let gap = vec2f(${TEMPLE_LOOK.hollowGap.map(f).join(', ')});
  let cell = vec2f(p.x, abs(p.z)) / gap;
  let origin = (fract(cell) - 0.5) * gap;
  let where_ = floor(cell);
  let trained = select(0.0, 1.0, where_.x > -3.0 && where_.x < 3.0 && where_.y > 2.0 && where_.y < 5.0);
  let reach = length(origin) / ${f(TEMPLE_LOOK.hollowReach)};
  let hollow = trained * exp(-reach * reach * 2.2);
  let slope = trained * origin * hollow * 1.1 + 0.02 * vec2f(gradientNoise3(p * 5.0, 71u), gradientNoise3(p * 5.0 + 9.0, 72u));
  return vec4f(slope, joint * near, 0.75 + 0.4 * own - 0.25 * hollow);
}

fn roundel(q: vec2f, petals: f32) -> f32 {
  let turn = abs(fract(atan2(q.y, q.x) / 6.2831853 * petals) - 0.5) * 2.0;
  return length(q) - 0.2 - 0.2 * sqrt(max(1.0 - turn * turn, 0.0));
}

fn beamPaint(p: vec3f, ground: vec3f) -> vec3f {
  let along = (p.x + p.z) * 1.25;
  let q = vec2f(fract(along) - 0.5, fract(p.y * 2.6 + 0.13) - 0.5);
  let which = floor(along) % 2.0 == 0.0;
  let base = select(ground, ground.brg * 0.8 + 0.01, which);
  let petal = roundel(q * vec2f(1.0, 1.2), 6.0);
  let line = abs(abs(q.x) - 0.45) < 0.018 || abs(petal) < 0.022 || abs(abs(q.y) - 0.44) < 0.03;
  let heart = select(mix(vec3f(0.55, 0.5, 0.42), vec3f(0.45, 0.06, 0.05), step(length(q), 0.12)), base, petal > 0.0);
  return select(heart, vec3f(0.85, 0.5, 0.12), line);
}

fn cofferPaint(p: vec3f) -> vec3f {
  let q = fract(p.xz / 1.1) - 0.5;
  let petal = roundel(q * 1.25, 8.0);
  let inner = roundel(q.yx * 2.4, 8.0);
  var colour = vec3f(0.02, 0.13, 0.12);
  colour = select(colour, vec3f(0.36, 0.05, 0.04), petal < 0.0);
  colour = select(colour, vec3f(0.62, 0.52, 0.36), inner < 0.0);
  let gold = abs(petal) < 0.025 || abs(inner) < 0.035 || length(q) < 0.06 || abs(max(abs(q.x), abs(q.y)) - 0.41) < 0.012;
  return select(colour, vec3f(0.9, 0.55, 0.13), gold);
}

fn inkLandscape(p: vec3f, paper: vec3f) -> vec3f {
  let along = p.x * 0.83 + p.z;
  var colour = paper * (0.94 + 0.12 * gradientNoise3(p * 1.7, 61u) + 0.05 * gradientNoise3(p * 23.0, 62u));
  for (var layer = 0; layer < 4; layer++) {
    let depth = f32(layer);
    let ridge = 3.9 - depth * 0.75 + 1.15 * gradientNoise3(vec3f(along * (0.75 + 0.2 * depth), depth * 3.7, 0.5), 63u) + 0.4 * gradientNoise3(vec3f(along * 3.1, depth, 4.0), 64u);
    let under = ridge - p.y;
    let wash = smoothstep(0.0, 0.03, under) * exp(-max(under, 0.0) * 1.5) * (0.22 + 0.13 * depth);
    let strokes = 0.6 + 0.8 * max(gradientNoise3(vec3f(along * 9.0, p.y * 2.2, depth), 65u), -0.5);
    colour = mix(colour, vec3f(0.05, 0.062, 0.07), clamp(wash * strokes, 0.0, 0.85));
  }
  return colour;
}

fn silkPaint(p: vec3f, ground: vec3f) -> vec3f {
  let q = vec2f(p.z + p.x * 0.37, p.y);
  let scale = 0.34;
  let cell = fract(q / scale) - 0.5;
  let petal = roundel(cell * 1.4, 8.0);
  let thread = 0.93 + 0.07 * sin(p.y * 900.0) * sin(q.x * 900.0);
  return select(ground, vec3f(0.92, 0.6, 0.18), abs(petal) < 0.03 || length(cell) < 0.05) * thread;
}

fn worldOf(in: TempleOut, v: vec3f) -> vec3f {
  return in.front * v.x + normalize(in.ground) * v.y + in.side * v.z;
}

fn inHallSpace(in: TempleOut, v: vec3f) -> vec3f {
  return vec3f(dot(v, in.front), dot(v, normalize(in.ground)), dot(v, in.side));
}

fn paneHere(p: vec3f) -> vec2f {
  let isLow = p.y < ${f(hall.tall)};
  let half = select(WELL_HALF, HALL_HALF, isLow);
  let isFront = abs(p.x) - half.x > abs(p.z) - half.z;
  let row = select(3u, select(2u, select(1u, 0u, p.x > 0.0), isFront), isLow);
  let along = select(p.x, p.z, isFront);
  return vec2f(roomInPane(nearestPane(row, along), along, p.y), f32(row));
}

fn paneGlass(p: vec3f, away: f32) -> vec4f {
  let isLow = p.y < ${f(hall.tall)};
  let half = select(WELL_HALF, HALL_HALF, isLow);
  let isFront = abs(p.x) - half.x > abs(p.z) - half.z;
  let row = select(3u, select(2u, select(1u, 0u, p.x > 0.0), isFront), isLow);
  let along = select(p.x, p.z, isFront);
  return glassColour(nearestPane(row, along), along, p.y, away * 0.0011);
}

@fragment
fn templeFragment(in: TempleOut) -> @location(0) vec4f {
  if (cutAway(in.world)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let p = in.at;
  let made = in.matter;
  let isWall = made == ${matter('mural')} || (made == ${matter('plaster')} && abs(in.normal.y) < 0.01 && max(abs(in.normal.x), abs(in.normal.z)) > 0.999);
  let isFace = abs(p.x) > ${f(hall.front + hall.wall - 0.001)} || abs(p.z) > ${f(hall.side + hall.wall - 0.001)} || made == ${matter('mural')} || (p.y > ${f(hall.tall)} && (abs(p.x) > ${f(well.front + well.wall - 0.001)} || abs(p.z) > ${f(well.side + well.wall - 0.001)}));
  if (isWall && isFace && paneHere(p).x > 0.0) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let away = distance(frame.camera.xyz, in.world);
  let view = normalize(frame.camera.xyz - in.world);
  let near = 1.0 - smoothstep(8.0, 26.0, away);
  let isLow = p.y < ${f(hall.tall + 0.004)};
  let middle = select(WELL_HALF.xz + ${f(well.wall / 2)}, HALL_HALF.xz + ${f(hall.wall / 2)}, isLow);
  let eye = inHallSpace(in, frame.camera.xyz - in.ground);
  let isEyeIn = abs(eye.x) < HALL_HALF.x + ${f(hall.wall / 2)} && abs(eye.z) < HALL_HALF.z + ${f(hall.wall / 2)} && eye.y < ${f(well.tall + SHRINE.dome)} && eye.y > -0.3;
  let isInside = all(abs(p.xz) < middle + 0.001) && p.y > -0.02 && p.y < ${f(well.tall + SHRINE.dome + 0.05)} && (isLow || all(abs(p.xz) < WELL_HALF.xz + ${f(well.wall / 2)}));
  let sun = frame.sun.xyz;
  let sunLight = sunLightAt(in.world, sun, frame.sun.w);
  var n = normalize(in.normal);
  let look = inHallSpace(in, view);
  if (dot(n, look) < 0.0 && (made == ${matter('silk')} || made == ${matter('glass')})) {
    n = -n;
  }
  if (!isInside && made != ${matter('glass')}) {
    var albedo = in.paint;
    if (made != ${matter('gold')}) {
      albedo = mix(albedo, vec3f(dot(albedo, vec3f(0.3, 0.5, 0.2))), frame.midnightDark.w * ${f(TEMPLE_LOOK.dullAtMidnight)});
    }
    var worldNormal = worldOf(in, n);
    if (made == ${matter('stone')}) {
      albedo *= 1.0 + 0.2 * gradientNoise3(p * 4.2, 321u) + 0.12 * gradientNoise3(p * 14.0, 322u) * near;
    } else if (made == ${matter('plaster')}) {
      albedo *= 1.0 - 0.22 * smoothstep(0.0, 0.6, gradientNoise3(p * vec3f(3.4, 0.35, 3.4), 323u)) + 0.06 * gradientNoise3(p * 6.0, 324u) * near;
    } else if (made == ${matter('wood')} || made == ${matter('lacquer')}) {
      albedo *= 1.0 + 0.3 * gradientNoise3(p * vec3f(9.0, 3.0, 9.0), 325u) * near;
    } else if (made == ${matter('painted')}) {
      albedo = mix(albedo, beamPaint(p, albedo), near * (1.0 - 0.6 * frame.midnightDark.w));
    } else if (made == ${matter('tile')}) {
      let isAcross = abs(n.x) > abs(n.z);
      let rib = select(p.x, p.z, isAcross) / 0.26;
      let bend = cos(rib * 6.2831853) * 0.55 * near;
      albedo *= 0.72 + 0.4 * (0.5 + 0.5 * sin(rib * 6.2831853)) - 0.2 * step(0.92, fract(p.y * 3.1)) * near;
      n = normalize(n + select(vec3f(bend, 0.0, 0.0), vec3f(0.0, 0.0, bend), isAcross));
      worldNormal = worldOf(in, n);
    }
    var lit = litSurface(in.world, worldNormal, albedo, 1.0);
    if (made == ${matter('gold')} || made == ${matter('tile')}) {
      let shine = select(0.35, 1.0, made == ${matter('gold')});
      lit += in.paint * shine * (pow(max(dot(worldNormal, normalize(sun + view)), 0.0), 34.0) * 0.9 * sunLight * sunVisibility(in.world + worldNormal * 0.05, sun, SHADOW_STEPS_NEAR) + skyAmbient(reflect(-view, worldNormal), sun) * 0.4);
    }
    return vec4f(lit, 1.0);
  }
  let above = in.ground + normalize(in.ground) * 15.0;
  let lit = Lit(look, inHallSpace(in, sun), sunLight * sunVisibility(above, sun, SHADOW_STEPS_NEAR) * smoothstep(-0.03, 0.03, dot(sun, normalize(in.ground))));
  let up = normalize(in.ground);
  let sky = array<vec3f, 5>(
    skyFacing(in.front, up, sun) + lit.open * max(lit.sun.x, 0.0) * ${f(HALL_LIGHT.windowSun)},
    skyFacing(-in.front, up, sun) + lit.open * max(-lit.sun.x, 0.0) * ${f(HALL_LIGHT.windowSun)},
    skyFacing(in.side, up, sun) + lit.open * max(lit.sun.z, 0.0) * ${f(HALL_LIGHT.windowSun)},
    skyFacing(-in.side, up, sun) + lit.open * max(-lit.sun.z, 0.0) * ${f(HALL_LIGHT.windowSun)},
    skyFacing(up, up, sun) + lit.open * ${f(HALL_LIGHT.windowSun * 0.5)});
  let dither = interleaved(in.clip.xy, frame.screen.z);
  let mayHide = made == ${matter('silk')} || (length(abs(p.xz) - COLUMN_AT) < ${f(SHRINE.column.reach + 0.3)} && isLow && p.y > 0.02);
  if (mayHide && isEyeIn && dither >= smoothstep(${f(TEMPLE_LOOK.goneByLens)}, ${f(TEMPLE_LOOK.clearOfLens)}, away)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  if (made == ${matter('glass')}) {
    let glass = paneGlass(p, away);
    let side = select(select(vec3f(0.0, 0.0, sign(p.z)), vec3f(sign(p.x), 0.0, 0.0), abs(p.x) - middle.x > abs(p.z) - middle.y), n, true);
    let outward = side * sign(dot(side, vec3f(p.x, 0.0, p.z)));
    if (dot(look, outward) < 0.0) {
      let facing = max(dot(lit.sun, outward), 0.0);
      let through = max(dot(-look, lit.sun), 0.0);
      let ripple = 0.85 + 0.3 * gradientNoise3(p * 9.0, 81u);
      let bright = skyFacing(worldOf(in, outward), up, sun) * ${f(HALL_LIGHT.windowGlow)} + lit.open * (facing * ${f(HALL_LIGHT.windowSun * 1.6)} + 0.9 * pow(max(through, 0.0), 24.0) + 6.0 * pow(max(through, 0.0), 900.0));
      return vec4f(glass.rgb * bright * ripple + hallGlow(p - outward * 0.3, -outward, lit, sky) * 0.015 + hazeInHall(eye, p, lit, dither), 1.0);
    }
    let world = worldOf(in, outward);
    let within = ${vec3(HALL_LIGHT.lantern)} * ${f(TEMPLE_LOOK.nightGlass)} + lit.open * 0.02;
    return vec4f(glass.rgb * within + litSurface(in.world, world, mix(vec3f(0.02), glass.rgb * 0.12, glass.a), 1.0) + skyAmbient(reflect(-view, world), sun) * 0.12 * glass.a, 1.0);
  }
  var albedo = in.paint;
  var shine = 0.03;
  var metal = 0.0;
  var rough = 0.05;
  var glow = vec3f(0.0);
  if (made == ${matter('brick')}) {
    let brick = brickAt(p, near);
    n = normalize(n + vec3f(brick.x, 0.0, brick.y));
    albedo *= brick.w * (1.0 - 0.6 * brick.z) * (1.0 + 0.15 * gradientNoise3(p * 11.0, 73u));
    shine = ${f(HALL_LIGHT.brickShine)} * (1.0 - brick.z);
    rough = 0.03;
  } else if (made == ${matter('mural')}) {
    albedo = select(vec3f(0.42, 0.09, 0.045) * (0.95 + 0.1 * gradientNoise3(p * 3.0, 66u)), inkLandscape(p, in.paint), isLow);
  } else if (made == ${matter('lacquer')}) {
    albedo *= 0.9 + 0.2 * gradientNoise3(p * vec3f(3.0, 0.7, 3.0), 67u);
    shine = ${f(HALL_LIGHT.lacquerShine)};
    rough = 0.09;
  } else if (made == ${matter('painted')}) {
    albedo = beamPaint(p, in.paint);
  } else if (made == ${matter('coffer')}) {
    albedo = cofferPaint(p);
  } else if (made == ${matter('silk')}) {
    albedo = silkPaint(p, in.paint);
  } else if (made == ${matter('wood')}) {
    let panel = min(fract((p.x + p.z) / 0.62), 1.0 - fract((p.x + p.z) / 0.62));
    albedo *= (0.85 + 0.35 * gradientNoise3(p * vec3f(14.0, 1.6, 14.0), 68u)) * smoothstep(0.0, 0.03, panel);
    shine = 0.12;
    rough = 0.15;
  } else if (made == ${matter('gold')} || made == ${matter('bronze')}) {
    metal = 1.0;
    rough = select(0.12, 0.2, made == ${matter('bronze')});
    n = normalize(n + 0.025 * vec3f(gradientNoise3(p * 9.0, 69u), gradientNoise3(p * 9.0 + 2.0, 74u), gradientNoise3(p * 9.0 + 5.0, 70u)));
  } else if (made == ${matter('flame')}) {
    return vec4f(in.paint * ${f(TEMPLE_LOOK.flameGlow)} * (0.85 + 0.15 * sin(frame.camera.w * 11.0 + p.z * 9.0)), 1.0);
  } else if (made == ${matter('lantern')}) {
    let ribs = 0.72 + 0.28 * smoothstep(0.0, 0.12, abs(fract(p.y * 9.0) - 0.5));
    glow = mix(in.paint, vec3f(1.0, 0.5, 0.16), pow(max(dot(n, look), 0.0), 1.5)) * ${f(TEMPLE_LOOK.lanternGlow)} * ribs;
  }
  let walls = select(WELL_HALF.xz, HALL_HALF.xz, isLow) - abs(p.xz);
  let corners = smoothstep(-0.1, 0.7, max(walls.x, 0.0) + 0.25 * abs(n.x)) * smoothstep(-0.1, 0.7, max(walls.y, 0.0) + 0.25 * abs(n.z));
  let foot = min(length(abs(p.xz) - COLUMN_AT), 2.0);
  let held = mix(0.55, 1.0, corners) * mix(0.7, 1.0, smoothstep(0.3, 0.75, foot)) * mix(0.6, 1.0, smoothstep(0.0, 0.5, abs(p.y - ${f(hall.tall)}) + 0.3 * abs(n.y)));
  let start = p + n * 0.02;
  var straight = lit.open * sunInHall(start, lit.sun) * ${f(HALL_LIGHT.sunThroughGlass)};
  if (max(straight.r, max(straight.g, straight.b)) > 0.001) {
    straight *= bodiesShadow(in.world, sun);
  }
  let around = (hallGlow(start, n, lit, sky) + lanternGlow(start, n) + ${vec3(HALL_LIGHT.settled)}) * held;
  var colour = albedo * (1.0 - metal * 0.75) * (straight * max(dot(n, lit.sun), 0.0) + around) + glow;
  let back = reflect(-look, n);
  let fresnel = pow(1.0 - clamp(dot(n, look), 0.0, 1.0), 4.0);
  let mirrored = windowAhead(start, back, false);
  let window = mirrored.rgb * smoothstep(1.0, 0.0, rough * mirrored.w * 0.35) * clearOfColumns(start, back);
  let seen = window * (skyFacing(worldOf(in, back), up, sun) * ${f(HALL_LIGHT.windowGlow)} + lit.open * ${f(HALL_LIGHT.windowSun)} * max(dot(back, lit.sun), 0.0));
  let spark = straight * pow(max(dot(n, normalize(lit.sun + look)), 0.0), mix(120.0, 24.0, clamp(rough * 5.0, 0.0, 1.0)));
  colour += mix(vec3f(shine), in.paint * ${f(TEMPLE_LOOK.goldShine)}, metal) * mix(0.12 + 0.88 * fresnel, 1.0, metal) * (seen + spark + metal * (hallGlow(start, back, lit, sky) + lanternGlow(start, back) * 0.6 + flameSparks(start, back)) * held);
  return vec4f(colour + hazeInHall(eye, p, lit, dither), 1.0);
}
`;
}
