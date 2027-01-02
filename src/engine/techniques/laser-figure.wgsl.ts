/** @central A figure a laser draws: two roses laced into each other that turn slowly and breathe. One polar formula says where its line runs on a level plane round a middle, and everything asks that formula: `laserOn` how brightly the beam meets any point on its way down, whether it is wool, stone, a seat or smoke, and `beamCorner` the corners of the thin sheets of light between the projector and the line. The line never gets narrower than a pixel but fainter instead, so it does not crawl. `LASER_ROW` says what a laser is told by: where it stands and its power, its colour and its size, then its points, how far in it dips now (`breathing`) and how it is turned now. */
import { f } from '../math/wgsl-values.ts';

export const LASER_FIGURE = { line: 0.0055, glow: 0.05, glows: 0.05, strands: 2, steps: 132, breathes: 0.22, past: 1.04 } as const;
export const LASER_ROW = { vectors: 3 } as const;

const L = LASER_FIGURE;

export const breathing = (inner: number, moment: number): number => Math.max(0.05, Math.min(0.95, inner * (1 + L.breathes * Math.sin(moment))));

export const LASER_FIGURE_WGSL = `
struct Laser {
  source: vec4f,
  tint: vec4f,
  habit: vec4f,
}

fn laserTurn(laser: Laser, round: f32) -> vec2f {
  let turn = laser.habit.x * (round - laser.habit.z);
  return vec2f(cos(turn), sin(turn));
}

fn laserReach(laser: Laser, turn: vec2f, strand: i32) -> vec2f {
  let side = select(turn, -turn, strand == 1);
  let dips = laser.habit.y;
  return laser.tint.w * vec2f(mix(dips, 1.0, 0.5 + 0.5 * side.x), -(1.0 - dips) * 0.5 * laser.habit.x * side.y);
}

fn laserOn(laser: Laser, middle: vec3f, at: vec3f, pixel: f32) -> f32 {
  let falls = laser.source.y - at.y;
  if (falls <= 0.02) {
    return 0.0;
  }
  let grows = (laser.source.y - middle.y) / falls;
  let met = laser.source.xz + (at.xz - laser.source.xz) * grows - middle.xz;
  let out = length(met);
  if (out > laser.tint.w + ${f(L.glow * 3)}) {
    return 0.0;
  }
  let turn = laserTurn(laser, atan2(met.y, met.x));
  let soft = max(${f(L.line)}, pixel * min(grows, 8.0) * 0.8);
  var shone = 0.0;
  for (var strand = 0; strand < ${L.strands}; strand++) {
    let reach = laserReach(laser, turn, strand);
    let slant = reach.y / max(out, 0.06);
    let off = abs(out - reach.x) / sqrt(1.0 + slant * slant);
    shone += exp(-off * off / (soft * soft)) * ${f(L.line)} / soft + ${f(L.glows)} * exp(-off / ${f(L.glow)});
  }
  return shone * laser.source.w;
}

fn beamCorner(laser: Laser, middle: vec3f, vertex: u32, strand: i32) -> vec4f {
  let corner = vertex % 3u;
  if (corner == 0u) {
    return vec4f(laser.source.xyz, 0.0);
  }
  let round = f32(vertex / 3u + corner - 1u) * ${f((2 * Math.PI) / L.steps)};
  let reach = laserReach(laser, laserTurn(laser, round), strand).x;
  let met = vec3f(middle.x + reach * cos(round), middle.y, middle.z + reach * sin(round));
  return vec4f(mix(laser.source.xyz, met, ${f(L.past)}), 1.0);
}
`;
