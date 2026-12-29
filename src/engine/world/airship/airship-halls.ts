/** @central What stands in one bay of each hall of an airship, told once and laid again in every bay. The lengths come from the wish: the arches, the nave and the storey decide where everything else goes, so nothing runs into anything else whatever the size. Each hall is one of the pictures the ship was asked for by: the flooded arcade, the throne hall of mirrors, the rib vaulted gallery and the garden terrace. */
import type { AirshipWish, HallName } from './airship-measures.ts';
import { moulded, type Ring } from '../parts/index.ts';
import { type ArchPiece, blockOf, type BoxPiece, type Piece, type Place, type TurnedPiece } from './airship-pieces.ts';

export const HALL_LOOK = {
  wall: 1.5,
  column: { radius: 1.7 },
  rail: { tall: 1.15, every: 0.8, thick: 0.28, lip: 0.06, post: 0.55, brim: 0.05, sill: 0.18, hand: 0.16 },
  chandelier: { tiers: [[3.4, 0], [2.5, 1.9], [1.5, 3.6]], hangs: 17 },
  blossom: { size: 0.34 },
} as const;

type Bay = readonly Piece[];
const SIDES = [-1, 1] as const;
const L = HALL_LOOK;

export const box = (at: Place, half: BoxPiece['half'], tall: number, finish: BoxPiece['finish'], seen: BoxPiece['seen'] = 'whole'): BoxPiece => ({ form: 'box', at, half, tall, finish, seen });
export const turned = (at: Place, profile: readonly Ring[], finish: TurnedPiece['finish'], seen: TurnedPiece['seen'] = 'whole'): TurnedPiece => ({ form: 'turned', at, profile, finish, seen });
const soft = <Any extends Piece>(piece: Any): Any => ({ ...piece, isSoft: true });

const HERE: Place = [0, 0, 0];

export function column(at: Place, tall: number, radius: number, finish: 'fluted' | 'marble' = 'fluted'): Bay {
  const base = radius * 0.9;
  const cap = radius * 1.7;
  const foot = moulded([radius * 1.45, 0], [['straight', radius * 1.45, base * 0.3], ['straight', radius * 1.33, base * 0.3], ['round', radius * 1.28, base * 0.55], ['hollow', radius * 1.16, base * 0.74], ['round', radius * 1.06, base * 0.92], ['straight', radius * 1.02, base]]);
  const shaft = moulded([radius, 0], [['ogee', radius * 0.86, tall - base - cap]]);
  const bell = moulded([radius * 0.86, 0], [['round', radius * 0.88, cap * 0.1], ['hollow', radius * 0.98, cap * 0.2], ['ogee', radius * 1.42, cap * 0.74], ['quarter', radius * 1.56, cap * 0.86], ['straight', radius * 1.62, cap * 0.88], ['straight', radius * 1.62, cap]]);
  return [blockOf('column', at, [turned(HERE, foot, 'gilt'), turned([0, base, 0], shaft, finish), turned([0, tall - cap, 0], bell, 'gilt')])];
}

function baluster(at: Place, tall: number, finish: 'marble' | 'gilt'): Piece {
  const profile = moulded([0.13, 0], [
    ['straight', 0.13, tall * 0.06], ['round', 0.09, tall * 0.12], ['hollow', 0.07, tall * 0.18], ['ogee', 0.135, tall * 0.4], ['ogee', 0.055, tall * 0.76],
    ['round', 0.055, tall * 0.8], ['straight', 0.06, tall * 0.84], ['ogee', 0.1, tall * 0.92], ['straight', 0.12, tall * 0.93], ['straight', 0.12, tall],
  ]);
  return soft(blockOf('baluster', at, [turned(HERE, profile, finish, 'detail')]));
}

function handrail(at: Place, half: number, runs: 'ahead' | 'aside'): Piece {
  const { thick, lip, hand } = L.rail;
  const wide = thick + lip;
  const belly = wide - 0.21 * hand;
  const outline = moulded([thick * 0.62, 0], [['straight', thick * 0.62, hand * 0.1], ['quarter', belly, hand * 0.38], ['straight', belly, hand * 0.44], ['round', belly, hand * 0.86], ['quarter', wide * 0.84, hand]]);
  return soft(blockOf('handrail', at, [{ form: 'run', at: HERE, runs, half, outline, finish: 'marble', seen: 'whole' }]));
}

function sill(at: Place, half: number, runs: 'ahead' | 'aside'): Piece {
  const { thick, lip, sill: tall, tall: stops } = L.rail;
  const outline = moulded([thick, 0], [['straight', thick, tall * 0.55], ['hollow', thick * 0.84, tall * 0.8], ['straight', thick * 0.84, tall]]);
  return blockOf('sill', at, [{ form: 'run', at: HERE, runs, half, outline, stops, stopsWide: thick + lip, finish: 'marble', seen: 'detail' }]);
}

function post(at: Place, tall: number, half: number): Piece {
  const cap = 0.09;
  const stem = half - L.rail.brim;
  return blockOf('post', at, [box(HERE, [stem, stem], tall - cap, 'marble'), soft(box([0, tall - cap, 0], [half, half], cap, 'gilt'))]);
}

export function railing([x, y, z]: Place, half: number, runs: 'ahead' | 'aside', finish: 'marble' | 'gilt' = 'marble'): Bay {
  const { tall, every, post: postHalf, brim, sill: low, hand } = L.rail;
  const spot = (along: number, height = 0): Place => (runs === 'ahead' ? [x + along, y + height, z] : [x, y + height, z + along]);
  const between = half - 2 * postHalf + brim;
  const many = Math.max(1, Math.floor((2 * between) / every));
  return [
    sill(spot(0), between, runs),
    handrail(spot(0, tall - hand), between, runs),
    ...SIDES.map((side) => post(spot(side * (half - postHalf)), tall + 0.25, postHalf)),
    ...Array.from({ length: many }, (_, index) => baluster(spot(-between + ((index + 0.5) * 2 * between) / many, low), tall - low - hand, finish)),
  ];
}

const candle = (at: Place): Piece => turned(at, [[0.1, 0], [0.1, 0.42], [0.2, 0.5], [0.17, 0.78], [0, 0.98]], 'lamp', 'detail');

export function chandelier(at: Place): Bay {
  const { tiers, hangs } = L.chandelier;
  return [soft(blockOf('chandelier', at, [
    turned(HERE, [[0.1, -1.4], [0.5, -0.9], [0.24, 0], [0.6, 1.2], [0.2, 2], [0.45, 3.6], [0.1, 5], [0.07, hangs]], 'gilt'),
    ...tiers.flatMap(([radius, height]): Bay => [
      turned([0, height, 0], [[radius, 0], [radius + 0.22, 0.12], [radius, 0.24], [radius - 0.22, 0.12], [radius, 0]], 'gilt'),
      turned([0, height, 0], [[radius * 0.98, 0.04], [radius * 0.72, -0.75], [radius * 0.2, -1.15]], 'crystal', 'detail'),
      ...Array.from({ length: Math.round(radius * 5) }, (_, index): Piece => {
        const angle = (index / Math.round(radius * 5)) * 2 * Math.PI;
        return candle([Math.cos(angle) * radius, height + 0.24, Math.sin(angle) * radius]);
      }),
    ]),
  ]))];
}

const URN = moulded([0.95, 0], [['straight', 0.95, 0.16], ['round', 0.8, 0.3], ['hollow', 0.4, 0.62], ['round', 0.4, 0.8], ['ogee', 1.12, 1.9], ['hollow', 1.02, 2.2], ['round', 1.16, 2.4]]);

const flowers = (at: Place, half: Place, many: number, size: number = L.blossom.size, seen: Piece['seen'] = 'detail'): Piece => soft(blockOf('flowers', at, [{ form: 'blossoms', at: HERE, half, many, size, finish: 'blossom', seen }]));

export const urn = (at: Place, seen: Piece['seen'] = 'whole'): Bay => [blockOf('urn', at, [turned(HERE, URN, 'gilt', seen), flowers([0, 2.9, 0], [1.7, 1.35, 1.7], 70)])];

export const angelOn = (at: Place, tall: number, faces: 1 | -1): Piece => blockOf('angel', at, [
  box(HERE, [tall * 0.24, tall * 0.24], tall * 0.08, 'marble'),
  box([0, tall * 0.08, 0], [tall * 0.18, tall * 0.18], tall * 0.34, 'stucco'),
  box([0, tall * 0.42, 0], [tall * 0.23, tall * 0.23], tall * 0.05, 'gilt'),
  { form: 'angel', at: [0, tall * 0.47, 0], tall, faces, finish: 'marble', seen: 'whole' },
]);

export const angelInBloom = (at: Place, tall: number, faces: 1 | -1): Bay => [
  angelOn(at, tall, faces),
  ...SIDES.map((side) => flowers([at[0] + side * tall * 0.36, at[1] + 0.7, at[2]], [1.2, 0.9, 1.6], 60)),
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
      ...angelInBloom([0, 0, side * (wish.deck - 6)], 9, side === 1 ? -1 : 1),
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
  flowers([x + 3.4, y + 1, z + 2.4], [0.7, 0.5, 0.7], 24, 0.26, 'fine'),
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
        soft(blockOf('garland', [x, 0.8, side * nave], [{ form: 'garland', at: HERE, radius: 1.55, tall: tall - 4, turns: 3.5, many: 170, size: 0.36, finish: 'blossom', seen: 'detail' }])),
      ]),
      soft(box([0, tall, side * nave], [bay / 2, 2], 1.7, 'stucco')),
      soft(box([0, tall + 1.7, side * nave], [bay / 2, 2.6], 0.6, 'gilt')),
      box([0, 0, side * (nave - 14)], [9, 3], 0.7, 'marble'),
      flowers([0, 1, side * (nave - 14)], [8.4, 1.5, 2.6], 320, 0.42, 'whole'),
      ...lampPost([bay / 2 - 2, 0, side * (nave - 6)]),
    ]),
  ];
}

const POST = moulded([0.8, 0], [['straight', 0.8, 0.2], ['round', 0.7, 0.34], ['hollow', 0.3, 0.7], ['ogee', 0.18, 1.3], ['straight', 0.13, 4.6], ['round', 0.13, 4.75], ['ogee', 0.28, 4.95], ['straight', 0.12, 5.1]]);
const GLOBES: readonly Place[] = [[0, 5.1, 0], [0.9, 4.5, 0], [-0.9, 4.5, 0], [0, 4.5, 0.9], [0, 4.5, -0.9]];
const GLOBE = moulded([0, 0], [['quarter', 0.36, 0.36], ['ogee', 0, 0.72]]);

export const lampPost = (at: Place): Bay => [blockOf('lamp post', at, [turned(HERE, POST, 'gilt'), ...GLOBES.map((globe) => soft(turned(globe, GLOBE, 'lamp')))])];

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
      blockOf('basin', [side * 9, 0, side * (nave - 13)], [turned(HERE, [[6.2, 0], [6.2, 0.75], [6, 0.9], [0, 0.9]], 'marble')]),
      flowers([side * 12, 1.4, side * (nave - 13)], [2.2, 1.1, 2.2], 130, 0.4),
      { form: 'sheet', at: [side * bay / 4, 1, side * nave], runs: 'ahead', wide: arch.opens - 0.5, tall: arch.spring + 5, leans: 0, finish: 'drape', seen: 'whole', isSoft: true },
      { form: 'billow', at: [-side * 14, 0.4, side * (nave + 17)], half: [16, 10, 9], finish: 'billow', seen: 'whole', isSoft: true },
      soft(blockOf('ceiling lamp', [0, storey - 0.5, side * (nave - 14)], [turned(HERE, [[5, 0], [5.4, -0.3], [5.8, 0]], 'gilt'), turned([0, 0.3, 0], [[5, 0], [0, 0]], 'lamp')])),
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
