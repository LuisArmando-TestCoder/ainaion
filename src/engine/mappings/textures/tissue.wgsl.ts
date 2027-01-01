/** @central How a thin living sheet goes on showing more, however close the lens comes: a petal, a leaf, the skin of a stem, the heart of a flower. It follows the contract of every layered texture (heeds.ts): a list of bands from coarse to fine, each a formula, each a shade of those above it, each gone into its own mean before a pixel is too wide for it. What is special about a living sheet is how it grows. Its veins belong to the sheet, so their size is a `share` of its length, and a large leaf has as many as a small one; its cells belong to the metre, so a large leaf only has more of them. `stands` is how high a band rises for each metre of its own width, so a slope stays what it is at any size. `rib` is the one thick vein in the middle, `branches` leave it on both sides, `fan` spreads from the foot and forks as the sheet widens, `net` are the walls between cells, `domes` the cells themselves, `florets` the little flowers of a heart in the spiral of a sunflower, and `mottles` clouds without an edge. A sheet is told only where a spot lies on it in metres, aside from its middle and along from its foot (for a heart: from its crown), how long and wide it is, a `chance` of its own, and how `vivid` its veins are, so flowers and trees of any world can use it. A sheet too far away to show its coarsest band costs one comparison. `sheetOf` measures the pixel itself and wants to be called before any branch; whoever measured already fills in `across` and `down` of a `Sheet`. It needs no texture and nothing bound. */
import type { Vec3 } from '../../math/vec3.ts';
import { f } from '../../math/wgsl-values.ts';
import { type Heed, layerLinesWgsl } from './heeds.ts';
import { SEEN_FROM_AFAR } from './seen-from-afar.wgsl.ts';
import { GROWN_WGSL, meanOfHair, THREADS_WGSL } from './material-grammar.wgsl.ts';

interface TissueLayer {
  readonly name: string;
  readonly like: string;
  readonly stands: number;
  readonly shades: number;
  readonly tints: Vec3;
  readonly heeds?: readonly Heed[];
}

interface Rib extends TissueLayer {
  readonly made: 'rib';
  readonly share: number;
}

interface Branches extends TissueLayer {
  readonly made: 'branches';
  readonly share: number;
  readonly crisp: number;
  readonly leans: number;
  readonly curls: number;
}

interface Fan extends TissueLayer {
  readonly made: 'fan';
  readonly many: number;
  readonly crisp: number;
  readonly foot: number;
}

interface Cells extends TissueLayer {
  readonly made: 'net' | 'domes';
  readonly metres: number;
  readonly longer: number;
}

interface Florets extends TissueLayer {
  readonly made: 'florets';
  readonly share: number;
}

interface Mottles extends TissueLayer {
  readonly made: 'mottles';
  readonly share: number;
}

export type TissueBand = Rib | Branches | Fan | Cells | Florets | Mottles;
export type Tissue = readonly TissueBand[];

export const TISSUE_MEANS = { rib: 0, net: 0.285, domes: 0.626, florets: 0.46, mottles: 0.5 } as const;
export const TISSUE = { wall: 0.28, domeWide: 0.72, ribNarrows: 0.8, wavers: 0.05, floretWide: 1.05, strays: [0.34, 0.2], strayEvery: [1.13, 2.71], fades: 0.8 } as const;

const PHI = (1 + Math.sqrt(5)) / 2;
const M = TISSUE_MEANS;
const number = (value: number): string => value.toFixed(6);

export const TISSUE_SHAPES_WGSL = `
struct Sheet {
  at: vec2f,
  across: vec2f,
  down: vec2f,
  long: f32,
  wide: f32,
  chance: f32,
  vivid: f32,
}

struct Cell {
  first: vec2f,
  second: vec2f,
}

fn sheetOf(at: vec2f, size: vec2f, chance: f32, vivid: f32) -> Sheet {
  return Sheet(at, dpdx(at), dpdy(at), max(size.x, 1e-5), max(size.y, 1e-5), chance, vivid);
}

fn sheetTurned(sheet: Sheet, toward: vec2f, size: vec2f) -> Sheet {
  let turn = mat2x2f(toward.y, toward.x, -toward.x, toward.y);
  return Sheet(turn * sheet.at, turn * sheet.across, turn * sheet.down, size.x, size.y, sheet.chance, sheet.vivid);
}

fn widthOfPixel(sheet: Sheet) -> f32 {
  return max(length(sheet.across), length(sheet.down));
}

fn overPixel(sheet: Sheet, slope: vec2f) -> vec2f {
  return vec2f(dot(slope, sheet.across), dot(slope, sheet.down));
}

fn tissueDice(cell: vec2f, salt: f32) -> vec2f {
  var h = vec2u(bitcast<u32>(i32(cell.x)), bitcast<u32>(i32(cell.y) + i32(salt * 4096.0) * 7919));
  h = h * 1664525u + 1013904223u;
  h.x += h.y * 1664525u;
  h.y += h.x * 1664525u;
  h = h ^ (h >> vec2u(16u));
  h.x += h.y * 1664525u;
  h.y += h.x * 1664525u;
  return vec2f((h ^ (h >> vec2u(16u))) >> vec2u(8u)) / 16777216.0;
}

fn veined(sheet: Sheet, phase: f32, runs: vec2f, crisp: f32, mean: f32) -> vec3f {
  let goes = overPixel(sheet, runs);
  let shown = stillSeen(min(1.0, 2.0 / crisp), length(goes));
  if (shown <= 0.0) {
    return vec3f(0.0);
  }
  let turn = phase * ${f(2 * Math.PI)};
  let high = max(0.5 + 0.5 * cos(turn), 1e-6);
  let falls = -${f(Math.PI)} * crisp * pow(high, crisp - 1.0) * sin(turn);
  return vec3f(pow(high, crisp) - mean, goes * falls) * shown;
}

fn ribbed(sheet: Sheet, metres: f32) -> vec3f {
  let wide = metres * (1.0 - ${f(TISSUE.ribNarrows)} * clamp(sheet.at.y / sheet.long, 0.0, 1.0));
  let shown = stillSeen(wide, widthOfPixel(sheet));
  let off = sheet.at.x / wide;
  let under = max(1.0 - off * off, 0.0);
  return vec3f(under * under, overPixel(sheet, vec2f(-4.0 * off * under / wide, 0.0))) * shown;
}

fn branched(sheet: Sheet, metres: f32, crisp: f32, mean: f32, leans: f32, curls: f32) -> vec3f {
  let side = select(-1.0, 1.0, sheet.at.x >= 0.0);
  let out = abs(sheet.at.x);
  let bent = curls / sheet.wide;
  let even = (sheet.at.y - out * (leans + bent * out)) / metres + side * 0.2 + sheet.chance;
  let strays = vec2f(${TISSUE.strays.map(f).join(', ')});
  let often = vec2f(${TISSUE.strayEvery.map(f).join(', ')});
  let turns = even * often + side * sheet.chance * vec2f(31.0, 57.0);
  let phase = even + dot(strays, sin(turns));
  let hastens = 1.0 + dot(strays * often, cos(turns));
  let rimward = clamp(2.0 * out / sheet.wide, 0.0, 1.0);
  return veined(sheet, phase, vec2f(-side * (leans + 2.0 * bent * out), 1.0) * hastens / metres, crisp, mean) * (1.0 - ${f(TISSUE.fades)} * rimward * rimward);
}

fn fanned(sheet: Sheet, many: f32, crisp: f32, mean: f32, foot: f32) -> vec3f {
  let along = clamp(sheet.at.y / sheet.long, 0.0, 1.0);
  let opens = foot + (1.0 - foot) * along;
  let wavers = ${f(TISSUE.wavers)} * sin(along * 9.0 + sheet.chance * 40.0);
  let aside = sheet.at.x / (sheet.wide * opens);
  let runs = vec2f(1.0, -aside * sheet.wide * (1.0 - foot) / sheet.long) / (sheet.wide * opens);
  let forks = log2(opens / foot);
  let often = many * exp2(floor(forks) - ceil(-log2(foot)));
  let coarse = veined(sheet, aside * often + wavers, runs * often, crisp, mean);
  let forked = veined(sheet, 2.0 * (aside * often + wavers), 2.0 * runs * often, crisp, mean);
  return mix(coarse, forked, smoothstep(0.0, 1.0, fract(forks)));
}

fn cellAt(place: vec2f, salt: f32) -> Cell {
  let home = floor(place);
  let within = place - home;
  var cell = Cell(vec2f(8.0), vec2f(8.0));
  for (var index = 0; index < 9; index++) {
    let next = vec2f(f32(index % 3 - 1), f32(index / 3 - 1));
    let away = within - next - 0.15 - 0.7 * tissueDice(home + next, salt);
    let far = dot(away, away);
    if (far < dot(cell.first, cell.first)) {
      cell = Cell(away, cell.first);
    } else if (far < dot(cell.second, cell.second)) {
      cell.second = away;
    }
  }
  return cell;
}

fn walled(sheet: Sheet, metres: f32, longer: f32) -> vec3f {
  let shown = stillSeen(metres, widthOfPixel(sheet));
  if (shown <= 0.0) {
    return vec3f(0.0);
  }
  let often = vec2f(1.0, 1.0 / longer) / metres;
  let cell = cellAt(sheet.at * often, sheet.chance);
  let near = max(length(cell.first), 1e-4);
  let next = max(length(cell.second), 1e-4);
  let inside = clamp((next - near) / ${f(TISSUE.wall)}, 0.0, 1.0);
  let wall = 1.0 - inside * inside * (3.0 - 2.0 * inside);
  let falls = -6.0 * inside * (1.0 - inside) / ${f(TISSUE.wall)};
  return vec3f(wall - ${f(M.net)}, overPixel(sheet, (cell.second / next - cell.first / near) * falls * often)) * shown;
}

fn domed(sheet: Sheet, metres: f32, longer: f32) -> vec3f {
  let shown = stillSeen(metres, widthOfPixel(sheet));
  if (shown <= 0.0) {
    return vec3f(0.0);
  }
  let often = vec2f(1.0, 1.0 / longer) / metres;
  let off = cellAt(sheet.at * often, sheet.chance).first / ${f(TISSUE.domeWide)};
  let high = max(1.0 - dot(off, off), 0.0);
  let slope = select(vec2f(0.0), off * (-2.0 / ${f(TISSUE.domeWide)}) * often, high > 0.0);
  return vec3f(high - ${f(M.domes)}, overPixel(sheet, slope)) * shown;
}

fn floretNearest(at: vec2f, apart: f32) -> vec3f {
  let place = at / apart;
  let rank = max(dot(place, place), 1e-3);
  let turn = atan2(place.y, place.x);
  let zone = max(2.0, floor(log(rank * ${f(4 * Math.PI * Math.sqrt(5))}) / ${f(2 * Math.log(PHI))}));
  let power = pow(${f(PHI)}, zone) / ${f(Math.sqrt(5))};
  let steps = vec2f(round(power), round(power * ${f(PHI)}));
  let turns = ${f(2 * Math.PI)} * (steps * ${number(PHI - 1)} - round(steps * ${number(PHI - 1)}));
  let area = turns.x * steps.y - turns.y * steps.x;
  let corner = floor(vec2f(turn * steps.y - turns.y * rank, turns.x * rank - turn * steps.x) / area);
  var found = vec3f(8.0, 8.0, 0.0);
  for (var index = 0u; index < 4u; index++) {
    let which = dot(steps, corner + vec2f(f32(index % 2u), f32(index / 2u)));
    if (which < 0.0) {
      continue;
    }
    let angle = ${f(2 * Math.PI)} * fract(which * ${number(PHI - 1)});
    let away = place - sqrt(which) * vec2f(cos(angle), sin(angle));
    if (dot(away, away) < dot(found.xy, found.xy)) {
      found = vec3f(away, which);
    }
  }
  return found;
}

fn floreted(sheet: Sheet, metres: f32) -> vec3f {
  let shown = stillSeen(metres, widthOfPixel(sheet));
  if (shown <= 0.0) {
    return vec3f(0.0);
  }
  let floret = floretNearest(sheet.at, metres * 0.5);
  let off = floret.xy / ${f(TISSUE.floretWide)};
  let out = min(dot(off, off), 1.0);
  let opens = smoothstep(0.15, 0.8, 2.0 * length(sheet.at) / sheet.wide);
  let mouth = 0.75 * opens * exp(-9.0 * out);
  let slope = select(vec2f(0.0), (-1.0 + 9.0 * mouth) * 2.0 * off / (${f(TISSUE.floretWide * 0.5)} * metres), out < 1.0);
  return vec3f(1.0 - out - mouth - ${f(M.florets)}, overPixel(sheet, slope)) * shown;
}

fn mottled(sheet: Sheet, metres: f32) -> vec3f {
  let shown = stillSeen(metres, widthOfPixel(sheet));
  if (shown <= 0.0) {
    return vec3f(0.0);
  }
  let place = sheet.at / metres + sheet.chance * 61.0;
  let home = floor(place);
  let t = place - home;
  let s = t * t * (3.0 - 2.0 * t);
  let goes = 6.0 * t * (1.0 - t);
  let a = tissueDice(home, 0.3).x;
  let b = tissueDice(home + vec2f(1.0, 0.0), 0.3).x;
  let c = tissueDice(home + vec2f(0.0, 1.0), 0.3).x;
  let d = tissueDice(home + 1.0, 0.3).x;
  let slope = goes * vec2f(mix(b - a, d - c, s.y), mix(c - a, d - b, s.x)) / metres;
  return vec3f(mix(mix(a, b, s.x), mix(c, d, s.x), s.y) - ${f(M.mottles)}, overPixel(sheet, slope)) * shown;
}
`;

export const TISSUE_WGSL = `
${THREADS_WGSL}
${GROWN_WGSL}
${TISSUE_SHAPES_WGSL}`;

interface Shaped {
  readonly size: string;
  readonly drawn: string;
  readonly isVein: boolean;
}

const shapeOf = (band: TissueBand): Shaped => {
  switch (band.made) {
    case 'fan': return { size: `(sheet.wide / ${f(band.many)})`, drawn: `fanned(sheet, ${f(band.many)}, ${f(band.crisp)}, ${f(meanOfHair(band.crisp))}, ${f(band.foot)})`, isVein: true };
    case 'net':
    case 'domes': return { size: number(band.metres), drawn: `${band.made === 'net' ? 'walled' : 'domed'}(sheet, ${number(band.metres)}, ${f(band.longer)})`, isVein: false };
    default: {
      const size = `(sheet.long * ${number(band.share)})`;
      if (band.made === 'rib') return { size, drawn: `ribbed(sheet, ${size})`, isVein: true };
      if (band.made === 'branches') return { size, drawn: `branched(sheet, ${size}, ${f(band.crisp)}, ${f(meanOfHair(band.crisp))}, ${f(band.leans)}, ${f(band.curls)})`, isVein: true };
      return { size, drawn: `${band.made === 'florets' ? 'floreted' : 'mottled'}(sheet, ${size})`, isVein: false };
    }
  }
};

export const tissueWgsl = (name: string, tissue: Tissue): string => {
  const lines = tissue.flatMap((band, index) => {
    const { size, drawn, isVein } = shapeOf(band);
    const { shades, tints, stands, heeds } = band;
    const shown = isVein ? `vec3f(sheet.vivid, 1.0, 1.0) * ${drawn}` : drawn;
    const heard = { name: band.name, stands: `${f(stands)} * ${size}`, tones: tints.map((tint) => tint + shades) as unknown as Vec3, heeds };
    return layerLinesWgsl(heard, shown, tissue.slice(0, index).map((each) => each.name));
  });
  const widest = [...new Set(tissue.map((band) => shapeOf(band).size))].reduce((one, other) => `max(${one}, ${other})`);
  return `
fn ${name}(sheet: Sheet) -> Grown {
  var grown = Grown(vec3f(1.0), vec2f(0.0));
  if (widthOfPixel(sheet) > ${f(SEEN_FROM_AFAR.until[1])} * ${widest}) {
    return grown;
  }
  ${lines.join('\n  ')}
  return grown;
}
`;
};
