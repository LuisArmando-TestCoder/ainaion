/** @central The wax in a lava lamp. Warm lumps leave the pool at the foot, climb, rest under the cap, cool and sink, each at a pace of its own and worked out from the time alone; where two come close their skins flow together. `waxOutside` says how far a point in the glass is from the nearest wax and which way its skin looks, `waxSeen` follows a line of sight through the glass until it meets some, and gives how hot it is there and how it is turned to the eye, or how near it passed. Where a pixel is as wide as a lump the caller takes `LAVA_WAX.mean`. */
import { f, vec3 } from '../math/wgsl-values.ts';

export const LAVA_WAX = {
  lumps: [{ size: 0.03, pace: 0.031, aside: 0.008 }, { size: 0.024, pace: 0.043, aside: 0.016 }, { size: 0.019, pace: 0.037, aside: 0.02 }, { size: 0.014, pace: 0.058, aside: 0.018 }, { size: 0.021, pace: 0.026, aside: 0.012 }],
  pool: { at: 0.088, size: 0.045 }, cap: { at: 0.428, size: 0.021 },
  from: 0.13, to: 0.385, joins: 110, steps: 13, long: 0.17, mean: 0.55, cools: 0.16,
} as const;

const W = LAVA_WAX;

export const LAVA_WAX_WGSL = `
const LUMPS = array<vec3f, ${W.lumps.length}>(${W.lumps.map(({ size, pace, aside }) => vec3([size, pace, aside])).join(', ')});

struct Wax {
  outside: f32,
  normal: vec3f,
}

struct WaxSeen {
  met: f32,
  heat: f32,
  facing: f32,
  passed: f32,
}

fn lumpOfWax(nth: i32, seconds: f32, own: f32) -> vec4f {
  let lump = LUMPS[nth];
  let turn = (seconds * lump.y + own * 7.0 + f32(nth) * 0.37) * ${f(2 * Math.PI)};
  let climbs = 0.5 - 0.5 * cos(turn + 0.45 * sin(turn));
  let sways = turn * 0.7 + f32(nth) * 2.4;
  return vec4f(cos(sways) * lump.z, mix(${f(W.from)}, ${f(W.to)}, climbs), sin(sways) * lump.z, lump.x * (1.08 - 0.32 * climbs));
}

fn joinedWax(wax: vec4f, at: vec3f, lump: vec4f, squashed: f32) -> vec4f {
  let away = (at - lump.xyz) * vec3f(1.0, squashed, 1.0);
  let far = max(length(away), 1e-4);
  let share = exp(-${f(W.joins)} * (far - lump.w));
  return wax + vec4f(away / far, 1.0) * share;
}

fn waxOutside(at: vec3f, lumps: array<vec4f, ${W.lumps.length}>) -> Wax {
  var wax = joinedWax(vec4f(0.0), at, vec4f(0.0, ${f(W.pool.at)}, 0.0, ${f(W.pool.size)}), 1.5);
  wax = joinedWax(wax, at, vec4f(0.0, ${f(W.cap.at)}, 0.0, ${f(W.cap.size)}), 1.2);
  for (var nth = 0; nth < ${W.lumps.length}; nth++) {
    wax = joinedWax(wax, at, lumps[nth], 0.85);
  }
  return Wax(-log(max(wax.w, 1e-30)) / ${f(W.joins)}, normalize(wax.xyz + vec3f(0.0, 1e-6, 0.0)));
}

fn waxSeen(enters: vec3f, way: vec3f, inGlass: f32, seconds: f32, own: f32) -> WaxSeen {
  var lumps: array<vec4f, ${W.lumps.length}>;
  for (var nth = 0; nth < ${W.lumps.length}; nth++) {
    lumps[nth] = lumpOfWax(nth, seconds, own);
  }
  var gone = 0.0;
  var passed = 1.0;
  for (var step = 0; step < ${W.steps}; step++) {
    let at = enters + way * gone;
    let wax = waxOutside(at, lumps);
    passed = min(passed, wax.outside);
    if (wax.outside < 0.0012) {
      return WaxSeen(1.0, exp(-max(at.y - ${f(W.from - 0.03)}, 0.0) / ${f(W.cools)}), max(dot(wax.normal, -way), 0.0), 0.0);
    }
    gone += max(wax.outside * 0.9, 0.002);
    if (gone > inGlass) {
      break;
    }
  }
  return WaxSeen(0.0, 0.0, 0.0, max(passed, 0.0));
}
`;
