/** @central Foam, from a white patch down to the single bubble. Whoever asks says how much foam there is at a spot (`share`, from a rapid, a shore, a crest or a wake) and gets how it lies there: the share becomes a net of white threads that closes as there is more of it, and close by each thread is a raft of bubbles, each a small dome that leans the light. The bubbles crowd where the net is thick, and the thinnest threads are single rows of them. From afar every stage melts into the one above, so a far rapid covers as much as a near one. `frothCarried` lets a current take it along, `frothOnBall` lays it round a planet. It needs WATER_SKIN_WGSL. */
import { f } from '../../math/wgsl-values.ts';
import { WATER_SKIN, WATER_WRAPS } from './water-skin.wgsl.ts';

export const FROTH = {
  net: { metres: 0.42, swirls: 0.5, by: 1.5 },
  threads: { metres: 0.09, swirls: 0.9, by: 1.3 },
  edge: 0.3,
  bubbles: { metres: 0.009, domes: 0.75, gaps: 0.35, least: 0.45 },
} as const;

const F = FROTH;
const cells = (metres: number): string => `vec2f(${f(Math.round(WATER_WRAPS / metres))})`;

export const FROTH_WGSL = `
struct Froth { covers: f32, slope: vec2f, tone: f32 }

fn bubblesAt(at: vec2f, shown: f32) -> vec4f {
  let p = at / ${f(F.bubbles.metres)};
  let cell = floor(p);
  var nearest = vec3f(0.0, 0.0, 9.0);
  for (var i = 0; i < 9; i++) {
    let c = cell + vec2f(f32(i % 3) - 1.0, f32(i / 3) - 1.0);
    let way = boilWay(vec2i(c), vec2i(${Math.round(WATER_WRAPS / F.bubbles.metres)}), 911u, 0.0);
    let size = 0.55 + 0.45 * way.y * way.x;
    let off = (p - c - 0.5 - 0.32 * way) / size;
    let apart = dot(off, off);
    if (apart < nearest.z) {
      nearest = vec3f(off, apart);
    }
  }
  let round = clamp(nearest.z * 2.2, 0.0, 1.0);
  return vec4f(nearest.xy * ${f(F.bubbles.domes)} * (1.0 - round * 0.4), round, 1.0) * shown;
}

fn frothed(place: vec2f, share: f32, foot: LevelFoot, seconds: f32) -> Froth {
  if (share <= 0.01) {
    return Froth(0.0, vec2f(0.0), 1.0);
  }
  let net = boiled(place, ${cells(F.net.metres)}, seconds * ${f(F.net.swirls)}, 401u, foot);
  let threads = boiled(place + net.slope * ${f(F.net.metres * 0.2)}, ${cells(F.threads.metres)}, seconds * ${f(F.threads.swirls)}, 433u, foot);
  let knots = ${f(F.net.by)} * (0.4 * net.shown - abs(net.high)) + ${f(F.threads.by)} * (0.4 * threads.shown - abs(threads.high));
  let lies = share * (1.0 + ${f(F.edge)}) - 0.5 + (1.0 - share) * 0.6 * knots;
  let laced = smoothstep(${f(-F.edge)}, ${f(F.edge)}, lies);
  let whole = mix(share, laced * smoothstep(0.0, 0.12, share), max(net.shown, threads.shown));
  let shown = stillSeen(${f(F.bubbles.metres)}, max(length(foot.ahead), length(foot.aside)));
  if (shown <= 0.0 || whole <= 0.01) {
    return Froth(whole, vec2f(0.0), 1.0);
  }
  let bubble = bubblesAt(place, shown);
  let gap = bubble.z * (1.0 - whole);
  return Froth(whole * (1.0 - gap * (1.0 - ${f(F.bubbles.least)})), bubble.xy, 1.0 - ${f(F.bubbles.gaps)} * bubble.z * bubble.z);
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
