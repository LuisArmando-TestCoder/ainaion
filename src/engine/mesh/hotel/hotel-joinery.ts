/** @central How the faces of a room are dressed. A style only names a finish for its floor, walls and ceiling; here each finish is laid the way its craft would lay it, out of the mouldings, bays and posts of mappings/geometry: panels between stiles under a rail, coffers between beams, a runner on marble, steps with a nose, a carpet and its rods. A wall also gets the skirting and the cornice that go with what it is covered in. A plain paint is laid as it is. */
import { bayCount, bayFaces, coursesIn, hewnDeep, hewnFaces, mouldingFaces, postOutline, type Profile, raisedFaces, type Rowed, ROWED, rowedIn, type SettlingCorner, sweptFaces } from '../../mappings/geometry/index.ts';
import { add, normalize, scale, type Vec3 } from '../../math/vec3.ts';
import { type Block, block, type Handrail, middleOf, type Stone } from '../../world/burrow/index.ts';
import { type Grain, HOTEL_PIECES, type HotelFinish, type HotelPaint, type HotelSpot } from '../../world/hotel/index.ts';
import { carpetFaces } from './hotel-carpet.ts';
import { type Axis, diceAt, type Emit, type Extra, type Face, facesSeen, type Fineness, grained, longestOf, turnedFaces, unit, WITHIN_SPAN } from './hotel-corners.ts';

export const HOTEL_JOINERY = {
  wainscot: { tall: 0.95, every: 0.46, least: 0.16, steps: [[0.014, 0], [0.014, 0.07], [0.002, 0.082], [0.002, 0.1], [0.012, 0.135]] },
  skirting: [[0.026, 0], [0.026, 0.1], [0.018, 0.118], [0.008, 0.13], [0, 0.135]],
  dado: [[0, -0.055], [0.016, -0.045], [0.018, -0.018], [0.036, -0.004], [0.036, 0.014], [0.022, 0.024], [0, 0.028]],
  cornice: [[0, -0.16], [0.012, -0.15], [0.016, -0.115], [0.05, -0.06], [0.075, -0.05], [0.075, 0]],
  coffer: { every: 0.95, steps: [[0.09, 0], [0.09, 0.1], [0.07, 0.112], [0.03, 0.15], [0.03, 0.17], [0, 0.18]] },
  beam: { every: 0.8, half: 0.085, drop: 0.1 },
  runner: { half: 0.68, thick: 0.012, short: 0.06 },
  nose: [[0, -0.05], [0.013, -0.042], [0.026, -0.026], [0.028, -0.012], [0.018, 0], [0, 0]],
  tread: { carpet: 0.45, lies: 0.009, rod: { off: 0.016, girth: 0.006, wider: 0.05 } },
  rail: { girth: 0.036, newel: 0.055, sinks: 0.14, sides: 10 },
  post: { sides: 8 },
  frame: [[0, 0], [0.032, 0.003], [0.04, 0.014], [0.03, 0.034], [0.018, 0.042], [0.028, 0.054], [0.024, 0.064], [0.012, 0.07]],
  masonry: { wall: { tall: [0.2, 0.34], long: [0.36, 0.8] }, thing: { tall: [0.12, 0.2], long: [0.2, 0.46] }, joint: 0.014, rise: [0.01, 0.03], bevel: 0.011, leans: 0.012, bed: 0.008 },
  rock: { meets: 0.4 },
  bottles: { wide: 0.1, tall: [0.14, 0.23], belly: [0.026, 0.042], neck: 0.013, gone: 0.1, back: 0.06, round: 5, outline: [[0.92, 0], [1, 0.05], [1, 0.52], [0.7, 0.68]] },
  books: { wide: 0.037, tall: [0.19, 0.3], back: 0.03, deep: 0.16, gone: 0.06, round: 0.004 },
} as const satisfies Readonly<Record<string, unknown>>;

export interface Dressing {
  readonly floor: number;
  readonly ceiling: number;
  readonly isCell: boolean;
  readonly hasCoffers: boolean;
  readonly middle: HotelSpot;
  readonly fineness: Fineness;
  readonly room: Block;
  readonly finishOn: (normal: HotelSpot) => HotelFinish;
  readonly openings: readonly Block[];
}

type DressFace = (face: Face, dressing: Dressing, emit: Emit) => void;

const J = HOTEL_JOINERY;
const UP: Vec3 = [0, 1, 0];
const HAIR = 0.01;
const GRAIN_ALONG: readonly Grain[] = ['ahead', 'up', 'aside'];

const spots = (corners: readonly SettlingCorner[]): readonly HotelSpot[] => corners.map(({ at }) => at);
const normals = (corners: readonly SettlingCorner[]): readonly Vec3[] => corners.map(({ normal }) => normal);

const layFace = ({ corners, normal }: Face, paint: HotelPaint, grain: Grain, emit: Emit): void => emit(corners, normal, paint, grained(diceAt(corners[0]), grain));

interface Wall {
  readonly along: Axis;
  readonly from: number;
  readonly to: number;
  readonly foot: number;
  readonly head: number;
  readonly spot: (along: number, up: number) => HotelSpot;
}

function wallOf({ corners: [low, , high], normal }: Face): Wall {
  const along: Axis = Math.abs(normal[0]) > 0.5 ? 2 : 0;
  return { along, from: low[along], to: high[along], foot: low[1], head: high[1], spot: (at, up) => (along === 2 ? [low[0], up, at] : [at, up, low[2]]) };
}

const rectangle = ({ from, to, spot }: Wall, foot: number, head: number, normal: Vec3): Face => ({ corners: [spot(from, foot), spot(to, foot), spot(to, head), spot(from, head)], normal });

function layMoulding(wall: Wall, up: number, out: Vec3, profile: Profile, paint: HotelPaint, emit: Emit): void {
  const dice = grained(diceAt(wall.spot(wall.from, up)), GRAIN_ALONG[wall.along]!);
  const lay = (corners: readonly SettlingCorner[]): void => emit(spots(corners), normals(corners), paint, dice, corners);
  mouldingFaces({ from: wall.spot(wall.from, up), to: wall.spot(wall.to, up), out, over: UP, profile }, lay, lay);
}

function layPanels(wall: Wall, out: Vec3, foot: number, head: number, emit: Emit): void {
  const { every, steps } = J.wainscot;
  const count = bayCount(wall.to - wall.from, every);
  const wide = (wall.to - wall.from) / count;
  const aside = GRAIN_ALONG[wall.along]!;
  for (let nth = 0; nth < count; nth++) {
    const corner = wall.spot(wall.from + nth * wide, foot);
    const own = diceAt(corner);
    bayFaces({ corner, along: unit(wall.along, 1), over: UP, out, size: [wide, head - foot], steps }, (corners, part) => {
      const isRail = part === 'foot' || part === 'head';
      emit(spots(corners), normals(corners), 'wainscot', grained(own + (isRail ? 0.37 : part === 'field' ? 0.71 : 0), isRail ? aside : 'up'), corners);
    });
  }
}

const TRIMS: Readonly<Partial<Record<HotelFinish, HotelPaint>>> = { panels: 'wainscot', silk: 'wainscot', plaster: 'wainscot', wood: 'wainscot', marble: 'marble', mosaic: 'marble' };

function layTrims(wall: Wall, out: Vec3, { floor, ceiling, hasCoffers }: Dressing, paint: HotelPaint, emit: Emit): void {
  if (wall.foot < floor + HAIR && wall.head > floor + 2 * J.wainscot.least) layMoulding(wall, floor, out, J.skirting, paint, emit);
  if (wall.head > ceiling - HAIR) layMoulding(wall, ceiling - (hasCoffers ? J.coffer.steps[0][0] : 0), out, J.cornice, paint, emit);
}

const dressPanels: DressFace = (face, dressing, emit) => {
  const { normal } = face;
  if (Math.abs(normal[1]) > 0.5) return layFace(face, 'wainscot', GRAIN_ALONG[longestOf({ low: face.corners[0], high: face.corners[2] })]!, emit);
  const wall = wallOf(face);
  const top = dressing.isCell ? Math.min(wall.head, dressing.floor + J.wainscot.tall) : wall.head;
  const isPanelled = top - wall.foot > 2 * J.wainscot.least && wall.to - wall.from > 2 * J.wainscot.least;
  if (isPanelled) layPanels(wall, normal, wall.foot, top, emit);
  else if (top > wall.foot) layFace(rectangle(wall, wall.foot, top, normal), 'wainscot', 'up', emit);
  if (!dressing.isCell) return undefined;
  if (wall.foot < top && wall.head >= top) layMoulding(wall, top, normal, J.dado, 'wainscot', emit);
  if (wall.head > top) layFace(rectangle(wall, Math.max(top, wall.foot), wall.head, normal), 'silk', 'up', emit);
  return undefined;
};

interface Ceiling {
  readonly low: HotelSpot;
  readonly size: readonly [ahead: number, aside: number];
}

const ceilingOf = ({ corners: [low, , high] }: Face): Ceiling => ({ low, size: [high[0] - low[0], high[2] - low[2]] });

const dressCoffers: DressFace = (face, _, emit) => {
  if (face.normal[1] > -0.5) return layFace(face, 'beam', 'ahead', emit);
  const { low, size } = ceilingOf(face);
  const { every, steps } = J.coffer;
  const counts = size.map((long) => bayCount(long, every)) as [number, number];
  const [long, wide] = size.map((each, nth) => each / counts[nth]!) as [number, number];
  const beams = steps.length - 2;
  for (let ahead = 0; ahead < counts[0]; ahead++) for (let aside = 0; aside < counts[1]; aside++) {
    const corner = add(low, [ahead * long, 0, aside * wide]);
    const middle = add(corner, [long / 2, 0, wide / 2]);
    const own = diceAt(corner);
    bayFaces({ corner, along: unit(0, 1), over: unit(2, 1), out: face.normal, size: [long, wide], steps }, (corners, part, step) => {
      const runsAhead = part === 'foot' || part === 'head';
      const paint: HotelPaint = part === 'field' ? 'rose' : step === beams - 1 ? 'gilt' : 'beam';
      emit(spots(corners), normals(corners), paint, grained(own + (runsAhead ? 0.37 : 0), runsAhead ? 'ahead' : 'aside'), corners.map((each): Extra => ({ ...each, within: [each.at[0] - middle[0], each.at[2] - middle[2]] })));
    });
  }
  return undefined;
};

const dressBeams: DressFace = (face, _, emit) => {
  layFace(face, 'plaster', 'ahead', emit);
  if (face.normal[1] > -0.5) return;
  const { low, size: [long, wide] } = ceilingOf(face);
  const { every, half, drop } = J.beam;
  const count = bayCount(long, every);
  for (let nth = 0; nth < count; nth++) {
    const at = low[0] + ((nth + 0.5) * long) / count;
    const beam = block([at - half, at + half], [low[1] - drop, low[1]], [low[2], low[2] + wide]);
    for (const { corners, normal } of facesSeen(block([low[0], low[0] + long], [low[1] - 2 * drop, low[1]], [low[2], low[2] + wide]), beam)) emit(corners, normal, 'beam', grained(diceAt(beam.low), 'aside'));
  }
};

const dressRunner: DressFace = (face, _, emit) => {
  layFace(face, 'slabs', 'ahead', emit);
  const { corners: [low, , high], normal } = face;
  if (normal[1] < 0.5) return;
  const { half, thick, short } = J.runner;
  const along = high[0] - low[0] > high[2] - low[2] ? 0 : 2;
  const reach = (axis: 0 | 2): readonly [number, number] => (axis === along ? [low[axis] + short, high[axis] - short] : [(low[axis] + high[axis]) / 2 - half, (low[axis] + high[axis]) / 2 + half]);
  carpetFaces(block(reach(0), [low[1], low[1] + thick], reach(2)), emit);
};

const overHalf = (wall: Wall, { at }: SettlingCorner): readonly [number, number] => {
  const half = (wall.head - wall.foot) / 2;
  return [(at[wall.along] - (wall.from + wall.to) / 2) / half, (at[1] - wall.foot) / half - 1];
};

const layCanvas = (wall: Wall, corners: readonly SettlingCorner[], emit: Emit, paint: HotelPaint = 'canvas'): void => emit(spots(corners), normals(corners), paint, grained(diceAt(wall.spot(wall.from, wall.foot)), 'up'), corners.map((each): Extra => ({ ...each, within: overHalf(wall, each) })));

const dressPicture: DressFace = (face, _, emit) => {
  if (Math.abs(face.normal[1]) > 0.5) return layFace(face, 'linen', 'ahead', emit);
  layCanvas(wallOf(face), face.corners.map((at): SettlingCorner => ({ at, normal: face.normal, sinks: [0, 0, 0], rests: face.normal, height: 0 })), emit);
  return undefined;
};

const between = ([least, most]: readonly [number, number], share: number): number => least + (most - least) * share;

const behind = ({ corners, normal }: Face, deep: number): Face['corners'] => corners.map((at) => at.map((each, axis) => each - normal[axis]! * deep) as unknown as HotelSpot) as unknown as Face['corners'];

const dressMasonry: DressFace = (face, { isCell, fineness }, emit) => {
  if (Math.abs(face.normal[1]) > 0.5) return layFace(face, 'mortar', 'up', emit);
  const { joint, rise, bevel, leans, bed } = J.masonry;
  const { tall, long } = J.masonry[isCell ? 'wall' : 'thing'];
  layFace({ ...face, corners: behind(face, bed) }, 'mortar', 'up', emit);
  const wall = wallOf(face);
  const seed = Math.round(diceAt(isCell ? face.corners[0] : [0, wall.foot, wall.head]) * 997);
  for (const { outline, own } of coursesIn({ along: [wall.from, wall.to], up: [wall.foot, wall.head], tall, long, joint, seed })) {
    raisedFaces({ outline: outline.map(([along, up]) => wall.spot(along, up)), out: face.normal, rise: between(rise, own[0]), bevel, tilts: [0, leans * (own[1] - 0.5), 0], grows: joint / 2 }, (corners) => emit(spots(corners), normals(corners), 'ashlar', grained(own[0], GRAIN_ALONG[wall.along]!), corners), isCell || fineness === 'near' ? 'broken' : 'sloped');
  }
  return undefined;
};

interface Book {
  readonly from: number;
  readonly until: number;
  readonly stands: number;
  readonly sits: number;
  readonly own: number;
  readonly bares: readonly (-1 | 1)[];
}

function shelved(rowed: readonly Rowed[], start: number): readonly Book[] {
  const { tall, back, gone } = J.books;
  const all = rowed.map(({ from, until, chances: [stands, sits, own, stays] }) => (stays > gone ? { from: start + from, until: start + until, stands: between(tall, stands), sits: -back * sits, own } : undefined));
  return all.flatMap((book, nth): readonly Book[] => {
    if (book === undefined) return [];
    const isBare = (side: -1 | 1): boolean => {
      const beside = all[nth + side];
      return beside === undefined || beside.stands < book.stands || beside.sits < book.sits;
    };
    return [{ ...book, bares: ([-1, 1] as const).filter(isBare) }];
  });
}

function layBook({ from, until, stands, sits, bares }: Book, { wall, foot, normal }: { readonly wall: Wall; readonly foot: number; readonly normal: Vec3 }, dice: number, emit: Emit): void {
  const { deep, round } = J.books;
  const aside = unit(wall.along, 1);
  const middle = (from + until) / 2;
  const spot = (along: number, up: number, out: number): HotelSpot => add(wall.spot(along, foot + up), scale(normal, out));
  const lay = (four: readonly HotelSpot[], facing: Vec3 | readonly Vec3[], ends: readonly (readonly [number, number])[]): void => emit(four, facing, 'book', dice, ends.map((within): Extra => ({ within })));
  for (const [side, edge] of [[-1, from], [1, until]] as const) {
    lay([spot(edge, 0, sits - round), spot(middle, 0, sits), spot(middle, stands, sits), spot(edge, stands, sits - round)], [side, 0, 0, side].map((leans) => normalize(add(normal, scale(aside, leans * 0.8)))), [[side, 0], [0, 0], [0, stands], [side, stands]]);
    if (bares.includes(side)) lay([spot(edge, 0, sits - round), spot(edge, 0, sits - deep), spot(edge, stands, sits - deep), spot(edge, stands, sits - round)], scale(aside, side), [[side, 0], [side, 0], [side, stands], [side, stands]]);
  }
  lay([spot(from, stands, sits - round), spot(until, stands, sits - round), spot(until, stands, sits - deep), spot(from, stands, sits - deep)], UP, [[-1, -1], [1, -1], [1, -1], [-1, -1]]);
}

interface Shelves {
  readonly afar: HotelPaint;
  readonly back: number;
  readonly wide: number;
  readonly lay: (things: readonly Rowed[], on: { readonly wall: Wall; readonly foot: number; readonly normal: Vec3 }) => void;
}

function dressRows(face: Face, { middle, fineness }: Dressing, emit: Emit, { afar, back, wide, lay }: Shelves): void {
  const { corners: [at], normal } = face;
  const axis = longestOf({ low: [0, 0, 0], high: [Math.abs(normal[0]), Math.abs(normal[1]), Math.abs(normal[2])] });
  const wall = wallOf(face);
  if (axis === 1 || (middle[axis] - at[axis]) * normal[axis] < 0) return;
  const { pitch } = HOTEL_PIECES.shelf;
  const seed = Math.floor(diceAt(at) * ROWED.seeds);
  if (fineness === 'plain') {
    const corners = behind(face, back);
    emit(corners, normal, afar, grained((seed + 0.5) / ROWED.seeds, 'up'), corners.map((each): Extra => ({ within: [each[wall.along] - wall.from, each[1] - wall.foot] })));
    return;
  }
  for (let row = 0; row < Math.round((wall.head - wall.foot) / pitch); row++) lay(rowedIn({ seed, row, wide, long: wall.to - wall.from }), { wall, foot: wall.foot + row * pitch, normal });
}

const dressBooks: DressFace = (face, dressing, emit) => dressRows(face, dressing, emit, { afar: 'bookrow', back: J.books.back / 2, wide: J.books.wide, lay: (things, on) => shelved(things, on.wall.from).forEach((book) => layBook(book, on, grained(book.own, 'up'), emit)) });

const meets = (away: number): number => {
  const share = Math.min(1, Math.max(0, away / J.rock.meets));
  return share * share * (3 - 2 * share);
};

const SIDES = ([0, 1, 2] as const).flatMap((axis) => ([0, 1] as const).map((end) => ({ axis, end, inward: [0, 1, 2].map((each) => (each === axis ? 1 - 2 * end : 0)) as unknown as HotelSpot })));

const dressRock: DressFace = (face, { room, openings, finishOn }, emit) => {
  const sides = SIDES.map(({ axis, end, inward }) => ({ axis, inward, stands: (end ? room.high : room.low)[axis], isRock: inward[1] < 0.5 && finishOn(inward) === 'rock' }));
  const pullAt = (spot: HotelSpot): Vec3 => {
    const near = sides.map(({ axis, stands }) => 1 - meets(Math.abs(spot[axis] - stands)));
    const toOpening = Math.min(Infinity, ...openings.map(({ low, high }) => Math.hypot(...([0, 1, 2] as const).map((axis) => Math.max(low[axis] - spot[axis], 0, spot[axis] - high[axis])))));
    const deep = hewnDeep(spot) * meets(toOpening) * sides.reduce((left, { isRock }, nth) => (isRock ? left : left * (1 - near[nth]!)), 1);
    return sides.reduce<Vec3>((sum, { inward, isRock }, nth) => (isRock ? add(sum, scale(inward, -deep * near[nth]!)) : sum), [0, 0, 0]);
  };
  const own = grained(diceAt(face.corners[0]), 'up');
  hewnFaces({ ...face, pullAt }, (corners) => emit(corners.map(({ at }) => at), corners.map(({ normal }) => normal), 'rock', own));
};

const layBottle = ({ from, until, chances: [stands, girth, own, stays] }: Rowed, { wall, foot, normal }: { readonly wall: Wall; readonly foot: number; readonly normal: Vec3 }, emit: Emit): void => {
  const { tall, belly, neck, gone, back, round, outline } = J.bottles;
  if (stays <= gone) return;
  const [high, wide] = [between(tall, stands), Math.min(between(belly, girth), (until - from) * 0.46)];
  const rows = [...outline.map(([share, up]) => [share * wide, up] as const), [neck, 0.8], [neck, 0.94], [neck * 1.35, 0.95], [neck * 1.35, 1], [0, 1]] as const;
  const middle = add(wall.spot((from + until) / 2, foot), scale(normal, -back));
  const aside = unit(wall.along, 1);
  const turned = rows.map(([radius, up]) => Array.from({ length: round + 1 }, (_, nth) => {
    const turn = (nth / round) * Math.PI;
    const way = add(scale(aside, Math.cos(turn)), scale(normal, Math.sin(turn)));
    return { at: add(add(middle, scale(way, radius)), [0, up * high, 0]), way, within: [Math.cos(turn), up] as const };
  }));
  turned.slice(1).forEach((over, row) => over.slice(1).forEach((corner, nth) => {
    const four = [turned[row]![nth]!, turned[row]![nth + 1]!, corner, over[nth]!];
    emit(four.map(({ at }) => at), four.map(({ way }) => way), 'bottle', grained(own, 'up'), four.map(({ within }): Extra => ({ within })));
  }));
};

const dressBottles: DressFace = (face, dressing, emit) => dressRows(face, dressing, emit, { afar: 'bottlerow', back: J.bottles.back, wide: J.bottles.wide, lay: (things, on) => things.forEach((each) => layBottle({ ...each, from: on.wall.from + each.from, until: on.wall.from + each.until }, on, emit)) });

const DRESSED = { panels: dressPanels, coffers: dressCoffers, beams: dressBeams, runner: dressRunner, masonry: dressMasonry, books: dressBooks, bottles: dressBottles, picture: dressPicture } as const satisfies Readonly<Record<Exclude<HotelFinish, HotelPaint>, DressFace>>;
const needsCraft = (finish: HotelFinish): finish is keyof typeof DRESSED => finish in DRESSED;

const dressBoards: DressFace = (face, _, emit) => layFace(face, 'boards', GRAIN_ALONG[wallOf(face).along]!, emit);

export const aboveOn = (finish: HotelFinish): HotelPaint => (finish === 'panels' ? 'silk' : finish === 'marble' ? 'slabs' : finish === 'wood' ? 'boards' : needsCraft(finish) ? 'plaster' : finish);

export function dressFace(face: Face, finish: HotelFinish, dressing: Dressing, grain: Grain, emit: Emit): void {
  if (needsCraft(finish)) DRESSED[finish](face, dressing, emit);
  else if (dressing.isCell && finish === 'rock' && face.normal[1] < 0.5) dressRock(face, dressing, emit);
  else if (dressing.isCell && finish === 'wood' && Math.abs(face.normal[1]) < 0.5) dressBoards(face, dressing, emit);
  else layFace(face, dressing.isCell && finish === 'marble' ? 'slabs' : finish, dressing.isCell && face.normal[1] > 0.5 ? 'ahead' : grain, emit);
  const trim = TRIMS[finish];
  if (dressing.isCell && trim !== undefined && Math.abs(face.normal[1]) < 0.5) layTrims(wallOf(face), face.normal, dressing, trim, emit);
}

export function stepFaces(air: Block, step: Block & Pick<Stone, 'climbs'>, emit: Emit): void {
  const own = diceAt(step.low);
  for (const { corners, normal } of facesSeen(air, step)) emit(corners, normal, 'marble', grained(own, 'aside'));
  if (step.climbs === undefined) return;
  const { climbs, low, high } = step;
  const { carpet, lies, rod } = J.tread;
  const front = climbs > 0 ? low[0] : high[0];
  const out = unit(0, -climbs);
  const middle = middleOf(step, 2);
  const at = (aside: number): HotelSpot => [front, high[1], aside];
  const marble = (corners: readonly SettlingCorner[]): void => emit(spots(corners), normals(corners), 'marble', grained(own, 'aside'), corners);
  mouldingFaces({ from: at(low[2]), to: at(high[2]), out, over: UP, profile: J.nose }, marble, marble);
  const deep = high[0] - low[0];
  const rises = (high[1] - low[1] - 0.1) / 2;
  const covers: Profile = [[lies, -rises], [lies, -0.055], ...J.nose.slice(2).map(([stands, over]): readonly [number, number] => [stands + lies, over + (over === 0 ? lies : 0)]).slice(0, -1), [lies - deep, lies]];
  for (const side of [-1, 1]) {
    const withins = [0, 0, carpet, carpet].map((within): Extra => ({ within: [WITHIN_SPAN, within] }));
    mouldingFaces({ from: at(middle + side * carpet), to: at(middle), out, over: UP, profile: covers, stays: true }, (corners) => emit(spots(corners), normals(corners), 'rug', grained(0.4, 'ahead'), withins), () => undefined);
  }
  const foot = (aside: number): HotelSpot => add(at(aside), [-climbs * (lies + rod.off - 0.008), rod.off - rises, 0]);
  sweptFaces({ points: [foot(middle - carpet - rod.wider), foot(middle + carpet + rod.wider)], girths: [rod.girth, rod.girth] }, 6, (corners) => emit(corners.map(({ at: spot }) => spot), corners.map(({ normal }) => normal), 'brass', grained(own, 'aside')));
}

export function postFaces({ low, high }: Block, emit: Emit): void {
  const at: HotelSpot = [(low[0] + high[0]) / 2, low[1], (low[2] + high[2]) / 2];
  turnedFaces({ at, paint: 'brass', sides: J.post.sides, outline: postOutline(high[1] - low[1], (high[0] - low[0]) / 2) }, 'near', emit);
}

const layRail = (from: HotelSpot, to: HotelSpot, girth: number, emit: Emit): void => sweptFaces({ points: [from, to], girths: [girth, girth] }, J.rail.sides, (corners) => emit(corners.map(({ at }) => at), corners.map(({ normal }) => normal), 'wood', grained(diceAt(from), Math.abs(to[0] - from[0]) > Math.abs(to[2] - from[2]) ? 'ahead' : 'aside')));

export function railFaces(rail: Block, emit: Emit): void {
  const along = longestOf(rail);
  const middle = scale(add(rail.low, rail.high), 0.5);
  const reach = scale(unit(along, 1), (rail.high[along] - rail.low[along]) / 2);
  layRail(add(middle, scale(reach, -1)), add(middle, reach), (rail.high[1] - rail.low[1]) / 2, emit);
}

export function handrailFaces({ from, to, stands }: Handrail, emit: Emit): void {
  const { girth, newel, sinks } = J.rail;
  layRail(from, to, girth, emit);
  for (const end of [from, to]) turnedFaces({ at: add(end, [0, -stands - sinks, 0]), paint: 'wood', sides: J.post.sides, outline: postOutline(stands + sinks, newel, true) }, 'near', emit);
}

export function framedFaces(face: Face, edge: HotelPaint, holds: HotelPaint, emit: Emit): void {
  const wall = wallOf(face);
  const own = diceAt(face.corners[0]);
  bayFaces({ corner: wall.spot(wall.from, wall.foot), along: unit(wall.along, 1), over: UP, out: face.normal, size: [wall.to - wall.from, wall.head - wall.foot], steps: J.frame }, (corners, part) => {
    if (part === 'field') layCanvas(wall, corners, emit, holds);
    else emit(spots(corners), normals(corners), edge, grained(own, part === 'foot' || part === 'head' ? GRAIN_ALONG[wall.along]! : 'up'), corners);
  });
}
