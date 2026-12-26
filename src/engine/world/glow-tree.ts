/** @central The tree of light. It is a drawing of the planet's magnetic pole that happens to look like a tree: every strand of it is a true field line of one long coil that stands in the ground. The winding is thin along the trunk and thick in the crown. Lines of the crown's own winding never leave it: they come out at the top, roll over and go back in at the waist, and together make the torus of the crown. Lines that come up out of the ground pass through the torus; the inner ones escape to space, the outer ones sink back round the crown and into the snow as roots. It stands exactly opposite the great mountain, where the sun never rises, as the mountain stands where it never sets. SHELLS says which lines are drawn: `from` is how far from the axis a line starts, as a share of the coil's radius, in the crown for the torus and in the trunk for the others, and `meridians` how many of it stand around the axis. */
import { add, anyPerpendicular, cross, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { type AxialPlace, type Coils, fieldLine } from './coil-field.ts';
import { mountOf } from './mount.ts';
import { nearestWhere } from './places.ts';
import { SKY_FRAME } from './sky.ts';

export const GLOW_TREE = {
  threads: 8,
  segments: 112,
  coilRadius: 7,
  foot: -6,
  waist: 160,
  top: 285,
  trunkWinds: 0.25,
  rootsFrom: -12,
  spaceHeight: 760,
  spaceReach: 620,
  fadesFrom: 330,
  outerFades: 0.55,
  windingDims: 0.15,
  windingClears: 3,
  threadApart: 0.035,
  dispersion: 0.01,
  longestSegment: 26,
  sharpestTurn: 0.16,
  beatMetres: 150,
  riseSpeed: 36,
  beatRest: 0.4,
  turnSpeed: 0.006,
  tremble: 0.5,
  trembleScale: 0.22,
  trembleSpeed: 0.7,
  strandWidth: 0.21,
  brightness: 0.9,
  clearing: 22,
  driestMargin: 1.5,
  sparsestDetail: 0.25,
  rageLight: 1.6,
  rageTremble: 3,
  rageFlicker: 0.5,
} as const;

export type ShellKind = 'torus' | 'space' | 'roots';

export interface Shell {
  readonly kind: ShellKind;
  readonly from: number;
  readonly meridians: number;
}

export const SHELLS: readonly Shell[] = [
  { kind: 'torus', from: 0.57, meridians: 20 },
  { kind: 'torus', from: 0.64, meridians: 20 },
  { kind: 'torus', from: 0.72, meridians: 20 },
  { kind: 'torus', from: 0.81, meridians: 20 },
  { kind: 'torus', from: 0.91, meridians: 20 },
  { kind: 'space', from: 0.1, meridians: 16 },
  { kind: 'space', from: 0.24, meridians: 16 },
  { kind: 'space', from: 0.35, meridians: 16 },
  { kind: 'space', from: 0.46, meridians: 16 },
  { kind: 'roots', from: 0.92, meridians: 16 },
];

const TREE = GLOW_TREE;
const CHANNELS = 3;
const FULL_TURN = 2 * Math.PI;
const GOLDEN_SHARE = 0.61803399;
const LONGEST_LINE = 4000;

export const BUNDLES = SHELLS.reduce((sum, { meridians }) => sum + meridians, 0);
export const FILAMENTS = BUNDLES * TREE.threads;
export const SAMPLES_PER_LINE = TREE.segments + 1;

export const TREE_COILS: Coils = {
  radius: TREE.coilRadius,
  ends: [
    { height: TREE.foot, winds: TREE.trunkWinds },
    { height: TREE.waist, winds: 1 - TREE.trunkWinds },
    { height: TREE.top, winds: -1 },
  ],
};

export function filamentsShown(detail: number): number {
  const share = Math.max(TREE.sparsestDetail, Math.min(1, detail));
  return Math.ceil(TREE.threads * share) * BUNDLES;
}

export function glowGain(detail: number): number {
  return Math.sqrt(FILAMENTS / filamentsShown(detail));
}

export interface LineSample extends AxialPlace {
  readonly beats: number;
  readonly light: number;
}

const apart = (a: AxialPlace, b: AxialPlace): number => Math.hypot(b.out - a.out, b.up - a.up);

function wholeLine(kind: ShellKind, share: number): readonly AxialPlace[] {
  const crownMiddle = (TREE.waist + TREE.top) / 2;
  if (kind === 'torus') {
    const from = { out: share * TREE.coilRadius, up: crownMiddle };
    let hasLeft = false;
    const orbit = fieldLine(TREE_COILS, from, 1, ({ out, up }, metres) => {
      hasLeft ||= out > TREE.coilRadius;
      return (hasLeft && out < TREE.coilRadius && up > crownMiddle) || metres > LONGEST_LINE;
    });
    return [...orbit.slice(0, -1), from];
  }
  const inTrunk = { out: share * TREE.coilRadius, up: TREE.waist / 2 };
  const isGone = ({ out, up }: AxialPlace): boolean => up > TREE.spaceHeight || up < TREE.rootsFrom || out > TREE.spaceReach;
  const down = fieldLine(TREE_COILS, inTrunk, -1, (place) => isGone(place) || place.out > TREE.coilRadius);
  let hasFallen = false;
  const upward = fieldLine(TREE_COILS, inTrunk, 1, (place, metres) => {
    hasFallen ||= place.out > TREE.coilRadius && place.up < TREE.waist;
    return isGone(place) || (hasFallen && place.out < TREE.coilRadius) || metres > LONGEST_LINE;
  });
  return [...down.slice(1).reverse(), ...upward];
}

function runningSums(line: readonly AxialPlace[], costOf: (index: number) => number): readonly number[] {
  const sums = [0];
  for (let index = 1; index < line.length; index++) sums.push(sums[index - 1]! + costOf(index));
  return sums;
}

function turnAt(line: readonly AxialPlace[], index: number): number {
  const [before, here, after] = [line[index - 1]!, line[index]!, line[index + 1]];
  if (!after) return 0;
  const [a, b] = [Math.atan2(here.up - before.up, here.out - before.out), Math.atan2(after.up - here.up, after.out - here.out)];
  return Math.abs(Math.atan2(Math.sin(b - a), Math.cos(b - a)));
}

function lightOf(kind: ShellKind, { out, up }: AxialPlace): number {
  const inTheOpen = TREE.windingDims + (1 - TREE.windingDims) * smoothstep(TREE.coilRadius, TREE.windingClears * TREE.coilRadius, out);
  if (kind === 'torus') return inTheOpen;
  if (kind === 'space') return inTheOpen * (1 - smoothstep(TREE.fadesFrom, TREE.spaceHeight, Math.hypot(out, up)));
  return inTheOpen * (1 - TREE.outerFades * smoothstep(TREE.coilRadius, TREE.waist, out));
}

export function sampledLine(kind: ShellKind, share: number): readonly LineSample[] {
  const line = wholeLine(kind, share);
  const metres = runningSums(line, (index) => apart(line[index - 1]!, line[index]!));
  const effort = runningSums(line, (index) => apart(line[index - 1]!, line[index]!) / TREE.longestSegment + turnAt(line, index) / TREE.sharpestTurn);
  const length = metres.at(-1)!;
  const beatMetres = kind === 'torus' ? length / Math.max(1, Math.round(length / TREE.beatMetres)) : TREE.beatMetres;
  let next = 1;
  return Array.from({ length: SAMPLES_PER_LINE }, (_, sample) => {
    const wanted = (sample / TREE.segments) * effort.at(-1)!;
    while (next < line.length - 1 && effort[next]! < wanted) next += 1;
    const between = Math.min(1, (wanted - effort[next - 1]!) / Math.max(1e-9, effort[next]! - effort[next - 1]!));
    const [from, to] = [line[next - 1]!, line[next]!];
    const place = { out: from.out + (to.out - from.out) * between, up: from.up + (to.up - from.up) * between };
    return { ...place, beats: (metres[next - 1]! + (metres[next]! - metres[next - 1]!) * between) / beatMetres, light: lightOf(kind, place) };
  });
}

export interface Filament {
  readonly line: number;
  readonly angle: number;
  readonly own: number;
  readonly channel: number;
}

export interface TreeLines {
  readonly lines: readonly (readonly LineSample[])[];
  readonly filaments: readonly Filament[];
  readonly reach: { readonly middle: number; readonly radius: number };
}

function boundsOf(lines: TreeLines['lines']): TreeLines['reach'] {
  const middle = TREE.spaceHeight / 2;
  return { middle, radius: Math.max(...lines.flat().filter(({ light }) => light > 0).map(({ out, up }) => Math.hypot(out, up - middle))) };
}

export function treeLines(): TreeLines {
  const lines = SHELLS.flatMap(({ kind, from }) => Array.from({ length: CHANNELS }, (_, channel) => sampledLine(kind, from + (channel - 1) * TREE.dispersion)));
  const bundles = SHELLS.flatMap(({ meridians }, shell) => Array.from({ length: meridians }, (_, meridian) => ({ shell, angle: ((meridian + (shell % 2) / 2) / meridians) * FULL_TURN })));
  const filaments = Array.from({ length: FILAMENTS }, (_, filament): Filament => {
    const { shell, angle } = bundles[filament % BUNDLES]!;
    const own = ((filament + 1) * GOLDEN_SHARE) % 1;
    const channel = Math.floor(filament / BUNDLES) % CHANNELS;
    return { line: shell * CHANNELS + channel, angle: angle + (own - 0.5) * TREE.threadApart, own, channel };
  });
  return { lines, filaments, reach: boundsOf(lines) };
}

export interface TreeSite {
  readonly base: Vec3;
  readonly east: Vec3;
  readonly up: Vec3;
  readonly north: Vec3;
}

export interface Land {
  readonly under: (direction: Vec3) => { readonly radius: number };
  readonly sea?: number;
}

export function siteAt(direction: Vec3, land: Land): TreeSite {
  const up = normalize(direction);
  const east = normalize(anyPerpendicular(up));
  return { base: scale(up, land.under(up).radius), east, up, north: cross(up, east) };
}

export function treeSiteOn(seed: number, land: Land): TreeSite {
  const darkest = scale(mountOf(seed)?.up ?? SKY_FRAME.axis, -1);
  const isDry = (direction: Vec3): boolean => land.under(direction).radius > (land.sea ?? -Infinity) + GLOW_TREE.driestMargin;
  return siteAt(nearestWhere(darkest, isDry) ?? darkest, land);
}

export function inTreeFrame(site: TreeSite, local: Vec3): Vec3 {
  return add(site.base, add(scale(site.east, local[0]), add(scale(site.up, local[1]), scale(site.north, local[2]))));
}
