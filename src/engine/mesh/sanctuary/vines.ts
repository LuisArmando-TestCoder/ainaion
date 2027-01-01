/** @central Enredaderas: climbing plants in strands. A climber follows the ivy rule: each step leans on the way it was going, is drawn up towards light, strays a little at random and keeps to the wall, stops where the wall is written on, and where the wall ends it spills over and hangs. A hanging strand is a stem with leaves in pairs, a blossom here and there, and it sways more the further down it reaches. Flower arcs wind the same leaves and many blossoms around an arch. */
import type { Vec3 } from '../../math/vec3.ts';
import type { Colour } from '../../world/colour.ts';
import type { FloraPaint } from '../../world/sanctuary-paint.ts';
import type { Hall } from '../../world/sanctuary-maze.ts';
import { archPoint, crownOf, diceOf, floorAt, hallHalfWidth, HALLS, rampartOf, vaultCells, vaultHeight, vaultStands, ribAt, SANCTUARY, wallSpans, wallTop, type Dice, type Lintel, type SanctuaryPlan, type WallRing } from '../../world/sanctuary-plan.ts';
import { refrainOnRuin } from '../../world/clues/refrain.ts';
import { isBefore } from '../../world/writing/bare-walls.ts';
import { FULL_TURN, angleApart } from '../../world/turns.ts';
import { unitOf, type Brush, type Strokes, type Stuff } from './brush.ts';
import { at, DOWN, inward, outward, pick, plus, spread, UP } from './polar.ts';
import { hoopArcs, type Chore } from './stone.ts';

export const VINES = {
  leafStep: 0.21,
  leaf: 0.2,
  stem: 0.035,
  blossomShare: 0.09,
  keepsWay: 0.55,
  towardLight: 0.38,
  strays: 0.62,
  climbStep: 0.23,
  climbLongest: 52,
  branches: 0.05,
  clearOfHeads: 2.4,
  climbersPerMetre: 0.4,
  climbersPerHallMetre: 0.2,
  strandsPerVaultEdge: 0.16,
  climbersEachChore: 8,
  strandsPerRib: 7,
  shortest: 0.3,
  clearOfWords: { margin: 0.35, before: 0.6 },
} as const;

export interface StrandPaint {
  readonly leaves: readonly Colour[];
  readonly blossoms: readonly Colour[];
  readonly stuff: Stuff;
  readonly bornAt?: (share: number) => number;
}

export function hangStrand(brush: Brush, from: Vec3, length: number, dice: Dice, paint: StrandPaint, leaf: number = VINES.leaf): void {
  const steps = Math.max(2, Math.round(length / VINES.leafStep));
  const [driftX, driftZ, turn] = [spread(dice, 0.05), spread(dice, 0.05), dice() * FULL_TURN];
  const own = dice();
  for (let step = 0; step < steps; step++) {
    const down = (step / steps) * length;
    const share = step / steps;
    const spot: Vec3 = [from[0] + driftX * down + Math.sin(down * 1.7 + turn) * 0.06, from[1] - down, from[2] + driftZ * down + Math.cos(down * 1.3 + turn) * 0.06];
    const facing = turn + step * 2.4;
    const normal: Vec3 = unitOf([Math.cos(facing), 0.35, Math.sin(facing)]);
    const taper = 1 - 0.55 * share;
    const born = paint.bornAt?.(share) ?? 0;
    const sway = Math.min(1, down / 6);
    if (step % 3 === 0) brush.dab({ at: plus(spot, UP, -0.2), normal, along: UP, wide: VINES.stem, tall: VINES.leafStep * 3.3, sway }, { colour: pick(paint.leaves, 0.4), stuff: paint.stuff, own, born });
    for (const side of [-1, 1]) {
      const reach: Vec3 = [Math.cos(facing + 1.57) * side, -0.75, Math.sin(facing + 1.57) * side];
      brush.dab({ at: plus(spot, reach, leaf * 0.4 * taper), normal, along: reach, wide: leaf * 0.62 * taper, tall: leaf * 1.35 * taper, sway }, { colour: pick(paint.leaves, dice()), stuff: paint.stuff, own: dice(), born });
    }
    if (dice() < VINES.blossomShare * (1 + 2 * share)) blossom(brush, plus(spot, normal, 0.06), normal, 0.15 + dice() * 0.1, pick(paint.blossoms, dice()), paint.stuff, dice, sway, born);
  }
}

export function blossom(brush: Strokes, spot: Vec3, normal: Vec3, size: number, colour: Colour, stuff: Stuff, dice: Dice, sway = 0, born = 0): void {
  const turn = dice() * FULL_TURN;
  const aside = unitOf([normal[1] + 0.01, -normal[0], normal[2] * 0.2]);
  const petals = 3;
  for (let petal = 0; petal < petals; petal++) {
    const angle = turn + (petal / petals) * Math.PI;
    const across = unitOf([aside[0] * Math.cos(angle) + UP[0], aside[1] * Math.cos(angle) + Math.sin(angle), aside[2] * Math.cos(angle) + 0.01]);
    brush.dab({ at: plus(spot, normal, petal * 0.004), normal, along: across, wide: size * 0.6, tall: size * 1.2, sway }, { colour, stuff, own: dice(), born, isPetal: true });
  }
}

interface Climber {
  readonly angle: number;
  readonly height: number;
  readonly way: number;
}

const isWrittenOn = (plan: SanctuaryPlan, spot: Vec3): boolean => refrainOnRuin(plan).some((writing) => isBefore(writing, spot, VINES.clearOfWords));

function hangClear(brush: Brush, plan: SanctuaryPlan, from: Vec3, length: number, dice: Dice, paint: StrandPaint): void {
  const steps = Math.ceil(length / VINES.leafStep);
  const written = Array.from({ length: steps }, (_, step) => step * VINES.leafStep).find((down) => isWrittenOn(plan, plus(from, DOWN, down)));
  const free = written ?? length;
  if (free > VINES.shortest) hangStrand(brush, from, free, dice, paint);
}

function climb(brush: Brush, plan: SanctuaryPlan, wall: WallRing, side: 1 | -1, from: Climber, dice: Dice, paint: StrandPaint, left: number): void {
  const face = wall.radius + side * (wall.thick / 2 + 0.05);
  const base = floorAt(plan, wall.radius);
  let { angle, height, way } = from;
  const normalAt = side === 1 ? outward : inward;
  for (let step = 0; step < left; step++) {
    const lightward = Math.PI / 2 - way;
    way += lightward * VINES.towardLight * VINES.keepsWay * 0.3 + spread(dice, VINES.strays);
    const next = { angle: angle + (Math.cos(way) * VINES.climbStep) / face, height: height + Math.sin(way) * VINES.climbStep };
    if (next.height < 0.05) {
      way = Math.PI / 2;
      continue;
    }
    if (next.height > wallTop(plan, wall, next.angle)) {
      const overhang = Math.min(height - (dice() < 0.4 ? 0.6 : 1.6), 1 + dice() * 3.4);
      if (overhang > 0.7) hangClear(brush, plan, at(wall.radius - side * (wall.thick / 2 + 0.09), next.angle, base + height), overhang, dice, paint);
      return;
    }
    if (!wallSpans(plan, wall, next.angle).some(([bottom, top]) => next.height > bottom && next.height < top)) {
      if (height > VINES.clearOfHeads + 1) hangClear(brush, plan, at(face, angle, base + height), 0.5 + dice() * 1.1, dice, paint);
      return;
    }
    if (isWrittenOn(plan, at(face, next.angle, base + next.height))) return;
    ({ angle, height } = next);
    const spot = at(face, angle, base + height);
    const normal = normalAt(angle);
    for (const lean of [-1, 1]) {
      const heading = way + lean * 1.1;
      const alongWall: Vec3 = [-Math.sin(angle) * Math.cos(heading), Math.sin(heading) - 0.25, Math.cos(angle) * Math.cos(heading)];
      const size = VINES.leaf * (0.9 + 0.7 * dice());
      brush.dab({ at: plus(plus(spot, alongWall, size * 0.4), normal, 0.03 + dice() * 0.09), normal: unitOf(plus(normal, UP, 0.35)), along: alongWall, wide: size * 0.8, tall: size * 1.35, sway: 0.04 }, { colour: pick(paint.leaves, dice()), stuff: paint.stuff, own: dice() });
    }
    if (dice() < VINES.blossomShare * 0.8) blossom(brush, plus(spot, normal, 0.12), normal, 0.17 + dice() * 0.1, pick(paint.blossoms, dice()), paint.stuff, dice);
    if (dice() < VINES.branches && step < left - 12) climb(brush, plan, wall, side, { angle, height, way: way + (dice() < 0.5 ? 0.9 : -0.9) }, dice, paint, Math.floor((left - step) * 0.6));
  }
}

function arcOfFlowers(brush: Brush, centre: number, radius: number, base: number, halfWidth: number, spring: number, foot: number, depth: number, dice: Dice, paint: StrandPaint): void {
  const jamb = spring - foot;
  const round = halfWidth * 4 * (Math.PI / 3);
  const whole = 2 * jamb + round;
  const spots = Math.round(whole / 0.1);
  for (let index = 0; index < spots; index++) {
    const way = (index / spots) * whole;
    const arch = archPoint(halfWidth, Math.min(1, Math.max(0, (way - jamb) / round)));
    const height = way < jamb ? foot + way : way > jamb + round ? foot + whole - way : spring + arch.height;
    const { aside } = arch;
    const angle = centre + (aside + spread(dice, 0.24)) / radius;
    const out = spread(dice, depth);
    const spot = at(radius + out, angle, base + height + spread(dice, 0.24));
    const normal = unitOf(plus(plus(outward(centre), UP, 0.3), [spread(dice, 1), 0, spread(dice, 1)], 0.6));
    const facing: Vec3 = out < 0 ? [-normal[0], normal[1], -normal[2]] : normal;
    for (let leaf = 0; leaf < 2; leaf++) {
      const heading = unitOf([spread(dice, 1), spread(dice, 1) - 0.3, spread(dice, 1)]);
      brush.dab({ at: plus(spot, heading, 0.08), normal: facing, along: heading, wide: 0.18, tall: 0.32, sway: 0.05 }, { colour: pick(paint.leaves, dice()), stuff: paint.stuff, own: dice() });
    }
    if (dice() < 0.62) blossom(brush, plus(spot, facing, 0.13), facing, 0.2 + dice() * 0.17, pick(paint.blossoms, dice()), paint.stuff, dice, 0.05);
  }
}

function flowerArcs(brush: Brush, plan: SanctuaryPlan, gate: number, dice: Dice, paint: StrandPaint): void {
  for (const wall of [plan.walls[0]!, rampartOf(plan)]) {
    if (wallSpans(plan, wall, gate).length > 0) arcOfFlowers(brush, gate, wall.radius, floorAt(plan, wall.radius), SANCTUARY.gateHalfWidth + 0.22, SANCTUARY.gateSpring, 0.4, wall.thick / 2 + 0.12, dice, paint);
  }
  const inner = plan.walks[0]![0] - 1.4;
  arcOfFlowers(brush, gate, inner, floorAt(plan, inner), SANCTUARY.pathHalfWidth + 0.28, 2.3, 0, 0.16, dice, paint);
}

function climbWall(brush: Brush, plan: SanctuaryPlan, wall: WallRing, dice: Dice, paint: StrandPaint): void {
  climb(brush, plan, wall, dice() < 0.62 ? -1 : 1, { angle: dice() * FULL_TURN, height: 0.1, way: Math.PI / 2 + spread(dice, 0.5) }, dice, paint, Math.round(VINES.climbLongest * (0.35 + 0.65 * dice())));
}

function curtainOpenings(brush: Brush, plan: SanctuaryPlan, wall: WallRing, dice: Dice, paint: StrandPaint): void {
  const base = floorAt(plan, wall.radius);
  for (const opening of wall.openings) {
    const isCrowned = wallSpans(plan, wall, opening.at).some(([bottom]) => bottom > opening.spring);
    const isGate = opening.sill === 0 && opening.halfWidth > 1.3;
    if (!isCrowned || isGate) continue;
    for (let strand = 0; strand < 3; strand++) {
      const from = at(wall.radius + spread(dice, wall.thick * 0.3), opening.at + spread(dice, opening.halfWidth * 0.7) / wall.radius, base + crownOf(opening) - 0.12);
      hangClear(brush, plan, from, Math.min(crownOf(opening) - VINES.clearOfHeads + 0.3, 0.4 + dice() * 1.1), dice, paint);
    }
  }
}

function drapeLintel(brush: Brush, plan: SanctuaryPlan, lintel: Lintel, dice: Dice, paint: StrandPaint): void {
  const strands = Math.round(lintel.sweep * lintel.radius * 1.5);
  for (let strand = 0; strand < strands; strand++) {
    const [angle, side] = [lintel.from + dice() * lintel.sweep, dice() < 0.5 ? -1 : 1];
    const isOnPath = plan.gates.some((gate) => Math.abs(angleApart(angle, gate)) * lintel.radius < SANCTUARY.pathHalfWidth);
    const length = isOnPath ? Math.max(0.4, lintel.top - VINES.clearOfHeads) * dice() : (0.35 + 0.55 * dice()) * lintel.top;
    hangClear(brush, plan, at(lintel.radius + side * (lintel.thick / 2 + 0.04), angle, floorAt(plan, lintel.radius) + lintel.top), length, dice, paint);
  }
}

const overheadLength = (height: number, dice: Dice): number => 0.8 + dice() ** 2 * (height - VINES.clearOfHeads - 1.6);

function drapeDome(brush: Brush, plan: SanctuaryPlan, dice: Dice, paint: StrandPaint): void {
  for (const rib of plan.ribs) {
    for (let strand = 0; strand < VINES.strandsPerRib; strand++) {
      const spot = ribAt(plan, (0.12 + 0.88 * dice()) * rib.reach);
      hangClear(brush, plan, at(spot.radius, rib.angle, spot.height - 0.1), overheadLength(spot.height, dice), dice, paint);
    }
  }
  for (const { from, sweep, share } of hoopArcs(plan)) {
    const hoop = ribAt(plan, share);
    const strands = Math.round(sweep * hoop.radius * 0.7);
    for (let strand = 0; strand < strands; strand++) hangClear(brush, plan, at(hoop.radius, from + dice() * sweep, hoop.height), overheadLength(hoop.height, dice), dice, paint);
  }
}

function drapeVault(brush: Brush, plan: SanctuaryPlan, hall: Hall, dice: Dice, paint: StrandPaint): void {
  const [cells, half] = [vaultCells(hall), hallHalfWidth(hall)];
  for (let cell = 0; cell < cells; cell++) {
    for (let part = 0; part < HALLS.vaultParts; part++) {
      const isEdge = vaultStands(plan, hall, cell, part) && !vaultStands(plan, hall, (cell + 1) % cells, part);
      if (!isEdge || dice() > VINES.strandsPerVaultEdge) continue;
      const radius = hall.middle - half + ((part + dice()) / HALLS.vaultParts) * 2 * half;
      const height = vaultHeight(hall, radius);
      hangClear(brush, plan, at(radius, ((cell + 1) / cells) * FULL_TURN, SANCTUARY.floor + height), overheadLength(height, dice), dice, paint);
    }
  }
}

export function vineChores(brush: Brush, plan: SanctuaryPlan, flora: FloraPaint): readonly Chore[] {
  const dice = diceOf(plan.seed, 80);
  const paint: StrandPaint = { leaves: flora.greens, blossoms: flora.flowers, stuff: 'plant' };
  const climbers = (wall: WallRing): number => Math.ceil((FULL_TURN * wall.radius * (wall.radius > SANCTUARY.heartRadius ? VINES.climbersPerHallMetre : VINES.climbersPerMetre)) / VINES.climbersEachChore);
  return [
    ...plan.walls.flatMap((wall) => Array.from({ length: climbers(wall) }, () => () => {
      for (let climber = 0; climber < VINES.climbersEachChore; climber++) climbWall(brush, plan, wall, dice, paint);
    })),
    ...plan.walls.map((wall) => () => curtainOpenings(brush, plan, wall, dice, paint)),
    () => plan.lintels.forEach((lintel) => drapeLintel(brush, plan, lintel, dice, paint)),
    ...plan.halls.map((hall) => () => drapeVault(brush, plan, hall, dice, paint)),
    () => drapeDome(brush, plan, dice, paint),
    ...plan.gates.map((gate) => () => flowerArcs(brush, plan, gate, dice, paint)),
  ];
}
