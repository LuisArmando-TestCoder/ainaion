/** @central The stone of a sanctuary, drawn from the same plan functions the being and the camera bump into: paved floor laid in rings, stairs into the sea, curved walls with arches and windows, columns, standing stones, lintels, cross walls, tiers of seats, the dome of ribs and hoops over the heart, and the pointed vaults and ribs over the halls. */
import type { Vec3 } from '../../math/vec3.ts';
import type { Colour } from '../../world/colour.ts';
import { along, lathe, type Turned } from '../../world/loft.ts';
import { STONE_PAINT } from '../../world/sanctuary-paint.ts';
import { diceOf, floorAt, growsAt, levelAt, ribAt, ribShareAt, SANCTUARY, seatHeight, wallSpans, type Column, type Dice, type Lintel, type SanctuaryPlan, type Spoke, type WallRing, archPoint, HALLS, hallHalfWidth, rampartOf, slicesOf, soundnessAt, spokeSpans, vaultCells, vaultHeight, vaultStands, type Span } from '../../world/sanctuary-plan.ts';
import type { Hall } from '../../world/sanctuary-maze.ts';
import { angleApart, FULL_TURN } from '../../world/turns.ts';
import { unitOf, type Brush, type Coat } from './brush.ts';
import { at, backward, DOWN, inward, onward, outward, pick, plus, UP } from './polar.ts';

const STEPS_EACH_SLICE = 3;
const PAVER = { heart: { deep: 0.56, long: 0.86 }, halls: { deep: 1.05, long: 1.6 } } as const;
const INLAID_RINGS = [4.4, 9.2, 11.6, 14, 17.9] as const;
const INLAY_WIDTH = 0.13;
const SPOKE_STEP = 0.2;
const ROUNDS = 288;
const RIB = { steps: 7, slim: 0.17, deep: 0.2 } as const;
const BEDDING_BELOW = 0.03;

const stoneCoat = (dice: Dice, paints: readonly Colour[] = STONE_PAINT.pale): Coat => ({ colour: pick(paints, dice()), stuff: 'stone', own: dice() });

const SAGITTA = 0.003;

function arcBand(brush: Brush, from: number, to: number, inner: number, outer: number, height: number, coat: Coat): void {
  const parts = Math.ceil((to - from) / (2 * Math.acos(1 - SAGITTA / Math.max(outer, SAGITTA))));
  for (let part = 0; part < parts; part++) band(brush, from + ((to - from) * part) / parts, from + ((to - from) * (part + 1)) / parts, inner, outer, height, coat);
}

function band(brush: Brush, from: number, to: number, inner: number, outer: number, height: number, coat: Coat): void {
  brush.face([at(inner, from, height), at(outer, from, height), at(outer, to, height), at(inner, to, height)], UP, coat);
}

function paveRing(brush: Brush, plan: SanctuaryPlan, [start, end]: readonly [number, number], paver: { readonly deep: number; readonly long: number }, dice: Dice): void {
  const rows = Math.round((end - start) / paver.deep);
  for (let row = 0; row < rows; row++) {
    const [inner, outer] = [start + (row / rows) * (end - start), start + ((row + 1) / rows) * (end - start)];
    const middle = (inner + outer) / 2;
    const count = Math.max(6, Math.round((FULL_TURN * middle) / paver.long));
    const shift = dice();
    for (let index = 0; index < count; index++) {
      const [from, to] = [((index + shift) / count) * FULL_TURN, ((index + 1 + shift) / count) * FULL_TURN];
      const isBed = growsAt(plan, middle, (from + to) / 2, 0);
      arcBand(brush, from, to, inner, outer, floorAt(plan, middle) - (isBed ? 0.02 : 0.018 * dice()), stoneCoat(dice, isBed ? STONE_PAINT.soil : STONE_PAINT.paver));
    }
  }
}

function layBedding(brush: Brush, plan: SanctuaryPlan, dice: Dice): void {
  const disc = (radius: number, top: number): void => {
    const coat = stoneCoat(dice, STONE_PAINT.soil);
    for (let index = 0; index < ROUNDS; index++) {
      brush.face([at(0, 0, top - BEDDING_BELOW), at(radius, (index / ROUNDS) * FULL_TURN, top - BEDDING_BELOW), at(radius, ((index + 1) / ROUNDS) * FULL_TURN, top - BEDDING_BELOW)], UP, coat);
    }
  };
  disc(plan.floorRadius, SANCTUARY.floor);
  if (plan.isRaised) disc(SANCTUARY.platformRadius, floorAt(plan, 0));
}

function layInlay(brush: Brush, plan: SanctuaryPlan): void {
  const coat = (share: number): Coat => ({ colour: STONE_PAINT.inlay, stuff: 'inlay', own: share });
  for (const radius of [...INLAID_RINGS, ...plan.halls.map(({ middle }) => middle)]) {
    const height = floorAt(plan, radius) + 0.012;
    const steps = Math.round(radius * 14);
    for (let step = 0; step < steps; step++) {
      const [from, to] = [(step / steps) * FULL_TURN, ((step + 1) / steps) * FULL_TURN];
      if (seatHeight(plan, radius, from) > 0) continue;
      band(brush, from, to, radius - INLAY_WIDTH / 2, radius + INLAY_WIDTH / 2, height, coat(radius / plan.floorRadius));
      if (step % 7 === 0) band(brush, from, from + 0.07 / radius, radius + INLAY_WIDTH, radius + (step % 35 === 0 ? 0.6 : 0.34), height, coat(radius / plan.floorRadius));
    }
  }
  for (const gate of plan.gates) {
    for (const side of [-1, 1]) {
      const reach = SANCTUARY.pathHalfWidth * side;
      const [near, far] = [SANCTUARY.plazaRadius, SANCTUARY.heartRadius + 1.4];
      const [a, b] = [gate + Math.asin(reach / near), gate + Math.asin(reach / far)];
      const wide = 0.05;
      const height = floorAt(plan, near) + 0.014;
      const corners: readonly Vec3[] = [at(near, a - wide / near, height), at(far, b - wide / far, height), at(far, b + wide / far, height), at(near, a + wide / near, height)];
      if (!plan.isRaised) brush.face(corners, UP, coat(0.3));
    }
  }
}

function buildStairs(brush: Brush, plan: SanctuaryPlan, dice: Dice): void {
  const skirt = (radius: number, top: number, bottom: number): void => {
    for (let index = 0; index < ROUNDS; index++) {
      const [from, to] = [(index / ROUNDS) * FULL_TURN, ((index + 1) / ROUNDS) * FULL_TURN];
      brush.face([at(radius, from, bottom), at(radius, to, bottom), at(radius, to, top), at(radius, from, top)], outward((from + to) / 2), stoneCoat(dice));
    }
  };
  if (plan.isRaised) skirt(SANCTUARY.platformRadius, floorAt(plan, 0), SANCTUARY.floor);
  for (let stair = 0; stair <= SANCTUARY.stairs; stair++) {
    const radius = plan.floorRadius + stair * SANCTUARY.stairWide;
    const top = SANCTUARY.floor - stair * SANCTUARY.stairTall;
    if (stair > 0) for (let index = 0; index < ROUNDS; index++) band(brush, (index / ROUNDS) * FULL_TURN, ((index + 1) / ROUNDS) * FULL_TURN, radius - SANCTUARY.stairWide, radius, top, stoneCoat(dice));
    skirt(radius, top, stair === SANCTUARY.stairs ? top - 3 : top - SANCTUARY.stairTall);
  }
}

function buildSeats(brush: Brush, plan: SanctuaryPlan, dice: Dice): void {
  if (!plan.seats) return;
  const ROUNDS = 168;
  for (let tier = 0; tier < plan.seats.tiers; tier++) {
    const inner = plan.seats.from + tier * SANCTUARY.seatWide;
    const outer = tier === plan.seats.tiers - 1 ? SANCTUARY.heartRadius : inner + SANCTUARY.seatWide;
    for (let index = 0; index < ROUNDS; index++) {
      const [from, to] = [(index / ROUNDS) * FULL_TURN, ((index + 1) / ROUNDS) * FULL_TURN];
      const middle = (from + to) / 2;
      const height = seatHeight(plan, inner + 0.1, middle);
      if (height === 0) continue;
      const [top, coat] = [SANCTUARY.floor + height, stoneCoat(dice)];
      band(brush, from, to, inner, outer, top, coat);
      brush.face([at(inner, from, top - SANCTUARY.seatTall), at(inner, to, top - SANCTUARY.seatTall), at(inner, to, top), at(inner, from, top)], inward(middle), coat);
      for (const [edge, beside, normal] of [[from, from - (to - from), backward(from)], [to, to + (to - from), onward(to)]] as const) {
        if (seatHeight(plan, inner + 0.1, (edge + beside) / 2) === 0) brush.face([at(inner, edge, SANCTUARY.floor), at(outer, edge, SANCTUARY.floor), at(outer, edge, top), at(inner, edge, top)], normal, coat);
      }
    }
  }
}

function buildWall(brush: Brush, plan: SanctuaryPlan, wall: WallRing, dice: Dice): void {
  const [inner, outer] = [wall.radius - wall.thick / 2, wall.radius + wall.thick / 2];
  const base = floorAt(plan, wall.radius);
  const steps = slicesOf(wall.radius) * STEPS_EACH_SLICE;
  const spansAt = (step: number): ReturnType<typeof wallSpans> => wallSpans(plan, wall, ((step + 0.5) / steps) * FULL_TURN);
  const heightNear = (step: number, own: number): number => {
    const spans = spansAt(step);
    const beside = spans.map(([bottom]) => bottom).filter((value) => Math.abs(value - own) < 0.35 && value > 0);
    return beside.length === 0 ? own : (own + beside[0]!) / 2;
  };
  let coat = stoneCoat(dice);
  for (let step = 0; step < steps; step++) {
    if (step % STEPS_EACH_SLICE === 0) coat = stoneCoat(dice);
    const [from, to] = [(step / steps) * FULL_TURN, ((step + 1) / steps) * FULL_TURN];
    const middle = (from + to) / 2;
    const beside = [spansAt(step - 1), spansAt(step + 1)] as const;
    for (const [bottom, top] of spansAt(step)) {
      const [bottomFrom, bottomTo] = bottom === 0 ? [0, 0] : [heightNear(step - 1, bottom), heightNear(step + 1, bottom)];
      const y = (height: number): number => base + height;
      brush.face([at(outer, from, y(bottomFrom)), at(outer, to, y(bottomTo)), at(outer, to, y(top)), at(outer, from, y(top))], outward(middle), coat);
      brush.face([at(inner, from, y(bottomFrom)), at(inner, to, y(bottomTo)), at(inner, to, y(top)), at(inner, from, y(top))], inward(middle), coat);
      band(brush, from, to, inner, outer, y(top), coat);
      if (bottom > 0) brush.face([at(inner, from, y(bottomFrom)), at(outer, from, y(bottomFrom)), at(outer, to, y(bottomTo)), at(inner, to, y(bottomTo))], DOWN, coat);
      ([[beside[0], from, backward(from)], [beside[1], to, onward(to)]] as const).forEach(([spans, edge, normal]) => {
        const covered = spans.some(([low, high]) => low <= bottom + 0.35 && high >= top - 0.001);
        if (covered) return;
        const low = Math.max(bottom, ...spans.filter(([under, high]) => under <= bottom + 0.35 && high > bottom).map(([, high]) => Math.min(high, top)));
        if (top - low > 0.02) brush.face([at(inner, edge, y(low)), at(outer, edge, y(low)), at(outer, edge, y(top)), at(inner, edge, y(top))], normal, coat);
      });
    }
  }
  wall.openings.filter(({ sill }) => sill === 0 || wall === plan.walls[0]).forEach((opening) => archivolt(brush, plan, wall, opening, dice));
}

function archivolt(brush: Brush, plan: SanctuaryPlan, wall: WallRing, opening: WallRing['openings'][number], dice: Dice): void {
  const base = floorAt(plan, wall.radius);
  const crowned = wallSpans(plan, wall, opening.at).some(([bottom]) => bottom > opening.spring);
  if (!crowned) return;
  for (const side of [-1, 1]) {
    const radius = wall.radius + side * (wall.thick / 2 + 0.02);
    const strips = Array.from({ length: 13 }, (_, index) => {
      const { aside, height } = archPoint(opening.halfWidth + 0.13, index / 12);
      return { at: at(radius, opening.at + aside / wall.radius, base + opening.spring + height), wide: 0.14, tall: 0.1, square: 0.85 };
    });
    brush.solid(along(strips, 8, outward(opening.at)), stoneCoat(dice));
  }
}

function buildColumn(brush: Brush, plan: SanctuaryPlan, column: Column, dice: Dice): void {
  const base = floorAt(plan, column.radius);
  const { girth, height, angle } = column;
  const foot = at(column.radius, angle, base);
  const coat = stoneCoat(dice);
  if (column.shape === 'slab') {
    const lean = column.isWhole ? 0 : 0.12;
    const ring = (y: number, share: number) => ({ at: [foot[0] + outward(angle)[0] * y * lean, foot[1] + y, foot[2] + outward(angle)[2] * y * lean] as Vec3, wide: scaledBy(onward(angle), girth * share), tall: scaledBy(outward(angle), girth * 0.62 * share), square: 0.8 });
    const rings = [ring(-0.2, 1.04), ring(height * 0.3, 1), ring(height * 0.7, 0.95), ring(height - 0.08, 0.92), ring(height, 0.8), { ...ring(height, 0), square: 0 }];
    brush.solid({ rings, sides: 12 }, coat);
    return;
  }
  const flute = { flute: 0.1 };
  const shaft: readonly Turned[] = [[-0.1, girth * 1.5, { square: 1 }], [0.16, girth * 1.5, { square: 1 }], [0.17, girth * 1.36], [0.3, girth * 1.3], [0.36, girth * 1.04], [0.4, girth, flute], [height * 0.5, girth * 0.96, flute]];
  const capital: readonly Turned[] = [[height - 0.5, girth * 0.86, flute], [height - 0.46, girth * 0.96], [height - 0.2, girth * 1.3], [height - 0.18, girth * 1.5, { square: 1 }], [height, girth * 1.5, { square: 1 }]];
  const snapped: readonly Turned[] = [[height - 0.1, girth * 0.9, flute], [height, girth * 0.62]];
  const tallEnough = shaft.filter(([y]) => y < height - 0.52);
  brush.solid(lathe(column.isWhole ? [...tallEnough, ...capital] : [...tallEnough, ...snapped], 20, foot), coat);
  if (!column.isWhole) layDrum(brush, plan, column, dice);
}

const scaledBy = (v: Vec3, by: number): Vec3 => [v[0] * by, v[1] * by, v[2] * by];

function layDrum(brush: Brush, plan: SanctuaryPlan, column: Column, dice: Dice): void {
  const angle = column.angle + (dice() - 0.5) * 0.12;
  const radius = column.radius + 0.9 + dice() * 0.6;
  if (!growsAt(plan, radius, angle, 0.2)) return;
  const turn = dice() * Math.PI;
  const heading: Vec3 = [Math.cos(turn), 0.05, Math.sin(turn)];
  const middle = at(radius, angle, floorAt(plan, radius) + column.girth * 0.75);
  const half = 0.35 + dice() * 0.35;
  brush.solid(along([-1, 1].map((side) => ({ at: [middle[0] + heading[0] * side * half, middle[1], middle[2] + heading[2] * side * half] as Vec3, wide: column.girth * 0.94 })), 16), stoneCoat(dice));
}

function buildLintel(brush: Brush, plan: SanctuaryPlan, lintel: Lintel, dice: Dice): void {
  const base = floorAt(plan, lintel.radius);
  const steps = 8;
  const middle = base + (lintel.bottom + lintel.top) / 2;
  const strips = Array.from({ length: steps + 1 }, (_, index) => ({ at: at(lintel.radius, lintel.from + (index / steps) * lintel.sweep, middle), wide: lintel.thick / 2, tall: (lintel.top - lintel.bottom) / 2, square: 1 }));
  brush.solid(along(strips, 8), stoneCoat(dice));
}

function buildSpoke(brush: Brush, plan: SanctuaryPlan, spoke: Spoke, dice: Dice): void {
  const base = SANCTUARY.floor;
  const [a, side] = [outward(spoke.angle), onward(spoke.angle)];
  const point = (radius: number, height: number, face: number): Vec3 => [a[0] * radius + side[0] * face * (spoke.thick / 2), base + height, a[2] * radius + side[2] * face * (spoke.thick / 2)];
  const steps = Math.round((spoke.to - spoke.from) / SPOKE_STEP);
  const edgeOf = (index: number): number => spoke.from + ((spoke.to - spoke.from) * index) / steps;
  const spansOf = (index: number): readonly Span[] => (index < 0 || index >= steps ? [] : spokeSpans(plan, spoke, (edgeOf(index) + edgeOf(index + 1)) / 2));
  for (let index = 0; index < steps; index++) {
    const [from, to] = [edgeOf(index), edgeOf(index + 1)];
    const coat = stoneCoat(dice);
    for (const [bottom, top] of spansOf(index)) {
      for (const face of [-1, 1]) brush.face([point(from, bottom, face), point(to, bottom, face), point(to, top, face), point(from, top, face)], scaledBy(side, face), coat);
      brush.face([point(from, top, -1), point(to, top, -1), point(to, top, 1), point(from, top, 1)], UP, coat);
      if (bottom > 0) brush.face([point(from, bottom, -1), point(to, bottom, -1), point(to, bottom, 1), point(from, bottom, 1)], DOWN, coat);
      for (const [beside, edge, way] of [[index - 1, from, -1], [index + 1, to, 1]] as const) {
        const isCovered = spansOf(beside).some(([low, high]) => low <= bottom && high >= top);
        if (!isCovered) brush.face([point(edge, bottom, -1), point(edge, bottom, 1), point(edge, top, 1), point(edge, top, -1)], scaledBy(a, way), coat);
      }
    }
  }
}

function buildVault(brush: Brush, plan: SanctuaryPlan, hall: Hall, dice: Dice): void {
  const [cells, half] = [vaultCells(hall), hallHalfWidth(hall)];
  const stands = (cell: number, part: number): boolean => part >= 0 && part < HALLS.vaultParts && vaultStands(plan, hall, (cell + cells) % cells, part);
  const radiusOf = (part: number): number => hall.middle - half + (part / HALLS.vaultParts) * 2 * half;
  const under = (part: number): number => SANCTUARY.floor + vaultHeight(hall, radiusOf(part));
  const over = (part: number): number => under(part) + HALLS.vaultThick;
  for (let cell = 0; cell < cells; cell++) {
    const [from, to] = [(cell / cells) * FULL_TURN, ((cell + 1) / cells) * FULL_TURN];
    const middle = (from + to) / 2;
    for (let part = 0; part < HALLS.vaultParts; part++) {
      if (!stands(cell, part)) continue;
      const coat = stoneCoat(dice);
      const [inner, outer] = [radiusOf(part), radiusOf(part + 1)];
      const slope = (under(part + 1) - under(part)) / (outer - inner);
      const above = unitOf(plus(UP, outward(middle), -slope));
      brush.face([at(inner, from, under(part)), at(outer, from, under(part + 1)), at(outer, to, under(part + 1)), at(inner, to, under(part))], scaledBy(above, -1), coat);
      brush.face([at(inner, from, over(part)), at(outer, from, over(part + 1)), at(outer, to, over(part + 1)), at(inner, to, over(part))], above, coat);
      for (const [beside, edge, normal] of [[cell - 1, from, backward(from)], [cell + 1, to, onward(to)]] as const) {
        if (!stands(beside, part)) brush.face([at(inner, edge, under(part)), at(outer, edge, under(part + 1)), at(outer, edge, over(part + 1)), at(inner, edge, over(part))], normal, coat);
      }
      for (const [beside, edge, normal] of [[part - 1, part, inward(middle)], [part + 1, part + 1, outward(middle)]] as const) {
        if (beside >= 0 && beside < HALLS.vaultParts && !stands(cell, beside)) brush.face([at(radiusOf(edge), from, under(edge)), at(radiusOf(edge), to, under(edge)), at(radiusOf(edge), to, over(edge)), at(radiusOf(edge), from, over(edge))], normal, coat);
      }
    }
  }
}

function buildRibs(brush: Brush, plan: SanctuaryPlan, hall: Hall, dice: Dice): void {
  const count = Math.round((FULL_TURN * hall.middle) / HALLS.ribEveryMetres);
  const half = hallHalfWidth(hall);
  const doors = plan.walls.filter(({ radius }) => Math.abs(radius - hall.middle) < half + SANCTUARY.ringThick).flatMap(({ openings }) => openings.filter(({ sill }) => sill === 0));
  for (let rib = 0; rib < count; rib++) {
    const angle = ((rib + 0.5) / count) * FULL_TURN;
    const isByDoor = doors.some((door) => Math.abs(angleApart(angle, door.at)) * hall.middle < door.halfWidth + 0.5);
    for (const side of [-1, 1]) {
      const soundness = soundnessAt(plan, hall.middle + side * half * 0.6, angle);
      if (soundness < HALLS.ribStandsFrom) continue;
      const reach = soundness > HALLS.vaultNeedsWallsFrom ? 0.5 : 0.12 + 0.3 * dice();
      const arc = Array.from({ length: RIB.steps + 1 }, (_, index) => archPoint(half - RIB.slim / 2, (index / RIB.steps) * reach)).map(({ aside, height }) => [aside, HALLS.vaultSpring + height - RIB.deep / 2] as const);
      const pier = isByDoor ? [] : [[half - RIB.slim / 2, 0] as const];
      brush.solid(along([...pier, ...arc].map(([aside, height]) => ({ at: at(hall.middle + side * aside, angle, SANCTUARY.floor + height), wide: RIB.slim, tall: RIB.deep, square: 0.9 })), 8, onward(angle)), stoneCoat(dice));
    }
  }
}

export function hoopArcs(plan: SanctuaryPlan): readonly { readonly from: number; readonly sweep: number; readonly share: number }[] {
  const ribs = [...plan.ribs].sort((a, b) => a.angle - b.angle);
  return [1, ribShareAt(SANCTUARY.lowerHoopRadius)].flatMap((share) =>
    ribs.flatMap((rib, index) => {
      const next = ribs[(index + 1) % ribs.length]!;
      const sweep = (((next.angle - rib.angle) % FULL_TURN) + FULL_TURN) % FULL_TURN;
      return rib.reach >= share && next.reach >= share ? [{ from: rib.angle, sweep, share }] : [];
    }),
  );
}

function buildDome(brush: Brush, plan: SanctuaryPlan, dice: Dice): void {
  for (const rib of plan.ribs) {
    const steps = 18;
    const strips = Array.from({ length: steps + 1 }, (_, index) => {
      const { radius, height } = ribAt(plan, (index / steps) * rib.reach);
      const slim = 1 - 0.35 * (index / steps);
      return { at: at(radius, rib.angle, height), wide: 0.26 * slim, tall: 0.36 * slim, square: 0.9 };
    });
    brush.solid(along(strips, 8, onward(rib.angle)), stoneCoat(dice));
  }
  for (const { from, sweep, share } of hoopArcs(plan)) {
    const { radius, height } = ribAt(plan, share);
    const steps = Math.max(4, Math.round(sweep * 14));
    const strips = Array.from({ length: steps + 1 }, (_, index) => ({ at: at(radius, from + (index / steps) * sweep, height), wide: 0.2, tall: 0.24, square: 0.9 }));
    brush.solid(along(strips, 8), stoneCoat(dice));
  }
}

export type Chore = () => void;

export function stoneChores(brush: Brush, plan: SanctuaryPlan): readonly Chore[] {
  const dice = diceOf(plan.seed, 20);
  return [
    () => layBedding(brush, plan, dice),
    () => paveRing(brush, plan, [0, SANCTUARY.heartRadius], PAVER.heart, dice),
    ...plan.halls.map((hall, index) => () => paveRing(brush, plan, [hall.inner, index === plan.halls.length - 1 ? plan.floorRadius : hall.outer], PAVER.halls, dice)),
    () => layInlay(brush, plan),
    () => buildStairs(brush, plan, dice),
    () => buildSeats(brush, plan, dice),
    ...plan.walls.map((wall) => () => buildWall(brush, plan, wall, dice)),
    () => plan.columns.forEach((column) => buildColumn(brush, plan, column, dice)),
    () => plan.lintels.forEach((lintel) => buildLintel(brush, plan, lintel, dice)),
    () => plan.spokes.forEach((spoke) => buildSpoke(brush, plan, spoke, dice)),
    ...plan.halls.flatMap((hall) => [() => buildVault(brush, plan, hall, dice), () => buildRibs(brush, plan, hall, dice)]),
    () => buildDome(brush, plan, dice),
  ];
}

export const FALLS = { stripMetres: 0.5, share: 0.5, sprays: 7 } as const;

const fallCoat = (dice: Dice): Coat => ({ colour: [0.75, 0.88, 0.95], stuff: 'fall', own: dice() });

function pourOver(brush: Brush, plan: SanctuaryPlan, wall: WallRing, dice: Dice): void {
  const strips = Math.round((FULL_TURN * wall.radius) / FALLS.stripMetres);
  for (let index = 0; index < strips; index++) {
    const [from, to] = [(index / strips) * FULL_TURN, ((index + 1) / strips) * FULL_TURN];
    const middle = (from + to) / 2;
    const highest = wallSpans(plan, wall, middle).at(-1);
    if (!highest) continue;
    const top = SANCTUARY.floor + highest[1];
    for (const [radius, normal, foot] of [[wall.radius + wall.thick / 2 + 0.12, outward(middle), wall === rampartOf(plan) ? -1 : SANCTUARY.floor], [wall.radius - wall.thick / 2 - 0.12, inward(middle), levelAt(plan, wall.radius - 1, middle)]] as const) {
      if (dice() > FALLS.share) continue;
      const fall = fallCoat(dice);
      brush.curtain([at(radius, from, top), at(radius, to, top)], [at(radius, from, foot), at(radius, to, foot)], normal, fall);
      for (let spray = 0; spray < FALLS.sprays; spray++) {
        const size = 0.05 + dice() * 0.09;
        brush.dab({ at: at(radius + normalReach(normal, middle) * dice() * 0.8, middle + ((dice() - 0.5) * 0.8) / radius, foot), normal, along: UP, wide: size, tall: size * 1.6, sway: dice() }, { ...fall, stuff: 'spray', own: dice() });
      }
    }
  }
}

export function pourFalls(brush: Brush, plan: SanctuaryPlan): void {
  const dice = diceOf(plan.seed, 60);
  for (const wall of [plan.walls[0]!, rampartOf(plan)]) pourOver(brush, plan, wall, dice);
  const strips = Math.round((FULL_TURN * plan.floorRadius) / FALLS.stripMetres);
  for (let index = 0; index < strips; index++) {
    if (dice() > FALLS.share) continue;
    const [from, to] = [(index / strips) * FULL_TURN, ((index + 1) / strips) * FULL_TURN];
    const radius = plan.floorRadius + 0.1;
    brush.curtain([at(radius, from, SANCTUARY.floor), at(radius, to, SANCTUARY.floor)], [at(radius + 0.25, from, -1), at(radius + 0.25, to, -1)], outward((from + to) / 2), fallCoat(dice));
  }
}

const normalReach = (normal: Vec3, angle: number): number => Math.sign(normal[0] * Math.cos(angle) + normal[2] * Math.sin(angle));
