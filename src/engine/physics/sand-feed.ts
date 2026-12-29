/** @central Turns footprints, dragged feet and the cracks of hard landings into what is pressed into the sand each frame, and keeps the trail place independent: `createSandPlaces` holds one feed per sand bed, so leaving through a portal, teleporting or flying starts or resumes another bed instead of wiping the trail left behind. */
import type { Side } from '../body/anatomy.ts';
import { distanceBetween, normalize, type Vec3 } from '../math/vec3.ts';
import { ploughFor, type Plough } from '../world/footprint.ts';
import { bedHolds, SAND_BEDS, sandCellOf, type SandBed } from '../world/sand-bed.ts';
import { SAND } from '../world/sand-params.ts';
import { CALM, weatherFor, weatherTicks, windAcrossBed, type SandWeather } from '../world/sand-weather.ts';
import { printResponse, type GroundKind, type PrintResponse } from '../world/ground-kind.ts';
import { TRAIL } from '../world/terrain-params.ts';
import type { FootDrag, Footprint } from './footprints.ts';
import { cracksOf } from './ground-cracks.ts';
import type { Touchdown } from './touchdowns.ts';

export interface Furrow {
  readonly start: Vec3;
  readonly end: Vec3;
  readonly plough: Plough;
  readonly rim: number;
  readonly startDepth: number;
  readonly gapes?: readonly [start: number, end: number];
}

export interface PressedPrint extends Footprint {
  readonly rim: number;
}

export type KindAt = (position: Vec3) => GroundKind;

const ALL_SAND: KindAt = () => 'sand';

export interface SandFrame {
  readonly face: number;
  readonly centre: readonly [number, number];
  readonly previousCentre: readonly [number, number];
  readonly previousFace: number;
  readonly radius: number;
  readonly weather: SandWeather;
  readonly creep: number;
  readonly prints: readonly PressedPrint[];
  readonly furrows: readonly Furrow[];
}

export interface Wader {
  readonly position: Vec3;
  readonly slide: number;
  readonly swim: number;
  readonly wading: number;
  readonly feet: readonly FootDrag[];
  readonly wind?: number;
  readonly touchdowns?: readonly Touchdown[];
}

export interface SandFeed {
  readonly next: (wader: Wader, prints: readonly Footprint[], printed: number, seconds: number, kindAt?: KindAt) => SandFrame;
}

const NOWHERE = [-1e6, -1e6] as const;
const WADING_SOFTENS = 0.75;
const WIPED: SandWeather = { ...CALM, keep: 0 };

export function pressedInto(print: Footprint, response: PrintResponse): PressedPrint {
  return { ...print, strength: print.strength * response.depth, rim: response.rim };
}

export function furrowBehind(start: Vec3 | undefined, foot: FootDrag, wader: Wader, response: PrintResponse = printResponse('sand'), startDepth?: number): Furrow | null {
  if (start === undefined || wader.swim > 0) return null;
  const dragged = distanceBetween(start, foot.position);
  const plough = ploughFor(wader.slide, foot.lift);
  const depth = plough.depth * response.depth * (1 - WADING_SOFTENS * wader.wading);
  const from = startDepth ?? depth;
  const joined = dragged > TRAIL.shortestStep && dragged < TRAIL.longestStep && Math.max(depth, from) > 0;
  return joined ? { start, end: foot.position, plough: { ...plough, depth }, rim: response.rim, startDepth: from } : null;
}

export function createSandFeed(): SandFeed {
  let stamped = 0;
  let face = -1;
  let centre: readonly [number, number] = NOWHERE;
  let weatheredAt = 0;
  let struckAt = -Infinity;
  const draggedTo = new Map<Side, Vec3>();
  const draggedDepth = new Map<Side, number>();
  return {
    next: (wader, prints, printed, seconds, kindAt = ALL_SAND) => {
      const cell = sandCellOf(normalize(wader.position));
      const oldest = printed - prints.length;
      const previousCentre = centre;
      const previousFace = face;
      if (wader.feet.length === 0) draggedTo.clear();
      const first = Math.max(stamped, oldest);
      const furrows = wader.feet.flatMap((foot) => {
        const start = draggedTo.get(foot.side);
        const furrow = furrowBehind(start, foot, wader, printResponse(kindAt(foot.position)), draggedDepth.get(foot.side));
        const stoodStill = start !== undefined && distanceBetween(start, foot.position) <= TRAIL.shortestStep;
        if (!stoodStill) draggedTo.set(foot.side, foot.position);
        if (!stoodStill) draggedDepth.set(foot.side, furrow?.plough.depth ?? 0);
        return furrow ? [furrow] : [];
      });
      const struck = (wader.touchdowns ?? []).filter(({ since }) => since > struckAt);
      struckAt = Math.max(Math.min(struckAt, seconds), ...struck.map(({ since }) => since));
      const creep = printResponse(kindAt(wader.position)).creep;
      const ticks = face < 0 ? 0 : weatherTicks(seconds - weatheredAt);
      const wiped = face < 0;
      stamped = printed;
      face = cell.face;
      centre = [Math.floor(cell.x), Math.floor(cell.y)];
      weatheredAt = wiped || seconds < weatheredAt ? seconds : weatheredAt + ticks * SAND.weatherSeconds;
      const weather = wiped ? WIPED : weatherFor(ticks, windAcrossBed(face, centre), creep, wader.wind);
      const fresh = prints.slice(first - oldest).map((print) => pressedInto(print, printResponse(kindAt(print.position))));
      return { face, centre, previousCentre, previousFace, radius: Math.hypot(...wader.position), weather, creep, prints: fresh, furrows: [...furrows, ...struck.slice(-1).flatMap(cracksOf)] };
    },
  };
}

export interface SandPlaces {
  readonly next: SandFeed['next'];
  readonly active: () => number;
  readonly beds: () => readonly SandBed[];
}

const NO_BED: SandBed = { face: -1, centre: NOWHERE, around: [0, 0, 0] };

export function createSandPlaces(): SandPlaces {
  const feeds = Array.from({ length: SAND_BEDS }, createSandFeed);
  const beds: SandBed[] = feeds.map(() => NO_BED);
  let active = 0;
  const placeFor = (position: Vec3): number => {
    if (bedHolds(beds[active]!, position)) return active;
    const known = beds.findIndex((bed) => bedHolds(bed, position));
    if (known >= 0) return known;
    const spare = (active + 1) % SAND_BEDS;
    const unused = beds[active] === NO_BED ? active : spare;
    feeds[unused] = createSandFeed();
    return unused;
  };
  return {
    next: (wader, prints, printed, seconds, kindAt) => {
      active = placeFor(wader.position);
      const frame = feeds[active]!.next(wader, prints, printed, seconds, kindAt);
      beds[active] = { face: frame.face, centre: frame.centre, around: wader.position };
      return frame;
    },
    active: () => active,
    beds: () => beds,
  };
}

export function packSand(frame: SandFrame, target: Float32Array): Float32Array {
  target.fill(0);
  const stamps = [
    ...frame.prints.map((print) => [...print.position, print.strength, ...print.forward, 0, 0, 0, 0, print.rim]),
    ...frame.furrows.map((furrow) => [...furrow.end, furrow.rim, furrow.startDepth, ...(furrow.gapes ?? [0, 0]), 1, ...furrow.start, furrow.plough.width, ...furrow.end, furrow.plough.depth]),
  ];
  target.set([...frame.centre, ...frame.previousCentre, frame.face, stamps.length, frame.radius, frame.weather.keep, frame.creep, frame.previousFace, 0, 0, ...frame.weather.wind, frame.weather.spread, frame.weather.drift]);
  stamps.forEach((stamp, index) => target.set(stamp, SAND.headerFloats + index * SAND.stampFloats));
  return target;
}
