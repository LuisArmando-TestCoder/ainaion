/** @central The years of a tree, for whatever is cut out of its wood. A place is counted from the pith, z along the trunk, so the rings are true shells in the solid wood and not a picture on its face: a log shows circles at its end, a plank sawn past the pith shows flames that close over each other, one sawn through it shows straight lines, and every edge agrees with the faces that meet there. A year begins pale and soft and ends in a dark hard line; that line stands high, since rain and feet take the soft wood first. `tapers` is how much a trunk narrows for each metre, which closes the flames, `bends` how many metres the trunk strays, and `knots` how many metres lie between the boughs that grew out of the pith, round which the years flow. `checks` are the splits of drying wood: each lies in a plane through the pith and opens from the bark inward, so it runs with the grain on every face and points at the heart on a cut end. They are `metres` apart where the wood is `out` metres from the pith, `longer` times as long, and `cut` says how wide beside that. A year is gone before a pixel is as wide as it. It reads the baked `grit` and hash3. */
import { f } from '../../math/wgsl-values.ts';
import { meanOfPlate, PLATE_CUTS } from './plates.wgsl.ts';

export interface RingShape {
  readonly made: 'rings';
  readonly tapers: number;
  readonly bends: number;
  readonly knots: number;
}

export interface CheckShape {
  readonly made: 'checks';
  readonly out: number;
  readonly longer: number;
  readonly cut: number;
}

export const WOOD_CHECKS = { stays: 0.4, along: [0.25, 1.1] } as const;

export const meanOfCheck = (cut: number): number => (1 - meanOfPlate(cut)) * WOOD_CHECKS.stays;

export const WOOD_YEARS = { flowsOver: 60, drawn: 0.13, late: 2.6, ends: 0.9, shows: 0.5, uneven: [[0.31, 0.8], [0.83, 0.3]], knot: { size: [0.005, 0.013], strays: 0.5, parts: 2.4, climbs: 0.35, heart: 1.1 }, salt: 1607 } as const;

const { late, ends, uneven, knot } = WOOD_YEARS;
const STEPS = 512;

const yearAt = (share: number): number => {
  const closing = Math.min(Math.max((share - ends) / (1 - ends), 0), 1);
  return share ** late * (1 - closing * closing * (3 - 2 * closing));
};

export const MEAN_OF_YEAR = Array.from({ length: STEPS }, (_, step) => yearAt((step + 0.5) / STEPS)).reduce((sum, high) => sum + high, 0) / STEPS;

const [[slow, slowBy], [quick, quickBy]] = uneven;
const [LEAST, MOST] = knot.size;

export const RINGS_WGSL = `
struct Bough {
  pushes: f32,
  goes: vec3f,
  core: f32,
}

fn boughNear(at: vec3f, every: f32) -> Bough {
  let cell = floor(at.z / every);
  let h = hash3(vec3i(i32(cell), 3, 7), ${WOOD_YEARS.salt}u);
  let turn = f32(h & 1023u) * ${f((2 * Math.PI) / 1024)};
  let size = mix(${f(LEAST)}, ${f(MOST)}, f32((h >> 10u) & 255u) / 255.0);
  let middle = (cell + 0.5 + (f32((h >> 18u) & 255u) / 255.0 - 0.5) * ${f(knot.strays)}) * every;
  let way = vec2f(cos(turn), sin(turn));
  let out = dot(at.xy, way);
  let aside = dot(at.xy, vec2f(-way.y, way.x));
  let over = (at.z - middle - ${f(knot.climbs)} * out) * 0.6;
  let far = (aside * aside + over * over) / (size * size);
  if (out <= 0.0 || far > 40.0) {
    return Bough(0.0, vec3f(0.0), 0.0);
  }
  let pushes = -${f(knot.parts)} * size * exp(-far * 0.22);
  let falls = -0.44 * pushes / (size * size);
  let goes = vec3f(vec2f(-way.y, way.x) * aside - way * over * ${f(0.6 * knot.climbs)}, over * 0.6) * falls;
  return Bough(pushes, goes, 1.0 - smoothstep(0.55, 1.1, far));
}

fn ringed(spot: Spot, metres: f32, stands: f32, shades: f32, tapers: f32, bends: f32, knots: f32, mean: f32) -> vec3f {
  let from_ = max(length(spot.at.xy), 1e-4);
  let widest = pixelOf(spot.across, spot.down);
  if (stillSeen(${f(LEAST * 4)} + metres * ${f(WOOD_YEARS.shows)}, widest) <= 0.0) {
    return vec3f(0.0);
  }
  let often = 1.0 / (metres * ${f(WOOD_YEARS.flowsOver)});
  let drawn = vec3f(1.0, 1.0, ${f(WOOD_YEARS.drawn)});
  let flow = gritOn(Spot(spot.at * drawn, spot.across, spot.down), often);
  let bough = boughNear(spot.at, knots);
  let climbs = vec3f(spot.at.xy / from_, tapers) + flow.xyz * drawn * (often * bends) + bough.goes;
  let count = (from_ + tapers * spot.at.z + bends * flow.w + bough.pushes) / metres;
  let years = count + ${f(slowBy)} * sin(count * ${f(slow)}) + ${f(quickBy)} * sin(count * ${f(quick)});
  let hastens = 1.0 + ${f(slow * slowBy)} * cos(count * ${f(slow)}) + ${f(quick * quickBy)} * cos(count * ${f(quick)});
  let goes = vec2f(dot(climbs, spot.across), dot(climbs, spot.down)) * hastens / metres;
  let shown = stillSeen(${f(WOOD_YEARS.shows)}, length(goes));
  let share = fract(years);
  let closing = clamp((share - ${f(ends)}) / ${f(1 - ends)}, 0.0, 1.0);
  let left = 1.0 - closing * closing * (3.0 - 2.0 * closing);
  let grown = pow(max(share, 1e-5), ${f(late)});
  let steep = ${f(late)} * grown / max(share, 1e-5) * left - grown * 6.0 * closing * (1.0 - closing) / ${f(1 - ends)};
  let year = vec3f((grown * left - mean) * shades, goes * (steep * stands)) * shown;
  let heart = bough.core * stillSeen(${f(LEAST)}, widest);
  return vec3f(year.x + heart * ${f(knot.heart)} * shades * (0.75 + 0.5 * grown * left), year.yz * (1.0 - 0.5 * heart));
}

fn checked(spot: Spot, metres: f32, stands: f32, shades: f32, out: f32, longer: f32, cut: f32, mean: f32) -> vec3f {
  let far = max(length(spot.at.xy), 1e-3);
  let apart = metres * far / out;
  let shown = stillSeen(apart * min(1.0, cut * ${f(PLATE_CUTS.cutShows)}), pixelOf(spot.across, spot.down));
  if (shown <= 0.0) {
    return vec3f(0.0);
  }
  let way = spot.at.xy / far;
  let round_ = vec2f(-way.y, way.x);
  let often = 1.0 / (metres * ${f(PLATE_CUTS.perBlock)});
  let found = gritOn(Spot(vec3f(way * out, spot.at.z / longer), spot.across, spot.down), often);
  let turns = dot(found.xy, round_);
  let runs = smoothstep(${WOOD_CHECKS.along.map(f).join(', ')}, abs(turns) / max(abs(found.z), 1e-3));
  let steep = found.w / cut;
  let levels = 1.0 / sqrt(1.0 + steep * steep);
  let climbs = vec3f(round_ * turns * out / far, found.z / longer) * (sign(steep) * levels * levels * levels / cut * often * stands);
  return vec3f((mean - (1.0 - abs(steep) * levels) * runs) * shades, vec2f(dot(climbs, spot.across), dot(climbs, spot.down)) * runs) * shown;
}
`;
