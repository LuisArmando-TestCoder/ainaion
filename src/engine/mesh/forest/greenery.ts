/** @central The shapes everything green on a forest tree is made of: leaves, hanging ribbons, moss blades, fern fronds and rosettes. Each is a handful of solid triangles hung from one root, with no picture and nothing cut out of it. */
import { SHEET_LEAVES, type Sheet, sheetOf } from '../../mappings/geometry/index.ts';
import type { Vec3 } from '../../math/vec3.ts';
import type { Dice } from '../../world/sanctuary-plan.ts';
import { FULL_TURN } from '../../world/turns.ts';
import { crossOf, unitOf } from '../sanctuary/brush.ts';
import { mixed, plus, spread, UP } from '../sanctuary/polar.ts';
import type { TreeBrush, TreeCoat, TreePoint } from './tree-brush.ts';

export const GREEN_SHAPES = {
  leafFold: 0.16,
  leafWidest: 0.42,
  softens: 0.62,
  bentSoftens: 0.34,
  kinds: 7,
  swingsFully: 4,
  raggedFrom: 0.34,
  fernStations: 6,
  fernCurls: 1.15,
  rosetteLeaves: 11,
} as const;

const sum = (...parts: readonly (readonly [Vec3, number])[]): Vec3 => parts.reduce((total: Vec3, [way, by]) => plus(total, way, by), [0, 0, 0]);
const besideOf = (heading: Vec3): Vec3 => unitOf(crossOf(heading, Math.abs(heading[1]) > 0.92 ? [1, 0, 0] : UP));

export interface LeafShape {
  readonly root: Vec3;
  readonly from: Vec3;
  readonly heading: Vec3;
  readonly outward: Vec3;
  readonly long: number;
  readonly slim: number;
  readonly swing: number;
}

export function leaf(brush: TreeBrush, { root, from, heading, outward, long, slim, swing }: LeafShape, coat: TreeCoat): void {
  const side = unitOf(crossOf(heading, plus(outward, UP, 0.02)));
  const face = unitOf(crossOf(side, heading));
  const half = long * slim * 0.5;
  const lift = half * GREEN_SHAPES.leafFold;
  const belly = sum([from, 1], [heading, long * GREEN_SHAPES.leafWidest], [face, lift]);
  const soft = (way: Vec3): Vec3 => unitOf(mixed(way, outward, GREEN_SHAPES.softens));
  const point = (offset: Vec3, normal: Vec3, along: number, aside = 0): TreePoint => ({ root, offset, normal, swing, along, aside });
  const edge = (hand: number): TreePoint => point(plus(belly, side, half * hand), soft(plus(face, side, 0.5 * hand)), GREEN_SHAPES.leafWidest, hand);
  brush.piece([point(from, soft(face), 0), edge(-1), point(plus(from, heading, long), soft(face), 1), edge(1)], [0, 1, 2, 0, 2, 3], coat);
}

const PIXEL_STEPS = 2;

export function bentLeaves(pixelAt: (spot: Vec3) => number): typeof leaf {
  const cut = new Map<string, Sheet>();
  const sheetFor = (slim: number, long: number, own: number, spot: Vec3): Sheet => {
    const kind = Math.floor(own * GREEN_SHAPES.kinds);
    const step = Math.round(Math.log2(pixelAt(spot)) * PIXEL_STEPS);
    const name = `${slim} ${kind} ${step}`;
    const known = cut.get(name) ?? sheetOf(SHEET_LEAVES.blade, { slim, metres: long, pixel: 2 ** (step / PIXEL_STEPS), own: kind / GREEN_SHAPES.kinds });
    cut.set(name, known);
    return known;
  };
  return (brush, { root, from, heading, outward, long, slim, swing }, coat) => {
    const side = unitOf(crossOf(heading, plus(outward, UP, 0.02)));
    const face = unitOf(crossOf(side, heading));
    const { corners, triangles } = sheetFor(slim, long, coat.own, root);
    const turned = ([ahead, aside, over]: Vec3, by: number, onto: Vec3): Vec3 => sum([onto, 1], [heading, ahead * by], [side, aside * by], [face, over * by]);
    brush.piece(corners.map(({ at, normal, along }): TreePoint => ({ root, offset: turned(at, long, from), normal: unitOf(mixed(turned(normal, 1, [0, 0, 0]), outward, GREEN_SHAPES.bentSoftens)), swing, along, aside: at[1] / (slim * 0.5) })), triangles, coat);
  };
}

export interface RibbonShape {
  readonly root: Vec3;
  readonly long: number;
  readonly wide: number;
  readonly turn: number;
  readonly levels: number;
  readonly drifts: number;
}

export function ribbon(brush: TreeBrush, { root, long, wide, turn, levels, drifts }: RibbonShape, coat: TreeCoat): void {
  const side: Vec3 = [Math.cos(turn), 0, Math.sin(turn)];
  const normal = unitOf([-side[2], 0.5, side[0]]);
  const heart = (share: number): Vec3 => sum([UP, -long * share], [side, drifts * Math.sin(share * 5 + turn)], [normal, drifts * Math.cos(share * 4 + turn * 2) * share]);
  const swingAt = (share: number): number => Math.min(1, (long * share) / GREEN_SHAPES.swingsFully);
  const points = Array.from({ length: levels }, (_, level) => {
    const share = level / levels;
    const half = wide * 0.5 * (1 - share * 0.55) * (level % 2 === 0 ? 1 : GREEN_SHAPES.raggedFrom);
    return [-1, 1].map((edge): TreePoint => ({ root, offset: plus(heart(share), side, half * edge), normal: unitOf(plus(normal, side, edge * 0.4)), swing: swingAt(share), along: share }));
  }).flat();
  const tip: TreePoint = { root, offset: heart(1), normal, swing: swingAt(1), along: 1 };
  const last = 2 * (levels - 1);
  const strips = Array.from({ length: levels - 1 }, (_, level) => [0, 1, 3, 0, 3, 2].map((corner) => level * 2 + corner)).flat();
  brush.piece([...points, tip], [...strips, last, last + 1, last + 2], coat);
}

export function mossBlade(brush: TreeBrush, root: Vec3, normal: Vec3, tall: number, dice: Dice, coat: TreeCoat): void {
  const heading = unitOf(sum([normal, 1], [UP, 0.25], [[spread(dice, 1), spread(dice, 1), spread(dice, 1)], 0.55]));
  const side = besideOf(heading);
  const point = (offset: Vec3, along: number): TreePoint => ({ root, offset, normal: unitOf(plus(normal, heading, 0.4)), swing: 0, along });
  brush.piece([point(sum([side, -tall * 0.34], [normal, -0.012]), 0), point(sum([side, tall * 0.34], [normal, -0.012]), 0), point(sum([heading, tall]), 1)], [0, 1, 2], coat);
}

function arch(outward: Vec3, up: Vec3, long: number, curls: number, share: number): Vec3 {
  const angle = share * curls;
  return sum([outward, long * (0.3 * share + 0.7 * Math.sin(angle))], [up, long * (0.75 * share - 0.62 * share * share * curls)]);
}

export function fern(brush: TreeBrush, root: Vec3, normal: Vec3, long: number, fronds: number, stations: number, dice: Dice, coat: TreeCoat): void {
  const up = unitOf(sum([normal, 0.5], [UP, 0.8]));
  const [east, first] = [besideOf(up), dice() * FULL_TURN];
  const north = crossOf(up, east);
  for (let frond = 0; frond < fronds; frond++) {
    const turn = first + ((frond + spread(dice, 0.3)) / fronds) * FULL_TURN;
    const outward = sum([east, Math.cos(turn)], [north, Math.sin(turn)]);
    const side = crossOf(up, outward);
    const reach = long * (0.75 + 0.45 * dice());
    const spine = (share: number): Vec3 => arch(outward, up, reach, GREEN_SHAPES.fernCurls, share);
    const face = unitOf(sum([up, 1], [outward, 0.35]));
    const point = (offset: Vec3, along: number, lean = 0): TreePoint => ({ root, offset, normal: unitOf(plus(face, side, lean)), swing: along * 0.12, along });
    const points = Array.from({ length: stations }, (_, station) => {
      const share = station / stations;
      const wide = reach * 0.24 * Math.sin(Math.PI * (0.16 + 0.8 * share));
      const middle = spine(share);
      const ahead = spine(share + 0.75 / stations);
      return [point(middle, share), point(sum([ahead, 1], [side, -wide], [up, -wide * 0.3]), share, -0.35), point(sum([ahead, 1], [side, wide], [up, -wide * 0.3]), share, 0.35)];
    }).flat();
    const next = (station: number): number => (station + 1 === stations ? stations * 3 : (station + 1) * 3);
    brush.piece([...points, point(spine(1), 1)], Array.from({ length: stations }, (_, station) => [station * 3, station * 3 + 1, next(station), station * 3, next(station), station * 3 + 2]).flat(), { ...coat, own: dice() });
  }
}

export function rosette(brush: TreeBrush, root: Vec3, normal: Vec3, long: number, leaves: number, dice: Dice, coatOf: (heart: number) => TreeCoat): void {
  const up = unitOf(sum([normal, 0.7], [UP, 0.7]));
  const east = besideOf(up);
  const north = crossOf(up, east);
  for (let blade = 0; blade < leaves; blade++) {
    const heart = blade / leaves;
    const turn = blade * 2.399963 + spread(dice, 0.2);
    const outward = sum([east, Math.cos(turn)], [north, Math.sin(turn)]);
    const [side, reach] = [crossOf(up, outward), long * (1 - 0.55 * heart)];
    const curls = 1.5 - 1.1 * heart;
    const half = reach * 0.1;
    const point = (share: number, edge: number): TreePoint => ({ root, offset: plus(arch(outward, up, reach, curls, share), side, half * edge * (1.25 - share)), normal: unitOf(sum([up, 1], [outward, -0.3 + share], [side, edge * 0.3])), swing: 0, along: share, aside: edge });
    brush.piece([point(0, -1), point(0, 1), point(0.55, -1), point(0.55, 1), point(1, 0)], [0, 1, 3, 0, 3, 2, 2, 3, 4], coatOf(heart));
  }
}
