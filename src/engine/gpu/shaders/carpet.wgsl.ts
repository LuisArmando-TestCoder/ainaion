/** @central A knotted carpet, drawn the way one is: every knot has one colour, so near by each line of the pattern goes in steps. Its border follows its own edge wherever that lies, a dark ground with rosettes between two pale guards, and the field inside has two kinds of medallion by turns, each with a smaller one in it. The wool was dyed in batches, so the ground changes a little from row to row. `carpetAt` is given the spot in metres along and across, and how far it is from the two ends and from the two sides. */
import { f, vec3 } from './wgsl-values.ts';

export const KNOTTED_CARPET = {
  knot: [0.0052, 0.0066],
  selvedge: 0.022,
  guards: [0.055, 0.3],
  guard: 0.011,
  rosette: 0.245,
  lozenge: [0.62, 0.46],
  ivory: [0.5, 0.4, 0.25],
  ink: [0.03, 0.032, 0.05],
  batch: 0.85,
} as const;

const C = KNOTTED_CARPET;
const [INNER, OUTER] = [C.guards[1], C.guards[0]];
const MIDDLE = (INNER + OUTER) / 2;

export const CARPET_WGSL = `
fn rosetteIn(q: vec2f, points: f32, size: f32) -> f32 {
  return length(q) - size * (0.78 + 0.22 * cos(atan2(q.y, q.x) * points));
}

fn carpetAt(spot: vec2f, edges: vec2f, dice: f32, dye: vec3f, wide: f32) -> vec3f {
  let knot = vec2f(${C.knot.map(f).join(', ')});
  let knotted = stillSeen(${f(C.knot[1])}, wide);
  let moved = (floor(spot / knot) + 0.5) * knot - spot;
  let p = spot + moved * step(0.5, knotted);
  let soft = max(wide, 0.0015) * (1.0 - 0.9 * step(0.5, knotted));
  let inward = min(edges.x, edges.y);
  let runs = select(p.x, p.y, edges.x < edges.y);
  let other = mix(dye.bgr * 0.55 + dye * 0.15, ${vec3(C.ink)}, 0.45);
  let batch = 0.86 + 0.28 * grainAt(vec3f(p.x / ${f(C.batch)}, p.y * 0.05, dice * 7.0));
  let guard = min(abs(inward - ${f(OUTER)}), abs(inward - ${f(INNER)})) - ${f(C.guard)};
  let isPale = 1.0 - smoothstep(0.0, soft, guard);
  if (inward < ${f(INNER)}) {
    let cell = floor(runs / ${f(C.rosette)});
    let q = vec2f(runs - (cell + 0.5) * ${f(C.rosette)}, inward - ${f(MIDDLE)});
    let isOdd = fract(cell * 0.5) > 0.25;
    let big = rosetteIn(q, select(8.0, 5.0, isOdd), 0.078);
    let heart = length(q) - 0.026;
    let vine = abs(q.y - 0.045 * sin(runs * ${f((2 * Math.PI) / C.rosette)})) - 0.005;
    var border = mix(other, ${vec3(C.ivory)} * 0.8, 1.0 - smoothstep(0.0, soft, vine));
    border = mix(border, select(dye * 1.25, ${vec3(C.ivory)}, isOdd), 1.0 - smoothstep(0.0, soft, big));
    border = mix(border, select(${vec3(C.ivory)}, dye, isOdd), 1.0 - smoothstep(0.0, soft, heart));
    let hem = mix(${vec3(C.ink)}, border, smoothstep(${f(C.selvedge)}, ${f(C.selvedge)} + soft, inward));
    return mix(hem, ${vec3(C.ivory)}, isPale) * batch;
  }
  let size = vec2f(${C.lozenge.map(f).join(', ')});
  let row = floor(p.x / size.x * 2.0);
  let grid = vec2f(p.x / size.x * 2.0 - row - 0.5, fract(p.y / size.y + 0.5 * (row - 2.0 * floor(row * 0.5))) - 0.5) * vec2f(size.x * 0.5, size.y);
  let isOdd = fract(row * 0.5) > 0.25;
  let lattice = abs(abs(grid.x) / (size.x * 0.25) + abs(grid.y) / (size.y * 0.5) - 1.0) * 0.1 - 0.006;
  let star = select(rosetteIn(grid, 8.0, 0.088), abs(grid.x) * 0.8 + abs(grid.y) - 0.085, isOdd);
  let inner = select(rosetteIn(grid, 4.0, 0.05), max(abs(grid.x), abs(grid.y)) - 0.034, isOdd);
  var field = mix(dye, ${vec3(C.ivory)} * 0.75, 1.0 - smoothstep(0.0, soft, lattice));
  field = mix(field, select(other, ${vec3(C.ivory)}, isOdd), 1.0 - smoothstep(0.0, soft, star));
  field = mix(field, select(${vec3(C.ivory)}, other * 1.6, isOdd), 1.0 - smoothstep(0.0, soft, inner));
  field = mix(field, dye * 1.3, 1.0 - smoothstep(0.0, soft, length(grid) - 0.014));
  let shown = mix(mix(mix(dye, other, 0.2), ${vec3(C.ivory)}, 0.16), field, stillSeen(0.11, wide));
  return mix(shown, ${vec3(C.ivory)}, isPale) * batch;
}
`;
