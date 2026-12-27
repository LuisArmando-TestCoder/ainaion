/** @central The bridges of stone as triangles. A viaduct is a row of round arches upon piers that go down into the gap, with a paved road and battlements on top. The smaller ones have a pair of towers at each end. Over the great rift the same pieces make a fortress: piers a hundred metres tall with buttresses, turrets over every second pier, a keep with a gate in the middle, gatehouses at both ends and curtain walls along the rim. What can only be made out from near goes into `fine`, so from afar it costs nothing. */
import { type Bridge, deckAt } from '../../world/bridges/index.ts';
import { block, movedTo, type Paint, type Place, quad, stick, turnedShape, WORK_PAINT, type Works } from '../work-shapes.ts';
import { diceOf } from '../../world/sanctuary-plan.ts';
import { flat } from './timber-bridges.ts';

export const MASONRY = {
  road: 0.5,
  parapet: { tall: 1.15, thick: 0.55, merlon: { wide: 1.1, tall: 0.85, every: 2.2 } },
  arch: { steps: 14, ring: 0.8 },
  stone: { bay: 11, pier: 1.5, tower: { reach: 1.7, tall: 6.5 } },
  fortress: { bay: 27, pier: 3.6, deepest: 118, widens: 5, turret: { reach: 2.1, tall: 9, under: 9 }, keep: { reach: 6.4, tall: 31, gate: 3.6 }, gate: { reach: 4.6, tall: 21 }, curtain: { long: 34, tall: 7.5 }, gateTall: 7.5, lower: { under: 52, tall: 10, opens: 0.72 } },
  corbels: 1.5,
  kerbs: { every: 0.95, tall: 0.16, wide: 0.2 },
  setts: { along: 0.72, across: 0.62, rises: [0.012, 0.045], gap: 0.05 },
  sides: 14,
} as const;

export const STONES = { pale: [0.5, 0.475, 0.43], wall: [0.43, 0.41, 0.375], dark: [0.3, 0.285, 0.265], slate: [0.105, 0.12, 0.145], slit: [0.02, 0.02, 0.024], banner: [0.36, 0.03, 0.035] } as const satisfies Readonly<Record<string, Paint>>;

export interface Masonry {
  readonly whole: Works;
  readonly fine: Works;
}

const M = MASONRY;

function battlements({ whole, fine }: Masonry, place: Place, [from, to]: readonly [number, number], tall: number = M.parapet.tall): void {
  const { thick, merlon } = M.parapet;
  block(whole, place, { at: [(from + to) / 2, 0, 0], half: [(to - from) / 2, thick / 2], tall }, STONES.wall, 'brick');
  const count = Math.max(1, Math.round((to - from) / merlon.every));
  Array.from({ length: count }, (_, index) => from + ((index + 0.5) * (to - from)) / count).forEach((front) => {
    block(whole, place, { at: [front, tall, 0], half: [merlon.wide / 2, thick / 2], tall: merlon.tall }, STONES.wall, 'brick');
    block(fine, place, { at: [front, tall + merlon.tall, 0], half: [merlon.wide / 2 + 0.06, thick / 2 + 0.06], tall: 0.1 }, STONES.pale, 'brick');
  });
}

function roundTower({ whole, fine }: Masonry, place: Place, reach: number, { low, tall, roof }: { readonly low: number; readonly tall: number; readonly roof: number }): void {
  const crown = tall - 2.2;
  turnedShape(whole, place, [0, 0], [[low, reach * 1.12], [low + (crown - low) * 0.3, reach], [crown, reach * 0.96], [crown + 0.8, reach * 1.2], [tall, reach * 1.2], [tall, reach * 0.95]], M.sides, STONES.wall, 'brick');
  turnedShape(whole, place, [0, 0], [[tall - 0.05, reach * 1.18], [tall - 0.05, 0.01]], M.sides, STONES.dark, 'brick');
  const teeth = Math.max(6, Math.round((2 * Math.PI * reach * 1.1) / 2));
  Array.from({ length: teeth }, (_, index) => (index / teeth) * 2 * Math.PI).forEach((angle) => {
    const at = movedTo(place, Math.cos(angle) * reach * 1.08, tall, Math.sin(angle) * reach * 1.08, angle);
    block(whole, at, { at: [0, 0, 0], half: [reach * 0.1 + 0.08, 0.5], tall: 0.95 }, STONES.wall, 'brick');
    block(fine, movedTo(place, Math.cos(angle) * reach * 1.04, crown - 0.7, Math.sin(angle) * reach * 1.04, angle), { at: [0, 0, 0], half: [reach * 0.14, 0.16], tall: 0.9, touches: 'nothing' }, STONES.pale, 'brick');
  });
  if (roof > 0) {
    turnedShape(whole, place, [0, 0], [[tall + 0.3, reach * 0.9], [tall + 1.2, reach * 0.9]], M.sides, STONES.wall, 'brick');
    turnedShape(whole, place, [0, 0], [[tall + 1.1, reach * 1.12], [tall + 1.3 + roof * 0.4, reach * 0.5], [tall + 1.2 + roof, 0.03]], M.sides, STONES.slate, 'stone');
    stick(fine, place(0, tall + 1.1 + roof, 0), place(0, tall + 3.4 + roof, 0), 0.05, WORK_PAINT.gold, 'gold', 5);
  }
  const storeys = Math.max(1, Math.floor((crown - Math.max(low, 0)) / 5));
  Array.from({ length: storeys * 4 }, (_, index) => index).forEach((index) => {
    const angle = (index % 4) * (Math.PI / 2) + Math.PI / 4 + Math.floor(index / 4) * 0.5;
    block(fine, movedTo(place, Math.cos(angle) * reach * 1.0, Math.max(low, 0) + 2.6 + Math.floor(index / 4) * 5, Math.sin(angle) * reach * 1.0, angle), { at: [0, 0, 0], half: [0.12, 0.13], tall: 1.5, touches: 'nothing' }, STONES.slit, 'plaster');
  });
}

function archway(whole: Works, place: Place, { opens, springs, crown, top, wide, half }: { readonly opens: number; readonly springs: number; readonly crown: number; readonly top: (front: number) => number; readonly wide: number; readonly half: number }): void {
  const curve = (index: number): readonly [number, number] => {
    const angle = Math.PI * (1 - index / M.arch.steps);
    return [Math.cos(angle) * opens, springs + Math.sin(angle) * (crown - springs)];
  };
  const edges = [[-wide, springs] as const, ...Array.from({ length: M.arch.steps + 1 }, (_, index) => curve(index)), [wide, springs] as const];
  edges.slice(1).forEach(([x1, y1], index) => {
    const [x0, y0] = edges[index]!;
    [-1, 1].forEach((side) => {
      if (x1 - x0 > 1e-4) quad(whole, [place(x0, y0, side * half), place(x1, y1, side * half), place(x1, top(x1), side * half), place(x0, top(x0), side * half)], STONES.wall, 'brick', [0, 0, side]);
      if (index === 0 || index === edges.length - 2) return;
      const out = (x: number, y: number): readonly [number, number] => {
        const long = Math.max(Math.hypot(x, y - springs), 1e-4);
        return [x + (x / long) * M.arch.ring, y + ((y - springs) / long) * M.arch.ring];
      };
      const [[a0, b0], [a1, b1]] = [out(x0, y0), out(x1, y1)];
      quad(whole, [place(x0, y0, side * (half + 0.12)), place(x1, y1, side * (half + 0.12)), place(a1, b1, side * (half + 0.12)), place(a0, b0, side * (half + 0.12))], index % 2 ? STONES.pale : STONES.wall, 'brick', [0, 0, side]);
    });
    quad(whole, [place(x0, y0, -half - 0.12), place(x1, y1, -half - 0.12), place(x1, y1, half + 0.12), place(x0, y0, half + 0.12)], STONES.dark, 'brick', [0, -1, 0]);
  });
}

function road(masonry: Masonry, bridge: Bridge, [from, to]: readonly [number, number], opens: readonly (readonly [number, number])[] = []): void {
  const { half } = bridge.level;
  const pieces = Math.max(1, Math.ceil((to - from) / 6));
  const at = (index: number): number => from + ((to - from) * index) / pieces;
  Array.from({ length: pieces }, (_, index) => {
    const [a, b] = [at(index), at(index + 1)];
    quad(masonry.whole, [[a, deckAt(bridge, a), -half], [b, deckAt(bridge, b), -half], [b, deckAt(bridge, b), half], [a, deckAt(bridge, a), half]], WORK_PAINT.paving, 'paving', [0, 1, 0]);
    if (opens.some(([low, high]) => (a + b) / 2 > low && (a + b) / 2 < high)) return;
    [-1, 1].forEach((side) => {
      const slope = (deckAt(bridge, b) - deckAt(bridge, a)) / (b - a);
      battlements(masonry, (x, y, z) => [a + x, deckAt(bridge, a) + slope * x + y, side * (half + M.parapet.thick / 2) + z], [0, b - a]);
      const corbels = Math.round((b - a) / M.corbels);
      Array.from({ length: corbels }, (__, turn) => a + ((turn + 0.5) * (b - a)) / corbels).forEach((front) => block(masonry.fine, flat, { at: [front, deckAt(bridge, front) - 1.25, side * (half + 0.42)], half: [0.24, 0.3], tall: 0.75, leans: -0.08, touches: 'nothing' }, STONES.pale, 'brick'));
    });
  });
}

function kerbs({ fine }: Masonry, bridge: Bridge): void {
  const { long, level: { half } } = bridge;
  const { every, tall, wide } = M.kerbs;
  const count = Math.floor(long / every);
  Array.from({ length: count }, (_, index) => ((index + 0.5) / count - 0.5) * long).forEach((front) => [-1, 1].forEach((side) => block(fine, flat, { at: [front, deckAt(bridge, front) - 0.03, side * (half - wide)], half: [every / 2 - 0.03, wide], tall }, STONES.pale, 'brick')));
}

function setts({ fine }: Masonry, bridge: Bridge, seed: number): void {
  const { long, level: { half } } = bridge;
  const { along, across, rises: [least, most], gap } = M.setts;
  const [columns, rows] = [Math.floor(long / along), Math.floor((2 * (half - 2 * M.kerbs.wide)) / across)];
  const random = diceOf(seed, columns);
  Array.from({ length: columns * rows }, (_, index) => {
    const [column, row] = [Math.floor(index / rows), index % rows];
    const front = ((column + 0.5) / columns - 0.5) * long;
    const side = (row + 0.5 - rows / 2) * across + (column % 2 ? 0.12 : -0.12);
    block(fine, flat, { at: [front, deckAt(bridge, front) - 0.02, side], half: [along / 2 - gap, across / 2 - gap], tall: 0.02 + least + (most - least) * random(), leans: 0.03 }, random() < 0.3 ? STONES.pale : WORK_PAINT.paving, 'paving');
  });
}

function viaduct(masonry: Masonry, bridge: Bridge, bays: number, pier: number, pierFoot: (front: number) => number, widens: number): readonly number[] {
  const { long, level: { half } } = bridge;
  const bay = long / bays;
  const outer = half + M.parapet.thick;
  const under = (front: number): number => deckAt(bridge, front);
  Array.from({ length: bays }, (_, index) => {
    const middle = -long / 2 + (index + 0.5) * bay;
    const opens = bay / 2 - pier / 2;
    const crown = under(middle) - M.road - M.arch.ring;
    const springs = Math.min(under(middle - bay / 2), under(middle + bay / 2)) - Math.max(1.4, opens * 0.95) - M.road - M.arch.ring;
    archway(masonry.whole, movedTo(flat, middle, 0, 0), { opens, springs, crown, top: (front) => under(middle + front), wide: bay / 2, half: outer });
  });
  const piers = Array.from({ length: bays + 1 }, (_, index) => -long / 2 + index * bay);
  piers.forEach((front) => {
    const springs = under(front) - Math.max(1.4, (bay - pier) * 0.475) - M.road - M.arch.ring;
    const low = Math.min(springs - 1, pierFoot(front));
    const share = Math.min(1, (springs - low) / 60);
    block(masonry.whole, flat, { at: [front, low, 0], half: [pier / 2 + widens * share, outer + widens * share], tall: springs - low, leans: widens * share }, STONES.wall, 'brick');
    [-1, 1].forEach((side) => {
      block(masonry.whole, flat, { at: [front, low, side * (outer + widens * share)], half: [pier * 0.3 + widens * share * 0.5, pier * 0.3 + widens * share], tall: springs - low + 1.2, leans: widens * share * 0.5 }, STONES.dark, 'brick');
      block(masonry.fine, flat, { at: [front, springs - 0.35, 0], half: [pier / 2 + 0.22, outer + 0.25], tall: 0.45, touches: 'nothing' }, STONES.pale, 'brick');
    });
  });
  return piers;
}

function lowerArches({ whole }: Masonry, bridge: Bridge, piers: readonly number[]): void {
  const { under, tall, opens } = M.fortress.lower;
  const half = bridge.level.half * 0.8;
  piers.slice(2, -1).forEach((to, index) => {
    const from = piers[index + 1]!;
    if (index === 0 || index === piers.length - 4) return;
    const middle = (from + to) / 2;
    const wide = (to - from) / 2;
    archway(whole, movedTo(flat, middle, deckAt(bridge, middle) - under, 0), { opens: wide * opens, springs: 0, crown: tall, top: () => tall + 2.2, wide, half });
    quad(whole, [[from, deckAt(bridge, middle) - under + tall + 2.2, -half], [to, deckAt(bridge, middle) - under + tall + 2.2, -half], [to, deckAt(bridge, middle) - under + tall + 2.2, half], [from, deckAt(bridge, middle) - under + tall + 2.2, half]], STONES.dark, 'brick', [0, 1, 0]);
  });
}

function gatehouse(masonry: Masonry, bridge: Bridge, front: number, { reach, tall, roof, low = -14 }: { readonly reach: number; readonly tall: number; readonly roof: number; readonly low?: number }): void {
  const { half } = bridge.level;
  const { gateTall } = M.fortress;
  const level = deckAt(bridge, front);
  const aside = half + reach * 0.95;
  const place = movedTo(flat, front, level, 0);
  [-1, 1].forEach((side) => {
    roundTower(masonry, movedTo(place, 0, 0, side * aside), reach, { low, tall, roof });
    const cloth = movedTo(place, reach * 1.02, 0, side * aside);
    [1, -1].forEach((face) => quad(masonry.fine, [cloth(face > 0 ? 0 : -2.04 * reach, tall * 0.72, -1), cloth(face > 0 ? 0 : -2.04 * reach, tall * 0.72, 1), cloth(face > 0 ? 0.1 : -2.04 * reach - 0.1, tall * 0.34, 1), cloth(face > 0 ? 0.1 : -2.04 * reach - 0.1, tall * 0.34, -1)], STONES.banner, 'cloth', [face, 0, 0]));
  });
  const over = tall * 0.62;
  const sideways: Place = (x, y, z) => place(z, y, x);
  archway(masonry.whole, sideways, { opens: half, springs: gateTall * 0.45, crown: gateTall, top: () => over, wide: half + 0.6, half: reach * 0.55 });
  [-1, 1].forEach((face) => battlements(masonry, (x, y, z) => place(face * reach * 0.5 + z, over + y, x), [-half - 0.6, half + 0.6], 0.8));
  block(masonry.whole, place, { at: [0, over - 0.3, 0], half: [reach * 0.55, half + 0.6], tall: 0.3, touches: 'nothing' }, STONES.dark, 'brick');
}

function fortress(masonry: Masonry, bridge: Bridge): void {
  const { long, deep, level: { half } } = bridge;
  const F = M.fortress;
  const bays = Math.max(4, 2 * Math.round(long / F.bay / 2));
  const piers = viaduct(masonry, bridge, bays, F.pier, (front) => -Math.min(F.deepest, deep * Math.min(1, 0.12 + 3.2 * (1 - Math.abs(2 * front) / long))), F.widens);
  const ends = [-long / 2 + F.gate.reach + 1, long / 2 - F.gate.reach - 1];
  road(masonry, bridge, [-long / 2, long / 2], [[-F.keep.reach, F.keep.reach], ...ends.map((front) => [front - F.gate.reach, front + F.gate.reach] as const)]);
  kerbs(masonry, bridge);
  gatehouse(masonry, bridge, 0, { reach: F.keep.reach, tall: F.keep.tall, roof: 11, low: -Math.min(F.deepest, deep) });
  lowerArches(masonry, bridge, piers);
  ends.forEach((front) => gatehouse(masonry, bridge, front, { reach: F.gate.reach, tall: F.gate.tall, roof: 0 }));
  piers.slice(2, -2).filter((front, index) => index % 2 === 0 && Math.abs(front) > F.keep.reach * 2).forEach((front) => [-1, 1].forEach((side) => {
    const at = movedTo(flat, front, deckAt(bridge, front), side * (half + F.turret.reach * 1.15));
    roundTower(masonry, at, F.turret.reach, { low: -1.5, tall: F.turret.tall, roof: 5 });
    turnedShape(masonry.whole, at, [0, 0], [[-F.turret.under, 0.05], [-F.turret.under * 0.45, F.turret.reach * 0.75], [-1.5, F.turret.reach * 1.12]], M.sides, STONES.pale, 'brick');
  }));
  ends.forEach((front) => [-1, 1].forEach((side) => {
    const from = half + 2 * F.gate.reach;
    const wall: Place = (x, y, z) => [front + z, deckAt(bridge, front) + y, side * (from + x)];
    block(masonry.whole, wall, { at: [F.curtain.long / 2, -8, 0], half: [F.curtain.long / 2, 1.3], tall: 8 + F.curtain.tall }, STONES.wall, 'brick');
    [-1, 1].forEach((face) => battlements(masonry, (x, y, z) => wall(x, F.curtain.tall + y, face * 1.05 + z), [0, F.curtain.long], 0.9));
    roundTower(masonry, movedTo((x, y, z) => wall(z, y, x), 0, 0, F.curtain.long), 3.4, { low: -9, tall: F.curtain.tall + 6.5, roof: 7 });
  }));
}

export function stoneBridge(masonry: Masonry, bridge: Bridge, seed: number): void {
  if (bridge.level.name === 'fortress') {
    fortress(masonry, bridge);
    return;
  }
  const { long, deep, level: { half } } = bridge;
  const { bay, pier, tower } = M.stone;
  viaduct(masonry, bridge, Math.max(2, Math.round(long / bay)), pier, (front) => -deep * Math.min(1, 6 * (1 - Math.abs(2 * front) / long)) - 1.5, 0.6);
  road(masonry, bridge, [-long / 2, long / 2]);
  kerbs(masonry, bridge);
  setts(masonry, bridge, seed);
  [-1, 1].forEach((end) => [-1, 1].forEach((side) => {
    const front = end * (long / 2 - tower.reach);
    roundTower(masonry, movedTo(flat, front, deckAt(bridge, front), side * (half + tower.reach * 1.1)), tower.reach, { low: -4, tall: tower.tall, roof: 3.2 });
  }));
}
