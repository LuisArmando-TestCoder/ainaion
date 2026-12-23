/** @central The stone of a sanctuary, drawn from the same plan functions the being and the camera bump into: paved floor laid in rings, stairs into the sea, curved walls with arches and windows, columns, standing stones, lintels, room walls, tiers of seats, and the dome of ribs and hoops overhead. */
import type { Vec3 } from '../../math/vec3.ts';
import type { Colour } from '../../world/colour.ts';
import { along, lathe, type Turned } from '../../world/loft.ts';
import { STONE_PAINT } from '../../world/sanctuary-paint.ts';
import { diceOf, floorAt, FULL_TURN, growsAt, levelAt, ribAt, ribShareAt, SANCTUARY, seatHeight, wallSpans, type Column, type Dice, type Lintel, type SanctuaryPlan, type Spoke, type WallRing } from '../../world/sanctuary-plan.ts';
import type { Brush, Coat } from './brush.ts';
import { at, backward, DOWN, inward, onward, outward, pick, UP } from './polar.ts';

const WALL_STEPS = SANCTUARY.slices * 4;
const PAVER = { deep: 0.56, long: 0.86, bedShare: 0.12 } as const;
const INLAID_RINGS = [4.4, 9.2, 11.6, 14, 17.9] as const;
const INLAY_WIDTH = 0.13;
const SPOKE_STEPS = 24;
const ROUNDS = 96;
const BEDDING_BELOW = 0.03;

const stoneCoat = (dice: Dice, paints: readonly Colour[] = STONE_PAINT.pale): Coat => ({ colour: pick(paints, dice()), stuff: 'stone', own: dice() });

function band(brush: Brush, from: number, to: number, inner: number, outer: number, height: number, coat: Coat): void {
  brush.face([at(inner, from, height), at(outer, from, height), at(outer, to, height), at(inner, to, height)], UP, coat);
}

function paveFloor(brush: Brush, plan: SanctuaryPlan, dice: Dice): void {
  const rows = Math.round(SANCTUARY.floorRadius / PAVER.deep);
  for (let row = 0; row < rows; row++) {
    const inner = (row / rows) * SANCTUARY.floorRadius;
    const outer = ((row + 1) / rows) * SANCTUARY.floorRadius;
    const middle = (inner + outer) / 2;
    const count = Math.max(6, Math.round((FULL_TURN * middle) / PAVER.long));
    const shift = dice();
    for (let index = 0; index < count; index++) {
      const from = ((index + shift) / count) * FULL_TURN;
      const to = ((index + 1 + shift) / count) * FULL_TURN;
      const isBed = growsAt(plan, middle, (from + to) / 2, 0);
      band(brush, from, to, inner, outer, floorAt(plan, middle) - (isBed ? 0.02 : 0.018 * dice()), stoneCoat(dice, isBed ? STONE_PAINT.soil : STONE_PAINT.paver));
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
  disc(SANCTUARY.floorRadius, SANCTUARY.floor);
  if (plan.isRaised) disc(SANCTUARY.platformRadius, floorAt(plan, 0));
}

function layInlay(brush: Brush, plan: SanctuaryPlan): void {
  const coat = (share: number): Coat => ({ colour: STONE_PAINT.inlay, stuff: 'inlay', own: share });
  for (const radius of INLAID_RINGS) {
    const height = floorAt(plan, radius) + 0.012;
    const steps = Math.round(radius * 14);
    for (let step = 0; step < steps; step++) {
      const [from, to] = [(step / steps) * FULL_TURN, ((step + 1) / steps) * FULL_TURN];
      if (seatHeight(plan, radius, from) > 0) continue;
      band(brush, from, to, radius - INLAY_WIDTH / 2, radius + INLAY_WIDTH / 2, height, coat(radius / SANCTUARY.floorRadius));
      if (step % 7 === 0) band(brush, from, from + 0.07 / radius, radius + INLAY_WIDTH, radius + (step % 35 === 0 ? 0.6 : 0.34), height, coat(radius / SANCTUARY.floorRadius));
    }
  }
  for (const gate of plan.gates) {
    for (const side of [-1, 1]) {
      const reach = SANCTUARY.pathHalfWidth * side;
      const [near, far] = [SANCTUARY.plazaRadius, SANCTUARY.rampartRadius + 1.4];
      const [a, b] = [gate + Math.asin(reach / near), gate + Math.asin(reach / far)];
      const wide = 0.05;
      const height = floorAt(plan, near) + 0.014;
      const corners: readonly Vec3[] = [at(near, a - wide / near, height), at(far, b - wide / far, height), at(far, b + wide / far, height), at(near, a + wide / near, height)];
      if (!plan.isRaised) brush.face(corners, UP, coat(0.6));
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
    const radius = SANCTUARY.floorRadius + stair * SANCTUARY.stairWide;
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
    const outer = tier === plan.seats.tiers - 1 ? SANCTUARY.rampartRadius : inner + SANCTUARY.seatWide;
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
  const spansAt = (step: number): ReturnType<typeof wallSpans> => wallSpans(plan, wall, ((step + 0.5) / WALL_STEPS) * FULL_TURN);
  const heightNear = (step: number, own: number): number => {
    const spans = spansAt(step);
    const beside = spans.map(([bottom]) => bottom).filter((value) => Math.abs(value - own) < 0.35 && value > 0);
    return beside.length === 0 ? own : (own + beside[0]!) / 2;
  };
  let coat = stoneCoat(dice);
  for (let step = 0; step < WALL_STEPS; step++) {
    if (step % 4 === 0) coat = stoneCoat(dice);
    const [from, to] = [(step / WALL_STEPS) * FULL_TURN, ((step + 1) / WALL_STEPS) * FULL_TURN];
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
  wall.openings.forEach((opening) => archivolt(brush, plan, wall, opening, dice));
}

function archivolt(brush: Brush, plan: SanctuaryPlan, wall: WallRing, opening: WallRing['openings'][number], dice: Dice): void {
  const base = floorAt(plan, wall.radius);
  const crowned = wallSpans(plan, wall, opening.at).some(([bottom]) => bottom > opening.spring);
  if (!crowned) return;
  for (const side of [-1, 1]) {
    const radius = wall.radius + side * (wall.thick / 2 + 0.02);
    const strips = Array.from({ length: 13 }, (_, index) => {
      const turn = (index / 12) * Math.PI;
      return { at: at(radius, opening.at + (Math.cos(turn) * (opening.halfWidth + 0.13)) / wall.radius, base + opening.spring + Math.sin(turn) * (opening.halfWidth + 0.13)), wide: 0.14, tall: 0.1, square: 0.85 };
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

function buildSpoke(brush: Brush, spoke: Spoke, dice: Dice): void {
  const base = SANCTUARY.floor;
  const [a, side] = [outward(spoke.angle), onward(spoke.angle)];
  const point = (radius: number, height: number, face: number): Vec3 => [a[0] * radius + side[0] * face * (spoke.thick / 2), base + height, a[2] * radius + side[2] * face * (spoke.thick / 2)];
  const doorBottom = (radius: number): number => {
    const aside = Math.abs(radius - spoke.doorAt);
    return aside >= spoke.doorHalfWidth - 1e-6 ? 0 : spoke.doorSpring + Math.sqrt(spoke.doorHalfWidth ** 2 - aside ** 2);
  };
  const [doorFrom, doorTo] = [spoke.doorAt - spoke.doorHalfWidth, spoke.doorAt + spoke.doorHalfWidth];
  const cuts = [spoke.from, (spoke.from + doorFrom) / 2, ...Array.from({ length: SPOKE_STEPS + 1 }, (_, index) => doorFrom + ((doorTo - doorFrom) * index) / SPOKE_STEPS), (spoke.to + doorTo) / 2, spoke.to];
  cuts.slice(1).forEach((to, index) => {
    const from = cuts[index]!;
    const inDoor = (from + to) / 2 > doorFrom && (from + to) / 2 < doorTo;
    const [low, high] = inDoor ? [Math.max(spoke.doorSpring, doorBottom(from)), Math.max(spoke.doorSpring, doorBottom(to))] : [0, 0];
    const coat = stoneCoat(dice);
    for (const face of [-1, 1]) brush.face([point(from, low, face), point(to, high, face), point(to, spoke.height, face), point(from, spoke.height, face)], scaledBy(side, face), coat);
    brush.face([point(from, spoke.height, -1), point(to, spoke.height, -1), point(to, spoke.height, 1), point(from, spoke.height, 1)], UP, coat);
    if (inDoor) brush.face([point(from, low, -1), point(to, high, -1), point(to, high, 1), point(from, low, 1)], DOWN, coat);
  });
  for (const [radius, way] of [[doorFrom, 1], [doorTo, -1]] as const) brush.face([point(radius, 0, -1), point(radius, 0, 1), point(radius, spoke.doorSpring, 1), point(radius, spoke.doorSpring, -1)], scaledBy(a, way), stoneCoat(dice));
  brush.face([point(spoke.from, 0, -1), point(spoke.from, 0, 1), point(spoke.from, spoke.height, 1), point(spoke.from, spoke.height, -1)], scaledBy(a, -1), stoneCoat(dice));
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
    () => paveFloor(brush, plan, dice),
    () => layInlay(brush, plan),
    () => buildStairs(brush, plan, dice),
    () => buildSeats(brush, plan, dice),
    ...plan.walls.map((wall) => () => buildWall(brush, plan, wall, dice)),
    () => plan.columns.forEach((column) => buildColumn(brush, plan, column, dice)),
    () => plan.lintels.forEach((lintel) => buildLintel(brush, plan, lintel, dice)),
    () => plan.spokes.forEach((spoke) => buildSpoke(brush, spoke, dice)),
    () => buildDome(brush, plan, dice),
  ];
}

export const FALLS = { stripMetres: 0.5, share: 0.5, sprays: 7 } as const;

export function pourFalls(brush: Brush, plan: SanctuaryPlan): void {
  const dice = diceOf(plan.seed, 60);
  const wall = plan.walls[0]!;
  const coat = (): Coat => ({ colour: [0.75, 0.88, 0.95], stuff: 'fall', own: dice() });
  const strips = Math.round((FULL_TURN * wall.radius) / FALLS.stripMetres);
  for (let index = 0; index < strips; index++) {
    const [from, to] = [(index / strips) * FULL_TURN, ((index + 1) / strips) * FULL_TURN];
    const middle = (from + to) / 2;
    const spans = wallSpans(plan, wall, middle);
    const top = SANCTUARY.floor + spans[spans.length - 1]![1];
    for (const [radius, normal, foot] of [[wall.radius + wall.thick / 2 + 0.12, outward(middle), -1], [wall.radius - wall.thick / 2 - 0.12, inward(middle), levelAt(plan, wall.radius - 1, middle)]] as const) {
      if (dice() > FALLS.share) continue;
      const fall = coat();
      brush.curtain([at(radius, from, top), at(radius, to, top)], [at(radius, from, foot), at(radius, to, foot)], normal, fall);
      for (let spray = 0; spray < FALLS.sprays; spray++) {
        const size = 0.05 + dice() * 0.09;
        brush.dab({ at: at(radius + normalReach(normal, middle) * dice() * 0.8, middle + ((dice() - 0.5) * 0.8) / radius, foot), normal, along: UP, wide: size, tall: size * 1.6, sway: dice() }, { ...fall, stuff: 'spray', own: dice() });
      }
    }
  }
  for (let index = 0; index < strips; index++) {
    if (dice() > FALLS.share) continue;
    const [from, to] = [(index / strips) * FULL_TURN, ((index + 1) / strips) * FULL_TURN];
    const radius = SANCTUARY.floorRadius + 0.1;
    brush.curtain([at(radius, from, SANCTUARY.floor), at(radius, to, SANCTUARY.floor)], [at(radius + 0.25, from, -1), at(radius + 0.25, to, -1)], outward((from + to) / 2), coat());
  }
}

const normalReach = (normal: Vec3, angle: number): number => Math.sign(normal[0] * Math.cos(angle) + normal[2] * Math.sin(angle));
