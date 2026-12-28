/** @central What lies between the grass and the water of a river: sand that is dry above, damp and dark in a band along the water, and strewn with pebbles that gather in drifts. A recipe names the way to its water in `cover.shore`, in metres from the edge, below 0 in the water; one that names none has no shore. RIVER_SHORE holds the colours and the widths. No straight line is drawn anywhere: the edge of the damp band wanders by `frays` and the water itself thins out over `RIVER_LOOK.melts`. */
export const RIVER_SHORE = {
  reach: 8,
  sand: [[0.3, 0.235, 0.145], [0.4, 0.325, 0.21]],
  damp: { dark: 0.4, from: 0.35, to: 1.7, frays: 0.55, frayMetres: 1.6 },
  pebbles: [{ metres: 0.42, stands: 0.08, share: 0.5 }, { metres: 0.16, stands: 0.03, share: 0.66 }],
  paints: [[0.085, 0.09, 0.095], [0.46, 0.45, 0.42]],
  drifts: { metres: 3.4, nearWater: 0.35, over: 3 },
  sheen: 0.12,
} as const;

const S = RIVER_SHORE;
const f = (value: number): string => value.toFixed(4);
const vector = (values: readonly number[]): string => `vec3f(${values.map(f).join(', ')})`;

const pebblesWgsl = S.pebbles.map(({ metres, stands, share }, size) => `
  if (metresPerPixel < ${f(metres * 0.5)}) {
    let stone = pebbleAt(p / ${f(metres)}, ${650 + size}u);
    let lies = step(1.0 - ${f(share)} * drift, stone.own) * (1.0 - smoothstep(${f(metres * 0.25)}, ${f(metres * 0.5)}, metresPerPixel));
    let round = clamp(1.0 - stone.away * stone.away * ${f(1 / 0.42 ** 2)}, 0.0, 1.0) * lies;
    stands = max(stands, round * ${f(stands)});
    let paint = mix(${vector(S.paints[0])}, ${vector(S.paints[1])}, fract(stone.own * 37.7)) * (0.75 + 0.25 * round);
    color = mix(color * (1.0 - 0.35 * lies * (1.0 - smoothstep(0.42, 0.6, stone.away))), paint, smoothstep(0.0, 0.25, round));
  }`).join('');

export const SHORE_WGSL = `
struct Pebble { away: f32, own: f32 }

fn pebbleAt(p: vec3f, salt: u32) -> Pebble {
  let first = vec3i(floor(p - 0.5));
  var nearest = Pebble(9.0, 0.0);
  for (var corner = 0; corner < 8; corner++) {
    let cell = first + vec3i(corner & 1, (corner >> 1) & 1, corner >> 2);
    let hash = hash3(cell, salt);
    let spot = vec3f(cell) + 0.3 + 0.4 * vec3f(f32(hash & 1023u), f32((hash >> 10u) & 1023u), f32((hash >> 20u) & 1023u)) / 1023.0;
    let away = distance(p, spot);
    if (away < nearest.away) {
      nearest = Pebble(away, f32((hash >> 7u) & 65535u) / 65535.0);
    }
  }
  return nearest;
}

struct Shore { color: vec3f, stands: f32, damp: f32 }

fn shoreAt(p: vec3f, toWater: f32, tone: f32, metresPerPixel: f32) -> Shore {
  let wanders = toWater + ${f(S.damp.frays)} * gradientNoise3(p / ${f(S.damp.frayMetres)}, 652u);
  let damp = 1.0 - smoothstep(${f(S.damp.from)}, ${f(S.damp.to)}, wanders);
  let drift = clamp(0.5 + gradientNoise3(p / ${f(S.drifts.metres)}, 653u) + ${f(S.drifts.nearWater)} * (1.0 - smoothstep(0.0, ${f(S.drifts.over)}, abs(toWater))), 0.0, 1.0);
  var color = mix(${vector(S.sand[0])}, ${vector(S.sand[1])}, clamp(tone + 0.25 * gradientNoise3(p * 2.3, 654u), 0.0, 1.0));
  var stands = 0.0;
${pebblesWgsl}
  return Shore(color * mix(1.0, ${f(S.damp.dark)}, damp), stands, damp);
}
`;
