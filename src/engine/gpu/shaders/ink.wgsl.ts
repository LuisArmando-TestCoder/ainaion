/** @central The outline of the Wendigo's portals: brea that never holds still, in blots that swell, join and part, the same on the left and on the right, like ink pressed in a folded sheet. The farther from the arch, the harder it is for ink to be there, and at the edge of the outline's room it is impossible. Between the blots a thread of ink always follows the arch. */
export const INK_LOOK = {
  blotsPerMetre: 1.9,
  finerBy: 2.6,
  finerShare: 0.26,
  warpsPerMetre: 1.1,
  warpMetres: 0.42,
  changesPerSecond: 0.3,
  sinksPerSecond: 0.05,
  strength: 2.1,
  body: 0.75,
  thinnest: 0.5,
  thins: 7,
  inward: 0.6,
  joins: 4,
  resists: 1.5,
  softness: 0.05,
} as const;

const f = (value: number): string => value.toFixed(3);

export const INK_WGSL = `
fn inkReach(away: f32, room: f32) -> f32 {
  return min(abs(away) / max(room * select(${f(INK_LOOK.inward)}, 1.0, away > 0.0), 1e-4), 0.999);
}

fn inkDepth(local: vec2f, out: f32, seconds: f32) -> f32 {
  let folded = vec2f(abs(local.x), local.y + seconds * ${f(INK_LOOK.sinksPerSecond)});
  let time = seconds * ${f(INK_LOOK.changesPerSecond)};
  let bent = folded * ${f(INK_LOOK.warpsPerMetre)};
  let warp = vec2f(gradientNoise3(vec3f(bent, time), 211u), gradientNoise3(vec3f(bent, time), 212u)) * ${f(INK_LOOK.warpMetres)};
  let blots = (folded + warp) * ${f(INK_LOOK.blotsPerMetre)};
  let flow = gradientNoise3(vec3f(blots, time), 213u) + ${f(INK_LOOK.finerShare)} * gradientNoise3(vec3f(blots * ${f(INK_LOOK.finerBy)}, time * 1.7), 214u);
  let resistance = ${f(INK_LOOK.resists)} * out / (1.0 - out);
  let blot = ${f(INK_LOOK.body)} + ${f(INK_LOOK.strength)} * flow - resistance;
  let thread = ${f(INK_LOOK.thinnest)} - ${f(INK_LOOK.thins)} * out;
  return log(exp(blot * ${f(INK_LOOK.joins)}) + exp(thread * ${f(INK_LOOK.joins)})) / ${f(INK_LOOK.joins)};
}

fn inkCover(depth: f32, out: f32) -> f32 {
  let soft = max(fwidth(depth), ${f(INK_LOOK.softness)});
  return smoothstep(-soft, soft, depth) * (1.0 - smoothstep(0.55, 0.8, out));
}
`;
