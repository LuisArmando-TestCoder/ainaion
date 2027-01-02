/** @central The small temple in the far caves, carved part by part with the tools of carved-stone.ts and handed over by `farTemple` as a Building (see buildings.ts). The profiles are those of a mason: moulded steps, fluted columns between a turned foot and a lotus head, a table on a lotus throne with a rosette on every side, stepped coffers that close in a dome, brackets and rafters under the eaves, and roofs of half-round tiles that run straight down each side to a hip that curls up, sagging and slipped by age. TEMPLE_CARVING says how finely each is cut. */
import type { Vec3 } from '../../math/vec3.ts';
import { FAR_TEMPLE, TEMPLE_COLUMNS } from '../../world/roots/far-temple.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { STONE_FORMS } from '../../mappings/geometry/index.ts';
import { type Carved, closer, grid, hewn, lathe, loft, moulded, moved, type Outline, type Plan, type ProfilePoint, quarterTurns, sinksIn, softened, squared, swept, worn } from './carved-stone.ts';
import type { Building } from './buildings.ts';
import type { RootSolid } from './root-mesh.ts';

export const TEMPLE_CARVING = {
  flutes: { count: 16, cuts: 3, deep: 0.075 },
  tiles: { wide: 0.34, cuts: 3, rises: 0.075, rows: 7, thick: 0.13 },
  sags: 1.75,
  hip: { girth: 0.1, pieces: 10, sides: 6, curls: 0.42 },
  rafters: { apart: 0.44, girth: 0.055 },
  lattice: { bars: 7, girth: 0.022 },
  lantern: { ribs: 6, girth: 0.2 },
  footings: { under: 0.02, reaches: 0.3 },
  wears: { apart: 0.26, stepAlong: 38 },
  afar: { sides: 16 },
  roofs: { apart: 0.46, keepsHip: 0.6, drumAlong: 8 },
} as const;

type Roof = (typeof FAR_TEMPLE.roofs)[number];
type Step = (typeof FAR_TEMPLE.steps)[number];

const T = FAR_TEMPLE;
const C = TEMPLE_CARVING;
const CRISP: Plan = { round: 0.03, arc: 2, along: 1 };
const STEP_PLAN: Plan = { round: 0.22, arc: 4, along: 3 };
const TABLE_PLAN: Plan = { round: 0.05, arc: 3, along: 21, lobes: 7 };
const FOOTING_PLAN: Plan = { round: 0.01, arc: 1, along: 1 };
const VAULT_PLANS = { round: { round: 9, arc: 10, along: 2 }, eased: { round: 0.7, arc: 10, along: 2 }, square: { round: 0.04, arc: 10, along: 2 } } as const satisfies Record<string, Plan>;

const COLUMN = {
  foot: [[0.34, 0], [0.34, 0.09], [0.32, 0.12], [0, 0.12]],
  turned: [[0.29, 0.12], [0.32, 0.145], [0.325, 0.175], [0.3, 0.215], [0.255, 0.235], [0.245, 0.265], [0.265, 0.285], [0.27, 0.31], [0.25, 0.335], [0.232, 0.345]],
  shaft: [[0.232, 0.345], [0.222, 0.43, -1], [0.224, 1.3, -1], [0.194, 2.56, -1], [0.194, 2.59]],
  neck: [[0.194, 2.585], [0.215, 2.61], [0.222, 2.635], [0.215, 2.66], [0.196, 2.68]],
  head: [[0.196, 2.68], [0.205, 2.74, 0.1], [0.25, 2.82, 0.2], [0.31, 2.9, 0.24], [0.33, 2.945, 0.16], [0.3, 2.96], [0.2, 2.965]],
  rest: [[0, 2.93], [0.29, 2.93], [0.34, 2.99], [0.36, 3.02], [0.36, 3.09], [0.33, 3.12], [0.33, 3.2]],
} as const satisfies Record<string, readonly ProfilePoint[]>;

const TABLE = {
  body: [
    [0.8, 0], [0.8, 0.06], [0.77, 0.085], [0.77, 0.11], [0.71, 0.12], [0.72, 0.145, 0.045], [0.69, 0.18, 0.05], [0.62, 0.215, 0.03], [0.6, 0.23],
    [0.58, 0.245], [0.58, 0.525],
    [0.6, 0.54], [0.62, 0.555, 0.03], [0.69, 0.59, 0.05], [0.72, 0.625, 0.045], [0.71, 0.65], [0.76, 0.66], [0.77, 0.69], [0.81, 0.705], [0.845, 0.735], [0.85, 0.77], [0.85, 0.81], [0.835, 0.845], [0.8, 0.865], [0.77, 0.87],
    [0.74, 0.87], [0.73, 0.858], [0.3, 0.858], [0, 0.858],
  ],
  post: [[0.035, 0.24], [0.045, 0.27], [0.03, 0.3], [0.04, 0.385], [0.03, 0.47], [0.045, 0.5], [0.035, 0.53]],
  rosette: [[0.17, -0.02], [0.17, 0.012], [0.155, 0.02], [0.14, 0.012], [0.1, 0.014, 0.25], [0.09, 0.035, 0.2], [0.05, 0.03, 0.1], [0.045, 0.04], [0.03, 0.055], [0, 0.06]],
} as const satisfies Record<string, readonly ProfilePoint[]>;

const VAULT = [
  ['round', 0, 4.86], ['round', 0.1, 4.88], ['round', 0.2, 4.94], ['round', 0.26, 4.99], ['round', 0.4, 5], ['round', 0.8, 4.92], ['round', 1.1, 4.76], ['round', 1.3, 4.54], ['round', 1.36, 4.42], ['round', 1.42, 4.4], ['round', 1.46, 4.36],
  ['eased', 1.75, 4.36], ['eased', 1.75, 4.24], ['eased', 1.8, 4.18], ['eased', 1.88, 4.16],
  ['square', 2.25, 4.16],
] as const satisfies readonly (readonly [keyof typeof VAULT_PLANS, number, number])[];

const CORNICE = [
  [2.25, 4.16], [2.25, 4], [2.3, 3.94], [2.38, 3.92], [2.6, 3.92], [2.6, 3.72], [2.66, 3.66], [2.75, 3.64], [2.95, 3.64],
  [2.95, 3.28], [3.02, 3.2], [3.46, 3.2], [3.53, 3.26], [3.53, 3.4], [3.56, 3.42], [3.62, 3.45], [3.62, 3.54], [3.58, 3.57], [3.55, 3.6], [3.55, 3.76], [3.64, 3.87],
] as const satisfies readonly ProfilePoint[];

const DRUM_BANDS = [
  [[2.24, 5.38], [2.26, 5.46], [2.22, 5.56], [2.12, 5.6], [1.96, 5.62], [1.9, 5.68], [1.82, 5.7], [1.68, 5.7]],
  [[1.68, 5.66], [1.68, 6.16]],
  [[1.68, 6.12], [1.8, 6.12], [1.84, 6.16], [1.84, 6.24], [1.8, 6.28], [1.78, 6.5]],
] as const satisfies readonly (readonly ProfilePoint[])[];

const SPIRE: readonly ProfilePoint[] = [
  [0.3, 8.1], [0.32, 8.22], [0.27, 8.28], [0.24, 8.3], [0.27, 8.34, 0.2], [0.36, 8.42, 0.3], [0.34, 8.47, 0.15], [0.2, 8.47], [0.14, 8.5], [0.17, 8.55], [0.24, 8.62], [0.26, 8.7], [0.24, 8.78], [0.15, 8.86], [0.1, 8.89],
  [0.16, 8.91], [0.18, 8.94], [0.16, 8.97], [0.08, 8.99], [0.13, 9.01], [0.15, 9.04], [0.13, 9.07], [0.07, 9.09], [0.1, 9.11], [0.115, 9.14], [0.1, 9.17], [0.05, 9.19], [0.07, 9.24], [0.075, 9.29], [0.045, 9.38], [0.018, 9.6], [0, 10],
];

const LANTERN = {
  bowl: [[0, 1.76], [0.03, 1.77], [0.04, 1.8], [0.1, 1.83], [0.19, 1.86], [0.22, 1.89], [0.22, 1.91], [0.18, 1.925], [0, 1.925]],
  hood: [[0, 2.29], [0.2, 2.29], [0.31, 2.27], [0.32, 2.285], [0.22, 2.34], [0.12, 2.42], [0.07, 2.47], [0.06, 2.5], [0.075, 2.53], [0.05, 2.56], [0, 2.57]],
} as const satisfies Record<string, readonly ProfilePoint[]>;

const isLowest = (step: Step): boolean => step === T.steps.at(-1);
const rimFrom = (step: Step): number => step.top - (isLowest(step) ? 0.6 : 0.28);
const rimOf = (step: Step): readonly ProfilePoint[] => {
  const { half, top } = step;
  return [[half - 0.06, rimFrom(step)], [half - 0.06, top - 0.15], [half - 0.03, top - 0.135], [half, top - 0.1], [half, top - 0.045], [half - 0.015, top - 0.015], [half - 0.05, top], [half - 0.6, top]];
};
const stepBody = (step: Step): Carved[] => {
  const { half, top } = step;
  return [moulded([[half - 0.06, -T.sunk], [half - 0.06, rimFrom(step)]], STEP_PLAN), moulded([[half - 0.6, top], [1, top], [0, top]], STEP_PLAN)];
};

function column(): readonly Carved[] {
  const { count, cuts, deep } = C.flutes;
  const fluted = COLUMN.shaft.map(([girth, height, isCut]: ProfilePoint): ProfilePoint => [girth, height, isCut ? -deep : 0]);
  return [moulded(COLUMN.foot, CRISP), lathe(COLUMN.turned, 16), lathe(closer(fluted, C.wears.apart), count * cuts, count), lathe(COLUMN.neck, 16), lathe(COLUMN.head, 24, 8), moulded(COLUMN.rest, CRISP)];
}

function columnAfar(): readonly Carved[] {
  const { sides } = C.afar;
  const girths = (profile: readonly ProfilePoint[]): readonly ProfilePoint[] => profile.map(([girth, height]) => [girth, height]);
  return [moulded(COLUMN.foot, CRISP), lathe(COLUMN.turned, sides), lathe(girths(COLUMN.shaft), sides), lathe(COLUMN.neck, sides), lathe(COLUMN.head, sides, sides / 2), moulded(COLUMN.rest, CRISP)];
}

const colonnade = (parts: readonly Carved[], wears: (part: Carved, own: number) => Carved): Carved[] =>
  TEMPLE_COLUMNS.flatMap(([east, north], own) => parts.map((part) => moved(wears(part, own), ([x, y, z]) => [x + east, y, z + north])));

const table = (): Carved => moulded(TABLE.body, TABLE_PLAN);

const weathered = (part: Carved, own: number): Carved => worn(part, STONE_FORMS.column, { apart: C.wears.apart, own });

function tableFittings(): Carved[] {
  const face = 0.58;
  const post = moved(lathe(TABLE.post, 8), ([x, y, z]) => [x + face, y, z + face]);
  const rosette = moved(lathe(TABLE.rosette, 16, 8), ([x, y, z]) => [x, 0.385 - z, y + face]);
  const leaf = [-1, 1].map((side) => hewn([side * 0.36, 0.385, face], [0.1, 0.09, 0.012], 0.01));
  return [post, rosette, ...leaf].flatMap(quarterTurns);
}

const vault = (): Carved[] => [loft(VAULT.map(([plan, half, height]) => squared(half, height, VAULT_PLANS[plan]))), moulded(CORNICE, { round: VAULT_PLANS.square.round, arc: 2, along: 1 })];

function bracketsAlong(rest: number, base: number, places: readonly number[], share: number): Carved[] {
  return places.flatMap((place) => {
    const block = (along: number, up: number, out: number, half: Vec3): Carved => hewn([place + along * share, base + up * share, rest + out * share], [half[0] * share, half[1] * share, half[2] * share], 0.018 * share);
    return [
      block(0, 0.05, 0.1, [0.11, 0.05, 0.11]),
      block(0, 0.15, 0.24, [0.05, 0.045, 0.3]),
      block(0, 0.15, 0.1, [0.32, 0.045, 0.05]),
      ...[-0.27, 0, 0.27].map((along) => block(along, 0.225, 0.1, [0.06, 0.035, 0.065])),
      block(0, 0.225, 0.47, [0.06, 0.035, 0.065]),
      block(0, 0.3, 0.47, [0.38, 0.04, 0.05]),
    ].flatMap(quarterTurns);
  });
}

const shareAt = ({ eaves, top }: Roof, half: number): number => (eaves - half) / (eaves - top);
const liftAt = ({ turnsUp }: Roof, aside: number, share: number): number => turnsUp * Math.min(1, Math.abs(aside)) ** 3 * (1 - share) ** 3;
const ROOF_SINKS = T.roofs.map((_, own) => sinksIn(STONE_FORMS.tiledRoof, { apart: C.roofs.apart, own }));
const sinksOn = (roof: Roof, along: number, half: number): number => {
  const free = smoothstep(0, C.roofs.keepsHip, half - Math.abs(along));
  return free === 0 ? 0 : free * ROOF_SINKS[T.roofs.indexOf(roof)]!([along, roof.from, half]);
};
const tileTop = (roof: Roof, along: number, half: number): number => {
  const share = shareAt(roof, half);
  return roof.from + C.tiles.thick + roof.tall * share ** C.sags + liftAt(roof, along / half, share) + sinksOn(roof, along, half);
};

function tiledSide(roof: Roof): Carved[] {
  const { wide, cuts, rises, rows, thick } = C.tiles;
  const { eaves, top, from, rests, turnsUp } = roof;
  const tiles = 2 * Math.round(eaves / wide);
  const columns = Array.from({ length: tiles * cuts + 1 }, (_, at) => ({ along: eaves * ((2 * at) / (tiles * cuts) - 1), ridge: rises * Math.abs(Math.sin((at / cuts) * Math.PI)) }));
  const rowsUp = Array.from({ length: rows + 1 }, (_, row) => columns.map(({ along, ridge }): Vec3 => {
    const half = eaves + (Math.max(top, Math.abs(along)) - eaves) * (row / rows);
    return [-along, tileTop(roof, along, half) + ridge, half];
  }));
  const under = (half: number, drop: number): Outline => columns.map(({ along }): Vec3 => {
    const aside = along / eaves;
    return [-aside * half, from + (half === eaves ? turnsUp * Math.abs(aside) ** 3 : thick) - drop, half];
  });
  return [grid([under(rests, 0), under(eaves, 0), rowsUp[0]!]), grid(rowsUp)];
}

function hipOf(roof: Roof): Carved {
  const { girth, pieces, sides, curls } = C.hip;
  const { eaves, top } = roof;
  const along = Array.from({ length: pieces + 1 }, (_, piece): Vec3 => {
    const half = top + (eaves - top) * (piece / pieces);
    return [half, tileTop(roof, half, half) + girth * 0.4, half];
  });
  const [x, y] = along.at(-1)!;
  const curl = [0.35, 0.7, 1].map((share): Vec3 => [x + curls * share * 0.8, y + curls * share * share * 1.2, x + curls * share * 0.8]);
  const points = [...along, ...curl];
  return swept(points, points.map((_, at) => girth * (at > pieces ? 1 - 0.27 * (at - pieces) : 1)), sides);
}

function raftersOf({ eaves, rests, from, turnsUp }: Roof): Carved[] {
  const { apart, girth } = C.rafters;
  const each = Math.round(eaves / apart);
  return Array.from({ length: 2 * each - 1 }, (_, at) => (at + 1) / each - 1).map((aside) => {
    const lift = turnsUp * Math.abs(aside) ** 3;
    const [near, far] = [rests - 0.1, eaves - 0.12];
    return swept([[aside * near, from + C.tiles.thick - girth, near], [aside * far, from + lift - girth * 0.6, far]], [girth, girth], 6, 'open');
  });
}

const roofOf = (roof: Roof): Carved[] => [...tiledSide(roof), hipOf(roof)].flatMap(quarterTurns);

const drum = (along: number): Carved[] => DRUM_BANDS.map((band) => moulded(band, { ...CRISP, along }));

function lattice(): Carved[] {
  const { bars, girth } = C.lattice;
  const [low, high, half] = [5.7, 6.12, 1.7];
  const post = moved(lathe([[0.07, low - 0.02], [0.09, low + 0.03], [0.065, low + 0.08], [0.065, high - 0.08], [0.09, high - 0.03], [0.07, high + 0.02]], 8), ([x, y, z]) => [x + half, y, z + half]);
  const upright = Array.from({ length: bars * 2 - 1 }, (_, at) => hewn([((at + 1) / bars - 1) * half, (low + high) / 2, half], [girth, (high - low) / 2, girth], 0));
  const level = [0.3, 0.7].map((share) => hewn([0, low + (high - low) * share, half], [half, girth, girth], 0));
  return [post, ...upright, ...level].flatMap(quarterTurns);
}

function lantern(): Carved[] {
  const { ribs, girth } = C.lantern;
  const rods = Array.from({ length: ribs }, (_, rib) => {
    const turn = (rib / ribs) * 2 * Math.PI;
    return swept([1.9, 2, 2.1, 2.2, 2.31].map((height): Vec3 => {
      const out = girth * (0.85 + 0.3 * (1 - ((height - 2.1) / 0.2) ** 2));
      return [Math.cos(turn) * out, height, Math.sin(turn) * out];
    }), [0.012, 0.012, 0.012, 0.012, 0.012], 5);
  });
  return [lathe(LANTERN.bowl, 16), lathe(LANTERN.hood, 18, 6), ...rods, swept([[0, 2.55, 0], [0, 4.9, 0]], [0.014, 0.014], 6)];
}

const plain = (): readonly Carved[] => [...T.steps.flatMap(stepBody), ...vault(), ...T.roofs.flatMap(roofOf), lathe(SPIRE, 16, 8)];
const masonry = (): readonly Carved[] => [...T.steps.map((step, own) => weathered(moulded(closer(rimOf(step), C.wears.apart), { ...STEP_PLAN, along: C.wears.stepAlong }), own)), ...colonnade(column(), weathered), weathered(table(), 0), ...drum(C.roofs.drumAlong).map((band, own) => worn(band, STONE_FORMS.tiledRoof, { apart: C.roofs.apart, own })), ...plain()];
const masonryAfar = (): readonly Carved[] => [...T.steps.map((step) => moulded(rimOf(step), STEP_PLAN)), ...colonnade(columnAfar(), (part) => part), table(), ...drum(CRISP.along), ...plain()];

function fittings(): readonly Carved[] {
  const { row, inner } = T.columns;
  return [...tableFittings(), ...bracketsAlong(3.53, 3.42, [-row, -inner, 0, inner, row], 0.95), ...T.roofs.flatMap(raftersOf).flatMap(quarterTurns), ...lattice(), ...lantern()];
}

function footings(): readonly Carved[] {
  const { under, reaches } = C.footings;
  const stairs = [...T.steps].reverse().flatMap(({ half, top }, at, all): ProfilePoint[] => [[half - under, (all[at - 1]?.top ?? -T.sunk) - under], [half - under, top - under]]);
  const roofs = T.roofs.map(({ from, tall, eaves, top }): readonly ProfilePoint[] => [[0, from + under], [eaves - under, from + under], [eaves - under, from + C.tiles.thick - under], [(eaves + top) / 2, from + tall * 0.5 ** C.sags], [top, from + tall], [0, from + tall]]);
  const stone: readonly ProfilePoint[] = [[0, -reaches], [T.altar.half - under, -reaches], [T.altar.half - under, T.altar.tall - under], [0, T.altar.tall - under]];
  return [[[0, -T.sunk - under], ...stairs, [0, -under]] satisfies ProfilePoint[], stone, ...roofs].map((profile) => moulded(profile, FOOTING_PLAN));
}

const placed = ([x, y, z]: Vec3): Vec3 => {
  const [ahead, aside] = T.looks;
  return [T.at[0] + x * aside + z * ahead, T.floor + y, T.at[1] - x * ahead + z * aside];
};
const standing = (parts: readonly Carved[]): RootSolid => softened(parts.map((part) => moved(part, placed)));

export const farTemple = (): Building => ({
  name: 'the small temple',
  at: [T.at[0], T.floor, T.at[1]],
  masonry: standing(masonry()),
  afar: standing(masonryAfar()),
  fittings: standing(fittings()),
  footings: standing(footings()),
});
