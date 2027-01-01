/** @central Plates that lie side by side with narrow cuts between them, drawn out along one direction: the bark of a tree, its thin flakes, the fibres in both. The middle of a plate is flat and its rim falls steeply into the cut, which no rounded shape of the grammar can do. A plate is `metres` wide and `longer` times as long along z, the grain of whatever wears it, and a `longer` below one lays the cuts across the grain. `cut` says how wide a cut is beside its plate. It reads the same baked block of `grit` as every other shape, so a band costs one look, and it is gone before a pixel is as wide as its cuts. */
import { f } from '../../math/wgsl-values.ts';

export interface PlateShape {
  readonly made: 'plates';
  readonly longer: number;
  readonly cut: number;
}

export const PLATE_CUTS = { perBlock: 5, spread: 0.36, cutShows: 3 } as const;

const STEPS = 400;
const REACH = 4;

export const meanOfPlate = (cut: number): number => {
  const looks = Array.from({ length: STEPS }, (_, step) => (REACH * (step + 0.5)) / STEPS);
  const weightAt = (away: number): number => Math.exp(-0.5 * away * away);
  const highAt = (away: number): number => {
    const steep = (away * PLATE_CUTS.spread) / cut;
    return steep / Math.sqrt(1 + steep * steep);
  };
  return looks.reduce((sum, away) => sum + highAt(away) * weightAt(away), 0) / looks.reduce((sum, away) => sum + weightAt(away), 0);
};

export const PLATES_WGSL = `
fn plated(spot: Spot, metres: f32, stands: f32, shades: f32, longer: f32, cut: f32, mean: f32) -> vec3f {
  let shown = stillSeen(metres * min(1.0, cut * ${f(PLATE_CUTS.cutShows)}), pixelOf(spot.across, spot.down));
  if (shown <= 0.0) {
    return vec3f(0.0);
  }
  let drawn = vec3f(1.0, 1.0, 1.0 / longer);
  let often = 1.0 / (metres * ${f(PLATE_CUTS.perBlock)});
  let found = gritOn(Spot(spot.at * drawn, spot.across, spot.down), often);
  let steep = found.w / cut;
  let levels = 1.0 / sqrt(1.0 + steep * steep);
  let climbs = found.xyz * drawn * (sign(steep) * levels * levels * levels / cut * often * stands);
  return vec3f((abs(steep) * levels - mean) * shades, dot(climbs, spot.across), dot(climbs, spot.down)) * shown;
}
`;
