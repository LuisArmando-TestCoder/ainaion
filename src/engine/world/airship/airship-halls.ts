/** @central What stands in one bay of each hall of an airship, told once and laid again in every bay. The lengths come from the wish: the arches, the nave and the storey decide where everything else goes, so nothing runs into anything else whatever the size. Each hall is one of the pictures the ship was asked for by: the flooded arcade, the throne hall of mirrors, the rib vaulted gallery and the garden terrace. */
import type { AirshipWish, HallName } from './airship-measures.ts';
import type { ArchPiece, BoxPiece, Piece, Place, Ring, TurnedPiece } from './airship-pieces.ts';

export const HALL_LOOK = {
  wall: 1.5,
  column: { radius: 1.7, sides: 24 },
  rail: { tall: 1.15, every: 1.2, thick: 0.28, lip: 0.06, post: 0.55 },
  chandelier: { tiers: [[3.4, 0], [2.5, 1.9], [1.5, 3.6]], hangs: 17 },
  blossom: { size: 0.34 },
} as const;

type Bay = readonly Piece[];
const SIDES = [-1, 1] as const;
const L = HALL_LOOK;

export const box = (at: Place, half: BoxPiece['half'], tall: number, finish: BoxPiece['finish'], seen: BoxPiece['seen'] = 'whole'): BoxPiece => ({ form: 'box', at, half, tall, finish, seen });
export const turned = (at: Place, profile: readonly Ring[], finish: TurnedPiece['finish'], seen: TurnedPiece['seen'] = 'whole', sides = 20): TurnedPiece => ({ form: 'turned', at, profile, sides, finish, seen });
const soft = <Any extends Piece>(piece: Any): Any => ({ ...piece, isSoft: true });

export function column([x, y, z]: Place, tall: number, radius: number, finish: 'fluted' | 'marble' = 'fluted'): Bay {
  const base = radius * 0.9;
  const cap = radius * 1.7;
  return [
    turned([x, y, z], [[radius * 1.45, 0], [radius * 1.45, base * 0.5], [radius * 1.2, base * 0.6], [radius * 1.3, base * 0.8], [radius * 1.02, base]], 'gilt'),
    turned([x, y + base, z], [[radius, 0], [radius * 1.02, tall * 0.35], [radius * 0.86, tall - base - cap]], finish, 'whole', L.column.sides),
    turned([x, y + tall - cap, z], [[radius * 0.86, 0], [radius * 1.02, cap * 0.08], [radius * 0.92, cap * 0.16], [radius * 1.15, cap * 0.5], [radius * 1.55, cap * 0.82], [radius * 1.62, cap * 0.9], [radius * 1.62, cap]], 'gilt'),
  ];
}

export function railing([x, y, z]: Place, half: number, runs: 'ahead' | 'aside', finish: 'marble' | 'gilt' = 'marble'): Bay {
  const { tall, every, thick, lip, post } = L.rail;
  const spot = (along: number): Place => (runs === 'ahead' ? [x + along, y, z] : [x, y, z + along]);
  const turnedTo = (along: number, across: number): BoxPiece['half'] => (runs === 'ahead' ? [along, across] : [across, along]);
  const [ax, ay, az] = spot(0);
  const many = Math.max(2, Math.floor((2 * half) / every));
  const balusters = Array.from({ length: many - 1 }, (_, index) => soft(turned(spot(-half + ((index + 1) * 2 * half) / many), [[0.2, 0.18], [0.1, 0.3], [0.21, 0.5], [0.09, 0.82], [0.17, tall - 0.14]], finish, 'fine', 6)));
  return [
    { ...box([ax, ay, az], turnedTo(half - 2 * post, thick), 0.18, 'marble', 'detail'), stops: tall, stopsWide: turnedTo(half - 2 * post, thick + lip) },
    soft(box([ax, ay + tall - 0.16, az], turnedTo(half - 2 * post, thick + lip), 0.16, 'marble')),
    ...SIDES.map((side) => box(spot(side * (half - post)), [post, post], tall + 0.25, 'marble')),
    ...balusters,
  ];
}

export function chandelier([x, y, z]: Place): Bay {
  const { tiers, hangs } = L.chandelier;
  return [
    soft(turned([x, y, z], [[0.1, -1.4], [0.5, -0.9], [0.24, 0], [0.6, 1.2], [0.2, 2], [0.45, 3.6], [0.1, 5], [0.07, hangs]], 'gilt', 'whole', 8)),
    ...tiers.flatMap(([radius, height]): Bay => [
      soft(turned([x, y + height, z], [[radius, 0], [radius + 0.22, 0.12], [radius, 0.24], [radius - 0.22, 0.12], [radius, 0]], 'gilt', 'whole', 28)),
      soft(turned([x, y + height, z], [[radius * 0.98, 0.04], [radius * 0.72, -0.75], [radius * 0.2, -1.15]], 'crystal', 'detail', 36)),
      ...Array.from({ length: Math.round(radius * 5) }, (_, index): Piece => {
        const angle = (index / Math.round(radius * 5)) * 2 * Math.PI;
        return soft(turned([x + Math.cos(angle) * radius, y + height + 0.24, z + Math.sin(angle) * radius], [[0.1, 0], [0.1, 0.42], [0.2, 0.5], [0.17, 0.78], [0, 0.98]], 'lamp', 'detail', 6));
      }),
    ]),
  ];
}

export const urn = ([x, y, z]: Place, seen: Piece['seen'] = 'whole'): Bay => [
  turned([x, y, z], [[0.95, 0], [0.95, 0.25], [0.42, 0.45], [0.36, 0.8], [0.9, 1.3], [1.12, 1.95], [0.95, 2.25], [1.18, 2.4]], 'gilt', seen, 18),
  { form: 'blossoms', at: [x, y + 2.9, z], half: [1.7, 1.35, 1.7], many: 70, size: L.blossom.size, finish: 'blossom', seen: 'detail', isSoft: true },
];

export const angelOn = ([x, y, z]: Place, tall: number, faces: 1 | -1): Bay => [
  box([x, y, z], [tall * 0.24, tall * 0.24], tall * 0.08, 'marble'),
  box([x, y + tall * 0.08, z], [tall * 0.18, tall * 0.18], tall * 0.34, 'stucco'),
  box([x, y + tall * 0.42, z], [tall * 0.23, tall * 0.23], tall * 0.05, 'gilt'),
  { form: 'angel', at: [x, y + tall * 0.47, z], tall, faces, finish: 'marble', seen: 'whole' },
  ...SIDES.map((side): Piece => ({ form: 'blossoms', at: [x + side * tall * 0.36, y + 0.7, z], half: [1.2, 0.9, 1.6], many: 60, size: L.blossom.size, finish: 'blossom', seen: 'detail', isSoft: true })),
];

function arcadeWalls(wish: AirshipWish, hall: HallName, tall: number, rim: ArchPiece['rim']): Bay {
  const { nave, arch: { opens, spring, crown, every } } = wish.halls[hall];
  const middles = Array.from({ length: wish.bay / every }, (_, index) => -wish.bay / 2 + (index + 0.5) * every);
  return SIDES.flatMap((side) => middles.map((x): ArchPiece => ({ form: 'arch', at: [x, 0, side * nave], runs: 'ahead', opens, spring, crown, wide: every / 2, tall, thick: L.wall, rim, finish: 'marble', seen: 'whole' })));
}

const slab = ({ bay, deck, slab: thick }: AirshipWish, finish: 'floor' | 'mosaic', wide: number = deck): Piece => box([0, -thick, 0], [bay / 2, wide], thick, finish);

function shafts(nave: number, opens: number, tall: number): Bay {
  return SIDES.map((side): Piece => ({ form: 'shaft', at: [0, tall / 2, side * nave], wide: opens, tall: tall / 2, lies: false, finish: 'shaft', seen: 'whole', isSoft: true }));
}

function throneBay(wish: AirshipWish): Bay {
  const { nave, arch } = wish.halls.throne;
  const { storey, bay } = wish;
  const pier = bay / 2 - 2.4;
  return [
    slab(wish, 'floor'),
    ...arcadeWalls(wish, 'throne', storey, 'gilt'),
    { form: 'vault', at: [0, storey - 5, 0], half: [bay / 2, nave], rise: 4.6, isCrossed: false, finish: 'coffers', seen: 'whole', isSoft: true },
    ...SIDES.flatMap((side) => SIDES.flatMap((end): Bay => [
      ...column([end * pier, 0, side * (nave - 3.6)], storey - 6, L.column.radius),
      ...column([end * pier, 0, side * (nave + 3.6)], storey - 0.05, L.column.radius),
    ])),
    ...SIDES.flatMap((side): Bay => [
      soft(box([0, storey - 6, side * (nave - 4)], [bay / 2, 2.4], 1, 'gilt')),
      ...angelOn([0, 0, side * (wish.deck - 6)], 9, side === 1 ? -1 : 1),
      ...urn([bay / 2 - 7.5, 0, side * (nave - 4.2)]),
      ...urn([-bay / 2 + 7.5, 0, side * (nave - 4.2)]),
    ]),
    ...chandelier([0, storey - 20, 0]),
    ...shafts(nave, arch.opens, arch.spring + arch.crown),
  ];
}

function galleryBay(wish: AirshipWish): Bay {
  const { nave, arch } = wish.halls.gallery;
  const { storey, bay, deck } = wish;
  const middle = (nave + deck) / 2;
  return [
    slab(wish, 'floor'),
    ...arcadeWalls(wish, 'gallery', storey, 'stucco'),
    { form: 'vault', at: [0, storey - 21, 0], half: [bay / 2, nave], rise: 20.6, isCrossed: true, finish: 'ribs', seen: 'whole', isSoft: true },
    ...SIDES.flatMap((side) => SIDES.flatMap((end): Bay => [
      ...[0, 3.1].flatMap((apart) => column([end * (bay / 2 - 2 - apart * 0.9), 0, side * (nave - 3.2 - apart * 0.35)], arch.spring + 2, 1.15, 'marble')),
      ...column([end * (bay / 2 - 2), 0, side * (deck - 4)], storey - 0.05, 1.3),
    ])),
    ...SIDES.flatMap((side): Bay => [
      ...urn([0, 0, side * (nave - 5)]),
      ...bedBeside([side * 6, 0, side * middle]),
      { form: 'sheet', at: [0, 0.3, side * (deck - 4)], runs: 'ahead', wide: bay / 2 - 5, tall: storey - 1, leans: 0, finish: 'drape', seen: 'whole', isSoft: true },
    ]),
    ...chandelier([0, storey - 21, 0]),
    ...shafts(nave, arch.opens, arch.spring + arch.crown),
  ];
}

const bedBeside = ([x, y, z]: Place): Bay => [
  box([x, y, z], [4.4, 3.4], 0.5, 'marble'),
  box([x, y + 0.5, z], [2.1, 1.6], 0.4, 'gilt', 'detail'),
  soft({ form: 'blossoms', at: [x + 3.4, y + 1, z + 2.4], half: [0.7, 0.5, 0.7], many: 24, size: 0.26, finish: 'blossom', seen: 'fine' }),
  { form: 'vault', at: [x, y + 0.9, z], half: [2, 1.5], rise: 0.36, isCrossed: false, finish: 'linen', seen: 'detail', isSoft: true },
  ...SIDES.map((side): Piece => ({ form: 'vault', at: [x - 1.4, y + 1.16, z + side * 0.75], half: [0.42, 0.62], rise: 0.34, isCrossed: false, finish: 'linen', seen: 'fine', isSoft: true })),
];

function terraceBay(wish: AirshipWish): Bay {
  const { nave } = wish.halls.terrace;
  const { bay } = wish;
  const tall = 21;
  return [
    slab(wish, 'mosaic'),
    ...SIDES.flatMap((side): Bay => [
      ...[-bay / 4, bay / 4].flatMap((x): Bay => [
        ...column([x, 0, side * nave], tall, 1.35),
        { form: 'garland', at: [x, 0.8, side * nave], radius: 1.55, tall: tall - 4, turns: 3.5, many: 170, size: 0.36, finish: 'blossom', seen: 'detail', isSoft: true },
      ]),
      soft(box([0, tall, side * nave], [bay / 2, 2], 1.7, 'stucco')),
      soft(box([0, tall + 1.7, side * nave], [bay / 2, 2.6], 0.6, 'gilt')),
      box([0, 0, side * (nave - 14)], [9, 3], 0.7, 'marble'),
      { form: 'blossoms', at: [0, 1, side * (nave - 14)], half: [8.4, 1.5, 2.6], many: 320, size: 0.42, finish: 'blossom', seen: 'whole', isSoft: true },
      ...lampPost([bay / 2 - 2, 0, side * (nave - 6)]),
    ]),
  ];
}

export const lampPost = ([x, y, z]: Place): Bay => [
  turned([x, y, z], [[0.8, 0], [0.8, 0.3], [0.34, 0.7], [0.2, 1.3], [0.14, 4.6], [0.3, 4.9], [0.12, 5.1]], 'gilt', 'whole', 10),
  ...[[0, 5.1, 0], [0.9, 4.5, 0], [-0.9, 4.5, 0], [0, 4.5, 0.9], [0, 4.5, -0.9]].map(([dx, dy, dz]) => soft(turned([x + dx!, y + dy!, z + dz!], [[0, 0], [0.26, 0.1], [0.36, 0.36], [0.26, 0.62], [0, 0.72]], 'lamp', 'whole', 10))),
];

function arcadeBay(wish: AirshipWish): Bay {
  const { nave, arch } = wish.halls.arcade;
  const { storey, bay, gondola } = wish;
  const [low, high] = gondola.sides;
  return [
    box([0, -wish.slab, 0], [bay / 2, low + 2], wish.slab, 'marble'),
    ...arcadeWalls(wish, 'arcade', storey, 'marble'),
    box([0, 0, 0], [bay / 2, 5], 0.6, 'floor'),
    ...[-bay / 4, bay / 4].flatMap((x): Bay => SIDES.flatMap((side): Bay => [
      { form: 'arch', at: [x + bay / 4, 0, side * (nave + low) / 2], runs: 'aside', opens: (low - nave) / 2 - 3.4, spring: arch.spring, crown: 12, wide: (low - nave) / 2, tall: storey, thick: 1.4, rim: 'marble', finish: 'marble', seen: 'whole' },
    ])),
    ...SIDES.flatMap((side): Bay => [
      turned([side * 9, 0, side * (nave - 13)], [[6.2, 0], [6.2, 0.75], [6, 0.9], [0, 0.9]], 'marble', 'whole', 40),
      { form: 'blossoms', at: [side * 12, 1.4, side * (nave - 13)], half: [2.2, 1.1, 2.2], many: 130, size: 0.4, finish: 'blossom', seen: 'detail', isSoft: true },
      { form: 'sheet', at: [side * bay / 4, 1, side * nave], runs: 'ahead', wide: arch.opens - 0.5, tall: arch.spring + 5, leans: 0, finish: 'drape', seen: 'whole', isSoft: true },
      { form: 'billow', at: [-side * 14, 0.4, side * (nave + 17)], half: [16, 10, 9], finish: 'billow', seen: 'whole', isSoft: true },
      soft(turned([0, storey - 0.5, side * (nave - 14)], [[5, 0], [5.4, -0.3], [5.8, 0]], 'gilt', 'whole', 32)),
      soft(turned([0, storey - 0.2, side * (nave - 14)], [[5, 0], [0, 0]], 'lamp', 'whole', 32)),
    ]),
    ...shafts(nave, arch.opens, arch.spring + arch.crown).map((piece) => ({ ...piece, at: [-bay / 4, piece.at[1], piece.at[2]] as const })),
    ...SIDES.flatMap((side): Bay => [
      { form: 'sheet', at: [0, 0, side * (low + 0.4)], runs: 'ahead', wide: bay / 2, tall: storey, leans: side * (high - low), finish: 'glass', seen: 'whole', isSoft: true },
      { ...box([0, 0, side * (low + 1)], [bay / 2, 1], 1.2, 'gilt'), stops: storey },
      ...[-bay / 2, -bay / 4, 0, bay / 4].map((x): Piece => ({ form: 'strut', at: [x, 0, side * low], to: [0, storey, side * (high - low)], thick: 0.45, finish: 'gilt', seen: 'whole', isSoft: true })),
    ]),
    soft(box([0, gondola.water, 0], [bay / 2, low], 0, 'water')),
  ];
}

export const HALL_BAYS: Readonly<Record<HallName, (wish: AirshipWish) => Bay>> = { arcade: arcadeBay, throne: throneBay, gallery: galleryBay, terrace: terraceBay };
