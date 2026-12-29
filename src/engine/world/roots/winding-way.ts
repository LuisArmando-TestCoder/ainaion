/** @central How a way winds. A river that has all the time in the world turns its heading to and fro as a sine of the metres it has run, and that curve wanders farthest aside for the least bending and never crosses itself. `windingWay` gives that curve for a whole number of bends, after a first straight share of the walk: how far along its middle line each share of the walk has come, and how many metres aside of it. */
export interface Winding {
  readonly after: number;
  readonly bends: number;
  readonly swing: number;
}

export interface Wandered {
  readonly ahead: number;
  readonly aside: number;
}

export const CROSSES_ITSELF_FROM = 2.2;

export function windingWay({ after, bends, swing }: Winding, middleMetres: number, pieces: number): readonly Wandered[] {
  if (Math.abs(swing) >= CROSSES_ITSELF_FROM) throw new Error(`a way that swings ${swing} rad to each side crosses itself`);
  const headings = Array.from({ length: pieces }, (_, piece) => swing * Math.sin(Math.max(0, ((piece + 0.5) / pieces - after) / (1 - after)) * bends * 2 * Math.PI));
  const stride = middleMetres / headings.reduce((sum, heading) => sum + Math.cos(heading), 0);
  let [ahead, aside] = [0, 0];
  const steps = headings.map((heading): Wandered => {
    ahead += stride * Math.cos(heading);
    aside += stride * Math.sin(heading);
    return { ahead: ahead / middleMetres, aside };
  });
  return [{ ahead: 0, aside: 0 }, ...steps];
}
