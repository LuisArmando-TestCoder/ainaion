/** @central The ground from the middle of the great salt flat to the edge of the jungle, seen from close by. The salt dried into many-sided plates whose rims were pushed up into ridges of coarse crystals, so each ridge has a lit and a shaded side and throws a small shadow under a low sun; between the plates it is rough, dusty toward the land and dark where it is damp. Next comes mud that shrank and cracked into small curled tiles with salt dried white on them, then straw-coloured earth. A line thinner than a pixel is widened to it and weakened by as much, measured across the line itself, so far seams still run toward the horizon and none flicker. `relief` is how high a spot stands above the lowest salt, from 0 to 1, for the film of water that must leave it dry. */
import { dryWgsl, muddyWgsl, SALT_FRINGE } from '../../world/salt-fringe.ts';
import { f, vec3 } from './wgsl-values.ts';

export const SALT_GROUND = {
  plates: { metres: 1.55, scatters: 0.72, bends: 0.16, wrinkles: 0.2 },
  ridge: { wide: 0.058, tall: 0.05, uneven: [0.45, 1.35], bumps: 0.55 },
  paint: { plate: [0.64, 0.65, 0.665], ridge: [0.93, 0.935, 0.94], differs: 0.13, patches: 0.16, damp: 0.66, dust: [0.5, 0.43, 0.33], dustFrom: -26, dusty: 0.75 },
  grain: { seen: [6, 22], by: 0.04 },
  mud: { metres: 0.36, scatters: 0.82, crack: 0.013, dark: 0.32, curls: 0.34, whiteTo: 26, white: 0.7 },
  earth: { bare: 0.5 },
  mean: [0.67, 0.68, 0.695],
  reliefMetres: 0.02,
  relief: { ridge: 0.62, plate: 0.38 },
  mark: 0.2,
} as const;

const { plates, ridge, paint, grain, mud, relief } = SALT_GROUND;

export const SALT_MARK_WGSL = `
fn saltMarked(relief: f32) -> f32 {
  return 1.0 - ${f(SALT_GROUND.mark)} * clamp(relief, 0.0, 1.0);
}

fn saltReliefFrom(mark: f32) -> f32 {
  return select(0.0, (1.0 - mark) / ${f(SALT_GROUND.mark)}, mark < 1.0 && mark > ${f(1 - SALT_GROUND.mark - 0.01)});
}

fn saltUnmarked(mark: f32) -> f32 {
  return select(mark, 1.0, mark < 1.0 && mark > ${f(1 - SALT_GROUND.mark - 0.01)});
}
`;

export const SALT_GROUND_WGSL = `
fn grainOn(spot: vec2f, often: f32, slice: f32) -> f32 {
  return grainAt(vec3f(0.8 * spot.x - 0.6 * spot.y, 0.447 * spot.x + 0.331 * spot.y, 0.6 * spot.x + 0.8 * spot.y) * often + slice);
}
struct Plate {
  rim: f32,
  toward: vec2f,
  own: f32,
}

struct FringeGround {
  paint: vec3f,
  slope: vec2f,
  relief: f32,
  shade: f32,
  share: f32,
  salt: f32,
}

fn plateDice(cell: vec2f) -> vec2f {
  let at = bitcast<vec2u>(vec2i(cell));
  var h = (at.x * 0x8da6b343u) ^ (at.y * 0xd8163841u);
  h = (h ^ (h >> 16u)) * 0x7feb352du;
  h = (h ^ (h >> 15u)) * 0x846ca68bu;
  h = h ^ (h >> 16u);
  return vec2f(f32(h & 0xffffu), f32(h >> 16u)) / 65535.0;
}

fn plateAt(at: vec2f, scatters: f32) -> Plate {
  let home = floor(at);
  var nearest = vec2f(0.0);
  var cell = home;
  var closest = 9.0;
  for (var k = 0; k < 9; k++) {
    let there = home + vec2f(f32(k % 3 - 1), f32(k / 3 - 1));
    let middle = there + 0.5 + (plateDice(there) - 0.5) * scatters;
    let away = distance(middle, at);
    if (away < closest) {
      closest = away;
      nearest = middle;
      cell = there;
    }
  }
  var plate = Plate(9.0, vec2f(1.0, 0.0), fract(dot(plateDice(cell), vec2f(3.7, 5.3))));
  for (var k = 0; k < 25; k++) {
    let step = vec2f(f32(k % 5 - 2), f32(k / 5 - 2));
    let there = cell + step;
    if (dot(step, step) == 0.0 || dot(step, step) > 7.0) {
      continue;
    }
    let middle = there + 0.5 + (plateDice(there) - 0.5) * scatters;
    let across = normalize(middle - nearest);
    let rim = dot(0.5 * (middle + nearest) - at, across);
    if (rim < plate.rim) {
      plate.rim = rim;
      plate.toward = across;
    }
  }
  return plate;
}

fn lineAcross(rim: f32, wide: f32, pixel: f32) -> vec2f {
  let seen = sqrt(wide * wide + pixel * pixel);
  let at = rim / seen;
  return vec2f(exp(-at * at) * wide / seen, seen);
}

fn saltCrustAt(spot: vec2f, inland: f32, water: f32, overX: vec2f, overY: vec2f, away: f32, sun: vec3f) -> FringeGround {
  let bent = spot + (vec2f(grainOn(spot, 0.19, 0.0), grainOn(spot, 0.19, 0.5)) - 0.5) * ${f(2 * plates.bends * plates.metres)} + (vec2f(grainOn(spot, 0.8, 0.2), grainOn(spot, 0.8, 0.7)) - 0.5) * ${f(plates.wrinkles)};
  let plate = plateAt(bent / ${f(plates.metres)}, ${f(plates.scatters)});
  let rim = max(plate.rim, 0.0) * ${f(plates.metres)};
  let pixel = 0.6 * (abs(dot(overX, plate.toward)) + abs(dot(overY, plate.toward)));
  let line = lineAcross(rim, ${f(ridge.wide)}, pixel);
  let close = 1.0 - smoothstep(${f(grain.seen[0])}, ${f(grain.seen[1])}, away);
  let lumps = grainOn(spot, 0.9, 0.2);
  let uneven = mix(${f(ridge.uneven[0])}, ${f(ridge.uneven[1])}, smoothstep(0.25, 0.75, lumps));
  let broken = mix(1.0, 0.55 + 0.9 * grainOn(spot, 3.3, 0.7), ${f(ridge.bumps)} * close);
  let high = line.x * uneven * broken;
  var slope = plate.toward * (2.0 * rim / (line.y * line.y) * ${f(ridge.tall)} * high);
  if (close > 0.0) {
    let e = 0.012 + away * 0.003;
    let here = grainOn(spot, 1.1, 0.4) + 0.5 * grainOn(spot, 3.1, 0.6);
    let right = grainOn(spot + vec2f(e, 0.0), 1.1, 0.4) + 0.5 * grainOn(spot + vec2f(e, 0.0), 3.1, 0.6);
    let ahead = grainOn(spot + vec2f(0.0, e), 1.1, 0.4) + 0.5 * grainOn(spot + vec2f(0.0, e), 3.1, 0.6);
    slope += clamp(vec2f(right - here, ahead - here) / e, vec2f(-6.0), vec2f(6.0)) * ${f(grain.by)} * close;
  }
  let flat = max(length(sun.xz), 1e-3);
  let sunward = max(dot(plate.toward, sun.xz / flat), 0.0);
  let hidden = ${f(ridge.tall)} * uneven - rim * max(sun.y, 0.0) / (flat * max(sunward, 0.05));
  let shade = 1.0 - smoothstep(0.0, ${f(ridge.tall * 0.6)}, hidden) * smoothstep(0.05, 0.3, sunward) * (1.0 - line.x) * (1.0 - smoothstep(0.02, 0.09, pixel));
  let relief = clamp(${f(relief.ridge)} * high + ${f(relief.plate)} * plate.own * smoothstep(0.0, 0.25, rim), 0.0, 1.0);
  let broad = grainOn(spot, 0.013, 0.0) * 0.6 + grainOn(spot, 0.047, 0.8) * 0.4;
  let speckled = 1.0 + (grainOn(spot, 1.7, 0.9) - 0.5) * 0.18 * close;
  let bare = ${vec3([...paint.plate])} * (1.0 + ${f(paint.differs)} * (plate.own - 0.5) * (1.0 - smoothstep(0.4, 1.4, pixel)) + ${f(2 * paint.patches)} * (broad - 0.5)) * speckled;
  let dusty = ${f(paint.dusty)} * smoothstep(${f(paint.dustFrom)}, 6.0, inland + 26.0 * (broad - 0.5)) * (1.0 - 0.6 * high);
  let damp = smoothstep(-0.03, 0.0, water - relief * ${f(SALT_GROUND.reliefMetres)});
  let whole = mix(mix(bare, ${vec3([...paint.ridge])}, min(high, 1.0)), ${vec3([...paint.dust])}, dusty * smoothstep(0.35, 0.65, broad + 0.2));
  return FringeGround(whole * mix(1.0, ${f(paint.damp)}, damp), slope, relief, shade, 1.0, 1.0);
}

fn crackedMudAt(spot: vec2f, inland: f32, overX: vec2f, overY: vec2f) -> FringeGround {
  let bent = spot + (vec2f(grainOn(spot, 0.7, 0.0), grainOn(spot, 0.7, 0.5)) - 0.5) * ${f(0.5 * mud.metres)};
  let plate = plateAt(bent / ${f(mud.metres)}, ${f(mud.scatters)});
  let rim = max(plate.rim, 0.0) * ${f(mud.metres)};
  let pixel = 0.6 * (abs(dot(overX, plate.toward)) + abs(dot(overY, plate.toward)));
  let broad = grainOn(spot, 0.06, 0.2);
  let crack = min(lineAcross(rim, ${f(mud.crack)} * (0.5 + broad), pixel).x, 1.0);
  let curls = ${f(mud.curls)} * smoothstep(0.08, 0.02, rim) * (1.0 - smoothstep(0.01, 0.05, pixel));
  let earth = mix(${vec3([...SALT_FRINGE.mudShade])}, ${vec3([...SALT_FRINGE.mudSunny])}, 0.5 * plate.own + 0.7 * broad);
  let dried = ${f(mud.white)} * (1.0 - smoothstep(0.0, ${f(mud.whiteTo)}, inland)) * smoothstep(0.38, 0.62, grainOn(spot, 0.31, 0.6) * 0.6 + 0.4 * plate.own);
  return FringeGround(mix(earth, ${vec3([...paint.plate])}, dried) * mix(1.0, ${f(mud.dark)}, crack), plate.toward * curls, 0.0, 1.0, 1.0, 0.0);
}

fn dryEarthAt(spot: vec2f) -> vec3f {
  let tufted = grainOn(spot, 0.43, 0.1) * 0.6 + grainOn(spot, 1.9, 1.3) * 0.4;
  let bare = smoothstep(0.5, 0.68, grainOn(spot, 0.11, 0.35));
  return mix(mix(${vec3([...SALT_FRINGE.dryShade])}, ${vec3([...SALT_FRINGE.drySunny])}, smoothstep(0.3, 0.7, tufted)), ${vec3([...SALT_FRINGE.mudSunny])}, ${f(SALT_GROUND.earth.bare)} * bare);
}

fn fringeGroundAt(spot: vec2f, shore: vec2f, overX: vec2f, overY: vec2f, away: f32, sun: vec3f) -> FringeGround {
  let inland = shore.x + (grainOn(spot, 0.043, 0.6) - 0.5) * 7.0;
  let salt = 1.0 - smoothstep(${f(SALT_FRINGE.salts[0])}, ${f(SALT_FRINGE.salts[1])}, inland);
  let muddy = ${muddyWgsl('inland')};
  let share = ${dryWgsl('inland')};
  var ground = FringeGround(vec3f(0.0), vec2f(0.0), 0.0, 1.0, 0.0, 0.0);
  if (share <= 0.0) {
    return ground;
  }
  if (salt < 1.0) {
    var earth = FringeGround(dryEarthAt(spot), vec2f(0.0), 0.0, 1.0, share, 0.0);
    if (muddy > 0.0) {
      let cracked = crackedMudAt(spot, inland, overX, overY);
      earth.paint = mix(earth.paint, cracked.paint, muddy);
      earth.slope = cracked.slope * muddy;
    }
    ground = earth;
  }
  if (salt > 0.0) {
    let crust = saltCrustAt(spot, inland, shore.y, overX, overY, away, vec3f(dot(sun, SALT_AHEAD), max(dot(sun, SALT_UP), 0.0), dot(sun, SALT_ASIDE)));
    let laid = smoothstep(0.0, 1.0, salt * 1.6 - 0.6 * (1.0 - crust.relief));
    ground = FringeGround(mix(ground.paint, crust.paint, laid), mix(ground.slope, crust.slope, laid), crust.relief * laid, mix(1.0, crust.shade, laid), share, salt);
  }
  return ground;
}
`;
