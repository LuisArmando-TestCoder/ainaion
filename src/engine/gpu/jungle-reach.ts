/** @central How far each plant of the jungle reaches from where it stands, read from its grown body and its own row: how it bends to the ground, leans out of its clump and gives way to the wind. The jungle is judged by these balls, so a crown that grows wider can never vanish while part of it still shows. */
import type { Vec3 } from '../math/vec3.ts';
import { type UprightBall, uprightBall } from '../mesh/measured.ts';
import { JUNGLE_ROW_FLOATS, type JungleRun } from '../mesh/roots/jungle-sown.ts';
import { JUNGLE_MATTER, JUNGLE_VERTEX_FLOATS, MATTER_STEP, type PlantBody } from '../mesh/roots/plant-body.ts';
import { JUNGLE_LOOK } from './shaders/jungle.wgsl.ts';
import { JUNGLE_STANDS } from './shaders/jungle-stands.wgsl.ts';

const ROW = { size: 4, leans: 10, lies: 12 } as const;
const OUT = 3;
const VERTEX_BYTES = JUNGLE_VERTEX_FLOATS * 4;
const PAINT_AT = 28;
const GIVES = 1.1;

export interface PlantReach {
  readonly middle: Vec3;
  readonly reach: number;
}

export function bodyBall(bodies: readonly PlantBody[]): UprightBall {
  return uprightBall(bodies.flatMap(({ vertices }) => {
    const data = new Float32Array(vertices);
    const paints = new Uint8Array(vertices);
    const isBark = (vertex: number): boolean => Math.floor(paints[vertex * VERTEX_BYTES + PAINT_AT]! / MATTER_STEP) === JUNGLE_MATTER.bark;
    const opened = data.map((value, at) => (at % JUNGLE_VERTEX_FLOATS < OUT && !isBark(Math.floor(at / JUNGLE_VERTEX_FLOATS)) ? value + data[at + OUT]! : value));
    return [{ data, floats: JUNGLE_VERTEX_FLOATS }, { data: opened, floats: JUNGLE_VERTEX_FLOATS }];
  }));
}

export function plantReach(rows: Float32Array, index: number, { height, reach }: UprightBall): PlantReach {
  const row = rows.subarray(index * JUNGLE_ROW_FLOATS, (index + 1) * JUNGLE_ROW_FLOATS);
  const size = row[ROW.size]!;
  const tall = (height + reach) * size;
  const { straight, curved } = JUNGLE_STANDS.bouquet;
  const leant = Math.abs(row[ROW.leans]!) * (straight * tall + curved * tall * tall);
  const uneven = row.subarray(ROW.lies).reduce((most, value) => Math.max(most, Math.abs(value)), 0);
  return { middle: [row[0]!, row[1]! + height * size, row[2]!], reach: reach * size * GIVES + leant + uneven + JUNGLE_LOOK.stirs };
}

export function runReach(rows: Float32Array, { centre: [x, y, z], first, count }: JungleRun, ball: UprightBall): number {
  let most = 0;
  for (let index = first; index < first + count; index++) {
    const { middle, reach } = plantReach(rows, index, ball);
    most = Math.max(most, Math.hypot(middle[0] - x, middle[1] - y, middle[2] - z) + reach);
  }
  return most;
}
