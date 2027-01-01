/** @central Foam through its whole life, from the fresh cream of a rapid to the last thread of lace. Whoever asks says how much foam there is at a spot (`share`, from a rapid, a shore, a crest or a wake), and that share is also its age: much of it lies thick and white, since most of its bubbles are far too small to see; as it thins, round holes open in it, large ones first and small ones in the walls between them, until only lace is left. Only there, where it is thin, single bubbles show: clear domes of every size with a bright rim, mostly small, seldom large, and the water is seen through them. Foam is as thick as its share, so it casts a little relief at the rim of every hole. Each stage melts from afar into the share it began with, so a far rapid covers as much as a near one. `frothCarried` lets a current take it along, `frothOnBall` lays it round a planet. It needs WATER_SKIN_WGSL and WATER_CELLS_WGSL. */
import { f } from '../../math/wgsl-values.ts';
import { WATER_SKIN, WATER_WRAPS } from './water-skin.wgsl.ts';

export const FROTH = {
  drifts: { metres: 1.1, swirls: 0.35, by: 0.55 },
  torn: { metres: 0.16, swirls: 0.5, by: 0.016, leans: 0.16 },
  holes: { metres: 0.21, swings: 0.5, soft: 0.5 },
  pores: { metres: 0.047, swings: 0.8, soft: 0.6 },
  lumps: { metres: 0.035, leans: 0.24, shades: 0.12, tears: 0.007 },
  thins: 0.5,
  rims: 0.7,
  bubbles: [{ metres: 0.0085, lives: 1, largest: 0.62 }, { metres: 0.023, lives: 0.34, largest: 0.46 }],
  clear: { inside: 0.22, leans: 0.8, rim: 0.6 },
} as const;

const F = FROTH;
const cells = (metres: number): string => `vec2f(${f(Math.round(WATER_WRAPS / metres))})`;
const laid = (at: string, metres: number, swings: string, seed: number): string => `waterCells((${at}) * ${f(Math.round(WATER_WRAPS / metres) / WATER_WRAPS)}, vec2i(${Math.round(WATER_WRAPS / metres)}), ${swings}, ${seed}u)`;

export const FROTH_WGSL = `
struct Froth { covers: f32, slope: vec2f, tone: f32 }

fn bubbled(into: Froth, cell: WaterCell, lives: f32, largest: f32, thin: f32) -> Froth {
  let wide = largest * (0.35 + 0.65 * fract(cell.kind * 7.0));
  let out = cell.near / wide;
  if (cell.kind > lives || out >= 1.0) {
    return into;
  }
  let rim = smoothstep(${f(F.clear.rim)}, 0.95, out);
  let clear = mix(${f(F.clear.inside)}, 0.85, rim);
  let leans = -cell.toward / wide * ${f(F.clear.leans)};
  return Froth(mix(into.covers, clear, thin), mix(into.slope, leans, thin), mix(into.tone, 0.85 + 0.25 * rim, thin));
}

fn frothed(place: vec2f, share: f32, foot: LevelFoot, seconds: f32) -> Froth {
  if (share <= 0.01) {
    return Froth(0.0, vec2f(0.0), 1.0);
  }
  let wide = max(length(foot.ahead), length(foot.aside));
  let drifts = boiled(place, ${cells(F.drifts.metres)}, seconds * ${f(F.drifts.swirls)}, 401u, foot);
  let body = clamp(share + ${f(F.drifts.by)} * drifts.high * 4.0 * share * (1.0 - share), 0.0, 1.0);
  let holesShown = stillSeen(${f(F.holes.metres * 0.6)}, wide);
  if (holesShown <= 0.0 || body <= 0.01) {
    return Froth(body, vec2f(0.0), 1.0);
  }
  let torn = boiled(place, ${cells(F.torn.metres)}, seconds * ${f(F.torn.swirls)}, 433u, foot);
  let lump = boiled(place, ${cells(F.lumps.metres)}, seconds, 439u, foot);
  let at = place + torn.slope * ${f(F.torn.by)} + lump.slope * ${f(F.lumps.tears)};
  let each = sqrt(body);
  let wall = wallFor(each);
  let hole = ${laid('at', F.holes.metres, `seconds * ${f(F.holes.swings)}`, 911)};
  let holeWall = 1.0 - smoothstep(wall * ${f(1 - F.holes.soft)}, wall * ${f(1 + F.holes.soft)}, hole.wall);
  let holeOpen = max(smoothstep(0.985, 0.93, body), 0.0);
  let laced = mix(1.0, holeWall, holeOpen);
  let poresShown = stillSeen(${f(F.pores.metres * 0.6)}, wide);
  var poreWall = each;
  var rim = vec2f(0.0);
  if (poresShown > 0.0) {
    let pore = ${laid('at', F.pores.metres, `seconds * ${f(F.pores.swings)}`, 917)};
    let drawn = mix(1.0, 1.0 - smoothstep(wall * ${f(1 - F.pores.soft)}, wall * ${f(1 + F.pores.soft)}, pore.wall), holeOpen);
    poreWall = mix(each, drawn, poresShown);
    rim = pore.toward / max(pore.near, 1e-3) * drawn * (1.0 - drawn) * poresShown;
  }
  let lain = mix(body, laced * poreWall, holesShown);
  rim += hole.toward / max(hole.near, 1e-3) * holeWall * (1.0 - holeWall) * holeOpen * holesShown;
  ${F.bubbles.map(({ metres }, which) => `let shown${which} = stillSeen(${f(metres * 0.6)}, wide) * smoothstep(0.03, 0.3, lain) * (1.0 - 0.9 * smoothstep(0.45, 0.95, body * lain));`).join('\n  ')}
  var lies = Froth(lain * mix(1.0, mix(${f(F.thins)}, 1.0, body), shown0), (torn.slope * ${f(F.torn.leans)} + lump.slope * ${f(F.lumps.leans)} * (0.7 + torn.high) - rim * ${f(4 * F.rims)}) * lain, 1.0 + ${f(F.lumps.shades)} * lump.high * lain);
  ${F.bubbles.map(({ metres, lives, largest }, which) => `
  if (shown${which} > 0.01) {
    lies = bubbled(lies, ${laid('place', metres, '0.0', 947 + which)}, ${f(lives)}, ${f(largest)}, shown${which});
  }`).join('')}
  return lies;
}

fn frothCarried(place: vec2f, share: f32, foot: LevelFoot, runs: f32, seconds: f32) -> Froth {
  if (share <= 0.01) {
    return Froth(0.0, vec2f(0.0), 1.0);
  }
  let cycle = seconds / ${f(WATER_SKIN.carriedFor)};
  let goes = vec2f(0.0, runs * ${f(WATER_SKIN.carriedFor)});
  let one = frothed(place - goes * (fract(cycle) - 0.5), share, foot, seconds);
  let two = frothed(place - goes * (fract(cycle + 0.5) - 0.5) + vec2f(3.17, 5.9), share, foot, seconds);
  let turn = smoothstep(0.25, 0.75, abs(2.0 * fract(cycle) - 1.0));
  return Froth(mix(one.covers, two.covers, turn), mix(one.slope, two.slope, turn), mix(one.tone, two.tone, turn));
}

struct BallFroth { covers: f32, slope: vec3f, tone: f32 }

fn frothOnBall(lens: vec3f, fromLens: vec3f, up: vec3f, share: f32, foot: Foot, seconds: f32) -> BallFroth {
  if (share <= 0.01) {
    return BallFroth(0.0, vec3f(0.0), 1.0);
  }
  let at = lens - ${f(WATER_WRAPS)} * floor(lens / ${f(WATER_WRAPS)}) + fromLens;
  let faces = abs(up);
  if (faces.x >= faces.y && faces.x >= faces.z) {
    let lies = frothed(at.yz, share, LevelFoot(foot.ahead.yz, foot.aside.yz), seconds);
    return BallFroth(lies.covers, vec3f(0.0, lies.slope), lies.tone);
  }
  if (faces.y >= faces.z) {
    let lies = frothed(at.zx, share, LevelFoot(foot.ahead.zx, foot.aside.zx), seconds);
    return BallFroth(lies.covers, vec3f(lies.slope.y, 0.0, lies.slope.x), lies.tone);
  }
  let lies = frothed(at.xy, share, LevelFoot(foot.ahead.xy, foot.aside.xy), seconds);
  return BallFroth(lies.covers, vec3f(lies.slope, 0.0), lies.tone);
}
`;
