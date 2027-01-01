/** @central Cells that wander, the one shape behind the holes of foam, its bubbles and the net of light on a bed. Each cell has a middle that swings about its place, and a spot learns how far it lies from the nearest middle (`near`), how much farther the next one is (`wall`, nought on the border between two cells), which way that middle lies and a share of its own for the cell (`kind`). Borders make nets and lace, middles make bubbles. `wallFor` gives how wide a border must be drawn for it to cover a given share of the surface, so a lace of holes covers, close by, just as much as the even white it melts into from afar. Cells begin anew after as many as `many` says, so they lie without a seam in a pattern that wraps. */
import { f } from '../../math/wgsl-values.ts';

export const WATER_CELLS = { swings: 0.4, wall: [0.29, 0.8] } as const;

const C = WATER_CELLS;

export const wallFor = (share: number): number => C.wall[0] * (-Math.log(1 - Math.min(share, 0.985))) ** C.wall[1];

export const WATER_CELLS_WGSL = `
struct WaterCell { toward: vec2f, near: f32, wall: f32, kind: f32 }

fn wallFor(share: f32) -> f32 {
  return ${f(C.wall[0])} * pow(-log(1.0 - clamp(share, 0.0, 0.985)), ${f(C.wall[1])});
}

fn cellDice(cell: vec2i, many: vec2i, seed: u32) -> vec3f {
  let c = vec2u(((cell % many) + many) % many);
  var h = (c.x * 0x8da6b343u) ^ (c.y * 0xd8163841u) ^ (seed * 0x165667b1u);
  h = (h ^ (h >> 15u)) * 0x7feb352du;
  h = (h ^ (h >> 14u)) * 0x846ca68bu;
  h = h ^ (h >> 16u);
  return vec3f(vec3u(h & 0x3ffu, (h >> 10u) & 0x3ffu, (h >> 20u) & 0x3ffu)) / 1023.0;
}

fn waterCells(p: vec2f, many: vec2i, swings: f32, seed: u32) -> WaterCell {
  let home = floor(p);
  var found = WaterCell(vec2f(0.0), 9.0, 9.0, 0.0);
  for (var i = 0; i < 9; i++) {
    let cell = home + vec2f(f32(i % 3) - 1.0, f32(i / 3) - 1.0);
    let dice = cellDice(vec2i(cell), many, seed);
    let toward = cell + 0.5 + ${f(C.swings)} * sin(${f(2 * Math.PI)} * dice.xy + swings * (0.6 + 0.8 * dice.yz)) - p;
    let away = dot(toward, toward);
    if (away < found.near) {
      found = WaterCell(toward, away, found.near, dice.z);
    } else if (away < found.wall) {
      found.wall = away;
    }
  }
  found.near = sqrt(found.near);
  found.wall = sqrt(found.wall) - found.near;
  return found;
}
`;
