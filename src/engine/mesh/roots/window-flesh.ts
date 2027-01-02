/** @central The windows in the walls of the rift (wall-windows.ts) as things to be touched: an arch of stone let into the rock, hollow as far as its glass, on a sill that juts out. An arch is a strip and a circle, so each window is a handful of sums and holds no triangle. */
import { add, scale, type Vec3 } from '../../math/vec3.ts';
import { bounded, type LayeredBody, together } from '../../mappings/collision/index.ts';
import { asideOf, WINDOW_SHAPE } from '../../world/roots/window-shape.ts';
import { WALL_WINDOW_FLOATS } from './wall-windows.ts';
import { WINDOW_FRAME } from './window-frame.ts';

const { half, tall, stone, sill, glassAt } = WINDOW_SHAPE;
const SPRING = tall - half;
const STANDS = (WINDOW_FRAME.stands[0] + WINDOW_FRAME.stands[1]) / 2;
const SILL = half + stone + sill.wider;

const pastArch = (wide: number, x: number, y: number): number => (y > SPRING ? Math.hypot(x, y - SPRING) - wide : Math.max(Math.abs(x) - wide, -y));

function pastWindow(x: number, y: number, out: number, deep: number): number {
  const opening = Math.max(pastArch(half, x, y), -out - glassAt);
  const frame = Math.max(pastArch(half + stone, x, y), out - STANDS, -out - deep, -opening);
  const ledge = Math.max(Math.abs(x) - SILL, y, -y - sill.tall, out - sill.juts, -out - deep);
  return Math.min(frame, ledge);
}

function windowBody(row: Float32Array): LayeredBody {
  const [x, y, z, , outX, outZ, size, stands, rooted] = row as unknown as readonly number[];
  const place = { at: [x!, y!, z!], out: [outX!, outZ!] } as const;
  const deep = (stands! - rooted!) / size!;
  const middle = add([x!, y! + (tall / 2) * size!, z!], scale([outX!, 0, outZ!], (stands! + rooted!) / 2));
  const reach = size! * Math.hypot(SILL, tall / 2 + stone, deep / 2 + sill.juts);
  return bounded(middle, reach, ([toX, toY, toZ]: Vec3) => {
    const out = (toX - x!) * outX! + (toZ - z!) * outZ! - stands!;
    return size! * pastWindow(asideOf(place, toX, toZ) / size!, (toY - y!) / size!, out / size!, deep);
  });
}

export const windowFlesh = (rows: Float32Array): LayeredBody =>
  together(Array.from({ length: rows.length / WALL_WINDOW_FLOATS }, (_, nth) => windowBody(rows.subarray(nth * WALL_WINDOW_FLOATS, (nth + 1) * WALL_WINDOW_FLOATS))));
