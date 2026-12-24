/** @central One turning picture for everything the laboratory says: its pages, what a hand can do there, what physics finds and what a molecule is like. Atoms are small wire balls, oxygen large and hydrogen small, a bond is a line, and each picture shows the thing itself happening. */
import { add, normalize, scale, type Vec3 } from '../../src/engine/math/vec3.ts';
import type { SignName } from '../../src/app/laboratory/signs.ts';
import { type Ball, ballsAndEdges, type Line, type Movement } from '../../src/app/pictures/line-form.ts';
import { standingStill } from './beings.ts';
import { bounds, type Face, type Form, FRAMES, joined, listed, moved, moving, placed, placing, round, standing, strand, strandMoving, withCreases } from './form.ts';
import { circle, coasts, globe, sea, spreading, streak } from './lands.ts';
import type { LinePicture } from './pictures.ts';
import { rock } from './things.ts';

const TURN = 2 * Math.PI;
const wave = (share: number): number => Math.sin(TURN * share);
const nearing = (share: number): number => 0.5 - 0.5 * Math.cos(TURN * share);
const between = (from: number, to: number, share: number): number => from + (to - from) * share;
const loose = (index: number, salt = 0): number => (((Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453) % 1) + 1) % 1;
const picture = (form: Form, { seconds = 5, sways = true, beat = 'time', pitch = 0.2 }: Partial<Movement> = {}): LinePicture => ({ form, seconds, sways, beat, pitch });

const SIZES = { H: 0.24, C: 0.33, N: 0.33, O: 0.38, S: 0.42 } as const;
type Kind = keyof typeof SIZES;
const FLAT = 0;
const FINE = 1;
const atom = (kind: Kind, at: Vec3 = [0, 0, 0], size = 1): Ball => ({ at, size: SIZES[kind] * size });
const atoms = (balls: readonly Ball[], edges: readonly Line[] = [], splits = FLAT): Form => ballsAndEdges(balls, edges, splits);
const around = (radius: number, share: number, height = 0): Vec3 => [radius * Math.cos(TURN * share), radius * Math.sin(TURN * share), height];
const water = (size = 1, splits = FLAT): Form => placed(atoms([atom('O', [0, 0.16, 0]), atom('H', [0.76, -0.42, 0]), atom('H', [-0.76, -0.42, 0])], [[0, 1], [0, 2]], splits), { size });
const pairOf = (kind: Kind, size = 1): Form => atoms([atom(kind, [-0.42 * size, 0, 0], size), atom(kind, [0.42 * size, 0, 0], size)], [[0, 1]]);
const electron = (at: Vec3 = [0, 0, 0], size = 0.09): Form => {
  const corners: readonly Vec3[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];
  const faces: readonly Face[] = [[0, 2, 4], [2, 1, 4], [1, 3, 4], [3, 0, 4], [2, 0, 5], [1, 2, 5], [3, 1, 5], [0, 3, 5]];
  return withCreases({ frames: [corners.map((corner) => add(at, scale(corner, size)))], faces, lines: [] });
};
const box = ([wide, tall, deep]: Vec3, at: Vec3 = [0, 0, 0]): Form => {
  const corners = [-1, 1].flatMap((z) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]): Vec3 => [at[0] + (x! * wide) / 2, at[1] + (y! * tall) / 2, at[2] + (z * deep) / 2]));
  const sides = [[4, 5, 6, 7], [1, 0, 3, 2], [5, 1, 2, 6], [0, 4, 7, 3], [7, 6, 2, 3], [0, 1, 5, 4]] as const;
  return withCreases({ frames: [corners], faces: sides.flatMap(([a, b, c, d]): Face[] => [[a, b, c], [a, c, d]]), lines: [] }, 20);
};
const arrow = (from: Vec3, to: Vec3, head = 0.13): Form => {
  const along = normalize(add(to, scale(from, -1)));
  const beside: Vec3 = [-along[1], along[0], 0];
  const barb = (side: number): Vec3 => add(to, add(scale(along, -head), scale(beside, side * head * 0.8)));
  return joined(strand([from, to]), strand([barb(1), to, barb(-1)]));
};
const drifting = (form: Form, move: (share: number) => Vec3): Form => moving(form, (share) => (point) => add(point, move(share)));
const travelling = (form: Form, path: (along: number) => Vec3, phase = 0): Form => moving(form, (share) => {
  const along = ((Math.round((share + phase) * FRAMES)) % FRAMES) / (FRAMES - 1);
  const [at, size] = [path(along), Math.max(0, Math.sin(Math.PI * along)) ** 0.7];
  return (point) => add(at, scale(point, size));
});
const circling = (form: Form, count: number, radius: number, places = count, turns = 1): Form => joined(...listed(count, (_, index) => drifting(form, (share) => {
  const [x, y, z] = around(radius, index / places + (turns * share) / places);
  return [x, z, y];
})));
const tilted = (form: Form, pitch: number, roll = 0): Form => placed(form, { pitch, roll });
const orbit = (count: number, radius: number, places = count, turns = 1): Form => joined(circle([0, 0, 0], radius, 30, 'y'), circling(electron(), count, radius, places, turns));

const lathe = (profile: (up: number) => readonly [high: number, out: number], rings: number, sides: number, move: (up: number, share: number) => Vec3 = () => [0, 0, 0]): Form => {
  const at = (share: number): readonly Vec3[] => listed(rings, (up) => up).flatMap((up) => {
    const [high, out] = profile(up);
    return Array.from({ length: sides }, (_, side): Vec3 => add([out * Math.cos((TURN * (side + up * rings * 0.5)) / sides), high, out * Math.sin((TURN * (side + up * rings * 0.5)) / sides)], move(up, share)));
  });
  const faces = Array.from({ length: rings - 1 }, (_, ring) => ring).flatMap((ring) => Array.from({ length: sides }, (_, side): readonly Face[] => {
    const [a, b, c, d] = [ring * sides + side, ring * sides + ((side + 1) % sides), (ring + 1) * sides + side, (ring + 1) * sides + ((side + 1) % sides)];
    return [[a, c, b], [b, c, d]];
  }).flat());
  const form = withCreases({ frames: [at(0)], faces, lines: [] });
  return { ...form, frames: round(at) };
};
const tongue = (tall: number, wide: number, phase = 0): Form => lathe((up) => [tall * up, wide * Math.sin(Math.PI * Math.min(1, 0.16 + 0.84 * up ** 0.72)) + 0.01], 7, 7, (up, share) => [0.16 * up * up * wave(share + phase - up * 0.4), 0.1 * tall * up * wave(2 * share + phase), 0.12 * up * up * wave(share + phase + 0.3 - up * 0.4)]);

const flame = (tall = 1.5, wide = 0.46): Form => joined(tongue(tall, wide), ...listed(3, (_, index) => placed(tongue(tall * (0.52 + 0.1 * index), wide * 0.5, 0.3 * (index + 1)), { at: [0.72 * wide * Math.cos(index * 2.1 + 0.4), 0, 0.72 * wide * Math.sin(index * 2.1 + 0.4)] })));

const pairPage = (): Form => joined(drifting(atoms([atom('H')], [], FINE), (share) => [-0.72 - 0.05 * wave(share), 0, 0]), drifting(atoms([atom('O')], [], FINE), (share) => [0.62 + 0.05 * wave(share), 0, 0]), strandMoving((share) => [[-0.48 - 0.05 * wave(share), 0, 0], [0.24 + 0.05 * wave(share), 0, 0]]), ...[1, -1].map((side) => drifting(electron(), (share) => [-0.1 + 0.05 * wave(share), side * (0.17 + 0.04 * wave(share + side * 0.2)), 0])));
const shelves = (): Form => joined(...[0.02, -0.92].map((high) => box([2.1, 0.07, 0.6], [0, high, 0])), ...[[-0.55, 0.42, water(0.56)], [0.52, 0.36, atoms([atom('O', [-0.4, 0, 0], 0.7), atom('C', [0, 0, 0], 0.7), atom('O', [0.4, 0, 0], 0.7)], [[0, 1], [1, 2]])], [-0.5, -0.58, pairOf('N', 0.72)], [0.5, -0.58, atoms([atom('S', [0, 0, 0], 0.72)])]].map(([x, y, form], index) => drifting(form as Form, (share) => [x as number, (y as number) + 0.03 * wave(share + index * 0.23), 0])));
const scales = (): Form => {
  const tipAt = (share: number): number => 0.13 * wave(share);
  const end = (side: number, share: number): Vec3 => [side * 0.85 * Math.cos(tipAt(share)), 0.62 + side * 0.85 * Math.sin(tipAt(share)), 0];
  const pan = (side: number, load: Form): Form => joined(drifting(joined(circle([0, -0.78, 0], 0.36, 20, 'y'), ...listed(4, (_, index) => strand([[0, 0, 0], [0.36 * Math.cos((TURN * index) / 3), -0.78, 0.36 * Math.sin((TURN * index) / 3)]])).slice(0, 3)), (share) => end(side, share)), drifting(load, (share) => end(side, share)));
  return joined(strandMoving((share) => [end(-1, share), end(1, share)]), strand([[0, 0.72, 0], [0, -0.72, 0]]), circle([0, -0.72, 0], 0.4, 20, 'y'), pan(-1, atoms([atom('O', [0, -0.56, 0], 0.72)])), pan(1, atoms([atom('H', [-0.15, -0.64, 0], 0.62), atom('H', [0.15, -0.64, 0], 0.62)])));
};

const placedBy = (roll: number) => placing({ roll });
const joining = (): Form => {
  const ends = [0.12, 0.38].map((share) => around(1, 0.5 + share));
  const far = (share: number): number => between(1.15, 0.72, nearing(share));
  return joined(atoms([atom('O')], [], FINE), ...ends.map((end) => joined(drifting(atoms([atom('H')], [], FINE), (share) => scale(end, far(share))), strandMoving((share) => [scale(end, 0.38), scale(end, between(0.38, far(share) - SIZES.H, nearing(share) ** 3))]))));
};
const swapping = (): Form => {
  const turned = moving(atoms([atom('O', [0.52, 0, 0], 0.8), atom('C', [0, 0, 0], 0.7), atom('N', [-0.52, 0, 0], 0.8)], [[0, 1], [1, 2]]), (share) => placedBy(-Math.PI * nearing(share / 2)));
  const arc = (from: number): Form => joined(strand(listed(14, (share) => around(1.05, from + 0.34 * share))), strand([around(0.93, from + 0.31), around(1.05, from + 0.36), around(1.17, from + 0.31)]));
  return joined(turned, moving(joined(arc(0.02), arc(0.52)), (share) => placedBy(Math.PI * share)));
};
const scattering = (): Form => joined(circle([0, 0, 0], 0.2, 18), ...listed(9, (_, index) => travelling(atoms([atom((['O', 'H', 'N'] as const)[index % 3]!, [0, 0, 0], 0.56)]), (along) => scale(around(1, index / 9 + 0.03, 0.5 * wave(index * 0.37)), 0.24 + 0.86 * along), (index * 5) / 12 % 1)));
const cross = (): Form => joined(...[1, -1].map((side) => placed(box([1.9, 0.17, 0.17]), { roll: (side * Math.PI) / 4 })));
const adding = (): Form => {
  const at = (share: number): Vec3 => [between(0.95, 0.62, nearing(share)), between(0.85, 0.5, nearing(share)), 0];
  return joined(atoms([atom('O'), atom('H', [-0.72, -0.34, 0])], [[0, 1]], FINE), drifting(atoms([atom('H')], [], FINE), at), box([0.42, 0.09, 0.09], [0.62, -0.52, 0]), box([0.09, 0.42, 0.09], [0.62, -0.52, 0]));
};
const stone = (salt: number, corners: number, size: number): Form => {
  const form = rock('boulder', salt, corners);
  const { low, high, middle } = bounds(form);
  const wide = Math.max(...high.map((value, axis) => value - low[axis]!));
  return moved(form, (point) => point.map((value, axis) => ((value - middle[axis]!) * 2 * size) / wide) as unknown as Vec3);
};
const breaking = (): Form => joined(...[1, -1].map((side) => drifting(placed(stone(side > 0 ? 0 : 1, 70, 0.52), { turn: side }), (share) => [side * between(0.46, 0.72, nearing(share)), side * 0.08, 0])), ...listed(8, (_, index) => travelling(electron([0, 0, 0], 0.08), (along) => scale(around(1, index / 8 + 0.06, 0.4 * wave(index * 0.31)), 0.2 + 0.95 * along), ((index * 5) % 12) / 12)));
const parting = (): Form => {
  const far = (share: number): number => between(0.52, 0.86, nearing(share));
  return joined(drifting(atoms([atom('O')], [], FINE), (share) => [-far(share), 0, 0]), drifting(atoms([atom('C')], [], FINE), (share) => [far(share), 0, 0]), strandMoving((share) => [[-far(share) + 0.38, 0, 0], [-far(share) + 0.38 + 0.13, 0.05, 0]]), strandMoving((share) => [[far(share) - 0.33, 0, 0], [far(share) - 0.33 - 0.13, -0.05, 0]]), ...[1, -1].map((side) => strand([[0.06, side * 0.3, 0], [-0.05, side * 0.42, 0], [0.05, side * 0.54, 0]])));
};
const bowl = (high = -0.35, wide = 0.95): Form => lathe((up) => [high - 0.6 * wide * Math.cos((Math.PI / 2) * up), Math.max(0.12, wide * Math.sin((Math.PI / 2) * up))], 4, 12);
const pouring = (): Form => joined(bowl(), ...listed(3, (_, index) => travelling(water(0.42), (along) => [0.12 * wave(index * 0.3), between(1.15, -0.45, along), 0], index / 3)));
const ringOf = (kinds: readonly Kind[], radius: number, size = 1, splits = FLAT): Form => atoms(kinds.map((kind, index) => atom(kind, around(radius, index / kinds.length + 0.25), size)), kinds.map((_, index): Line => [index, (index + 1) % kinds.length]), splits);
const held = (): Form => joined(moving(ringOf(['C', 'O', 'C', 'N', 'C'], 0.68, 0.72), (share) => (point) => scale(point, 1 + 0.03 * wave(share))), circle([0, 0, 0], 1.12, 40));
const straying = (): Form => joined(...([water(0.62), pairOf('N', 0.6), atoms([atom('S', [0, 0, 0], 0.7)]), pairOf('O', 0.5)] as const).map((form, index) => drifting(placed(form, { roll: index * 1.3 }), (share) => add(around(0.72, index / 4 + 0.1), [0.14 * wave(share + index * 0.29), 0.14 * wave(share + index * 0.41 + 0.2), 0.16 * wave(share + index * 0.17)]))));
const shard = (tall: number, wide: number): Form => lathe((up) => [tall * [0, 0.72, 1][Math.round(up * 2)]!, [wide, wide * 0.86, 0.01][Math.round(up * 2)]!], 3, 6);
const iceRock = (): Form => joined(...listed(7, (_, index) => {
  const [turn, lean] = [(TURN * index) / 6, index === 6 ? 0 : 0.75];
  const form = shard(index === 6 ? 1.5 : 0.85 + 0.35 * loose(index), index === 6 ? 0.34 : 0.24);
  return placed(placed(form, { pitch: lean }), { turn });
}));
const ironRock = (): Form => joined(stone(2, 150, 1), ...listed(5, (_, index) => placed(circle([0, 0, 0.9], 0.13 + 0.12 * loose(index, 3), 9), { turn: index * 1.26, pitch: 0.7 * (loose(index, 1) - 0.5) })));
const being = (tall: number): Form => standing(standingStill(tall > 0.6 ? 260 : 120), tall);
const besideBeing = (size: number, tall: number): Form => {
  const boulder = standing(stone(0, 90, 1), 1.7 * size);
  const out = 0.42 * tall + size;
  return joined(drifting(being(tall), () => [-out * 0.5 - 0.1, 0, 0.1]), moved(boulder, ([x, y, z]) => [x + out * 0.5 + 0.12, y, z]), strand([[-out * 0.5 - 0.6 * tall - 0.14, 0, 0], [out * 0.5 + size + 0.3, 0, 0]]));
};
const cluster = (count: number, at: Vec3, size = 0.13): readonly Ball[] => listed(count, (_, index) => ({ at: add(at, count === 1 ? [0, 0, 0] : scale(around(1, index * 0.382, 0.5 * wave(index * 0.31)), 0.13 * Math.sqrt(index + 0.6))), size }));
const steps = (): Form => joined(...[1, 4, 9].map((count, step) => {
  const at: Vec3 = [-0.85 + 0.82 * step, -0.42 + 0.42 * step, 0];
  return joined(drifting(atoms(cluster(count, [0, 0, 0])), (share) => add(at, [0, 0.04 * wave(share + step * 0.2), 0])), box([0.66, 0.06, 0.5], [at[0], at[1] - 0.36 - 0.05 * step, 0]));
}));
const heating = (): Form => joined(flame(1.15, 0.42), drifting(atoms([atom('H')], [], FINE), (share) => [0.1 * wave(2 * share), 1.5 + 0.16 * wave(3 * share), 0.05 * wave(share)]));
const crate = (): Form => joined(...listed(4, (_, index) => box(index % 2 ? [0.05, 0.72, 1.3] : [1.3, 0.72, 0.05], index % 2 ? [index === 1 ? 0.65 : -0.65, -0.35, 0] : [0, -0.35, index ? 0.65 : -0.65])), ...listed(5, (_, index) => drifting(atoms([atom((['O', 'H', 'N', 'C', 'S'] as const)[index]!, [0, 0, 0], 0.8)]), (share) => [0.36 * Math.cos(index * 1.26), 0.08 + 0.05 * wave(share + index * 0.2), 0.36 * Math.sin(index * 1.26)])), travelling(stone(1, 30, 0.2), (along) => [between(0.9, 0, along), between(1.2, 0.2, along), 0]));

const spring = (): Form => {
  const far = (share: number): number => 0.78 + 0.13 * wave(share);
  return joined(drifting(atoms([atom('O')], [], FINE), (share) => [-far(share), 0, 0]), drifting(atoms([atom('H')], [], FINE), (share) => [far(share), 0, 0]), strandMoving((share) => listed(49, (along): Vec3 => [between(-far(share) + 0.38, far(share) - 0.24, along), 0.14 * Math.sin(TURN * 5 * along), 0.14 * (Math.cos(TURN * 5 * along) - 1) + 0.14])));
};
const bending = (): Form => {
  const open = (share: number): number => 0.145 + 0.018 * wave(share);
  const heart: Vec3 = [0, 0.5, 0];
  const end = (side: number, share: number): Vec3 => add(heart, around(1.15, 0.75 + side * open(share)));
  return joined(atoms([atom('O', heart)], [], FINE), ...[1, -1].map((side) => joined(drifting(atoms([atom('H')], [], FINE), (share) => end(side, share)), strandMoving((share) => [heart, end(side, share)]))), strandMoving((share) => listed(13, (along) => add(heart, around(0.68, 0.75 + (2 * along - 1) * open(share))))));
};
const leaning = (): Form => joined(atoms([atom('H', [-0.72, 0.1, 0]), atom('O', [0.55, 0.1, 0], 1.25)], [[0, 1]], FINE), ...[1, -1].map((side) => travelling(electron([0, 0, 0], 0.08), (along) => [between(-0.5, 0.16, along), 0.1 + side * 0.24, 0], side > 0 ? 0 : 0.5)), arrow([-0.7, -0.66, 0], [0.62, -0.66, 0], 0.17));
const weighing = (): Form => {
  const press = (share: number): Vec3 => [0, 0.035 * wave(share), 0];
  return joined(lathe((up) => [between(-0.9, -0.2, up), between(0.8, 0.52, up)], 2, 4), circle([0, -0.55, 0.57], 0.2, 18), strandMoving((share) => [[0, -0.55, 0.57], add([0, -0.55, 0.57], around(0.17, 0.25 - 0.08 * wave(share)))]), drifting(joined(box([1.5, 0.08, 1], [0, -0.02, 0]), atoms([atom('C', [-0.42, 0.3, 0], 0.85), atom('O', [0.02, 0.34, 0], 0.85), atom('H', [0.45, 0.24, 0], 0.85), atom('S', [-0.18, 0.86, 0], 0.8)])), press));
};
const onFeather = (): Form => {
  const sunk = (share: number): Vec3 => [0, 0.1 * wave(share), 0];
  const spine = (along: number): Vec3 => [between(-1.1, 1.1, along), 0.3 * (2 * along - 1) ** 2, 0];
  return drifting(joined(atoms([atom('H', [0, 0.28, 0], 1.15)], [], FINE), strand(listed(18, spine)), ...listed(21, (along) => {
    const wide = 0.4 * Math.sin(Math.PI * between(0.08, 0.96, along)) ** 0.6;
    return [1, -1].map((side) => strand([spine(along), add(spine(Math.min(1, along + 0.09)), [0, 0.04, side * wide])]));
  }).flat()), sunk);
};
const melting = (): Form => joined(box([0.95, 0.95, 0.95], [0, 0.2, 0]), circle([0, -0.75, 0], 0.95, 26, 'y'), circle([0, -0.75, 0], 0.68, 22, 'y'), ...listed(5, (_, index) => travelling(electron([0, 0, 0], 0.09), (along) => [0.52 * Math.cos(index * 1.3 + 0.6), between(-0.1, -0.78, along ** 1.5), 0.52 * Math.sin(index * 1.3 + 0.6)], ((index * 5) % 12) / 12)));
const boiling = (): Form => joined(bowl(-0.05, 1), ...listed(7, (_, index) => travelling(atoms([{ at: [0, 0, 0], size: 0.07 + 0.05 * loose(index) }]), (along) => [0.5 * Math.cos(index * 2.4) * Math.sqrt(loose(index, 2)), between(-0.45, 0.35, along), 0.5 * Math.sin(index * 2.4) * Math.sqrt(loose(index, 2))], ((index * 5) % 12) / 12)), ...[-0.4, 0, 0.4].map((x, index) => strandMoving((share) => listed(12, (along): Vec3 => [x + 0.08 * Math.sin(TURN * (along - share) + index), 0.32 + 0.72 * along, 0]))));
const match = (): Form => joined(placed(box([0.1, 1.35, 0.1], [0, -0.68, 0]), { roll: -0.5 }), placed(tongue(1.1, 0.3), { at: [0, -0.02, 0] }));
const warmed = (): Form => joined(globe(0.7, 1), coasts(0.74), ...[0, 6].flatMap((phase) => [0.25, 0.75].map((middle) => spreading([0, 0, 0], 0.82, 1.15, phase, TURN * middle, 1.1))));
const downhill = (): Form => {
  const high = (x: number): number => 0.85 * (1 / (1 + Math.exp(4.4 * (x + 0.12)))) - 0.42;
  const slope = [-0.4, 0.4].map((z) => strand(listed(22, (along): Vec3 => [between(-1.1, 1.1, along), high(between(-1.1, 1.1, along)), z])));
  return joined(...slope, ...listed(12, (along) => strand([-0.4, 0.4].map((z): Vec3 => [between(-1.1, 1.1, along), high(between(-1.1, 1.1, along)), z]))), ...[0, 0.5].map((phase) => travelling(atoms([atom('O', [0, 0, 0], 0.7)]), (along) => [between(-0.95, 0.95, along ** 1.3), high(between(-0.95, 0.95, along ** 1.3)) + 0.29, 0], phase)));
};
const rising = (): Form => joined(flame(0.95, 0.36), ...listed(3, (_, index) => travelling(index === 1 ? water(0.36) : atoms([atom('O', [-0.26, 0, 0], 0.5), atom('C', [0, 0, 0], 0.5), atom('O', [0.26, 0, 0], 0.5)]), (along) => [(index - 1) * between(0.3, 0.72, along), between(0.6, 1.85, along), 0], index / 3)));
const sharing = (): Form => joined(...[-0.46, 0.46].map((x) => joined(circle([x, 0, 0], 0.78, 34), atoms([atom('O', [x * 1.15, 0, 0], 0.7)], [], FINE))), ...[1, -1].map((side) => drifting(electron([0, side * 0.24, 0], 0.11), (share) => [0.06 * wave(share + side * 0.25), 0, 0.06 * wave(share)])));
const pulling = (): Form => joined(atoms([atom('O')], [], FINE), ...listed(10, (_, index) => {
  const toward = normalize(around(1, index / 10, 0.7 * wave(index * 0.37)));
  return joined(travelling(electron([0, 0, 0], 0.08), (along) => scale(toward, between(1.2, 0.46, along)), ((index * 5) % 12) / 12), streak((along) => scale(toward, between(1.25, 0.5, along)), index * 5, 0.3, 3));
}));
const radius = (): Form => joined(atoms([{ at: [0, 0, 0], size: 0.95 }], [], FINE), arrow([0, 0, 0.96], [0.93, 0, 0.96], 0.16), electron([0, 0, 0.96], 0.06));
const measuring = (): Form => {
  const far = (share: number): number => 0.72 + 0.05 * wave(share);
  return joined(drifting(atoms([atom('H')], [], FINE), (share) => [-far(share), 0.2, 0]), drifting(atoms([atom('O')], [], FINE), (share) => [far(share), 0.2, 0]), strandMoving((share) => [[-far(share) + SIZES.H, 0.2, 0], [far(share) - SIZES.O, 0.2, 0]]), strandMoving((share) => [[-far(share), -0.5, 0], [far(share), -0.5, 0]]), ...[1, -1].map((side) => strandMoving((share) => [[side * far(share), -0.34, 0], [side * far(share), -0.66, 0]])));
};
const everyPair = (): Form => {
  const spot = (index: number, share: number): Vec3 => scale(normalize(around(1, index / 7 + 0.02 * wave(share + index * 0.17), 0.7 * wave(index * 0.43))), 0.95 + 0.07 * wave(share + index * 0.3));
  return joined(...listed(7, (_, index) => drifting(atoms([atom((['O', 'H', 'C', 'N'] as const)[index % 4]!, [0, 0, 0], 0.62)]), (share) => spot(index, share))), ...listed(7, (_, index) => listed(7, (__, other) => other).filter((other) => other > index).map((other) => strandMoving((share) => [spot(index, share), spot(other, share)]))).flat());
};
const book = (): Form => {
  const page = (side: number): Form => joined(strand(listed(9, (along): Vec3 => [side * 1.05 * along, -0.62 + 0.14 * Math.sin(Math.PI * along ** 0.7), 0.1])), strand(listed(9, (along): Vec3 => [side * 1.05 * along, 0.72 + 0.14 * Math.sin(Math.PI * along ** 0.7), 0.1])), strand([[side * 1.05, -0.62, 0.1], [side * 1.05, 0.72, 0.1]]));
  const line = (index: number): Form => strandMoving((share) => [[-0.86, 0.56 - 0.2 * index, 0.1], [between(-0.84, -0.18, Math.min(1, Math.max(0, 2.6 * nearing(share) - index * 0.28))), 0.58 - 0.2 * index, 0.1]]);
  return joined(page(1), page(-1), strand([[0, -0.62, 0.1], [0, 0.72, 0.1]]), ...listed(6, (_, index) => line(index)), placed(water(0.46), { at: [0.54, 0.12, 0.2] }));
};
const roughly = (): Form => joined(...listed(3, (_, index) => moving(atoms([{ at: [0, 0, 0], size: 0.72 }]), (share) => (point) => add(placedBy(index * 0.7)(point), [0.13 * wave(share + index * 0.33), 0.13 * wave(share + index * 0.33 + 0.25), 0]))), ...[0.12, -0.16].map((high) => strandMoving((share) => listed(15, (along): Vec3 => [between(-0.42, 0.42, along), high + 0.09 * Math.sin(TURN * along) + 0.02 * wave(share), 0.95]))));
const thermometer = (): Form => {
  const level = (share: number): number => 0.1 + 0.42 * wave(share);
  return joined(strand([...listed(9, (along): Vec3 => add([0, 0.95, 0], around(0.17, 0.5 * along))), ...listed(17, (along): Vec3 => add([0, -0.82, 0], around(0.32, 0.41 + 0.68 * along)))], true), atoms([{ at: [0, -0.82, 0], size: 0.22 }], [], FINE), ...[-0.05, 0.05].map((x) => strandMoving((share) => [[x, -0.6, 0], [x, level(share), 0]])), strandMoving((share) => [[-0.05, level(share), 0], [0.05, level(share), 0]]), ...listed(9, (along, index) => strand([[0.27, between(-0.35, 0.92, along), 0], [index % 2 ? 0.4 : 0.52, between(-0.35, 0.92, along), 0]])));
};

const bursting = (): Form => joined(atoms([atom('N')], [], FINE), ...listed(22, (_, index) => {
  const [high, turn] = [1 - (2 * (index + 0.5)) / 22, index * 2.39996];
  const toward: Vec3 = [Math.sqrt(1 - high * high) * Math.cos(turn), high, Math.sqrt(1 - high * high) * Math.sin(turn)];
  return streak((along) => scale(toward, between(0.4, 1.2, along)), index * 5, 0.5, 2);
}));
const fed = (): Form => joined(flame(1.35, 0.42), ...listed(4, (_, index) => travelling(pairOf('O', 0.4), (along) => [(index % 2 ? 1 : -1) * between(1.15, 0.3, along), between(1.1 - 0.4 * Math.floor(index / 2), 0.35, along), index < 2 ? 0.2 : -0.2], index / 4)));
const mixing = (): Form => joined(sea({ rings: 4, tall: 0.07, level: 0.42 }), circle([0, -0.75, 0], 0.8, 24, 'y'), ...listed(8, (_, index) => strand([[0.98 * Math.cos((TURN * index) / 8), 0.42, 0.98 * Math.sin((TURN * index) / 8)], [0.8 * Math.cos((TURN * index) / 8), -0.75, 0.8 * Math.sin((TURN * index) / 8)]])), ...listed(5, (_, index) => drifting(placed(water(0.3), { roll: index * 1.2 }), (share) => [0.48 * Math.cos(index * 1.26), -0.2 + 0.22 * (index % 2) + 0.06 * wave(share + index * 0.2), 0.48 * Math.sin(index * 1.26)])));
const dangling = (): Form => {
  const end = (share: number): Vec3 => [1.02 + 0.06 * wave(2 * share), 0.42 + 0.22 * wave(share), 0.12 * wave(share + 0.3)];
  return joined(atoms([{ at: [-0.3, -0.1, 0], size: 0.55 }], [], FINE), strandMoving((share) => listed(9, (along): Vec3 => add(scale([0.2, 0.08, 0], 1 - along), add(scale(end(share), along), [0, 0.16 * Math.sin(Math.PI * along), 0])))), drifting(electron([0, 0, 0], 0.16), end));
};
const lattice = (one: number, other: number, gap: number): Form => {
  const spots = listed(27, (_, index) => [index % 3, Math.floor(index / 3) % 3, Math.floor(index / 9)] as const);
  const balls = spots.map(([x, y, z]): Ball => ({ at: [(x - 1) * gap, (y - 1) * gap, (z - 1) * gap], size: (x + y + z) % 2 ? one : other }));
  const edges = spots.flatMap(([x, y, z], index): Line[] => [...(x < 2 ? [[index, index + 1] as const] : []), ...(y < 2 ? [[index, index + 3] as const] : []), ...(z < 2 ? [[index, index + 9] as const] : [])]);
  return atoms(balls, edges);
};
const breathing = (form: Form): Form => moving(form, (share) => (point) => scale(point, 1 + 0.03 * wave(share)));
const metal = (): Form => joined(lattice(0.17, 0.17, 0.62), ...listed(7, (_, index) => drifting(electron([0, 0, 0], 0.07), (share) => [0.85 * wave(share + index * 0.29), 0.31 * (index % 3) - 0.31 + 0.1 * wave(share * 2 + index * 0.4), 0.8 * wave(share + index * 0.17 + 0.25)])));
const decaying = (): Form => joined(...listed(13, (_, index) => {
  const [high, turn] = [1 - (2 * (index + 0.5)) / 13, index * 2.39996];
  const at: Vec3 = [0.4 * Math.sqrt(1 - high * high) * Math.cos(turn), 0.4 * high, 0.4 * Math.sqrt(1 - high * high) * Math.sin(turn)];
  return drifting(atoms([{ at, size: 0.17 }]), (share) => [0.015 * wave(share + index * 0.3), 0.015 * wave(share + index * 0.7), 0]);
}), ...listed(4, (_, index) => travelling(electron([0, 0, 0], 0.11), (along) => scale(around(1, index / 4 + 0.11, 0.3), between(0.5, 1.2, along)), index / 4)));

const TURNS = { sways: false, pitch: 0.28 } as const;

export const LABORATORY_PICTURES: Readonly<Record<SignName, () => LinePicture>> = {
  molecule: () => picture(water(1, FINE), { ...TURNS, pitch: 0.24 }),
  atoms: () => picture(joined(atoms([atom('O', [0, 0, 0], 0.8)], [], FINE), tilted(orbit(2, 0.62), 0.9), tilted(orbit(6, 1.1), 0.35, 0.3)), { pitch: 0.4 }),
  pairs: () => picture(pairPage()),
  shelf: () => picture(shelves(), { pitch: 0.24 }),
  method: () => picture(scales(), { seconds: 6 }),
  make: () => picture(joining(), { seconds: 3.6 }),
  rearrange: () => picture(swapping(), { seconds: 7 }),
  empty: () => picture(scattering(), { seconds: 4.4 }),
  close: () => picture(cross()),
  add: () => picture(adding(), { seconds: 4 }),
  break: () => picture(breaking(), { seconds: 3.6 }),
  apart: () => picture(parting(), { seconds: 4 }),
  pour: () => picture(pouring(), { seconds: 4.2, pitch: 0.4 }),
  whole: () => picture(held(), { seconds: 3.6 }),
  free: () => picture(straying(), { seconds: 8 }),
  stone: () => picture(stone(0, 170, 1), TURNS),
  ice: () => picture(iceRock(), { ...TURNS, pitch: 0.4 }),
  iron: () => picture(ironRock(), TURNS),
  'rock-1': () => picture(besideBeing(0.36, 1.5), { pitch: 0.08 }),
  'rock-10': () => picture(besideBeing(0.8, 0.62), { pitch: 0.08 }),
  'rock-100': () => picture(besideBeing(1, 0.26), { pitch: 0.08 }),
  'rock-1000': () => picture(besideBeing(1.1, 0.1), { pitch: 0.08 }),
  scoop: () => picture(steps(), { seconds: 3.6 }),
  heat: () => picture(heating(), { seconds: 2.6 }),
  hold: () => picture(crate(), { ...TURNS, pitch: 0.5, seconds: 6 }),
  holds: () => picture(spring(), { seconds: 3 }),
  bend: () => picture(bending(), { seconds: 3.4 }),
  lean: () => picture(leaning(), { seconds: 4 }),
  weighs: () => picture(weighing(), { seconds: 3 }),
  oneWeighs: () => picture(onFeather(), { pitch: 0.45 }),
  burning: () => picture(flame(), { ...TURNS, seconds: 2.4 }),
  melts: () => picture(melting(), { ...TURNS, pitch: 0.4, seconds: 3.4 }),
  boils: () => picture(boiling(), { ...TURNS, seconds: 3 }),
  ignites: () => picture(match(), { seconds: 2.4 }),
  warming: () => picture(warmed(), { seconds: 5 }),
  falls: () => picture(downhill(), { pitch: 0.42, seconds: 4 }),
  ash: () => picture(rising(), { seconds: 5 }),
  outer: () => picture(joined(atoms([atom('O', [0, 0, 0], 0.9)], [], FINE), tilted(orbit(6, 1.05), 0.75, 0.2)), { pitch: 0.3 }),
  share: () => picture(sharing(), { seconds: 3 }),
  pull: () => picture(pulling(), { seconds: 4 }),
  radius: () => picture(radius()),
  length: () => picture(measuring(), { seconds: 3 }),
  computed: () => picture(everyPair(), TURNS),
  named: () => picture(book(), { seconds: 8, pitch: 0.35 }),
  approximated: () => picture(roughly(), { seconds: 5 }),
  measured: () => picture(thermometer(), { seconds: 6 }),
  fuel: () => picture(flame(), { ...TURNS, seconds: 2.4 }),
  bursts: () => picture(bursting(), { seconds: 2.8 }),
  feedsFire: () => picture(fed(), { seconds: 3.6 }),
  mixesWithWater: () => picture(mixing(), { pitch: 0.4, seconds: 5 }),
  openBond: () => picture(dangling(), { seconds: 2.4 }),
  salt: () => picture(breathing(lattice(0.26, 0.17, 0.72)), TURNS),
  metal: () => picture(metal(), TURNS),
  decays: () => picture(decaying(), TURNS),
};
