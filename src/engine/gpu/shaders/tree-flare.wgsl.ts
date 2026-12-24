/** @central The flare of the tree of light in the lens, as its storm grows: a white core, turning rays split into their colours and a rainbow ring around its heart. Nothing is drawn while the storm is calm. */
export const TREE_FLARE = {
  strength: 3.4,
  coreReach: 0.09,
  coreShare: 0.8,
  raysReach: 0.42,
  raySplit: 0.05,
  turnsPerSecond: 0.02,
  ringRadius: 0.3,
  ringWidth: 0.03,
  ringSplit: 0.028,
  ringShare: 0.28,
  beats: 0.25,
} as const;

const f = (value: number): string => value.toFixed(4);

export const TREE_FLARE_WGSL = `
fn rayComb(angle: f32, seconds: f32) -> f32 {
  let slow = sin(angle * 5.0 + seconds * 0.31) * sin(angle * 9.0 - seconds * 0.47);
  let fine = sin(angle * 23.0 + seconds * 1.1) * sin(angle * 31.0 - seconds * 0.7);
  return pow(max(0.5 + 0.35 * slow + 0.3 * fine, 0.0), 3.0);
}

fn treeFlare(uv: vec2f, tree: vec4f, aspect: f32) -> vec3f {
  if (tree.z <= 0.001) {
    return vec3f(0.0);
  }
  let away = (uv - tree.xy) * vec2f(aspect, 1.0);
  let far = length(away);
  let turned = atan2(away.y, away.x) + tree.w * ${f(TREE_FLARE.turnsPerSecond * 2 * Math.PI)};
  let reach = ${f(TREE_FLARE.raysReach)} * (0.45 + tree.z);
  let beat = 1.0 + ${f(TREE_FLARE.beats)} * tree.z * sin(tree.w * 9.0) * sin(tree.w * 5.3);
  var light = vec3f(exp(-far / (${f(TREE_FLARE.coreReach)} * (0.4 + tree.z))) * tree.z * ${f(TREE_FLARE.coreShare)});
  for (var channel = 0; channel < 3; channel++) {
    let shift = f32(channel - 1);
    let ray = rayComb(turned + shift * ${f(TREE_FLARE.raySplit)}, tree.w) * exp(-far / reach);
    let offRing = (far - ${f(TREE_FLARE.ringRadius)} * (0.7 + 0.6 * tree.z) - shift * ${f(TREE_FLARE.ringSplit)}) / ${f(TREE_FLARE.ringWidth)};
    light[channel] += ray + exp(-offRing * offRing) * ${f(TREE_FLARE.ringShare)};
  }
  return light * tree.z * beat * ${f(TREE_FLARE.strength)};
}
`;
