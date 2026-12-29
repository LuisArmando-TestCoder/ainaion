/** @central The whole inside of an airship, worked out from its wish: which bay stands where, which deck is open at its edge because a flight of stairs, a bridge or a ramp begins there, and what stands only once. A `Stand` is a list of pieces under a name, laid at a place: stands of one name are one mesh on the graphics card however often they are laid. Nothing here is drawn by hand for one spot; a longer ship has more bays. */
import { hullSideAt } from './airship-frame.ts';
import type { AirshipWish, HallName } from './airship-measures.ts';
import { angelOn, box, column, HALL_BAYS, lampPost, railing, turned, urn } from './airship-halls.ts';
import { movedBy, type Piece, type Place } from './airship-pieces.ts';

export interface Stand {
  readonly name: string;
  readonly at: Place;
  readonly pieces: readonly Piece[];
}

const SIDES = [-1, 1] as const;
const HALLS = ['arcade', 'throne', 'gallery', 'terrace'] as const satisfies readonly HallName[];

export const middleOf = ({ bay }: Pick<AirshipWish, 'bay'>, index: number): number => (index + 0.5) * bay;
export const bayOf = ({ bay }: Pick<AirshipWish, 'bay'>, x: number): number => Math.floor(x / bay);
export const baysOf = ({ halls }: AirshipWish, hall: HallName): readonly number[] => {
  const [first, last] = halls[hall].bays;
  return Array.from({ length: last - first + 1 }, (_, index) => first + index);
};

const CORNER = 1.2;
const SILL = 0.012;

export interface Flights {
  readonly grand: { readonly from: Place; readonly rise: number; readonly to: number };
  readonly twins: readonly { readonly from: Place; readonly rise: number; readonly to: number; readonly below: HallName; readonly above: HallName }[];
}

export function flightsOf({ halls, flights: { grand, twins } }: AirshipWish): Flights {
  const between = (below: HallName, above: HallName): number => halls[above].floor - halls[below].floor;
  const rise = between('arcade', 'throne');
  const twin = (below: HallName, above: HallName, foot: number): Flights['twins'] => SIDES.map((side) => ({ from: [foot, halls[below].floor, side * twins.aside], rise: between(below, above), to: foot + between(below, above) / twins.steep, below, above }));
  return {
    grand: { from: [grand.foot, halls.arcade.floor, 0], rise, to: grand.foot + rise / grand.steep },
    twins: [...twin('throne', 'gallery', twins.toGallery), ...twin('gallery', 'terrace', twins.toTerrace)],
  };
}

function edgeOf(wish: AirshipWish, hall: HallName, index: number): 'railed' | 'landing' | 'bridge' {
  if (hall === 'terrace' && wish.promenade.bridges.some((x) => bayOf(wish, x) === index)) return 'bridge';
  const meets = flightsOf(wish).twins.some(({ from, to, below, above }) => (hall === below && bayOf(wish, from[0] - 1) === index) || (hall === above && bayOf(wish, to + 1) === index));
  return meets ? 'landing' : 'railed';
}

function edgePieces(wish: AirshipWish, kind: ReturnType<typeof edgeOf>, side: number): readonly Piece[] {
  const { deck, bay, slab, promenade: { bridgeHalf }, flights: { twins } } = wish;
  const half = bay / 2;
  if (kind === 'railed') return railing([0, 0, side * (deck - 0.6)], half, 'ahead');
  if (kind === 'bridge') return SIDES.flatMap((end) => railing([end * (half + bridgeHalf) / 2, 0, side * (deck - 0.6)], (half - bridgeHalf) / 2, 'ahead'));
  const past = twins.aside + twins.half;
  return [
    box([0, -slab, side * (deck + past) / 2], [half, (past - deck) / 2], slab, 'floor'),
    ...railing([0, 0, side * past], half, 'ahead'),
    ...SIDES.flatMap((end) => angelOn([end * (half - 6), 0, side * (deck - 7)], 5, side === 1 ? -1 : 1).filter(({ form }) => form !== 'blossoms')),
  ];
}

function hallStands(wish: AirshipWish, hall: HallName): readonly Stand[] {
  const { floor } = wish.halls[hall];
  const { to } = flightsOf(wish).grand;
  const wellBay = bayOf(wish, to - 1);
  const pieces = HALL_BAYS[hall](wish);
  const opened = (which: Piece): readonly Piece[] => {
    if (which.form !== 'box' || which.tall !== wish.slab || which.at[2] !== 0) return [which];
    return openedSlab(which.at, which.half, which.tall, which.finish, [to - wish.bay - middleOf(wish, wellBay) - 60, to - middleOf(wish, wellBay)], wish.flights.grand.well);
  };
  const withWell = pieces.flatMap(opened);
  return baysOf(wish, hall).flatMap((index): readonly Stand[] => {
    const at: Place = [middleOf(wish, index), floor, 0];
    const hasWell = hall === 'throne' && index === wellBay;
    const bay: Stand = hasWell ? { name: `${hall} well`, at, pieces: withWell } : { name: hall, at, pieces };
    if (hall === 'arcade') return [bay];
    return [bay, ...SIDES.map((side): Stand => {
      const kind = edgeOf(wish, hall, index);
      return { name: `${kind} ${side}`, at, pieces: edgePieces(wish, kind, side) };
    })];
  });
}

function openedSlab([x, y, z]: Place, [half, wide]: readonly [number, number], tall: number, finish: Piece['finish'], [from, to]: readonly [number, number], well: number): readonly Piece[] {
  const [low, high] = [Math.max(-half, from), Math.min(half, to)];
  const ends = ([[-half, low], [high, half]] as const).filter(([a, b]) => b - a > 0.01);
  return [
    ...SIDES.map((side) => box([x, y, z + side * (wide + well) / 2], [half, (wide - well) / 2], tall, finish)),
    ...ends.map(([a, b]) => box([x + (a + b) / 2, y, z], [(b - a) / 2, well], tall, finish)),
    ...SIDES.flatMap((side) => railing([x + (low + high) / 2, y + tall, z + side * (well + 0.6)], (high - low) / 2, 'ahead')),
  ];
}

function flightStands(wish: AirshipWish): readonly Stand[] {
  const { grand, twins } = flightsOf(wish);
  const { half, steep, neck: [from, to] } = wish.flights.grand;
  const flight = (rise: number, wide: number, slope: number): readonly Piece[] => [{ form: 'flight', at: [0, 0, 0], rise, half: wide, steep: slope, finish: 'marble', seen: 'whole' }];
  const roof = wish.halls.arcade.floor + wish.storey;
  const hull = -wish.hull.over + 4;
  const wall = (at: Place, halves: readonly [number, number], tall: number): Piece => box(at, halves, tall, 'stucco');
  return [
    { name: 'grand flight', at: grand.from, pieces: flight(grand.rise, half, steep) },
    ...twins.map((twin): Stand => ({ name: 'twin flight', at: twin.from, pieces: flight(twin.rise, wish.flights.twins.half, wish.flights.twins.steep) })),
    { name: 'neck', at: [0, roof, 0], pieces: [
      ...SIDES.map((side) => wall([(from + to) / 2, wish.slab, side * (wish.flights.grand.well + 1.5)], [(to - from) / 2, 1.5], hull - roof + 24)),
      wall([from - 1, wish.slab, 0], [1, wish.flights.grand.well + 3], hull - roof),
      wall([to + 1, wish.slab, 0], [1, wish.flights.grand.well + 3], hull - roof),
    ] },
  ];
}

export const rampOf = ({ bay, ramp, halls: { arcade } }: AirshipWish): Piece => ({ form: 'wedge', at: [arcade.bays[0] * bay, 0, 0], ...ramp, finish: 'smooth', seen: 'whole' });

function gondolaStands(wish: AirshipWish): readonly Stand[] {
  const { bay, slab, storey, gondola: { sides: [low, high], door: [doorHalf, doorTall] }, halls: { arcade }, flights: { grand } } = wish;
  const [first, last] = arcade.bays;
  const [back, front] = [first * bay, (last + 1) * bay + 0.41];
  const jamb = doorHalf + 0.6;
  const roofAt = arcade.floor + storey;
  const opening: readonly [number, number] = [grand.neck[0] + 2, grand.neck[1] - 60];
  const roof = baysOf(wish, 'arcade').map((index): Stand => {
    const middle = middleOf(wish, index);
    const [from, to] = [opening[0] - middle, opening[1] - middle];
    const isOpen = from < bay / 2 && to > -bay / 2;
    const pieces: readonly Piece[] = isOpen ? openedSlab([0, 0, 0], [bay / 2, high], slab, 'smooth', [from, to], grand.well).filter(({ form, finish }) => form === 'box' && finish === 'smooth') : [box([0, 0, 0], [bay / 2, high], slab, 'smooth')];
    return { name: isOpen ? `gondola roof ${index}` : 'gondola roof', at: [middle, roofAt, 0], pieces };
  });
  const sheet = (at: Place, wide: number, tall: number): Piece => ({ form: 'sheet', at, runs: 'aside', wide, tall, leans: 0, finish: 'glass', seen: 'whole', isSoft: true });
  const frames = (x: number): readonly Piece[] => [-1, -0.6, -0.2, 0.2, 0.6, 1].map((share): Piece => ({ form: 'strut', at: [x, 0, share * low], to: [0, storey, share * (high - low)], thick: 0.6, finish: 'gilt', seen: 'whole', isSoft: true }));
  return [
    ...roof,
    { name: 'gondola ends', at: [0, arcade.floor, 0], pieces: [
      ...frames(back), ...frames(front),
      sheet([front, 0, 0], low + 4, storey),
      { ...box([front, 0, 0], [0.4, low - 0.1], 1.2, 'gilt'), stops: storey },
      ...SIDES.map((side) => sheet([back, 0, side * (low + doorHalf) / 2], (low - doorHalf) / 2, storey)),
      ...SIDES.map((side): Piece => ({ ...box([back, 0, side * (low + jamb) / 2], [0.4, (low - jamb) / 2], 1.2, 'gilt'), stops: storey })),
      sheet([back, doorTall, 0], doorHalf, storey - doorTall),
      { form: 'arch', at: [back, 0, 0], runs: 'aside', opens: doorHalf, spring: doorTall - doorHalf, crown: doorHalf - 0.5, wide: doorHalf + 1.2, tall: doorTall + 1, thick: 1.6, rim: 'lamp', finish: 'smooth', seen: 'whole' },
      rampOf(wish),
      box([back - 0.7, 0, 0], [0.7, doorHalf], 0.3, 'floor'),
    ] },
  ];
}

function portalStands(wish: AirshipWish): readonly Stand[] {
  const { observatory: { until, half, portals, opens, over, thick }, halls: { terrace }, slab, bay } = wish;
  const start = (terrace.bays[1] + 1) * bay;
  const long = until - start;
  const jamb = Math.sqrt(opens ** 2 - over ** 2);
  return [
    { name: 'observatory', at: [start + long / 2, terrace.floor, 0], pieces: [
      box([0, -slab, 0], [long / 2, half], slab, 'floor'),
      ...SIDES.flatMap((side) => railing([0, 0, side * (half - 0.6)], long / 2, 'ahead')),
      ...SIDES.map((side) => ({ ...box([0, 0.05, side * (half - 4)], [long / 2, 0.4], 0.12, 'strip'), isSoft: true })),
      ...railing([long / 2 - 0.6, 0, 0], half - CORNER, 'aside'),
    ] },
    ...portals.map(({ at, outer }, index): Stand => ({ name: `portal ${index}`, at: [at, terrace.floor + over, 0], pieces: [
      { form: 'hoop', at: [0, 0, 0], radius: opens, deep: thick, thick: outer - opens, leans: 0, finish: index === 0 ? 'orbits' : 'smooth', seen: 'whole', isSoft: true },
      ...SIDES.map((side): Piece => ({ ...box([0, -over, side * (half + jamb) / 2], [thick, (half - jamb) / 2], 7, 'gilt'), stops: over * 2, isUnseen: true })),
      ...[0, 1, 2].map((step): Piece => ({ form: 'hoop', at: [-thick - 0.5 + step * 0.35, 0, 0], radius: opens + 0.6 + step * 1.7, deep: 0.6, thick: 0.5, leans: 0, finish: step === 1 ? 'strip' : 'gilt', seen: 'whole', isSoft: true })),
    ] })),
  ];
}

function rotundaStands(wish: AirshipWish): readonly Stand[] {
  const { rotunda: { at, rings, over, pool, sphere }, halls: { terrace }, storey } = wish;
  const steps = 14;
  const dais = Array.from({ length: steps }, (_, step) => box([0, step * 0.3, 0], [15 - step * 0.62, 15 - step * 0.62], 0.3, 'marble'));
  const top = steps * 0.3;
  const here: Place = [at, terrace.floor, 0];
  return [
    { name: 'dais', at: here, pieces: [
      ...dais,
      turned([0, top, 0], [[2.6, 0], [2.6, 0.3], [1.9, 0.5], [1.3, 3], [1.8, 3.3], [1.8, 3.6]], 'stucco', 'whole', 24),
      { ...turned([0, top + 5.2, 0], [[0, 0], [sphere * 0.38, sphere * 0.076], [sphere * 0.707, sphere * 0.293], [sphere * 0.92, sphere * 0.61], [sphere, sphere], [sphere * 0.92, sphere * 1.39], [sphere * 0.707, sphere * 1.707], [sphere * 0.38, sphere * 1.924], [0, sphere * 2]], 'pearl', 'whole', 32), isSoft: true },
      { form: 'shaft', at: [0, storey * 5, 0], wide: wish.windows.crown.half, tall: wish.windows.crown.half, lies: true, finish: 'shaft', seen: 'whole', isSoft: true },
      { ...box([0, 0.4, 0], [pool, pool], 0, 'water'), isSoft: true },
      ...SIDES.flatMap((side) => [
        box([side * pool, 0, 0], [1, pool + 1], 0.6, 'marble'), box([0, 0, side * pool], [pool - 1, 1], 0.6, 'marble'),
        box([side * (pool + 14) / 2, 0, 0], [(pool - 16) / 2, 7], 0.6, 'floor'), box([0, 0, side * (pool + 14) / 2], [7, (pool - 16) / 2], 0.6, 'floor'),
        box([side * (pool + 1.5), 0, 0], [0.5, 7], 0.3, 'marble'), box([0, 0, side * (pool + 1.5)], [7, 0.5], 0.3, 'marble'),
      ]),
    ] },
    ...rings.map((radius, index): Stand => ({ name: `ring ${index}`, at: [at, terrace.floor + over, 0], pieces: [{ form: 'hoop', at: [0, 0, 0], radius: radius - 5, deep: 2.1, thick: 5, leans: [1.25, 0.35, -0.75, 1.9][index]!, finish: 'ring', seen: 'whole', isSoft: true }] })),
  ];
}

function onceStands(wish: AirshipWish): readonly Stand[] {
  const { halls, bay, deck, pavilion, storey, observatory } = wish;
  const [first, last] = [halls.throne.bays[0] * bay, (halls.throne.bays[1] + 1) * bay];
  const ends = (['throne', 'gallery', 'terrace'] as const).flatMap((hall) => {
    const rail = railing([0, 0, 0], deck - CORNER, 'aside');
    const railAt = (x: number): Stand => ({ name: 'end rail', at: [x, halls[hall].floor, 0], pieces: rail });
    return [railAt(first + 0.6), ...(hall === 'gallery' ? [railAt(last - 0.6)] : [])];
  });
  const shoulders: Stand = { name: 'shoulders', at: [last - 0.6, halls.terrace.floor, 0], pieces: SIDES.flatMap((side) => railing([0, 0, side * (deck - CORNER + observatory.half) / 2], (deck - CORNER - observatory.half) / 2, 'aside')) };
  const steps = Array.from({ length: 10 }, (_, step) => box([-step * 0.35, step * 0.3, 0], [9 - step * 0.65, 22 - step * 0.9], 0.3, step === 9 ? 'carpet' : 'marble'));
  const throne: Stand = { name: 'throne seat', at: [last - 14, halls.throne.floor, 0], pieces: [
    ...steps,
    box([-3.2, 3, 0], [1.5, 1.6], 1, 'carpet'),
    box([-2, 2.9, 0], [0.35, 1.9], 5.3, 'gilt'),
    ...SIDES.flatMap((side) => [box([-3.4, 2.95, side * 1.8], [1.4, 0.22], 1.75, 'gilt'), ...angelOn([-1, 0, side * 27], 13, 1)]),
    { form: 'arch', at: [11.4, 0, 0], runs: 'aside', opens: 26, spring: 14, crown: 26, wide: halls.throne.nave, tall: storey, thick: 2, rim: 'gilt', finish: 'marble', seen: 'whole' },
    box([13.6, 0, 0], [0.3, 27], 41, 'coffers'),
    ...SIDES.map((side) => box([11.4, 0, side * (halls.throne.nave + deck - 2 * CORNER) / 2], [2, (deck - 2 * CORNER - halls.throne.nave) / 2], storey, 'stucco')),
  ] };
  const dome: Stand = { name: 'pavilion', at: [pavilion.at, halls.terrace.floor, 0], pieces: [
    { form: 'dome', at: [0, pavilion.spring, 0], radius: pavilion.radius, rise: pavilion.rise, columns: pavilion.columns, thick: 1.3, finish: 'dome', seen: 'whole' },
    ...Array.from({ length: pavilion.columns }, (_, index) => {
      const angle = (index / pavilion.columns) * 2 * Math.PI;
      return column([Math.cos(angle) * pavilion.radius, 0, Math.sin(angle) * pavilion.radius], pavilion.spring - 12, 1.2).map((piece): Piece => ({ ...piece, isSoft: true }));
    }).flat(),
    ...urn([0, 0, 0]),
  ] };
  const candles: Stand = { name: 'candles', at: [flightsOf(wish).grand.from[0] - 6, halls.arcade.floor + 0.6, 0], pieces: SIDES.flatMap((side) => lampPost([0, 0, side * 4])) };
  return [...ends, shoulders, throne, dome, candles];
}

function bridgeStands(wish: AirshipWish): readonly Stand[] {
  const { promenade: { bridges, bridgeHalf, wide, off, slab }, halls: { terrace }, deck } = wish;
  return bridges.flatMap((x) => SIDES.map((side): Stand => {
    const reach = hullSideAt(wish, x, terrace.floor) - wide - off + 1;
    const half = (reach - deck) / 2;
    return { name: `bridge ${x} ${side}`, at: [x, terrace.floor, side * (deck + half)], pieces: [
      box([0, -slab / 2 - SILL, 0], [bridgeHalf, half], slab / 2, 'floor'),
      ...SIDES.flatMap((edge) => railing([edge * (bridgeHalf - 0.6), 0, 0], half, 'aside')),
    ] };
  }));
}

export const standsOf = (wish: AirshipWish): readonly Stand[] => [
  ...HALLS.flatMap((hall) => hallStands(wish, hall)),
  ...flightStands(wish),
  ...gondolaStands(wish),
  ...portalStands(wish),
  ...rotundaStands(wish),
  ...onceStands(wish),
  ...bridgeStands(wish),
];

export const piecesOf = (stands: readonly Stand[]): readonly Piece[] => stands.flatMap(({ at, pieces }) => pieces.map((piece) => movedBy(piece, at)));
