/** @central The house itself: the plinth, the floors, the roof with its ribs and its skylight, the walls under it, the glazed gable before the lake, the loft, the stairs, the hearth and its stack, the deck and the jetty. Every wall is written once, as a piece with a body, and the glass is a pane in a frame. The roof has no body of its own: it is a slope, and chalet-ground.ts answers for it. */
import type { Kindled } from '../../mappings/fire/index.ts';
import { boxOf, type House, type Range, type Spot } from './chalet-measures.ts';
import type { FinishName } from './chalet-finishes.ts';
import { around, block, type Pane, type Panel, type Piece, placed, rod, type Slope, turned } from './chalet-solids.ts';

type Outline = Panel['outline'];

const evenly = (from: number, to: number, apart: number): readonly number[] => {
  const spaces = Math.max(1, Math.round((to - from) / apart));
  return Array.from({ length: spaces + 1 }, (_, index) => from + ((to - from) * index) / spaces);
};
const slope = (finish: FinishName, x: Range, down: Range, over: Range, side: -1 | 1, runs: Slope['runs'] = 'along'): Slope => ({ shape: 'slope', at: [0, 0, 0], finish, x, down, over, side, runs });
const panel = (finish: FinishName, x: number, thick: number, outline: Outline, runs: Panel['runs'] = 'up'): Panel => ({ shape: 'panel', at: [x, 0, 0], thick, outline, finish, runs });

function roundTheHole({ x: [x0, x1], down: [d0, d1], side: open }: House['plan']['skylight'], x: Range, down: Range, side: -1 | 1): readonly (readonly [Range, Range])[] {
  if (side !== open) return [[x, down]];
  return [[[x[0], x0], down], [[x1, x[1]], down], [[x0, x1], [down[0], d0]], [[x0, x1], [d1, down[1]]]];
}

function roofPieces(house: House): readonly Piece[] {
  const { plan: { roof, room, loft, skylight }, slopeLong, eavesDown, deepRoof, underAt, halfAt } = house;
  const sides = [-1, 1] as const;
  const whole: Range = [roof.back, roof.front];
  const inner: Range = [0, halfAt(0) * slopeLong];
  const ribs = Array.from({ length: Math.floor((roof.front - roof.back) / roof.ribs) + 1 }, (_, index) => roof.back + index * roof.ribs + 0.05).filter((x) => x < roof.front);
  const [ribWide, ribTall] = roof.rib;
  const offSky = (x: number): boolean => x < skylight.x[0] - 0.1 || x > skylight.x[1] + 0.1;
  const [r0, r1] = [skylight.x[0] - 0.15, skylight.x[1] + 0.15];
  const rafters = evenly(room.back + 0.8, room.front - 0.5, 1.15).filter((x) => x < r0 - 0.3 || x > r1 + 0.3).concat(r0, r1);
  const purlins = [0.15, 0.45, 0.75].map((share) => share * eavesDown);
  const collar = loft.floor + (underAt(0) - loft.floor) * 0.5;
  return [
    placed({ name: 'roof', seen: 'whole', solids: sides.flatMap((side) => [
      ...roundTheHole(skylight, whole, [0, eavesDown], side).map(([x, down]) => slope('roofMetal', x, down, [-0.05, 0], side, 'down')),
      ...roundTheHole(skylight, whole, [0, eavesDown], side).map(([x, down]) => slope('warmTimber', x, down, [-deepRoof + 0.03, -0.05], side)),
      ...roundTheHole(skylight, [room.back, room.front], inner, side).map(([x, down]) => slope('ceilingBoard', x, down, [-deepRoof, -deepRoof + 0.03], side)),
      ...ribs.map((x) => slope('roofMetal', around(x, ribWide), offSky(x) || side !== skylight.side ? [0, eavesDown] : [skylight.down[1] + 0.15, eavesDown], [0, ribTall], side, 'down')),
      ...[roof.front - 0.02, roof.back + 0.02].map((x) => slope('warmTimber', around(x, 0.1), [0, eavesDown + 0.05], [-deepRoof - 0.16, 0.05], side, 'down')),
    ]) }),
    placed({ name: 'ridge', seen: 'whole', solids: [block([roof.back, roof.front], [roof.ridge - 0.12, roof.ridge + 0.07], around(0, 0.34), 'roofMetal', { round: 0.03 })] }),
    placed({ name: 'rafters', solids: sides.flatMap((side) => [
      ...rafters.map((x) => slope('beam', around(x, 0.15), [0.05, halfAt(x < loft.front ? loft.floor : 0) * slopeLong], [-deepRoof - 0.2, -deepRoof], side, 'down')),
      ...purlins.map((down) => slope('beam', [room.front + 0.1, roof.front - 0.1], around(down, 0.2), [-deepRoof - 0.24, -deepRoof + 0.03], side)),
    ]) }),
    placed({ name: 'ridge beam', solids: [block([room.back, roof.front - 0.05], [underAt(0) - 0.55, underAt(0) - 0.12], around(0, 0.24), 'beam', { round: 0.02 })] }),
    placed({ name: 'collar beams', solids: rafters.filter((x) => x > loft.front).map((x) => block(around(x, 0.13), [collar, collar + 0.25], around(0, 2 * halfAt(collar + 0.05)), 'beam', { round: 0.015, runs: 2 })) }),
    skylightPiece(house),
  ];
}

const onSlope = ({ topAt, slopeLong, plan: { roof } }: House, x: number, down: number, over: number, side: number): Spot => {
  const z = down / slopeLong;
  return [x, topAt(z) + over / slopeLong, side * (z + (over * roof.steep) / slopeLong)];
};

function skylightPiece(house: House): Piece {
  const { plan: { skylight }, deepRoof } = house;
  const { x: [x0, x1], down: [d0, d1], side } = skylight;
  const frame = (finish: FinishName, x: Range, down: Range, over: Range): Slope => slope(finish, x, down, over, side);
  const rims = (finish: FinishName, wide: number, over: Range): readonly Slope[] => [
    frame(finish, [x0 - wide, x0], [d0 - wide, d1 + wide], over),
    frame(finish, [x1, x1 + wide], [d0 - wide, d1 + wide], over),
    frame(finish, [x0, x1], [d0 - wide, d0], over),
    frame(finish, [x0, x1], [d1, d1 + wide], over),
  ];
  return placed({
    name: 'skylight',
    seen: 'whole',
    solids: [...rims('iron', 0.09, [-0.02, 0.11]), ...rims('paleWood', 0.05, [-deepRoof - 0.02, -0.02])],
    panes: [{ corners: [onSlope(house, x0, d0, 0.08, side), onSlope(house, x1, d0, 0.08, side), onSlope(house, x1, d1, 0.08, side), onSlope(house, x0, d1, 0.08, side)] }],
  });
}

const underRoof = ({ underAt, halfAt }: House, half: Range, y: Range): Outline => {
  const [z0, z1] = half;
  const heightAt = (z: number): number => Math.min(y[1], underAt(z));
  const inner = [...(z0 < 0 && z1 > 0 ? [0] : []), ...[-1, 1].map((side) => side * halfAt(y[1])).filter((z) => z > z0 && z < z1 && Math.abs(z) > 0)];
  const tops = [z1, ...inner.toSorted((one, other) => other - one), z0].map((z) => [z, heightAt(z)] as const);
  return [[z0, y[0]], [z1, y[0]], ...tops.filter(([, top]) => top > y[0] + 0.01)];
};

function gable(house: House): Piece {
  const { plan: { roof, room, glazing }, slopeLong, deepRoof, underAt, halfAt } = house;
  const { post, bars, beam, rails, frame, deep, open } = glazing;
  const x = room.front;
  const inside = halfAt(0) - 0.02;
  const uprights = [...bars.slice(0, 2)].flatMap((z) => [-z, z]);
  const lines = [-bars[1], -bars[0], -post, post, bars[0], bars[1]] as const;
  const glassIn = (z: Range, y: Range): Pane => ({ corners: underRoof(house, z, y).map(([side, up]): Spot => [x, up, side]) });
  const levels = [beam[1], ...rails, underAt(0)];
  const columns: readonly Range[] = [[-halfAt(beam[1]), lines[0]], [lines[0], lines[1]], [lines[1], lines[2]], [lines[3], lines[4]], [lines[4], lines[5]], [lines[5], halfAt(beam[1])]];
  const upper = columns.flatMap((z) => levels.slice(1).map((top, level) => ({ z, y: [levels[level]!, top] as Range }))).filter(({ z, y }) => underAt(Math.min(Math.abs(z[0]), Math.abs(z[1]))) > y[0] + 0.05);
  const doors: readonly Range[] = [[-bars[2], -bars[1]], [-bars[1], -bars[0]], [-bars[0], -post], [bars[0], bars[1]], [bars[1], bars[2]]];
  const doorFrame = ([z0, z1]: Range, at: number) => [
    ...[z0 + frame / 2, z1 - frame / 2].map((z) => block(around(at, deep * 0.7), [0.02, beam[0]], around(z, frame * 1.7), 'darkTimber', { round: 0.008, runs: 1 })),
    ...[0.09, beam[0] - 0.05].map((y) => block(around(at, deep * 0.7), around(y, 0.13), [z0, z1], 'darkTimber', { round: 0.008, runs: 2 })),
  ];
  return placed({
    name: 'glazed gable',
    seen: 'whole',
    solids: [
      block(around(x, 0.34), [-0.25, roof.ridge - roof.thick - 0.05], [-post, post], 'warmTimber', { round: 0.03, runs: 1 }),
      block(around(x, 0.26), beam, [-inside + 1.35, inside - 1.35], 'warmTimber', { round: 0.02, runs: 2 }),
      ...uprights.map((z) => block(around(x, deep), [beam[1], underAt(z)], around(z, frame * 1.6), 'darkTimber', { round: 0.01, runs: 1 })),
      ...rails.map((y) => block(around(x, deep), around(y, frame * 1.6), [-halfAt(y), halfAt(y)], 'darkTimber', { round: 0.01, runs: 2 })),
      ...doors.flatMap((door) => doorFrame(door, x)),
      ...doorFrame([bars[0] - 0.02, bars[1] - 0.07], x + 0.1),
      block(around(x + 0.17, 0.03), around(1.08, 0.5), around(bars[0] + 0.03, 0.028), 'iron', { round: 0.01 }),
      ...[-1, 1].map((side) => panel('cladding', x, 0.14, underRoof(house, side < 0 ? [-inside, -bars[2]] : [bars[2], inside], [0, beam[1]]))),
      ...[-1, 1].map((side) => slope('darkTimber', around(x, deep * 1.2), [0.2, halfAt(0) * slopeLong], [-deepRoof - 0.09, -deepRoof], side as -1 | 1, 'down')),
      block([x - 0.2, x + 0.2], [-0.04, 0.02], [-inside, inside], 'darkTimber', { runs: 2 }),
    ],
    panes: [...upper.map(({ z, y }) => glassIn(z, y)), ...doors.map((z) => glassIn(z, [0.1, beam[0]])), { corners: [[x + 0.1, 0.1, bars[0]], [x + 0.1, 0.1, bars[1] - 0.1], [x + 0.1, beam[0], bars[1] - 0.1], [x + 0.1, beam[0], bars[0]]] }],
    bodies: [
      boxOf(around(x, 0.34), [-0.3, roof.ridge - 1], [-post, post]),
      boxOf(around(x, 0.2), [beam[0], roof.ridge - 1], [-inside, inside]),
      boxOf(around(x, 0.12), [-0.1, beam[0] + 0.1], [-inside, -post]),
      boxOf([x - 0.06, x + 0.16], [-0.1, beam[0] + 0.1], [open[1], inside]),
    ],
  });
}

function backWall(house: House): Piece {
  const { plan: { roof, room, gableWindow, backDoor }, halfAt } = house;
  const [d0, d1] = backDoor.sides;
  const { low, top, half } = gableWindow;
  const x = room.back - room.wall / 2;
  const inside = halfAt(0);
  const parts: readonly Outline[] = [
    underRoof(house, [-inside, d0], [0, low]), underRoof(house, [d1, inside], [0, low]), underRoof(house, [d0, d1], [backDoor.tall, low]),
    underRoof(house, [-halfAt(low), -half], [low, 12]), underRoof(house, [half, halfAt(low)], [low, 12]), underRoof(house, [-half, half], [top, 12]),
  ];
  const door = around((d0 + d1) / 2, d1 - d0);
  return placed({
    name: 'back wall',
    seen: 'whole',
    solids: [
      ...parts.flatMap((outline) => [panel('cladding', x - 0.05, room.wall - 0.1, outline), panel('oldPlank', x + room.wall / 2 - 0.04, 0.08, outline, 'aside')]),
      ...[-half - 0.05, half + 0.05, 0].map((z) => block(around(x, 0.26), [low - 0.06, top + 0.06], around(z, z === 0 ? 0.05 : 0.1), 'darkTimber', { round: 0.01, runs: 1 })),
      ...[low - 0.05, top + 0.05].map((y) => block(around(x, 0.3), around(y, 0.1), [-half - 0.1, half + 0.1], 'darkTimber', { round: 0.01, runs: 2 })),
      block(around(x, 0.09), [0.01, backDoor.tall], door, 'furniture', { round: 0.01, runs: 1 }),
      ...[0.24, 1.02, 1.84].map((y) => block(around(x, 0.14), around(y, 0.15), [d0 + 0.02, d1 - 0.02], 'furniture', { round: 0.012, runs: 2 })),
      ...[d0 - 0.05, d1 + 0.05].map((z) => block(around(x, 0.27), [0, backDoor.tall + 0.1], around(z, 0.1), 'beam', { round: 0.012, runs: 1 })),
      block(around(x, 0.27), around(backDoor.tall + 0.06, 0.12), [d0 - 0.1, d1 + 0.1], 'beam', { round: 0.012, runs: 2 }),
      rod([[x + 0.12, 1.0, d1 - 0.12], [x + 0.17, 1.0, d1 - 0.12], [x + 0.17, 1.0, d1 - 0.25]], 0.012, 'brass'),
    ],
    panes: [{ corners: [[x, low, -half], [x, low, half], [x, top, half], [x, top, -half]] }],
    bodies: [boxOf([room.back - room.wall, room.back], [-0.3, roof.ridge - 1], [-inside, inside])],
  });
}

function kneeWalls(house: House): readonly Piece[] {
  const { plan: { room, loft }, underAt } = house;
  const tall = underAt(room.half) + 0.12;
  const upstairs = underAt(loft.half) + 0.12;
  return [
    ...[-1, 1].map((side) => placed({
      name: 'knee wall',
      solids: [
        block([room.back, room.front], [0, tall], [side * room.half, side * (room.half + 0.06)], 'oldPlank', { runs: 0 }),
        block([room.back, room.front], [0, 0.14], [side * (room.half - 0.02), side * room.half], 'beam', { runs: 0 }),
        ...evenly(room.back + 0.8, room.front - 0.5, 2.3).map((x) => block(around(x, 0.15), [0, tall], [side * (room.half - 0.09), side * room.half], 'beam', { runs: 1, round: 0.012 })),
      ],
      bodies: [boxOf([room.back, room.front], [-0.3, tall], [side * room.half, side * (room.half + 0.5)])],
    })),
    ...[-1, 1].map((side) => placed({
      name: 'loft wall',
      solids: [block([room.back, loft.front], [loft.floor, upstairs], [side * loft.half, side * (loft.half + 0.06)], 'oldPlank', { runs: 0 })],
      bodies: [boxOf([room.back, loft.front], [loft.floor, upstairs], [side * loft.half, side * (loft.half + 0.4)])],
    })),
  ];
}

function floors(house: House): readonly Piece[] {
  const { plan: { room, loft, stairs, hearth, plinth }, halfAt } = house;
  const inside = halfAt(0);
  const { floor, thick, front } = loft;
  const [s0, s1] = [stairs.sides[0] - 0.1, stairs.sides[1] + 0.1];
  const holeFrom = stairs.foot - stairs.steps * stairs.going + stairs.going;
  const wide = halfAt(floor - thick) + 0.02;
  const boards: readonly (readonly [Range, Range])[] = [[[room.back, front], [-wide, s0]], [[room.back, front], [s1, wide]], [[room.back, holeFrom], [s0, s1]]];
  const onLoft = halfAt(floor);
  const props = [hearth.sides[0] - 0.85, s1 + 0.5];
  return [
    placed({
      name: 'plinth',
      seen: 'whole',
      solids: [block([room.back - room.wall - 0.12, room.front + 0.12], [-plinth.sinks, plinth.over], [-plinth.half, plinth.half], 'stone', { round: 0.03 })],
      bodies: [boxOf([room.back - room.wall - 0.12, room.front + 0.12], [-plinth.sinks, plinth.over], [-plinth.half, plinth.half])],
    }),
    placed({ name: 'floor', seen: 'whole', solids: [block([room.back - room.wall, room.front + 0.1], [plinth.over, 0], [-inside, inside], 'floorBoard', { runs: 0 })], bodies: [boxOf([room.back - room.wall, room.front + 0.1], [plinth.over, 0], [-inside, inside])] }),
    placed({
      name: 'loft floor',
      seen: 'whole',
      solids: [
        ...boards.flatMap(([x, z]) => [block(x, [floor - 0.04, floor], [Math.max(z[0], -onLoft), Math.min(z[1], onLoft)], 'floorBoard', { runs: 0 }), block(x, [floor - 0.08, floor - 0.04], z, 'ceilingBoard', { runs: 0 })]),
        ...evenly(room.back + 0.6, holeFrom - 0.4, 1.2).map((x) => block(around(x, 0.16), [floor - thick - 0.08, floor - 0.08], [-wide + 0.05, wide - 0.05], 'beam', { round: 0.015, runs: 2 })),
        ...([[-wide + 0.05, s0], [s1, wide - 0.05]] as const).map((z) => block(around((holeFrom + front) / 2, 0.16), [floor - thick - 0.08, floor - 0.08], z, 'beam', { round: 0.015, runs: 2 })),
        ...([[-wide, s0], [s1, wide]] as const).map((z) => block([front - 0.2, front], [floor - thick - 0.12, floor + 0.01], z, 'beam', { round: 0.02, runs: 2 })),
        ...[s0, s1].map((z) => block([holeFrom, front], [floor - thick, floor + 0.01], around(z, 0.07), 'beam', { runs: 0 })),
        block(around(holeFrom, 0.07), [floor - thick, floor + 0.01], [s0, s1], 'beam', { runs: 2 }),
        ...props.map((z) => block(around(front - 0.1, 0.2), [0, floor - thick - 0.12], around(z, 0.2), 'beam', { round: 0.02, runs: 1 })),
      ],
      bodies: [...boards.map(([x, z]) => boxOf(x, [floor - thick, floor], z)), ...props.map((z) => boxOf(around(front - 0.1, 0.2), [0, floor], around(z, 0.2)))],
    }),
  ];
}

const BALUSTER = [[0.03, 0], [0.03, 0.09], [0.018, 0.12], [0.034, 0.2], [0.042, 0.27], [0.03, 0.36], [0.016, 0.44], [0.024, 0.47], [0.016, 0.5], [0.028, 0.62], [0.034, 0.7], [0.02, 0.78], [0.03, 0.82], [0.03, 0.9]] as const;

function balustrade(from: Spot, to: Spot): Piece {
  const [dx, dy, dz] = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
  const level = Math.hypot(dx, dz);
  const count = Math.max(2, Math.round(level / 0.17));
  const at = (share: number, over = 0): Spot => [from[0] + dx * share, from[1] + dy * share + over, from[2] + dz * share];
  const steps = Math.max(1, Math.ceil(Math.abs(dy) / 0.4));
  return placed({
    name: 'balustrade',
    solids: [
      ...Array.from({ length: count - 1 }, (_, index) => turned(at((index + 1) / count, 0.02), 'furniture', BALUSTER)),
      rod([at(0, 0.95), at(1, 0.95)], 0.042, 'furniture'),
      ...[0, 1].map((end) => block(around(at(end)[0], 0.1), [at(end)[1] - 0.05, at(end)[1] + 1.04], around(at(end)[2], 0.1), 'furniture', { round: 0.015, runs: 1 })),
      ...[0, 1].map((end) => turned(at(end, 1.03), 'furniture', [[0.055, 0], [0.055, 0.02], [0.03, 0.035], [0.05, 0.075], [0.045, 0.11], [0.02, 0.135], [0.003, 0.14]])),
    ],
    bodies: Array.from({ length: steps }, (_, step) => {
      const [one, other] = [at(step / steps), at((step + 1) / steps)];
      return boxOf([Math.min(one[0], other[0]) - 0.05, Math.max(one[0], other[0]) + 0.05], [Math.min(one[1], other[1]), Math.max(one[1], other[1]) + 1], [Math.min(one[2], other[2]) - 0.05, Math.max(one[2], other[2]) + 0.05]);
    }),
  });
}

function stairway(house: House): readonly Piece[] {
  const { plan: { stairs, loft, hearth } } = house;
  const { steps, going, foot, sides: [z0, z1], tread } = stairs;
  const rise = loft.floor / steps;
  const treads = Array.from({ length: steps - 1 }, (_, step) => ({ x: [foot - (step + 1) * going, foot - step * going] as Range, y: (step + 1) * rise }));
  const end = foot - (steps - 1) * going;
  const [holeZ0, holeZ1] = [z0 - 0.1, z1 + 0.1];
  const { front, floor, half } = loft;
  const [stack0, stack1] = [hearth.stack[2] - 0.08, hearth.stack[3] + 0.08];
  return [
    placed({
      name: 'stairs',
      solids: [
        ...treads.flatMap(({ x, y }) => [block([x[0] - 0.02, x[1] + 0.02], [y - tread, y], [z0, z1], 'floorBoard', { round: 0.012, runs: 2 }), block([x[0] + 0.0, x[0] + 0.02], [y - tread / 2, y + rise - tread / 2], [z0 + 0.03, z1 - 0.03], 'oldPlank', { runs: 2 })]),
        ...[z0, z1].map((z) => rod([[foot, 0.02, z], [end, floor - rise, z]], 0.07, 'beam', 4)),
      ],
      bodies: treads.map(({ x, y }) => boxOf(x, [Math.max(0, y - 0.36), y], [z0, z1])),
    }),
    ...[z0 - 0.02, z1 + 0.02].map((z) => balustrade([foot - going, rise, z], [front + 0.15, (floor * (foot - front)) / (steps * going), z])),
    balustrade([front - 0.06, floor, -half + 0.05], [front - 0.06, floor, stack0]),
    balustrade([front - 0.06, floor, stack1], [front - 0.06, floor, holeZ0]),
    balustrade([front - 0.06, floor, holeZ1], [front - 0.06, floor, half - 0.05]),
    balustrade([end - 0.05, floor, holeZ0], [front - 0.25, floor, holeZ0]),
    balustrade([end - 0.05, floor, holeZ1], [front - 0.25, floor, holeZ1]),
  ];
}

function hearthPiece(house: House): Piece {
  const { plan: { hearth }, topAt } = house;
  const { back, front, sides: [z0, z1], opens: [o0, o1], open: [low, top], breast, stack: [s0, s1, t0, t1], top: tall } = hearth;
  const middle = (z0 + z1) / 2;
  const logs: readonly { readonly ends: readonly [Spot, Spot]; readonly thick: number; readonly share: number }[] = [
    { ends: [[front - 0.52, low + 0.13, middle - 0.36], [front - 0.55, low + 0.13, middle + 0.33]], thick: 0.07, share: 1.05 },
    { ends: [[front - 0.27, low + 0.125, middle - 0.31], [front - 0.25, low + 0.12, middle + 0.37]], thick: 0.064, share: 0.85 },
    { ends: [[front - 0.42, low + 0.255, middle - 0.3], [front - 0.34, low + 0.25, middle + 0.28]], thick: 0.058, share: 1.2 },
    { ends: [[front - 0.14, low + 0.1, middle - 0.1], [front - 0.5, low + 0.33, middle + 0.14]], thick: 0.045, share: 0.75 },
  ];
  return placed({
    name: 'hearth',
    seen: 'whole',
    solids: [
      block([back, front], [0, breast], [z0, o0], 'stone', { round: 0.03 }),
      block([back, front], [0, breast], [o1, z1], 'stone', { round: 0.03 }),
      block([back, front], [0, low], [o0, o1], 'flags'),
      block([back, front], [top, breast], [o0, o1], 'stone', { round: 0.02 }),
      block([back, back + 0.3], [low, top], [o0, o1], 'soot'),
      ...[o0, o1].map((z) => block([back + 0.3, front - 0.12], [low, top], around(z, 0.02), 'soot')),
      block([front - 0.02, front + 0.035], [top - 0.02, top + 0.2], [o0 - 0.12, o1 + 0.12], 'beam', { round: 0.02, runs: 2 }),
      block([front - 0.1, front + 0.55], [0, 0.07], [z0 - 0.05, z1 + 0.05], 'flags', { round: 0.02 }),
      block([front - 0.05, front + 0.26], [1.52, 1.64], [z0 - 0.04, z1 + 0.04], 'beam', { round: 0.02, runs: 2 }),
      ...[z0 + 0.25, z1 - 0.25].map((z) => block([front - 0.02, front + 0.18], [1.3, 1.52], around(z, 0.14), 'beam', { round: 0.02 })),
      block([back + 0.03, front - 0.03], [breast, breast + 0.12], [z0 + 0.1, z1 - 0.1], 'stone', { round: 0.03 }),
      block([s0, s1], [breast, tall], [t0, t1], 'stone', { round: 0.03 }),
      block([s0 - 0.08, s1 + 0.08], [tall, tall + 0.14], [t0 - 0.08, t1 + 0.08], 'flags', { round: 0.03 }),
      turned([(s0 + s1) / 2, tall + 0.14, (t0 + t1) / 2], 'iron', [[0.2, 0], [0.2, 0.45], [0.3, 0.5], [0.3, 0.55], [0.02, 0.72]]),
      block([s0 - 0.05, s1 + 0.05], [topAt(middle) - 0.9, topAt(middle) + 1.15], [t0 - 0.05, t1 + 0.05], 'roofMetal', { round: 0.01 }),
      ...logs.map(({ ends, thick }) => rod(ends, thick, 'embers', 12)),
      block([front - 0.68, front - 0.14], [low, low + 0.06], [middle - 0.38, middle + 0.38], 'embers', { round: 0.02 }),
      ...[-0.34, 0.34].flatMap((z) => [
        rod([[front - 0.6, low + 0.11, middle + z], [front - 0.06, low + 0.11, middle + z]], 0.016, 'iron'),
        turned([front - 0.05, low, middle + z], 'brass', [[0.045, 0], [0.02, 0.03], [0.016, 0.24], [0.034, 0.27], [0.042, 0.31], [0.03, 0.35], [0.004, 0.37]]),
      ]),
    ],
    bodies: [
      boxOf([back, front], [0, breast + 0.12], [z0, o0]), boxOf([back, front], [0, breast + 0.12], [o1, z1]), boxOf([back, front], [top, breast + 0.12], [o0, o1]),
      boxOf([back, front], [0, low], [o0, o1]), boxOf([back, back + 0.3], [0, top], [o0, o1]), boxOf([front, front + 0.55], [0, 0.07], [z0 - 0.05, z1 + 0.05]),
      boxOf([s0, s1], [breast, tall], [t0, t1]),
    ],
    lamps: [{ at: [front + 0.1, 0.72, middle], power: 5.5, burns: 'always' }],
    flames: logs.map(({ ends: [one, other], thick, share }): Kindled => ({ burns: 'hearth', from: [one[0], one[1] + thick * 0.6, one[2]], to: [other[0], other[1] + thick * 0.6, other[2]], share })),
  });
}

function outside(house: House): readonly Piece[] {
  const { plan: { room, deck, jetty, plinth, sill } } = house;
  const { front, half, top, thick, steps, going, rise } = deck;
  const [j0, j1] = jetty.sides;
  const back = room.front + 0.1;
  const flight = Math.ceil((sill + 0.1) / rise);
  const posts = [back + 0.4, front - 0.25].flatMap((x) => [-half + 0.25, -1.75, 1.75, half - 0.25].map((z) => ({ x, z })));
  const jettyEnd = front + jetty.long;
  const pairs = evenly(front + 0.6, jettyEnd - 0.3, 2.5);
  return [
    placed({
      name: 'deck',
      seen: 'whole',
      solids: [
        block([back, front], [top - thick, top], [-half, half], 'deckBoard', { runs: 2 }),
        ...[back + 0.1, (back + front) / 2, front - 0.09].map((x) => block(around(x, 0.14), [top - thick - 0.24, top - thick], [-half + 0.02, half - 0.02], 'beam', { round: 0.012, runs: 2 })),
        ...[-half + 0.03, half - 0.03].map((z) => block([back, front], [top - thick - 0.2, top - 0.01], around(z, 0.07), 'warmTimber', { runs: 0 })),
        ...posts.map(({ x, z }) => block(around(x, 0.18), [-plinth.sinks, top - thick - 0.2], around(z, 0.18), 'beam', { round: 0.015, runs: 1 })),
      ],
      bodies: [boxOf([back, front], [top - thick - 0.24, top], [-half, half])],
    }),
    placed({
      name: 'deck steps',
      seen: 'whole',
      solids: Array.from({ length: flight }, (_, step) => block([front + step * going, front + (step + 1) * going + 0.03], [top - (step + 1) * rise - 0.05, top - (step + 1) * rise], steps, 'deckBoard', { runs: 2, round: 0.01 })),
      bodies: Array.from({ length: flight }, (_, step) => boxOf([front + step * going, front + (step + 1) * going], [top - (step + 1) * rise - 0.6, top - (step + 1) * rise], steps)),
    }),
    placed({
      name: 'jetty',
      seen: 'whole',
      solids: [
        block([front, jettyEnd], [top - thick, top], [j0, j1], 'deckBoard', { runs: 2 }),
        ...[j0 + 0.12, j1 - 0.12].map((z) => block([front, jettyEnd], [top - thick - 0.18, top - thick], around(z, 0.12), 'beam', { runs: 0 })),
        ...pairs.flatMap((x) => [j0 + 0.06, j1 - 0.06].map((z) => turned([x, top - jetty.posts, z], 'bark', [[0.09, 0], [0.09, jetty.posts + 0.42], [0.075, jetty.posts + 0.46], [0.004, jetty.posts + 0.47]]))),
      ],
      bodies: [boxOf([front, jettyEnd], [top - thick - 0.18, top], [j0, j1]), ...pairs.flatMap((x) => [j0 + 0.06, j1 - 0.06].map((z) => boxOf(around(x, 0.16), [top, top + 0.44], around(z, 0.16))))],
    }),
  ];
}

export const chaletShell = (house: House): readonly Piece[] => [...floors(house), ...roofPieces(house), gable(house), backWall(house), ...kneeWalls(house), ...stairway(house), hearthPiece(house), ...outside(house)];
