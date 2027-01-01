/** @central How sawn wood is laid side by side: floors, decks, walls and roofs of boards, each board cut from another tree. A face counts x across its boards, y through them and z along their grain, in metres. `boardAt` finds the board a spot lies on, gives it chances of its own, sinks the joints beside it and at its ends, rounds its edges, tips it a little, and drives nails where it crosses a beam, with rust that bleeds along the grain. `cutFrom` then counts the spot from the pith of the tree it was sawn from, `heart` metres away, so a beam with its pith inside and a plank from the side of a trunk show other rings from one list (rings.wgsl.ts). A joint keeps its mean darkness where a pixel is wider than it. SAWN holds the measures. It needs hash3 and the Spot of material-grammar.wgsl.ts. */
import { f } from '../../math/wgsl-values.ts';

export const SAWN = {
  joint: { half: 0.0016, arris: 0.006, stands: 0.0035, dark: 0.82 },
  tips: 0.022,
  slides: 23,
  nails: { every: 0.62, aside: 0.29, fromEnd: 0.03, radius: 0.0036, bleeds: [0.006, 0.07] },
  salt: 1709,
} as const;

const { joint, nails } = SAWN;

export const SAWN_WGSL = `
struct Board {
  spot: Spot,
  own: vec4f,
  climbs: vec2f,
  open: f32,
  iron: f32,
  rust: f32,
}

fn woodChance(x: i32, y: i32, dice: f32) -> vec4f {
  let h = hash3(vec3i(x, y, i32(dice * 4093.0)), ${SAWN.salt}u);
  return vec4f(f32(h & 255u), f32((h >> 8u) & 255u), f32((h >> 16u) & 255u), f32(h >> 24u)) / 255.0;
}

fn boardAt(spot: Spot, wide: f32, long: f32, dice: f32) -> Board {
  let pixel = pixelOf(spot.across, spot.down);
  let row = floor(spot.at.x / wide);
  let slid = spot.at.z + woodChance(i32(row), 41, dice).x * long;
  let piece = floor(slid / long);
  let own = woodChance(i32(row), i32(piece), dice);
  let x = spot.at.x - (row + 0.5) * wide;
  let z = slid - (piece + 0.5) * long;
  let toSide = 0.5 * wide - abs(x);
  let toEnd = 0.5 * long - abs(z);
  let isSide = toSide < toEnd;
  let toEdge = min(toSide, toEnd);
  let goes = select(-sign(z) * vec2f(spot.across.z, spot.down.z), -sign(x) * vec2f(spot.across.x, spot.down.x), isSide);
  let seen = stillSeen(${f(joint.arris)}, pixel);
  let round_ = clamp(1.0 - toEdge / ${f(joint.arris)}, 0.0, 1.0);
  let gap = mix(${f((2 * joint.half))} / wide, 1.0 - smoothstep(${f(joint.half * 0.5)}, ${f(joint.half * 1.5)}, toEdge), seen);
  let tipped = (own.y - 0.5) * ${f(SAWN.tips)} * vec2f(spot.across.x, spot.down.x);
  var iron = 0.0;
  var rust = 0.0;
  let nailed = stillSeen(${f(nails.radius * 2)}, pixel);
  if (nailed > 0.0) {
    let atBeam = z - ${f(nails.every)} * round(z / ${f(nails.every)});
    let atEnd = toEnd - ${f(nails.fromEnd)};
    let along = select(atBeam, atEnd, abs(atEnd) < abs(atBeam));
    let aside = abs(x) - ${f(nails.aside)} * wide + 0.004 * (own.w - 0.5);
    iron = (1.0 - smoothstep(${f(nails.radius * 0.8)}, ${f(nails.radius * 1.1)}, length(vec2f(aside, along)))) * nailed;
    rust = exp(-abs(aside) / ${f(nails.bleeds[0])} - abs(along) / ${f(nails.bleeds[1])}) * nailed * own.z;
  }
  return Board(Spot(vec3f(x, spot.at.y, z), spot.across, spot.down), own, tipped + goes * (round_ * seen * ${f((2 * joint.stands) / joint.arris)}), 1.0 - ${f(joint.dark)} * gap, iron, rust);
}

fn cutFrom(spot: Spot, own: vec4f, heart: f32) -> Spot {
  let pith = vec2f((own.x - 0.5) * 2.0, -0.25 - own.y) * heart;
  return Spot(spot.at - vec3f(pith, -${f(SAWN.slides)} * own.w), spot.across, spot.down);
}
`;
