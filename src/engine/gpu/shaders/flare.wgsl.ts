/** @central The sun's flare in the lens: a streak and a soft ring around the sun and a row of ghosts mirrored through the middle of the screen. It is drawn with the sun shafts, only while the sun's own disc is in view. Several points of that disc are looked at, so leaves passing over the sun make the flare glimmer instead of blinking. */
export const FLARE = {
  strength: 0.5,
  streakLength: 0.34,
  streakThin: 0.012,
  streakShare: 0.5,
  ringRadius: 0.21,
  ringWidth: 0.018,
  ringShare: 0.1,
  ghosts: [
    { along: -0.35, radius: 0.045, tint: [1.0, 0.72, 0.42], share: 0.3 },
    { along: -0.7, radius: 0.085, tint: [0.55, 0.85, 1.0], share: 0.16 },
    { along: -1.15, radius: 0.03, tint: [1.0, 0.55, 0.7], share: 0.28 },
    { along: -1.6, radius: 0.13, tint: [0.7, 0.6, 1.0], share: 0.1 },
    { along: 0.45, radius: 0.025, tint: [0.75, 1.0, 0.8], share: 0.22 },
  ],
  hiddenBelow: 0.6,
  shownAbove: 4,
  discPoints: 16,
  discRadius: 0.007,
} as const;

const f = (value: number): string => value.toFixed(4);
const ghost = (each: (typeof FLARE.ghosts)[number]): string => `vec4f(${each.tint.map((channel) => f(channel * each.share)).join(', ')}, ${f(each.along)})`;

export const FLARE_WGSL = `
const FLARE_GHOSTS = array<vec4f, ${FLARE.ghosts.length}>(${FLARE.ghosts.map(ghost).join(', ')});
const FLARE_RADII = array<f32, ${FLARE.ghosts.length}>(${FLARE.ghosts.map((each) => f(each.radius)).join(', ')});

fn flareShown(sunBrightness: f32) -> f32 {
  return smoothstep(${f(FLARE.hiddenBelow)}, ${f(FLARE.shownAbove)}, sunBrightness);
}

fn flareLight(uv: vec2f, sunUv: vec2f, aspect: f32) -> vec3f {
  let wide = vec2f(aspect, 1.0);
  let fromSun = (uv - sunUv) * wide;
  let streak = exp(-abs(fromSun.y) / ${f(FLARE.streakThin)}) * exp(-abs(fromSun.x) / ${f(FLARE.streakLength)}) * ${f(FLARE.streakShare)};
  let offRing = (length(fromSun) - ${f(FLARE.ringRadius)}) / ${f(FLARE.ringWidth)};
  let ring = exp(-offRing * offRing) * ${f(FLARE.ringShare)};
  var light = vec3f(1.0, 0.93, 0.82) * (streak + ring);
  let axis = sunUv - vec2f(0.5);
  for (var index = 0; index < ${FLARE.ghosts.length}; index++) {
    let centre = vec2f(0.5) + axis * FLARE_GHOSTS[index].a;
    let away = length((uv - centre) * wide) / FLARE_RADII[index];
    light += FLARE_GHOSTS[index].rgb * (1.0 - smoothstep(0.75, 1.0, away)) * (0.35 + 0.65 * away * away);
  }
  return light * ${f(FLARE.strength)};
}
`;
