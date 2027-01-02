/** @central How stones lie in a wall, a hearth or a paved path: broken stones of every size fitted to each other, with mortar or sand between them. A face counts x up its courses, y out of it and z along them, in metres. `stoneAt` finds the stone a spot lies on, gives it chances of its own, shifts its skin so no two stones are alike, rounds its edge down to the joint and tips it a little. `gap` is the share of a spot that is joint and not stone. Sizes are `long` and `tall`, `deep` is how far a stone stands out of its joint, so one function lays rough walls and flat paving. Where a pixel is wider than a joint its mean share is left, and where it is wider than a stone nothing is searched at all. STONEWORK holds the measures. It needs hash3 and the Spot and the grit of material-grammar.wgsl.ts. */
import { f } from '../../math/wgsl-values.ts';

export const STONEWORK = { strays: 0.66, ragged: { metres: 0.3, by: 0.16 }, joint: { half: 0.009, soft: 0.006, dark: 0.55 }, arris: [0.006, 2.2], tips: 0.16, shifts: 19, salt: 2203 } as const;

const { joint, ragged } = STONEWORK;

export const STONEWORK_WGSL = `
struct Stone {
  spot: Spot,
  own: vec4f,
  climbs: vec2f,
  gap: f32,
  told: f32,
}

fn stoneChance(cell: vec2i, dice: f32) -> vec4f {
  let h = hash3(vec3i(cell, i32(dice * 4093.0)), ${STONEWORK.salt}u);
  return vec4f(f32(h & 255u), f32((h >> 8u) & 255u), f32((h >> 16u) & 255u), f32(h >> 24u)) / 255.0;
}

fn stoneMiddle(cell: vec2i, chance: vec4f) -> vec2f {
  return vec2f(cell) + 0.5 + ${f(STONEWORK.strays)} * (chance.xy - 0.5);
}

fn stoneAt(spot: Spot, long: f32, tall: f32, deep: f32, dice: f32) -> Stone {
  let pixel = pixelOf(spot.across, spot.down);
  let told = stillSeen(min(long, tall), pixel);
  let meanGap = ${f(2 * joint.half)} * (1.0 / long + 1.0 / tall);
  if (told <= 0.0) {
    return Stone(spot, vec4f(0.5), vec2f(0.0), meanGap, 0.0);
  }
  let size = vec2f(long, tall);
  let bend = gritOn(spot, ${f(1 / ragged.metres)}).w * ${f(ragged.by)} * vec2f(1.0, -0.7);
  let at = spot.at.zx / size + bend;
  let cell = vec2i(floor(at));
  var nearest = 1e3;
  var middle = vec2f(0.0);
  var home = cell;
  var own = vec4f(0.5);
  for (var step = 0; step < 9; step++) {
    let beside = cell + vec2i(step % 3 - 1, step / 3 - 1);
    let chance = stoneChance(beside, dice);
    let there = stoneMiddle(beside, chance);
    let away = distance(at, there);
    if (away < nearest) {
      nearest = away;
      middle = there;
      home = beside;
      own = chance;
    }
  }
  var toEdge = 1e3;
  var inward = vec2f(0.0);
  for (var step = 0; step < 9; step++) {
    if (step == 4) {
      continue;
    }
    let beside = home + vec2i(step % 3 - 1, step / 3 - 1);
    let there = stoneMiddle(beside, stoneChance(beside, dice));
    let way = normalize(middle - there) / size;
    let metres = dot(at - 0.5 * (middle + there), way * size) / length(way);
    if (metres < toEdge) {
      toEdge = metres;
      inward = normalize(way);
    }
  }
  let arris = ${f(STONEWORK.arris[0])} + ${f(STONEWORK.arris[1])} * deep;
  let steep = clamp(1.0 - (toEdge - ${f(joint.half)}) / arris, 0.0, 1.0) * step(${f(joint.half)}, toEdge) * stillSeen(arris, pixel);
  let leans = vec2f(dot(inward, spot.across.zx), dot(inward, spot.down.zx)) * steep * 2.0 * deep / arris;
  let tip = (own.zw - 0.5) * ${f(STONEWORK.tips)} * min(deep * 40.0, 1.0);
  let tipped = vec2f(dot(tip, spot.across.zx), dot(tip, spot.down.zx)) * told;
  let gap = mix(meanGap, 1.0 - smoothstep(${f(joint.half)}, ${f(joint.half + joint.soft)}, toEdge), stillSeen(${f(2 * joint.half)}, pixel));
  return Stone(Spot(spot.at + own.xyz * ${f(STONEWORK.shifts)}, spot.across, spot.down), own, leans + tipped * (1.0 - gap), gap, told);
}
`;
