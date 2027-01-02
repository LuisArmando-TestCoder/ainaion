/** @central The land of stone roots as the being meets it. Storeys of stone hang over one another there, so the being is attended to before each step and the ground is asked for at its own height. The bridges are more storeys of the same kind, with every pier, merlon and stair of theirs: whoever stands under one stays under it, and whoever falls on one lands. Every river there is water to it: `flowAt` says how high it stands and how it runs, for its feet and for whatever floats. Low stone overhead stops a leap, and the mist bears whoever falls: no fall is faster than HIGHLAND.falls allows, and over the floor of the deep it slows until the feet come down gently. */
import type { Carries } from '../mappings/collision/index.ts';
import { add, distanceBetween, dot, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { AIR, airDensityAt } from '../world/air.ts';
import { PURE } from '../world/ground-kind.ts';
import { type BridgeGround, NO_BRIDGES } from '../world/bridges/index.ts';
import { ROOT_GROUND, type RootGround } from '../world/roots/root-ground.ts';
import { landReachesIn, VOLUNA_MASS } from '../world/planets/voluna.ts';
import { RIFT, riftMound, riftOnLand, riftSill } from '../world/roots/rift.ts';
import { metresInside, ROOT_STONE } from '../world/roots/root-shape.ts';
import { FAR_CAVE } from '../world/roots/far-cave.ts';
import { CHORD } from '../world/roots/chord.ts';
import { ROOT_SPACE, type RootSpace } from '../world/roots/root-space.ts';
import { layTrunks, type Trunks } from '../world/roots/trunks.ts';
import type { Sight } from '../world/voxel-sight.ts';
import type { Solid } from '../world/voxel-volume.ts';
import type { OpenWater, WaterCourse } from '../world/rivers/index.ts';
import { CAVE_RIVER, RIFT_RIVER } from '../world/roots/cave-rivers.ts';
import type { FloatingWater } from './floating.ts';
import type { Caverns, Underground } from './caverns.ts';
import { solidIn, stonesWhile } from './surface.ts';
import { type FreeAt, gravityOf, type Ground, type WalkerState } from './walker.ts';
import { weightAt } from '../gravity/pull.ts';
import { FAR_PLAIN, filmDeepAt, SALAR, saltLevel, saltShare } from '../world/roots/salar.ts';

export const HIGHLAND = { near: 0.3, wadesWithin: 3, underfoot: 0.3, tall: 1.8, outcrop: { reach: 14, startsAt: 1.1, headroom: 1.9, step: 0.4, halvings: 5, top: 15, cell: 0.25 }, falls: { fastest: 19, slowsOver: 26, gentlest: 4.5, mist: { over: 60, thinsIn: 25 } }, lookStep: 0.45, roofedStep: 0.12, coarsens: 0.004, coarsest: 1, restsWithin: 4, canopy: 225, edge: 1.5, wall: 60 } as const;

export interface OpenWood {
  readonly holds: (point: Vec3) => boolean;
  readonly topOver: (floor: Vec3, standing: Vec3) => number;
  readonly carries?: Carries;
  readonly freeAt?: FreeAt;
}

export interface StandingGiants extends Required<OpenWood> {
  readonly hides: (point: Vec3) => boolean;
}

export interface Highland {
  readonly open: (ground: RootGround, trunks?: Trunks) => void;
  readonly isOpen: () => boolean;
  readonly attend: (position: Vec3) => void;
  readonly arrive: (position: Vec3) => void;
  readonly leave: () => void;
  readonly holds: (position: Vec3) => boolean;
  readonly isInside: () => boolean;
  readonly withRoots: (land: Ground, standing?: () => Vec3, isThere?: (position: Vec3) => boolean) => Ground;
  readonly kept: (walker: WalkerState) => WalkerState;
  readonly sight: (open: Sight) => Sight;
  readonly foot: Vec3;
  readonly landOf: (position: Vec3) => Vec3;
  readonly holdsRock: (point: Vec3) => boolean;
  readonly restOn: (point: Vec3) => Vec3;
  readonly raise: () => void;
  readonly landWith: (plain: Solid) => Solid;
  readonly floorMoves: BridgeGround['floorMoves'];
}

const ON_PLAIN = 1;

interface Flowing {
  readonly level: number;
  readonly runs: Vec3;
}

function riftTopAt(x: number, z: number): number {
  const { startsAt, headroom, step, halvings, top } = HIGHLAND.outcrop;
  const isRock = (y: number): boolean => riftOnLand(x, y, z) > 0;
  const sill = riftSill(z);
  if (z < RIFT.closes.to && !isRock(sill + startsAt) && !isRock(sill + startsAt / 2)) {
    let roof = startsAt;
    while (roof < headroom && !isRock(sill + roof)) roof += step / 2;
    if (roof >= headroom && riftMound(x, sill + startsAt, z) > 0) return isRock(sill - 0.1) ? sill : -Infinity;
  }
  for (let y: number = top; y > -2; y -= step) {
    if (!isRock(y)) continue;
    let [open, shut] = [y + step, y];
    for (let halving = 0; halving < halvings; halving++) {
      const middle = (open + shut) / 2;
      if (isRock(middle)) shut = middle;
      else open = middle;
    }
    return open;
  }
  return -Infinity;
}


export function createHighland(space: RootSpace, beyond?: (up: Vec3) => number, bridges: BridgeGround = NO_BRIDGES, openWater?: (up: Vec3) => OpenWater | undefined, courses: readonly WaterCourse[] = [CAVE_RIVER, RIFT_RIVER], openWood?: OpenWood, giants?: StandingGiants): Highland {
  const { radius } = ROOT_SPACE;
  const { min, max } = ROOT_STONE.bounds;
  const lowest = Math.min(min[1], FAR_CAVE.box.min[1]);
  const { near, underfoot, tall, falls, lookStep, roofedStep, coarsens, coarsest, edge, wall } = HIGHLAND;
  const nearby = Math.cos(near / radius);
  const outcrop = new Map<number, number>();
  let isRaised = false;
  let ground: RootGround | undefined;
  const cornerAt = (column: number, row: number): number => {
    const key = (row + 512) * 1024 + column + 512;
    const known = outcrop.get(key);
    if (known !== undefined) return known;
    const height = riftTopAt(column * HIGHLAND.outcrop.cell, row * HIGHLAND.outcrop.cell);
    outcrop.set(key, height);
    return height;
  };
  const landUnder = (direction: Vec3, land: number): number => {
    if (!isRaised) return land;
    const [x, , z] = space.riftLocalOf(scale(normalize(direction), length(space.riftFoot)));
    if (Math.hypot(x, z) > HIGHLAND.outcrop.reach) return land;
    if (!ground && Math.abs(x) < RIFT.wide && z > RIFT.ball.onLand - RIFT.holdsBack) return land + wall;
    const [u, v] = [x / HIGHLAND.outcrop.cell, z / HIGHLAND.outcrop.cell];
    const [column, row] = [Math.floor(u), Math.floor(v)];
    const [a, b, c, d] = [cornerAt(column, row), cornerAt(column + 1, row), cornerAt(column, row + 1), cornerAt(column + 1, row + 1)];
    const [s, t] = [u - column, v - row];
    const height = Math.min(a, b, c, d) === -Infinity ? Math.max(a, b, c, d) : (a + (b - a) * s) * (1 - t) + (c + (d - c) * s) * t;
    if (height === -Infinity) return land;
    const raised = length(space.riftWorldOf([x, height, z]));
    const isInDoorway = z > -RIFT.doorway && height < riftSill(z) + HIGHLAND.outcrop.startsAt / 2;
    return isInDoorway ? raised : Math.max(land, raised);
  };
  let trunks: Trunks = layTrunks(new Float32Array());
  let here: Vec3 = space.up;
  let isInside = false;

  const isPast = (x: number, z: number): boolean => x < min[0] + edge || x > max[0] - edge || z > max[2] - edge || z < min[2] + edge;
  const under = (direction: Vec3, standing: Vec3): { readonly radius: number } => {
    const land = landAt(direction, standing);
    const built = bridges.topUnder(direction, length(standing), reachFor(direction, standing));
    return built > land.radius ? { radius: built } : land;
  };
  const underfootOf = (direction: Vec3, standing: Vec3): { readonly radius: number } => {
    const bare = under(direction, standing);
    const floor = scale(normalize(direction), bare.radius);
    return { radius: woodsAt(standing).reduce((top, wood) => Math.max(top, wood.topOver(floor, standing)), bare.radius) };
  };
  const reachFor = (direction: Vec3, standing: Vec3): number => (dot(normalize(direction), normalize(standing)) > nearby ? underfoot : ROOT_GROUND.headroom);
  const landOverChord = (point: Vec3): number => (space.chord.spotOf(point).along > space.chord.metres / 2 ? (beyond?.(normalize(point)) ?? Infinity) : Infinity);
  const inChord = (direction: Vec3, standing: Vec3): number | undefined => {
    const level = length(standing);
    const way = space.chord.floorUnder(direction, level);
    if (!way) return space.chord.isAir(standing) && space.chord.isBeside(direction, level) && level < radius ? level + wall : undefined;
    const land = landOverChord(scale(normalize(direction), way.floor));
    if (way.floor > land || (level > way.roof && way.roof < land)) return undefined;
    return level > way.floor - tall ? way.floor : undefined;
  };
  const landAt = (direction: Vec3, standing: Vec3): { readonly radius: number } => {
    const through = inChord(direction, standing);
    if (through !== undefined) return { radius: through };
    const up = normalize(direction);
    const level = length(standing) - radius;
    const [x, , z] = space.localOf(scale(up, radius));
    if (isPast(x, z)) return { radius: beyond?.(up) ?? radius + saltLevel(FAR_PLAIN, x, z) };
    if (bridges.isHollow(scale(up, length(standing)))) return { radius: radius + min[1] };
    const [fromX, , fromZ] = space.localOf(standing);
    if (trunks.stops([fromX, level, fromZ], [x, level, z])) return { radius: radius + level + wall };
    const top = ground?.topUnder(x, z, level, reachFor(direction, standing));
    const isLandOverRoots = level > SALAR.level - ON_PLAIN && metresInside(x, z) < landReachesIn(x, z);
    const land = isLandOverRoots ? (beyond?.(up) ?? radius + saltLevel(FAR_PLAIN, x, z)) : -Infinity;
    return { radius: Math.max(land, radius + (top ?? (z < 1.5 && level > RIFT.sunk - wall / 2 ? RIFT.sunk : lowest))) };
  };

  const shareInChord = (from: Vec3, to: Vec3): number => {
    const steps = Math.max(1, Math.ceil(length(sub(to, from)) / lookStep));
    const { along: farthest } = space.chord.spotOf(to);
    if (farthest < CHORD.begins || farthest > space.chord.metres + CHORD.opensOver) return 1;
    const blocked = Array.from({ length: steps }, (_, step) => (step + 1) / steps).findIndex((share) => !space.chord.isAir(add(from, scale(sub(to, from), share))));
    return blocked < 0 ? 1 : blocked / steps;
  };

  const isStoneAt = (point: Vec3, standing: Vec3): boolean => {
    const [x, y, z] = space.localOf(point);
    if (isWood(point)) return true;
    if ((!giants && trunks.holds([x, y, z])) || bridges.touches(point)) return true;
    if (space.chord.isAir(point) || bridges.isHollow(point)) return false;
    const storeys = ground?.storeys(x, z) ?? [];
    if (storeys.length === 0 && space.chord.holds(point)) return length(point) < landOverChord(point);
    if (isPast(x, z)) return length(point) < landAt(point, standing).radius;
    return storeys.some(({ bottom, top }) => y > bottom && y < top);
  };

  const isOnPlain = (y: number): boolean => y > SALAR.level - ON_PLAIN;
  const woodsAt = (point: Vec3): readonly OpenWood[] => [...(openWood && isOnPlain(length(point) - radius) ? [openWood] : []), ...(giants ? [giants] : [])];
  const isWood = (point: Vec3): boolean => woodsAt(point).some(({ holds }) => holds(point));
  const woodCarries: Carries = (point) => woodsAt(point).reduce<ReturnType<Carries>>((place, wood) => place ?? wood.carries?.(point), undefined);
  const woodFreeAt: FreeAt = (point, within) => woodsAt(point).reduce((least, wood) => Math.min(least, wood.freeAt?.(point, least) ?? Infinity), within);
  const filmOver = (standing: Vec3): number => {
    const [x, y, z] = space.localOf(standing);
    return isOnPlain(y) && filmDeepAt(x, z) > 0 ? radius + FAR_PLAIN : -Infinity;
  };
  const isOnBuilt = (direction: Vec3): boolean => bridges.topUnder(direction, length(here), underfoot) > landAt(direction, here).radius;
  const flowingAt = (standing: Vec3): FloatingWater | undefined => {
    const local = space.localOf(standing);
    const flows = [...courses.flatMap((course): Flowing[] => (course.isLaid() ? flowIn(course, local) : [])), ...surfaceFlow(standing)];
    const nearest = flows.reduce<Flowing | undefined>((best, flow) => (best === undefined || Math.abs(flow.level - local[1]) < Math.abs(best.level - local[1]) ? flow : best), undefined);
    return nearest && { radius: radius + nearest.level, runs: nearest.runs };
  };
  const flowIn = (course: WaterCourse, [x, , z]: Vec3): Flowing[] => {
    const water = course.waterAt(x, z);
    if (!water || water.toBank > course.plan.banks.shelf) return [];
    const { along: [ahead, aside], speed, level } = water;
    return [{ level, runs: add(scale(space.across, ahead * speed), scale(space.inward, aside * speed)) }];
  };
  const surfaceFlow = (standing: Vec3): readonly Flowing[] => {
    const water = openWater?.(normalize(standing));
    return water ? [{ level: water.radius - radius, runs: water.runs }] : [];
  };
  const waterOver = (standing: Vec3): number => {
    const film = filmOver(standing);
    const water = flowingAt(standing);
    const isHere = water !== undefined && Math.abs(water.radius - length(standing)) < HIGHLAND.wadesWithin;
    return isHere ? Math.max(film, water.radius) : film;
  };
  const isOnSalt = (direction: Vec3): boolean => {
    const [x, , z] = space.localOf(scale(normalize(direction), radius));
    return isOnPlain(length(here) - radius) && saltShare(x, z) > 0.5;
  };

  return {
    open: (laid, grown) => {
      ground = laid;
      if (grown) trunks = grown;
    },
    isOpen: () => ground !== undefined,
    attend: (position) => {
      isInside = space.holds(position);
      space.stay(isInside);
      here = position;
    },
    arrive: (position) => {
      space.settle(position);
      isInside = space.holds(position);
      here = position;
    },
    leave: () => {
      isInside = false;
      space.stay(false);
    },
    holds: space.holds,
    isInside: () => isInside,
    withRoots: (land, standing, isThere = space.holds) => {
      const isHere = (): boolean => (standing ? isThere(standing()) : isInside);
      const isSolidOutside = solidIn({ ...land, under: (direction) => ({ radius: landUnder(direction, land.under(direction).radius) }) });
      return {
        ...land,
        get sea() {
          return isHere() ? waterOver(standing?.() ?? here) : (land.sea ?? -Infinity);
        },
        under: (direction) => (isHere() ? underfootOf(direction, standing?.() ?? here) : { radius: landUnder(direction, land.under(direction).radius) }),
        pullAt: (position) => (isHere() ? weightAt(VOLUNA_MASS, length(position)) : gravityOf(land, position)),
        slickAt: (position) => {
          const { along } = space.chord.spotOf(position);
          return isHere() && space.chord.isAir(add(position, normalize(position))) && along > CHORD.begins ? { share: space.chord.slickAt(along), swiftest: space.chord.swiftestAt(along) } : land.slickAt?.(position);
        },
        flowAt: (position) => (isThere(position) ? flowingAt(position) : land.flowAt?.(position)),
        airAt: (position) => (isHere() ? airDensityAt(VOLUNA_MASS, radius, length(position)) : (land.airAt?.(position) ?? AIR.atTheSea)),
        isOpenAir: (position) => (isHere() ? isOnPlain(length(position) - radius) : land.isOpenAir?.(position) !== false),
        looseAt: (direction) => (isHere() ? 0 : (land.looseAt?.(direction) ?? 0)),
        ...(land.beneathTrees && { beneathTrees: (direction) => (isHere() ? under(direction, standing?.() ?? here) : land.beneathTrees!(direction)) }),
        ...(land.wood && { wood: { isPost: (direction) => (isHere() ? openWood !== undefined || giants !== undefined : land.wood!.isPost(direction)), holds: (point) => (isHere() ? isWood(point) : land.wood!.holds(point)), carries: (point) => (isHere() ? woodCarries(point) : land.wood!.carries?.(point)) } }),
        ...(land.stones && { stones: stonesWhile(land.stones, () => !isHere()) }),
        isSolid: (point) => (isHere() ? isStoneAt(point, standing?.() ?? here) : isSolidOutside(point)),
        freeAt: (point, within) => (isHere() ? woodFreeAt(point, bridges.freeAt(point, within)) : (land.freeAt?.(point, within) ?? Infinity)),
        mixAt: (direction) => {
          if (isHere()) return isOnSalt(direction) || isOnBuilt(direction) ? PURE.rock : PURE.grass;
          const bare = land.under(direction).radius;
          return landUnder(direction, bare) > bare ? PURE.rock : (land.mixAt?.(direction) ?? PURE.rock);
        },
      };
    },
    kept: (walker) => {
      if (!ground || !space.holds(walker.position) || walker.grounded || walker.ledge !== null || space.chord.isAir(walker.position)) return walker;
      const [x, y, z] = space.localOf(walker.position);
      const isInRock = !bridges.isHollow(walker.position);
      const roof = Math.min(isInRock ? ground.roofOver(x, z, y + underfoot) : Infinity, bridges.roofOver(walker.position, underfoot) - radius);
      const isStopped = walker.fallSpeed < 0 && y + tall > roof;
      const above = y - Math.max((isInRock ? ground.topUnder(x, z, y, underfoot) : undefined) ?? lowest, bridges.topUnder(walker.position, radius + y, underfoot) - radius);
      const inMist = falls.mist.over * Math.exp(-Math.max(0, SALAR.level - y) / falls.mist.thinsIn);
      const slowed = isOnPlain(y) ? Infinity : inMist + Math.max(falls.gentlest, falls.fastest * Math.min(1, above / falls.slowsOver));
      const fallSpeed = isStopped ? 0 : Math.min(walker.fallSpeed, slowed);
      if (!isStopped && fallSpeed === walker.fallSpeed) return walker;
      return { ...walker, fallSpeed, position: isStopped ? scale(normalize(walker.position), radius + Math.max(y - (y + tall - roof), y - above)) : walker.position };
    },
    sight: (open) => {
      const clearShare: Sight['clearShare'] = (from, to) => {
        if (!space.holds(from) || !ground) return open.clearShare(from, to);
        if (space.chord.holds(from) && length(from) < radius) return shareInChord(from, to);
        const [a, b] = [space.localOf(from), space.localOf(to)];
        const isUnderRoof = bridges.roofOver(from, underfoot) < Infinity;
        const span = distanceBetween(from, to);
        const stride = isUnderRoof ? roofedStep : lookStep;
        let seen = 0;
        for (let next: number = stride; seen < span;) {
          const share = Math.min(1, next / span);
          const clear = seen / span;
          const y = a[1] + (b[1] - a[1]) * share;
          const spot = add(from, scale(sub(to, from), share));
          const room = bridges.clearOf(spot);
          if (room === 0 && bridges.holds(spot)) return clear;
          seen = share * span;
          next = seen + Math.max(stride, Math.min(coarsest, seen * coarsens));
          if (bridges.isHollow(spot)) continue;
          if (!isUnderRoof && y > HIGHLAND.canopy && b[1] >= y) return 1;
          if (y > HIGHLAND.canopy) next = Math.max(next, seen + Math.min(room, y - HIGHLAND.canopy));
          const [x, z] = [a[0] + (b[0] - a[0]) * share, a[2] + (b[2] - a[2]) * share];
          if (isPast(x, z)) {
            if (y < FAR_PLAIN) return clear;
            continue;
          }
          if (giants?.hides(spot)) return clear;
          if (trunks.holds([a[0] + (b[0] - a[0]) * share, y, a[2] + (b[2] - a[2]) * share])) return clear;
          if (ground.storeys(a[0] + (b[0] - a[0]) * share, a[2] + (b[2] - a[2]) * share).some(({ bottom, top }) => y > bottom && y < top)) return clear;
        }
        return 1;
      };
      return { clearShare, clear: (from, to) => clearShare(from, to) === 1 };
    },
    foot: space.riftFoot,
    landOf: (position) => (space.holds(position) ? space.riftFoot : position),
    restOn: (point) => scale(normalize(point), landAt(point, scale(normalize(point), length(point) + HIGHLAND.restsWithin)).radius),
    raise: () => {
      isRaised = true;
    },
    floorMoves: bridges.floorMoves,
    landWith: (plain) => (point) => {
      if (!ground || !space.holds(point)) return false;
      const [x, y, z] = space.localOf(point);
      return isPast(x, z) ? plain(point) : ground.storeys(x, z).some(({ bottom, top }) => y > bottom && y < top);
    },
    holdsRock: (point) => {
      if (!isRaised) return false;
      const [x, y, z] = space.riftLocalOf(point);
      return Math.hypot(x, y, z) < HIGHLAND.outcrop.reach && riftOnLand(x, y, z) > 0;
    },
  };
}

export function withHighland(caverns: Caverns, highland: Highland, keptOutside: (walker: WalkerState) => WalkerState = (walker) => walker): Underground {
  return {
    ...caverns,
    attend: (position) => {
      caverns.attend(position);
      highland.attend(position);
    },
    arrive: (position) => {
      caverns.attend(position);
      highland.arrive(position);
    },
    leave: () => {
      caverns.leave();
      highland.leave();
    },
    holds: (position) => caverns.holds(position) || highland.holds(position),
    holdsRock: highland.holdsRock,
    isBeneath: () => caverns.isBeneath() || highland.isInside(),
    withCaves: (land, standing, isThere) => caverns.withCaves(highland.withRoots(land, standing, isThere), standing),
    kept: (walker) => {
      const kept = highland.kept(caverns.kept?.(walker) ?? walker);
      return highland.isInside() ? keptOutside(kept) : kept;
    },
    sight: (open) => highland.sight(caverns.sight(open)),
    floorMoves: highland.floorMoves,
    landOf: (position) => (caverns.holds(position) ? highland.foot : highland.landOf(position)),
  };
}
