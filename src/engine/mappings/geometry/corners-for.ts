/** @central How many corners a form needs to be seen as round. A circle and a wave are the same question: how far flat faces may cut across a bow before the eye can tell. So a trunk, a flute on it and a leaf are all laid as finely as the pixel asks and no finer, and a form that no longer stands asks for none. `straightened` asks the same of a line or an outline that was drawn with corners of its own: it keeps its ends and every bend that the pixel could still miss. */
import { STANDS_OUT } from './stands-out.ts';

export const FEWEST = { round: 3, wave: 3.5 } as const;

export function cornersPerBow(height: number, metresPerPixel: number, fewest: number = FEWEST.round): number {
  const allowed = Math.min(1, (STANDS_OUT.strays * metresPerPixel) / height);
  return Math.max(fewest, Math.PI / Math.acos(1 - allowed));
}

const strayFrom = (at: readonly number[], from: readonly number[], to: readonly number[]): number => {
  const way = to.map((value, axis) => value - from[axis]!);
  const share = Math.max(0, Math.min(1, at.reduce((sum, value, axis) => sum + (value - from[axis]!) * way[axis]!, 0) / Math.max(1e-12, way.reduce((sum, value) => sum + value * value, 0))));
  return Math.hypot(...at.map((value, axis) => value - from[axis]! - way[axis]! * share));
};

export function straightened<Point extends readonly number[]>(line: readonly Point[], metresPerPixel: number): readonly Point[] {
  if (line.length < 3) return line;
  const [from, to] = [line[0]!, line.at(-1)!];
  const strays = line.map((at) => strayFrom(at, from, to));
  const farthest = strays.indexOf(Math.max(...strays));
  if (strays[farthest]! <= STANDS_OUT.strays * metresPerPixel) return [from, to];
  return [...straightened(line.slice(0, farthest + 1), metresPerPixel), ...straightened(line.slice(farthest), metresPerPixel).slice(1)];
}
