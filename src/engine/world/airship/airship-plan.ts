/** @central The whole inside of an airship, worked out from its wish: which bay stands where, which deck is open at its edge because a flight of stairs, a bridge or a ramp begins there, and what stands only once. A `Stand` is a list of pieces under a name, laid at a place: stands of one name are one mesh on the graphics card however often they are laid. Nothing here is drawn by hand for one spot; a longer ship has more bays. */
import { type Accepting, takesSitter } from '../../mappings/levels/index.ts';
import { hullSideAt } from './airship-frame.ts';
import type { AirshipWish, HallName } from './airship-measures.ts';
import { angelInBloom, angelOn, box, column, HALL_BAYS, lampPost, railing, turned, urn } from './airship-halls.ts';
import { LIFT_STOPS, liftPlan } from './airship-lift.ts';
import { boardPieces, type Finger, fingerPost } from './airship-signs.ts';
import { movedBy, type Piece, type Place } from './airship-pieces.ts';

export interface Stand {
  readonly name: string;
  readonly at: Place;
  readonly pieces: readonly Piece[];
  readonly accepts?: readonly Accepting[];
}

const SIDES = [-1, 1] as const;
export const THRONE = { foot: 3, front: 4.7, back: 2.35, half: 1.6, seat: 0.5, arm: { thick: 0.22, tall: 1.25 }, tops: 8.2 } as const;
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
    ...SIDES.map((end) => angelOn([end * (half - 6), 0, side * (deck - 7)], 5, side === 1 ? -1 : 1)),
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
  const lifted = partedByLift(wish, pieces);
  return baysOf(wish, hall).flatMap((index): readonly Stand[] => {
    const at: Place = [middleOf(wish, index), floor, 0];
    const hasWell = hall === 'throne' && index === wellBay;
    const bay: Stand = hasWell ? { name: `${hall} well`, at, pieces: withWell } : index === wish.lift.bay && hall !== 'arcade' ? { name: `${hall} lift`, at, pieces: lifted } : { name: hall, at, pieces };
    if (hall === 'arcade') return [bay];
    return [bay, ...SIDES.map((side): Stand => {
      const kind = edgeOf(wish, hall, index);
      return { name: `${kind} ${side}`, at, pieces: edgePieces(wish, kind, side) };
    })];
  });
}

function partedByLift(wish: AirshipWish, pieces: readonly Piece[]): readonly Piece[] {
  const { bay, half, wall } = wish.lift;
  const [atX, atZ] = liftPlan(wish).at;
  const [x, hole] = [atX - middleOf(wish, bay), half - wall / 4];
  return pieces.flatMap((piece): readonly Piece[] => {
    if (piece.form !== 'box' || piece.tall !== wish.slab || piece.at[2] !== 0) return [piece];
    const { at: [middle, y], half: [long, wide], tall, finish } = piece;
    const between = (low: number, high: number, near: number, far: number): Piece => box([middle + (low + high) / 2, y, (near + far) / 2], [(high - low) / 2, (far - near) / 2], tall, finish);
    return [between(-long, x - hole, -wide, wide), between(x + hole, long, -wide, wide), between(x - hole, x + hole, -wide, atZ - hole), between(x - hole, x + hole, atZ + hole, wide)];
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
    const hasLift = index === wish.lift.bay;
    return { name: isOpen || hasLift ? `gondola roof ${index}` : 'gondola roof', at: [middle, roofAt, 0], pieces: hasLift ? partedByLift(wish, pieces) : pieces };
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
      turned([0, top, 0], [[2.6, 0], [2.6, 0.3], [1.9, 0.5], [1.3, 3], [1.8, 3.3], [1.8, 3.6]], 'stucco'),
      { ...turned([0, top + 5.2, 0], [[0, 0], [sphere * 0.38, sphere * 0.076], [sphere * 0.707, sphere * 0.293], [sphere * 0.92, sphere * 0.61], [sphere, sphere], [sphere * 0.92, sphere * 1.39], [sphere * 0.707, sphere * 1.707], [sphere * 0.38, sphere * 1.924], [0, sphere * 2]], 'pearl'), isSoft: true },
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
  const { foot, front, back, half, seat, arm, tops } = THRONE;
  const sitter = takesSitter({ front, back, tall: seat, half: half - arm.thick, on: 'padded', turn: Math.PI });
  const throne: Stand = { name: 'throne seat', at: [last - 14, halls.throne.floor, 0], accepts: [{ ...sitter, where: { ...sitter.where, at: [sitter.where.at[0], foot, 0] } }], pieces: [
    ...steps,
    box([-(front + back - 0.65) / 2, foot, 0], [(front - back + 0.65) / 2, half], seat, 'carpet'),
    box([0.35 - back, foot - 0.1, 0], [0.35, 1.9], tops - foot + 0.1, 'gilt'),
    ...SIDES.flatMap((side) => [box([-3.4, foot - 0.05, side * 1.8], [1.4, arm.thick], arm.tall, 'gilt'), ...angelInBloom([-1, 0, side * 27], 13, 1)]),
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

const FLOOR_NAMES: Readonly<Record<HallName, string>> = { arcade: '1 VESTIBULO', throne: '2 THRONO', gallery: '3 GALERIA', terrace: '4 TERRASSA' };
const TO_LIFT = 'ASCENSOR';
const TOWARD_DOOR: readonly [number, number] = [0, 1];

function shaftPieces(wish: AirshipWish, low: number, high: number): readonly Piece[] {
  const { half, wall, door } = wish.lift;
  const thin = wall / 2;
  const front = -half + thin;
  const { floors } = liftPlan(wish);
  const tall = high - low;
  const side = (x: number, z: number, halves: readonly [number, number]): Piece => box([x, 0, z], halves, tall, 'stucco');
  const inside = floors.filter((floor) => floor >= low && floor < high);
  const ends = [low, ...inside.map((floor) => floor + door.tall)];
  const lintels = ends.map((from, index): Piece => box([0, from - low, front], [door.half, thin], (inside[index] !== undefined ? inside[index] - 0.3 : high) - from, 'stucco')).filter(({ form, ...rest }) => form !== 'box' || ('tall' in rest && rest.tall > 0.01));
  return [
    side(0, half - thin, [half, thin]),
    ...SIDES.map((end) => side(end * (half - thin), 0, [thin, half - wall])),
    ...SIDES.map((end) => side(end * (door.half + half) / 2, front, [(half - door.half) / 2, thin])),
    ...lintels,
    ...inside.map((floor) => box([0, floor - low - 0.3, front + wall / 8], [door.half, (3 * wall) / 8], 0.3, 'gilt')),
  ];
}

function liftStands(wish: AirshipWish): readonly Stand[] {
  const { half, door, landing } = wish.lift;
  const { at: [x, z], floors, foot, head } = liftPlan(wish);
  const parts = foot + wish.storey + wish.slab;
  const aisle = 5;
  const stops = LIFT_STOPS.map((hall, stop): Stand => ({ name: `lift stop ${hall}`, at: [x, floors[stop]!, z - half], pieces: [
    ...SIDES.map((end) => ({ ...box([end * (door.half + 0.14), 0, -0.08], [0.14, 0.1], door.tall + 0.14, 'gilt'), isSoft: true })),
    { ...box([0, door.tall - 0.04, -0.08], [door.half, 0.1], 0.18, 'gilt'), isSoft: true },
    ...boardPieces(FLOOR_NAMES[hall], [0, door.tall + 0.4, -0.09], [-1, 0], [1], 0.5),
    ...boardPieces(TO_LIFT, [0, door.tall + 1.55, -0.09], [-1, 0], [1], 0.62),
  ] }));
  const reach = z - half - aisle;
  return [
    { name: 'lift shaft low', at: [x, foot, z], pieces: [...shaftPieces(wish, foot, parts - 0.05), box([landing - door.half + 1.2, 0, -half - reach / 2], [landing, reach / 2], wish.lift.dry, 'floor')] },
    { name: 'lift shaft high', at: [x, parts, z], pieces: [...shaftPieces(wish, parts, head), box([0, head - parts, 0], [half + 0.3, half + 0.3], 0.5, 'gilt')] },
    ...stops,
  ];
}

export function liftPieces(wish: AirshipWish): { readonly cab: readonly Piece[]; readonly door: readonly Piece[] } {
  const { half, wall, door, cab } = wish.lift;
  const wide = half - wall - 0.05;
  return {
    cab: [
      box([0, -cab.thick, 0], [wide, wide], cab.thick, 'marble'),
      box([0, cab.tall, 0], [wide, wide], cab.roof, 'gilt'),
      ...SIDES.flatMap((ahead) => SIDES.map((aside) => box([ahead * (wide - 0.12), 0, aside * (wide - 0.12)], [0.1, 0.1], cab.tall, 'gilt'))),
      ...[0.2, 1.05].flatMap((high) => [box([0, high, wide - 0.12], [wide - 0.24, 0.05], 0.1, 'gilt'), ...SIDES.map((ahead) => box([ahead * (wide - 0.12), high, 0], [0.05, wide - 0.24], 0.1, 'gilt'))]),
      turned([0, cab.tall - 0.6, 0], [[0, 0], [0.34, 0.16], [0.44, 0.38], [0.3, 0.6]], 'lamp'),
    ],
    door: [box([0, 0, 0], [door.half, wall / 5], door.tall, 'gilt'), ...SIDES.map((end) => box([end * door.half / 2, 0.3, 0], [door.half / 2 - 0.25, wall / 4], door.tall - 0.6, 'smooth'))],
  };
}

function wayStands(wish: AirshipWish): readonly Stand[] {
  const { halls, lift: { bay, signs }, rotunda, flights: { twins: { aside } } } = wish;
  const { grand, twins } = flightsOf(wish);
  const [liftX] = liftPlan(wish).at;
  const post = (at: Place, fingers: readonly Finger[]): Stand => ({ name: `way ${fingers.map(({ text, toward }) => `${text} ${toward.join()}`).join()}`, at, pieces: [fingerPost([0, 0, 0], fingers)] });
  const toward = (from: number, to: number): readonly [number, number] => [Math.sign(to - from), 0];
  const isClear = (hall: HallName, x: number): boolean => hall !== 'terrace' || Math.abs(x - rotunda.at) > rotunda.pool + signs.clear;
  const naves = (['throne', 'gallery', 'terrace'] as const).flatMap((hall) => baysOf(wish, hall).filter((index) => (index - bay) % signs.every === 0).map((index) => middleOf(wish, index)).filter((x) => isClear(hall, x)).map((x): Stand => {
    const isBeside = Math.abs(x - liftX) < wish.bay / 2;
    return post([x, halls[hall].floor, signs.aside], [{ text: TO_LIFT, toward: isBeside ? TOWARD_DOOR : toward(x, liftX) }]);
  }));
  const stairs = twins.filter(({ from }) => from[2] > 0).flatMap(({ from, to, below, above }) => [
    post([from[0] - 10, halls[below].floor, aside - 10], [{ text: FLOOR_NAMES[above], toward: [1, 0] }, { text: TO_LIFT, toward: toward(from[0] - 10, liftX) }]),
    post([to + 10, halls[above].floor, aside - 10], [{ text: FLOOR_NAMES[below], toward: [-1, 0] }, { text: TO_LIFT, toward: toward(to + 10, liftX) }]),
  ]);
  return [
    ...naves,
    ...stairs,
    post([grand.from[0] - 12, halls.arcade.floor + 0.6, -4], [{ text: FLOOR_NAMES.throne, toward: [1, 0] }, { text: TO_LIFT, toward: toward(grand.from[0], liftX) }]),
    post([grand.to + 5, halls.throne.floor, -12], [{ text: FLOOR_NAMES.arcade, toward: [-1, 0] }, { text: TO_LIFT, toward: toward(grand.to, liftX) }]),
  ];
}

export const standsOf = (wish: AirshipWish): readonly Stand[] => [
  ...HALLS.flatMap((hall) => hallStands(wish, hall)),
  ...flightStands(wish),
  ...gondolaStands(wish),
  ...portalStands(wish),
  ...rotundaStands(wish),
  ...onceStands(wish),
  ...bridgeStands(wish),
  ...liftStands(wish),
  ...wayStands(wish),
];

export const piecesOf = (stands: readonly Stand[]): readonly Piece[] => stands.flatMap(({ at, pieces }) => pieces.map((piece) => movedBy(piece, at)));
