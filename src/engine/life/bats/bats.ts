/** @central The red bats of the blue caves. They come out of a dark door in the rock ahead of the being, and where there is none out of the dark at the far end of the longest clear line before him, one behind the other in the figures of plan.ts, and each flies at the part of him its figure names. A bat follows him until a moment before it arrives; from then on it holds its line, so that he can get out of its way. Past him it climbs, feels its way along the rock and is gone into the dark. They know the rock only through `clearMetres`, so any cave will do. Everything is in the caves' own metres, y up. */
import type { Restore } from '../../math/restore.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { add, cross, distanceBetween, dot, length, mix, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { createRng, type Rng } from '../../rng/rng.ts';
import { BAT, BAT_AIMS, BAT_FIGURES, BAT_LANE, BAT_SQUEAKS, BAT_TIMES, type BatAim } from './plan.ts';

export interface BatAir {
  readonly clearMetres: (from: Vec3, way: Vec3, most: number) => number;
}

export type BatDoor = readonly Vec3[];

export interface Quarry {
  readonly feet: Vec3;
  readonly ahead: Vec3;
  readonly speed: number;
}

export interface Bat {
  readonly slot: number;
  readonly aim: BatAim;
  readonly through: BatDoor;
  readonly line: Vec3;
  readonly at: Vec3;
  readonly way: Vec3;
  readonly pace: number;
  readonly own: number;
  readonly age: number;
  readonly isHeld: boolean;
  readonly passed: number;
  readonly leaves: number;
  readonly beat: number;
  readonly roll: number;
  readonly squeaksIn: number;
}

export interface BatSqueak {
  readonly at: Vec3;
  readonly pitch: number;
  readonly loud: number;
}

export interface Bats {
  readonly step: (quarry: Quarry | undefined, seconds: number) => void;
  readonly each: () => readonly Bat[];
  readonly squeaks: () => readonly BatSqueak[];
  readonly rows: () => Float32Array;
  readonly keep: () => Restore;
}

export const BAT_ROW_FLOATS = 12;
const UP: Vec3 = [0, 1, 0];
const FIGURES = Object.keys(BAT_FIGURES);

interface Waiting {
  readonly at: number;
  readonly aim: BatAim;
}

interface Figure {
  readonly from: BatDoor;
  readonly waiting: readonly Waiting[];
}

const between = ([from, to]: readonly [number, number], roll: number): number => from + (to - from) * roll;
const rightOf = (ahead: Vec3): Vec3 => normalize(cross(UP, ahead));

export function placeOf(bat: Bat): Vec3 {
  const { metres, perSecond, calmsFrom } = BAT.weaves;
  if (bat.isHeld) return bat.at;
  const left = distanceBetween(bat.at, bat.line) / bat.pace;
  const free = smoothstep(BAT.commitsBefore, calmsFrom, left) * smoothstep(0, BAT.opensIn, bat.age) * metres;
  const turn = 2 * Math.PI * (bat.age * perSecond + bat.own);
  return add(bat.at, add(scale(rightOf(bat.way), Math.sin(turn) * free), [0, Math.sin(turn * 1.7) * free * 0.5, 0]));
}

export const shownOf = (bat: Bat): number => smoothstep(0, BAT.opensIn, bat.age) * (1 - smoothstep(0, BAT.closesIn, bat.leaves));

function turnedToward(way: Vec3, wanted: Vec3, most: number): Vec3 {
  const angle = Math.acos(Math.max(-1, Math.min(1, dot(way, wanted))));
  return angle < 1e-4 ? wanted : normalize(mix(way, wanted, Math.min(1, most / angle)));
}

export function laneFor({ feet, ahead }: Quarry, air: BatAir): Vec3 | undefined {
  const { least, most, ways, widest, rises, fromWall, prefersAhead } = BAT_LANE;
  const eye = add(feet, [0, BAT_AIMS.face[1], 0]);
  const right = rightOf(ahead);
  let best: Vec3 | undefined;
  let worth = 0;
  for (let index = 0; index < ways; index++) {
    const aside = ((index / (ways - 1)) * 2 - 1) * widest;
    for (const rise of rises) {
      const way = normalize(add(add(scale(ahead, Math.cos(aside)), scale(right, Math.sin(aside))), [0, rise, 0]));
      const metres = air.clearMetres(eye, way, most) - fromWall;
      const own = metres * (prefersAhead + (1 - prefersAhead) * Math.cos(aside));
      if (metres > least && own > worth) [best, worth] = [add(eye, scale(way, metres)), own];
    }
  }
  return best;
}

export function doorFor({ feet, ahead }: Quarry, doors: readonly BatDoor[], air: BatAir): BatDoor | undefined {
  const eye = add(feet, [0, BAT_AIMS.face[1], 0]);
  return doors.find((door) => {
    const line = sub(door.at(-1)!, eye);
    const metres = length(line);
    return metres > BAT_LANE.least && dot(line, ahead) > BAT_LANE.doorsAhead * metres && air.clearMetres(eye, scale(line, 1 / metres), metres) >= metres;
  });
}

function aimed({ feet, ahead, speed }: Quarry, aim: BatAim, seconds: number, from: Vec3): Vec3 {
  const [aside, above] = BAT_AIMS[aim];
  const facing = normalize([feet[0] - from[0], 0, feet[2] - from[2]]);
  return add(add(feet, scale(ahead, speed * seconds)), add(scale(rightOf(facing), aside), [0, Math.max(above, between([above, BAT.crossesAt], dot(rightOf(facing), ahead) ** 2)), 0]));
}

function clearWay(bat: Bat, wanted: Vec3, air: BatAir): Vec3 {
  const right = rightOf(wanted);
  const ways = [wanted, ...[0.5, -0.5, 1, -1].map((aside) => normalize(add(wanted, scale(right, aside)))), normalize(add(wanted, [0, -0.6, 0])), normalize(add(wanted, UP))];
  const felt = ways.map((way) => air.clearMetres(bat.at, way, BAT.feels));
  const free = felt.findIndex((metres) => metres >= BAT.feels);
  return ways[free >= 0 ? free : felt.indexOf(Math.max(...felt))]!;
}

const beatAfter = (bat: Bat, seconds: number): number => bat.beat + BAT.beatsPerSecond * seconds * (0.85 + 0.3 * bat.own);

function throughDoor(bat: Bat, door: Vec3, beyond: BatDoor, seconds: number): Bat {
  const metres = bat.pace * seconds;
  const line = sub(door, bat.at);
  const isThere = length(line) <= metres;
  const way = isThere ? bat.way : normalize(line);
  return { ...bat, through: isThere ? beyond : bat.through, way, at: isThere ? door : add(bat.at, scale(way, metres)), age: bat.age + seconds, beat: beatAfter(bat, seconds), squeaksIn: bat.squeaksIn - seconds };
}

export function stepBat(bat: Bat, quarry: Quarry | undefined, air: BatAir, seconds: number): Bat | undefined {
  const age = bat.age + seconds;
  const beat = beatAfter(bat, seconds);
  const [door, ...beyond] = bat.through;
  if (door) return throughDoor(bat, door, beyond, seconds);
  const left = dot(sub(bat.line, bat.at), bat.way) / bat.pace;
  const isFollowing = !bat.isHeld && quarry !== undefined && left > BAT.commitsBefore;
  let { line, way, isHeld, passed, leaves } = bat;
  if (isFollowing) {
    line = aimed(quarry, bat.aim, distanceBetween(bat.at, line) / bat.pace, bat.at);
    way = turnedToward(way, normalize(sub(line, bat.at)), BAT.steersPerSecond * seconds);
  } else isHeld = true;
  if (left < 0) passed += seconds;
  if (passed > 0.2) way = turnedToward(way, clearWay(bat, normalize([way[0], BAT.climbs, way[2]]), air), BAT.steersPerSecond * seconds);
  const isBlocked = air.clearMetres(bat.at, way, bat.pace * seconds * 2 + 0.1) < bat.pace * seconds * 2;
  if (passed > BAT.fliesOnFor || age > BAT.livesFor || isBlocked) leaves += seconds;
  if (leaves > BAT.closesIn) return undefined;
  const turning = dot(cross(bat.way, way), UP) / seconds;
  const roll = bat.roll + (Math.max(-0.9, Math.min(0.9, turning * 0.4)) - bat.roll) * (1 - Math.exp(-8 * seconds));
  return { ...bat, line, way, isHeld, passed, leaves, age, beat, roll, at: add(bat.at, scale(way, isBlocked ? 0 : bat.pace * seconds)), squeaksIn: bat.squeaksIn - seconds };
}

function packed(bat: Bat, row: Float32Array, from: number): void {
  const left = Math.abs(dot(sub(bat.line, bat.at), bat.way));
  const tuck = !bat.isHeld || bat.aim === 'over' ? 0 : 1 - smoothstep(BAT.tucksWithin * 0.4, BAT.tucksWithin, left);
  row.set([...placeOf(bat), shownOf(bat), ...bat.way, bat.beat, bat.roll, tuck, bat.own, 0], from);
}

export function createBats(air: BatAir, doors: readonly BatDoor[] = [], seed: number = BAT_TIMES.seed): Bats {
  const rows = new Float32Array(BAT.most * BAT_ROW_FLOATS);
  let bats: readonly Bat[] = [];
  let squeaks: readonly BatSqueak[] = [];
  let figure: Figure | undefined;
  let clock = 0;
  let rests: number | undefined;
  let told = 0;
  let last = -1;
  const rollFor = (salt: number): Rng => createRng(seed + told * 131 + salt);

  const begin = (quarry: Quarry): void => {
    const lane = laneFor(quarry, air);
    const from = doorFor(quarry, doors, air) ?? (lane && [lane]);
    if (!from) {
      rests = BAT_TIMES.looksAgainIn;
      return;
    }
    const roll = rollFor(0);
    const next = last < 0 ? 0 : (last + 1 + Math.floor(roll() * (FIGURES.length - 1))) % FIGURES.length;
    last = next;
    told += 1;
    let at = clock;
    figure = { from, waiting: BAT_FIGURES[FIGURES[next]!]!.map(({ after, aim }) => ({ at: (at += after), aim })) };
    rests = undefined;
  };

  const release = (quarry: Quarry): void => {
    if (!figure) return;
    const [next, ...later] = figure.waiting;
    if (!next) {
      figure = undefined;
      rests = between(BAT_TIMES.between, rollFor(1)());
      return;
    }
    const slot = Array.from({ length: BAT.most }, (_, index) => index).find((index) => bats.every((bat) => bat.slot !== index));
    if (next.at > clock || slot === undefined) return;
    const roll = rollFor(10 + later.length);
    const { from } = figure;
    const [start, ...through] = from as [Vec3, ...Vec3[]];
    const opening = from.at(-1)!;
    const metres = distanceBetween(opening, quarry.feet);
    const pace = BAT.speed * (1 + BAT.paceVaries * (figure.waiting.length % 2 ? 0 : roll() - 0.5));
    const line = aimed(quarry, next.aim, metres / pace, opening);
    bats = [...bats, { slot, aim: next.aim, through, line, at: start, way: normalize(sub(through[0] ?? line, start)), pace, own: roll(), age: 0, isHeld: false, passed: 0, leaves: 0, beat: roll(), roll: 0, squeaksIn: 0.1 + 0.3 * roll() }];
    figure = { from, waiting: later };
  };

  const squeaked = (quarry: Quarry | undefined): void => {
    const heard: BatSqueak[] = [];
    bats = bats.map((bat) => {
      if (bat.squeaksIn > 0) return bat;
      const roll = createRng(seed + bat.slot * 977 + Math.floor(clock * 60));
      const isNear = quarry !== undefined && length(sub(bat.at, quarry.feet)) < BAT_SQUEAKS.nearWithin;
      heard.push({ at: placeOf(bat), pitch: between(BAT_SQUEAKS.pitch, bat.own) * (0.94 + 0.12 * roll()), loud: between(BAT_SQUEAKS.loud, roll()) });
      return { ...bat, squeaksIn: between(isNear ? BAT_SQUEAKS.nearEvery : BAT_SQUEAKS.every, roll()) };
    });
    squeaks = heard;
  };

  return {
    each: () => bats,
    squeaks: () => squeaks,
    rows: () => rows,
    step: (quarry, seconds) => {
      clock += seconds;
      if (!quarry) [figure, rests] = [undefined, undefined];
      else if (figure) release(quarry);
      else if (bats.length === 0) {
        rests = (rests ?? between(BAT_TIMES.firstAfter, rollFor(2)())) - seconds;
        if (rests <= 0) begin(quarry);
      }
      if (bats.length === 0 && squeaks.length === 0) return;
      bats = bats.flatMap((bat) => stepBat(bat, quarry, air, seconds) ?? []);
      squeaked(quarry);
      for (let slot = 0; slot < BAT.most; slot++) rows[slot * BAT_ROW_FLOATS + 3] = 0;
      bats.forEach((bat) => packed(bat, rows, bat.slot * BAT_ROW_FLOATS));
    },
    keep: () => {
      const kept = { bats, figure, clock, rests, told, last };
      return () => {
        ({ bats, figure, clock, rests, told, last } = kept);
        squeaks = [];
        rows.fill(0);
        bats.forEach((bat) => packed(bat, rows, bat.slot * BAT_ROW_FLOATS));
      };
    },
  };
}
