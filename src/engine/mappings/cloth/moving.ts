/** @central One cloth, from its cut and its matter to the places that are drawn. Every step starts from a state that is never changed, so time can be turned back. The step is taken in many small ones: gravity and air move the points, folds, slants and threads draw them together, then the cloth is kept apart from itself, off the limbs and off the world, and what it has moved is its pace. The air holds back the broad side of the cloth, the less the heavier it is. What of the wearer's travel is faster than `outruns` carries the cloth along instead of blowing through it, and a leap, as through a portal, carries all of it, still in the wearer's frame. A change of level starts from the very shape that was drawn, and what the coarser net cannot hold sinks away softly. The shape in which the cloth came to rest, `hung`, is kept in the wearer's frame. What a coarser net leaves out of it, folds and the hole for a neck, is laid over that net again when it is drawn. While arms and legs whip through the cloth, or some of it is caught, it is worked out on the coarser net, which slips free more easily. If it is still caught after `redressedAfter` seconds it is `redressed`: it starts again from that shape on the body at rest, the limbs are led to where they are now, and what is drawn eases over to it. Whoever puts on the same cloth again starts from it. So a cloth is made for one body. */
import { rotateByQuaternion } from '../../math/dual-quaternion.ts';
import { foundIn, placedBy, type Pose } from '../../math/pose.ts';
import { joined, undone } from '../../math/quaternion.ts';
import { add, length, mix, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { Cloth, ClothCut, ClothMatter, ClothState, ClothSurroundings, Limb } from './cloth.ts';
import { CLOTH_HOLDS, heldOn, type Hold, holdOn, straying } from './holding.ts';
import { ridden, ridesOn } from './riding.ts';
import { createLayersApart, type LayersApart } from './layers-apart.ts';
import { CARRIED, CLOTH_LEVELS, levelFor } from './levels.ts';
import { CLOTH_NET, type ClothNet, layNet } from './net.ts';
import { flattenFolds, pullThreads } from './pulling.ts';
import { pickedFrom, type Spread, spreadOf, spreadOut } from './spreading.ts';
import { broughtOut, CLOTH_TOUCH, type Feelers, keepOffLimbs, keepOffPlanes, limbsMet, limbsMoving, looksNeeded, type MetLimb, outerSide, planesMet } from './touching.ts';

export const CLOTH_MOVES = { most: 1 / 30, outruns: 9, leaps: 1.5, airDrag: 0.4, fastest: 0.4, easedOut: 0.0005, chord: 0.16, block: 3, clears: 4, settleStep: 1 / 60, settleKeeps: 0.8, startsThin: 0.2, fullAfter: 0.65, ledBack: 6, comesBack: 40, smooths: 8, redressedAfter: 0.12, redressedAnyway: 0.4, redressedIn: 24, calmsIn: 0.8, unrestOn: 1, whips: 2 } as const;

type Hung = Pick<ClothState, 'hung' | 'outer' | 'rides'>;

const limbsIn = (wearer: Pose, limbs: readonly Limb[]): readonly Limb[] => limbs.map((limb) => ({ ...limb, from: foundIn(wearer, limb.from), to: foundIn(wearer, limb.to) }));

interface Level {
  readonly net: ClothNet;
  readonly light: Float64Array;
  readonly pinned: readonly (readonly [point: number, pin: number])[];
  readonly spread: Spread;
  readonly feelers: Feelers;
  readonly apart: LayersApart | undefined;
  readonly gap: number;
}

function feelersOf({ points, threads, slants, cornerOf, panels }: ClothNet): Feelers {
  const middles = [threads, { a: slants.a.filter((_, index) => index % 2 === 0), b: slants.b.filter((_, index) => index % 2 === 0) }];
  const all = [...Array.from({ length: points }, (_, point) => [point, point] as const), ...middles.flatMap(({ a, b }) => Array.from(a, (point, index) => [point, b[index]!] as const))];
  const blockOf = (point: number): number => {
    const corner = cornerOf[point]!;
    const panel = panels.findLastIndex(({ first }) => first <= corner);
    const { first, columns } = panels[panel]!;
    const [column, row] = [(corner - first) % (columns + 1), Math.floor((corner - first) / (columns + 1))];
    return (panel * 1000 + Math.floor(row / CLOTH_MOVES.block)) * 1000 + Math.floor(column / CLOTH_MOVES.block);
  };
  const blocks = new Map<number, (readonly [number, number])[]>();
  for (const feeler of all) {
    const block = blocks.get(blockOf(feeler[0])) ?? [];
    block.push(feeler);
    blocks.set(blockOf(feeler[0]), block);
  }
  const sorted = [...blocks.values()];
  const start = new Int32Array(sorted.length + 1);
  sorted.forEach((block, index) => (start[index + 1] = start[index]! + block.length));
  return { a: Int32Array.from(sorted.flat(), ([point]) => point * 3), b: Int32Array.from(sorted.flat(), ([, point]) => point * 3), start };
}

function pinnedPoints({ pins, panels }: ClothCut, net: ClothNet): readonly (readonly [number, number])[] {
  const taken = new Map<number, number>();
  pins.forEach(({ panel, across, down }, pin) => {
    const { first, columns, rows } = net.panels[panel]!;
    const { wide, tall } = panels[panel]!;
    const point = net.pointOf[first + Math.round((down / tall) * rows) * (columns + 1) + Math.round((across / wide) * columns)]!;
    if (!taken.has(point)) taken.set(point, pin);
  });
  return [...taken];
}

function turnedValues(values: Float64Array, turned: (value: Vec3) => Vec3): Float64Array {
  const out = new Float64Array(values.length);
  for (let k = 0; k < values.length; k += 3) out.set(turned([values[k]!, values[k + 1]!, values[k + 2]!]), k);
  return out;
}

export function createCloth(cut: ClothCut, matter: ClothMatter, pull: number): Cloth {
  const nets = Array.from({ length: CLOTH_NET.levels }, (_, level) => layNet(cut, matter, pull, Math.min(level, CLOTH_NET.halves)));
  const finest = nets[0]!;
  const levels = nets.map((net, index): Level => {
    const pinned = pinnedPoints(cut, net);
    const light = net.shares.map((share) => 1 / share);
    for (const [point] of pinned) light[point] = 0;
    return { net, light, pinned, spread: spreadOf(net, finest), feelers: feelersOf(net), apart: CLOTH_LEVELS.layersApart[index] ? createLayersApart(net, matter.thick) : undefined, gap: matter.thick + (net.cell * net.cell - finest.cell * finest.cell) / 32 / CLOTH_MOVES.chord };
  });
  const movedLevel = (level: number): number => Math.min(level, CLOTH_NET.levels - 1);
  const levelOf = ({ level }: ClothState): Level => levels[movedLevel(level)]!;
  let hungBefore: Hung | undefined;
  const coarsest = CLOTH_NET.levels - 1;
  const holds = new WeakMap<Float64Array, readonly Hold[]>();
  const leftOut = new WeakMap<Float64Array, Float64Array>();
  function leftOutBy(level: number, hung: Float64Array): Float64Array {
    const { net, spread } = levels[level]!;
    const held = spreadOut(spread, pickedFrom(net, finest, hung));
    return hung.map((value, k) => value - held[k]!);
  }
  function holdOf({ hung, rides }: ClothState, level: number): Hold | undefined {
    if (!rides) return undefined;
    const known = holds.get(hung) ?? levels.map(({ net }) => holdOn(pickedFrom(net, finest, hung), net.threads, rides.limbs));
    holds.set(hung, known);
    return known[level];
  }
  function foldsOver(state: ClothState, level: number): Float64Array {
    const known = leftOut.get(state.hung) ?? leftOutBy(level, state.hung);
    leftOut.set(state.hung, known);
    return known;
  }
  function hungNow({ hung, rides, limbs, wearer }: Pick<ClothState, 'hung' | 'rides' | 'limbs' | 'wearer'>): Float64Array {
    return rides ? ridden(hung, rides, limbsIn(wearer, limbs)) : hung;
  }
  function spreadFrom(state: ClothState): Float64Array {
    const level = movedLevel(state.level);
    if (level === 0) return state.at;
    const shape = spreadOut(levels[level]!.spread, state.at);
    if (!state.rides) return shape;
    const folds = turnedValues(foldsOver(state, level), (value) => rotateByQuaternion(state.wearer.turn, value));
    return shape.map((value, k) => value + folds[k]!);
  }
  const inWorld = (shape: Float64Array, wearer: Pose): Float64Array => turnedValues(shape, (place) => placedBy(wearer, place));
  const drag = CLOTH_MOVES.airDrag / matter.weighs;

  function atLevel(state: ClothState, level: number): ClothState {
    const [from, to] = [movedLevel(state.level), movedLevel(level)];
    if (from === to) return { ...state, level };
    const shape = spreadFrom(state);
    const pace = from === 0 ? state.pace : spreadOut(levels[from]!.spread, state.pace);
    const { net, feelers, gap } = levels[to]!;
    const at = pickedFrom(net, finest, shape);
    if (to < from) broughtOut(at, broadSides(levels[to]!, at), state.outer, feelers, state.limbs, gap, 1);
    const next = { ...state, level, at, strays: undefined, pace: pickedFrom(net, finest, pace) };
    const drawn = spreadFrom(next);
    return { ...next, eases: shape.map((value, k) => value - drawn[k]! + (state.eases?.[k] ?? 0)) };
  }

  function easedFurther(eases: Float64Array | undefined, seconds: number): Float64Array | undefined {
    if (!eases) return undefined;
    const keeps = Math.exp(-CLOTH_LEVELS.eases * seconds);
    let most = 0;
    const left = eases.map((value) => {
      most = Math.max(most, Math.abs(value * keeps));
      return value * keeps;
    });
    return most > CLOTH_MOVES.easedOut ? left : undefined;
  }

  function leapt(state: ClothState, wearer: Pose): ClothState {
    const { wearer: left } = state;
    const turn = joined(wearer.turn, undone(left.turn));
    const turned = (value: Vec3): Vec3 => rotateByQuaternion(turn, value);
    const moved = (place: Vec3): Vec3 => placedBy(wearer, foundIn(left, place));
    return { ...state, wearer, at: turnedValues(state.at, moved), pace: turnedValues(state.pace, turned), eases: state.eases && turnedValues(state.eases, turned), limbs: [], pins: state.pins.map(moved) };
  }

  function carriedAlong(state: ClothState, { wearer }: ClothSurroundings, seconds: number): { readonly state: ClothState; readonly travel: Vec3 } {
    const way = sub(wearer.at, state.wearer.at);
    const metres = length(way);
    if (metres > CLOTH_MOVES.leaps) return { state: leapt(state, wearer), travel: [0, 0, 0] };
    const faster = Math.max(0, metres - CLOTH_MOVES.outruns * seconds);
    if (faster === 0) return { state, travel: way };
    const by = scale(way, faster / metres);
    const along = (place: Vec3): Vec3 => add(place, by);
    return { state: { ...state, at: turnedValues(state.at, along), limbs: state.limbs.map((limb) => ({ ...limb, from: along(limb.from), to: along(limb.to) })), pins: state.pins.map(along) }, travel: sub(way, by) };
  }

  function broadSides({ net }: Level, at: Float64Array): Float64Array {
    const sides = new Float64Array(at.length);
    for (const { first, columns, rows } of net.panels) for (let row = 0; row <= rows; row++) for (let column = 0; column <= columns; column++) {
      const corner = first + row * (columns + 1) + column;
      const point = net.pointOf[corner]!;
      if (net.cornerOf[point] !== corner) continue;
      const k = point * 3;
      const [left, right] = [net.pointOf[column > 0 ? corner - 1 : corner]! * 3, net.pointOf[column < columns ? corner + 1 : corner]! * 3];
      const [low, high] = [net.pointOf[row > 0 ? corner - columns - 1 : corner]! * 3, net.pointOf[row < rows ? corner + columns + 1 : corner]! * 3];
      const [ux, uy, uz] = [at[right]! - at[left]!, at[right + 1]! - at[left + 1]!, at[right + 2]! - at[left + 2]!];
      const [vx, vy, vz] = [at[high]! - at[low]!, at[high + 1]! - at[low + 1]!, at[high + 2]! - at[low + 2]!];
      const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
      const size = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
      sides[k] = nx / size;
      sides[k + 1] = ny / size;
      sides[k + 2] = nz / size;
    }
    return sides;
  }

  function movedByAir(pace: Float64Array, sides: Float64Array, { gravity, wind }: ClothSurroundings, travels: Vec3, seconds: number): void {
    const calm = 1 - Math.exp(-matter.calms * seconds);
    const [wx, wy, wz] = wind;
    for (let k = 0; k < pace.length; k += 3) {
      const nx = sides[k]!;
      const ny = sides[k + 1]!;
      const nz = sides[k + 2]!;
      const broad = (pace[k]! - wx) * nx + (pace[k + 1]! - wy) * ny + (pace[k + 2]! - wz) * nz;
      const lost = broad * (1 - 1 / (1 + drag * Math.abs(broad) * seconds));
      pace[k]! += (travels[0] - pace[k]!) * calm - nx * lost + gravity[0] * seconds;
      pace[k + 1]! += (travels[1] - pace[k + 1]!) * calm - ny * lost + gravity[1] * seconds;
      pace[k + 2]! += (travels[2] - pace[k + 2]!) * calm - nz * lost + gravity[2] * seconds;
    }
  }

  function simulated(state: ClothState, around: ClothSurroundings, travel: Vec3, whole: number): ClothState {
    const level = levelOf(state);
    const { net, light, pinned, feelers, apart, gap } = level;
    const at = Float64Array.from(state.at);
    const pace = Float64Array.from(state.pace);
    const before = new Float64Array(at.length);
    const steps = Math.max(1, Math.round(whole / CLOTH_LEVELS.seconds[movedLevel(state.level)]!));
    const seconds = whole / steps;
    const perSquare = 1 / (seconds * seconds);
    const ledBack = 1 - Math.exp(-CLOTH_MOVES.comesBack * seconds);
    const damped = { before, lag: matter.damping / seconds };
    const travels = scale(travel, 1 / whole);
    const rubbing = { gap, friction: matter.friction };
    const hold = holdOf(state, movedLevel(state.level));
    const ridesAt = (when: Pick<ClothState, 'limbs' | 'wearer'>): Float64Array => pickedFrom(net, finest, inWorld(hungNow({ ...state, ...when }), when.wearer));
    const hung = state.rides ? ridesAt(around) : undefined;
    if (hung && state.strays) for (let time = 0; time < CLOTH_MOVES.smooths; time++) pullThreads(hung, light, net.threads, 0);
    const hungBefore = hold && state.limbs.length === around.limbs.length ? ridesAt(state) : hung;
    const { strays } = state;
    const limbs = limbsMoving(state.limbs, around.limbs, travel);
    const looks = Math.min(steps, looksNeeded(limbs, travel));
    const lookAt = (look: number): readonly MetLimb[] => limbsMet(at.map((value, k) => value + (pace[k]! * whole) / looks / 2), feelers, limbs, [look / looks, (look + 1) / looks], gap, strays);
    let met: readonly MetLimb[] = [];
    const planes = planesMet(at, around.bodies, gap + CLOTH_TOUCH.looksAhead);
    const sides = broadSides(level, at);
    const furthest = CLOTH_MOVES.fastest * net.cell;
    for (let step = 0; step < steps; step++) {
      if (Math.floor((step * looks) / steps) > Math.floor(((step - 1) * looks) / steps)) {
        met = lookAt(Math.floor((step * looks) / steps));
        apart?.find(at);
      }
      before.set(at);
      movedByAir(pace, sides, around, travels, seconds);
      for (let k = 0; k < at.length; k++) at[k]! += Math.max(-furthest, Math.min(furthest, pace[k]! * seconds));
      for (const [point, pin] of pinned) {
        const [was, now] = [state.pins[pin] ?? around.pins[pin]!, around.pins[pin]!];
        for (let axis = 0; axis < 3; axis++) at[point * 3 + axis] = was[axis]! + ((now[axis]! - was[axis]!) * (step + 1)) / steps;
      }
      if (hung && strays) for (let k = 0; k < at.length; k++) at[k]! += (hung[k]! - at[k]!) * ledBack * Math.min(1, strays[Math.floor(k / 3)]!);
      if (hold && hung && hungBefore) heldOn(at, light, hold, hungBefore, hung, (step + 1) / steps);
      flattenFolds(at, light, net.folds, perSquare, damped);
      pullThreads(at, light, net.slants, perSquare, damped);
      pullThreads(at, light, net.threads, perSquare);
      if (!strays) apart?.keep(at, before, light, matter.friction);
      keepOffLimbs(at, before, light, feelers, met, step / steps, (step + 1) / steps, rubbing, strays);
      keepOffPlanes(at, before, light, planes, rubbing);
      for (let k = 0; k < at.length; k++) pace[k] = (at[k]! - before[k]!) / seconds;
    }
    return { ...state, at, pace, limbs: around.limbs, pins: around.pins, wearer: around.wearer, strays: straying(hold && strays, at, net.threads, whole, hold ? CLOTH_HOLDS.spreads : 0), eases: easedFurther(state.eases, whole) };
  }

  function isWild(state: ClothState, { limbs, wearer }: ClothSurroundings, looks: number): boolean {
    const travel = sub(wearer.at, state.wearer.at);
    return length(travel) <= CLOTH_MOVES.leaps && looksNeeded(limbsMoving(state.limbs, limbs, travel), travel) > looks;
  }

  function redressed(state: ClothState, around: ClothSurroundings, pace: Vec3): ClothState {
    const { hung, rides, wearer } = state;
    if (!rides || rides.limbs.length !== around.limbs.length) return { ...state, tangled: 0 };
    const level = Math.max(movedLevel(state.level), CLOTH_MOVES.unrestOn);
    const { net, pinned } = levels[level]!;
    const world = inWorld(hung, wearer);
    const at = pickedFrom(net, finest, world);
    const limbsAtRest = rides.limbs.map((limb) => ({ ...limb, from: placedBy(wearer, limb.from), to: placedBy(wearer, limb.to) }));
    const pinsAtRest = around.pins.map((pin, index): Vec3 => {
      const held = pinned.find(([, each]) => each === index);
      return held ? [at[held[0] * 3]!, at[held[0] * 3 + 1]!, at[held[0] * 3 + 2]!] : pin;
    });
    const posed = (share: number): Pick<ClothSurroundings, 'limbs' | 'pins'> => ({ limbs: around.limbs.map((limb, index) => ({ ...limb, from: mix(limbsAtRest[index]!.from, limb.from, share), to: mix(limbsAtRest[index]!.to, limb.to, share) })), pins: around.pins.map((pin, index) => mix(pinsAtRest[index]!, pin, share)) });
    let dressed: ClothState = { ...state, level, at, pace: new Float64Array(at.length), strays: undefined, eases: undefined, tangled: 0, ...posed(0) };
    for (let round = 1; round <= CLOTH_MOVES.redressedIn; round++) dressed = simulated(dressed, { ...around, ...posed(round / CLOTH_MOVES.redressedIn) }, [0, 0, 0], CLOTH_MOVES.settleStep);
    const fresh = { ...atLevel({ ...dressed, pace: dressed.pace.map((_, k) => pace[k % 3]!) }, state.level), eases: undefined };
    const [shown, now] = [spreadFrom(state), spreadFrom(fresh)];
    return { ...fresh, eases: shown.map((value, k) => value - now[k]! + (state.eases?.[k] ?? 0)) };
  }

  function step(state: ClothState, around: ClothSurroundings, whole: number): ClothState {
    const seconds = Math.min(whole, CLOTH_MOVES.most);
    if (seconds <= 0) return state;
    const unrest = state.strays || isWild(state, around, CLOTH_MOVES.whips) ? CLOTH_MOVES.calmsIn : Math.max(0, state.unrest - seconds);
    const level = Math.max(levelFor(finest.cell, around.pixel, state.level), unrest > 0 ? CLOTH_MOVES.unrestOn : 0);
    const here = atLevel(state, level);
    if (level === CARRIED) {
      const leaping = leapt(here, around.wearer);
      const at = here.rides ? pickedFrom(levels[coarsest]!.net, finest, inWorld(hungNow({ ...here, ...around }), around.wearer)) : leaping.at;
      return { ...leaping, at, limbs: around.limbs, pace: new Float64Array(at.length), eases: easedFurther(here.eases, seconds), pins: around.pins };
    }
    const along = carriedAlong(here, around, seconds);
    const moved = simulated(along.state, around, along.travel, seconds);
    const tangled = Math.max(0, state.tangled + (moved.strays ? seconds : -seconds));
    const isDue = tangled > (isWild(state, around, 1) ? CLOTH_MOVES.redressedAnyway : CLOTH_MOVES.redressedAfter);
    return isDue ? { ...redressed(moved, around, scale(along.travel, 1 / seconds)), unrest } : { ...moved, tangled, unrest };
  }

  function asHung({ hung, outer, rides }: Hung, { wearer, limbs, pins, pixel }: ClothSurroundings): ClothState {
    const at = inWorld(hung, wearer);
    return atLevel({ level: 0, at, pace: new Float64Array(at.length), limbs, pins, wearer, outer, hung, rides, strays: undefined, tangled: 0, unrest: 0, eases: undefined }, levelFor(finest.cell, pixel));
  }

  function settled(around: ClothSurroundings, seconds: number): ClothState {
    hungBefore ??= firstHung(around, seconds);
    return { ...asHung(hungBefore, around), eases: undefined };
  }

  function firstHung(around: ClothSurroundings, seconds: number): ClothState {
    const at = new Float64Array(finest.points * 3);
    finest.cornerOf.forEach((corner, point) => {
      const { panel, across, down } = finest.places[corner]!;
      at.set(placedBy(around.wearer, cut.panels[panel]!.laid(across, down)), point * 3);
    });
    let state: ClothState = { level: 0, at, pace: new Float64Array(at.length), limbs: around.limbs, pins: around.pins, wearer: around.wearer, outer: outerSide(at, broadSides(levels[0]!, at), around.limbs), hung: new Float64Array(0), rides: undefined, strays: undefined, tangled: 0, unrest: 0, eases: undefined };
    const rounds = Math.ceil(seconds / CLOTH_MOVES.settleStep);
    const { startsThin, fullAfter } = CLOTH_MOVES;
    for (let round = 0; round < rounds; round++) {
      const grown = Math.min(1, startsThin + ((1 - startsThin) * round) / (rounds * fullAfter));
      const moved = simulated(state, { ...around, limbs: around.limbs.map((limb) => ({ ...limb, radiusFrom: limb.radiusFrom * grown, radiusTo: limb.radiusTo * grown })) }, [0, 0, 0], CLOTH_MOVES.settleStep);
      state = { ...moved, pace: moved.pace.map((value) => value * CLOTH_MOVES.settleKeeps) };
    }
    const { wearer } = around;
    const hung = turnedValues(state.at, (place) => foundIn(wearer, place));
    return { ...state, hung, rides: ridesOn(hung, limbsIn(wearer, around.limbs)) };
  }

  function drawn(state: ClothState, places: Float32Array, normals: Float32Array): void {
    const shape = spreadFrom(state).map((value, k) => value + (state.eases?.[k] ?? 0));
    broughtOut(shape, broadSides(levels[0]!, shape), state.outer, levels[0]!.feelers, state.limbs, matter.thick * (1 + movedLevel(state.level)), CLOTH_MOVES.clears);
    const { at: [ox, oy, oz], turn, size } = state.wearer;
    const back = undone(turn);
    const [ax, ay, az] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((axis) => rotateByQuaternion(back, axis as unknown as Vec3)) as [Vec3, Vec3, Vec3];
    const local = new Float64Array(shape.length);
    for (let k = 0; k < shape.length; k += 3) {
      const [x, y, z] = [(shape[k]! - ox) / size, (shape[k + 1]! - oy) / size, (shape[k + 2]! - oz) / size];
      for (let axis = 0; axis < 3; axis++) local[k + axis] = ax[axis]! * x + ay[axis]! * y + az[axis]! * z;
    }
    const facing = normalsOf(local, finest);
    finest.pointOf.forEach((point, corner) => {
      for (let axis = 0; axis < 3; axis++) {
        places[corner * 3 + axis] = local[point * 3 + axis]!;
        normals[corner * 3 + axis] = facing[point * 3 + axis]!;
      }
    });
  }

  return { mesh: { corners: finest.places.length, triangles: finest.triangles, places: finest.places }, work: [...nets.map(({ points }, level) => points / CLOTH_LEVELS.seconds[level]!), 0], settled, step, drawn };
}

function normalsOf(at: Float64Array, { triangles, pointOf }: ClothNet): Float64Array {
  const normals = new Float64Array(at.length);
  for (let t = 0; t < triangles.length; t += 3) {
    const [a, b, c] = [pointOf[triangles[t]!]! * 3, pointOf[triangles[t + 1]!]! * 3, pointOf[triangles[t + 2]!]! * 3];
    const [ux, uy, uz] = [at[b]! - at[a]!, at[b + 1]! - at[a + 1]!, at[b + 2]! - at[a + 2]!];
    const [vx, vy, vz] = [at[c]! - at[a]!, at[c + 1]! - at[a + 1]!, at[c + 2]! - at[a + 2]!];
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const k of [a, b, c]) {
      normals[k]! += nx;
      normals[k + 1]! += ny;
      normals[k + 2]! += nz;
    }
  }
  for (let k = 0; k < normals.length; k += 3) {
    const size = Math.sqrt(normals[k]! ** 2 + normals[k + 1]! ** 2 + normals[k + 2]! ** 2) || 1;
    normals[k]! /= size;
    normals[k + 1]! /= size;
    normals[k + 2]! /= size;
  }
  return normals;
}
