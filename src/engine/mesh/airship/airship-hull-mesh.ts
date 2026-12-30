/** @central The great shapes of an airship, drawn from the same measures that stop the feet: the shell of the hull, the pods that hold the gondola, the fins, the ring of the tail, the propellers, the glass of the gondola as it looks from afar, the promenades along the flanks and the skeleton of girders with its bracing wires, which stays bare over the halls and ends where a promenade runs. Every outer shape can be asked for coarser: `fineness` is the share of its cells that is left. */
import { sub, type Vec3 } from '../../math/vec3.ts';
import { type AirshipWish, axisAt, finAt, foilAt, hullAt, hullSideAt, liftPlan, POD_NAMES, podSpot } from '../../world/airship/index.ts';
import { type Brush, flat, grid, rod, smoothGrid, turnedBody } from './airship-shapes.ts';

export const HULL_MESH = { hull: [240, 128], fin: [56, 40], pod: [128, 32], loop: [160, 24], blade: [20, 14], spinner: 40, duct: [72, 16], least: 6, promenadeEvery: 24, lampEvery: 8 } as const;

const TURN = 2 * Math.PI;
const SIDES = [-1, 1] as const;
const H = HULL_MESH;
const brushOf = (finish: Brush['finish'], dice = 0): Brush => ({ data: [], finish, dice });
const laid = ({ data }: Pick<Brush, 'data'>): Float32Array<ArrayBuffer> => new Float32Array(data);
const cellsAt = ([across, down]: readonly [number, number], fineness: number): readonly [number, number] => [Math.max(H.least, Math.round(across * fineness)), Math.max(H.least, Math.round(down * fineness))];

export function hullMesh(wish: AirshipWish, fineness = 1): Float32Array<ArrayBuffer> {
  const brush = brushOf('hull');
  const { nose, tail } = wish.hull;
  const along = (u: number): number => tail + (nose - tail) * (u < 0.5 ? (2 * u) ** 1.7 / 2 : 1 - (2 * (1 - u)) ** 1.7 / 2);
  smoothGrid(brush, cellsAt(H.hull, fineness), (u, v) => {
    const x = along(u);
    const { axis, over, aside } = hullAt(wish, x);
    return [x, axis + Math.sin(v * TURN) * over, Math.cos(v * TURN) * aside];
  }, (u, v) => [along(u), v], ([x, y, z]) => [x > nose - 1 ? 1 : x < tail + 1 ? -1 : 0, y - axisAt(wish, x), z]);
  return laid(brush);
}

export function podMesh(wish: AirshipWish, fineness = 1): Float32Array<ArrayBuffer> {
  const brush = brushOf('hull');
  const { middle, shapes } = wish.pods;
  for (const name of POD_NAMES) smoothGrid(brush, cellsAt(H.pod, fineness), (u, v) => podSpot(wish, name, u * TURN, v * Math.PI), (u, v) => [middle + 500 * Math.cos(u * TURN), v], ([x, y, z], _u, v) => [(x - middle) * 0.01, v < 0.3 ? -100 : v > 0.7 ? 100 : y - shapes[name].rim, z * 0.1]);
  return laid(brush);
}

export function finMesh(wish: AirshipWish, fineness = 1): Float32Array<ArrayBuffer> {
  const brush = brushOf('blade');
  const { tip: [, tipAside], from } = wish.fins;
  const shareAt = (u: number): number => 0.9995 * (1 - (1 - u) ** 2);
  for (const side of SIDES) smoothGrid(brush, cellsAt(H.fin, fineness), (u, v) => {
    const share = shareAt(u);
    const { lead, long, middle, thick } = finAt(wish, share);
    const along = 0.5 - 0.5 * Math.cos(v * TURN);
    return [lead - long * along, middle + Math.sign(Math.sin(v * TURN)) * thick * foilAt(along), side * (from + (tipAside - from) * share)];
  }, (u, v) => [u, v], ([x, y], u, v) => {
    const { lead, long, middle } = finAt(wish, shareAt(u));
    return v % 0.5 === 0 ? [x - lead + long / 2, 0, 0] : [0, y - middle, 0];
  });
  return laid(brush);
}

export function loopMesh(wish: AirshipWish, fineness = 1): Float32Array<ArrayBuffer> {
  const brush = brushOf('blade');
  const { loop: { at, over, tall, aside, leans, chord, thick }, rotor } = wish.tail;
  const axis = axisAt(wish, wish.hull.tail);
  const [cos, sin] = [Math.cos(leans), Math.sin(leans)];
  const leant = (x: number, y: number, z: number): Vec3 => [at + x * cos - y * sin, axis + over + x * sin + y * cos, z];
  const spot = (u: number, v: number, fills: number): Vec3 => {
    const [round, section] = [u * TURN, v * TURN];
    const swell = (1 + 0.55 * Math.max(0, -Math.cos(round)) ** 3) * fills;
    const out = 1 + (Math.sin(section) * thick * swell) / tall;
    return leant(Math.cos(section) * chord * swell, Math.cos(round) * tall * out, Math.sin(round) * aside * out);
  };
  smoothGrid(brush, cellsAt(H.loop, fineness), (u, v) => spot(u, v, 1), (u, v) => [u, v], (from, u, v) => sub(from, spot(u, v, 0)));
  const centre = leant(0, 0, 0);
  const inner = { ...brush, finish: 'gilt' as const };
  for (let index = 0; index < 5; index++) {
    const round = (index / 5) * TURN + 0.3;
    rod(inner, leant(16, 0, 0), leant(0, Math.cos(round) * tall, Math.sin(round) * aside), 2.2, 10);
  }
  turnedBody(brush, [centre[0], centre[1] - rotor.radius * 0.09, centre[2]], [[0, 0], [9, 2], [12, 10], [9, 18], [0, 20]], Math.max(12, Math.round(H.spinner * fineness)));
  return laid(brush);
}

export function propellerMesh(radius: number, blades: number, fineness = 1): Float32Array<ArrayBuffer> {
  const brush = brushOf('blade');
  const hub = radius * 0.1;
  for (let blade = 0; blade < blades; blade++) {
    const turn = (blade / blades) * TURN;
    const spot = (u: number, v: number, fills: number): Vec3 => {
      const reach = hub * 0.6 + (radius - hub * 0.6) * u;
      const soft = Math.sqrt(1 - Math.min(u, 0.9995) ** 8);
      const wide = -radius * 0.15 * Math.sin(Math.PI * (0.16 + 0.8 * u)) * soft * Math.cos(v * TURN) * fills;
      const thick = radius * 0.022 * (1 - 0.7 * u) * soft * Math.sin(v * TURN) * fills;
      const twist = 1.1 - 0.75 * u;
      const angle = turn + (wide * Math.cos(twist) - thick * Math.sin(twist)) / Math.max(reach, hub) + 0.25 * u * u;
      return [wide * Math.sin(twist) + thick * Math.cos(twist), Math.cos(angle) * reach, Math.sin(angle) * reach];
    };
    smoothGrid(brush, cellsAt(H.blade, fineness), (u, v) => spot(u, v, 1), (u, v) => [u, v], (at, u, v) => sub(at, spot(u, v, 0)));
  }
  grid({ ...brush, finish: 'gilt' }, cellsAt([32, 10], fineness), (u, v) => {
    const angle = u * TURN;
    const [out, along] = [Math.sin(v * Math.PI) * hub, Math.cos(v * Math.PI) * hub * 1.8];
    return { at: [along, Math.cos(angle) * out, Math.sin(angle) * out], normal: [Math.cos(v * Math.PI), Math.cos(angle) * Math.sin(v * Math.PI), Math.sin(angle) * Math.sin(v * Math.PI)], on: [u, v] };
  });
  return laid(brush);
}

export function cabinMesh(wish: AirshipWish): Float32Array<ArrayBuffer> {
  const [pane, gilt] = [brushOf('glass'), brushOf('gilt')];
  const { bay, storey, halls: { arcade: { floor, bays: [first, last] } }, gondola: { sides: [low, high] } } = wish;
  const [back, front] = [first * bay, (last + 1) * bay];
  const stops = Array.from({ length: last - first + 2 }, (_, index) => back + index * bay);
  for (const side of SIDES) for (const [index, to] of stops.slice(1).entries()) flat(pane, [[stops[index]!, floor, side * low], [to, floor, side * low], [to, floor + storey, side * high], [stops[index]!, floor + storey, side * high]], [0, 0, side]);
  for (const [x, faces] of [[back, -1], [front, 1]] as const) flat(pane, [[x, floor, -low], [x, floor, low], [x, floor + storey, high], [x, floor + storey, -high]], [faces, 0, 0]);
  for (const side of SIDES) for (const x of stops) rod(gilt, [x, floor, side * (low + 0.4)], [x, floor + storey, side * (high + 0.4)], 0.6, 6);
  return laid({ data: pane.data.concat(gilt.data) });
}

export function ductMesh(radius: number, fineness = 1): Float32Array<ArrayBuffer> {
  const brush = brushOf('blade');
  const reach = radius * 1.08;
  smoothGrid(brush, cellsAt(H.duct, fineness), (u, v) => {
    const [round, section] = [u * TURN, v * TURN];
    const out = reach + Math.sin(section) * radius * 0.09;
    return [Math.cos(section) * radius * 0.42, Math.cos(round) * out, Math.sin(round) * out];
  }, (u, v) => [u, v], ([x, y, z], u) => [x, y - Math.cos(u * TURN) * reach, z - Math.sin(u * TURN) * reach]);
  for (const side of SIDES) rod({ ...brush, finish: 'gilt' }, [-radius * 0.2, side * reach, 0], [-radius * 0.2, 0, 0], radius * 0.035, 6);
  return laid(brush);
}

export function skeletonMesh(wish: AirshipWish): Float32Array<ArrayBuffer> {
  const { every, deep, inset, spars, wires, between: [from, to] } = wish.skeleton;
  const lattice = brushOf('lattice');
  const wire: Brush = { ...lattice, finish: 'gilt' };
  const spot = (x: number, v: number, sunk: number): Vec3 => {
    const { axis, over, aside } = hullAt(wish, x);
    return [x, axis + Math.sin(v * TURN) * Math.max(0, over - sunk), Math.cos(v * TURN) * Math.max(0, aside - sunk)];
  };
  const { floor } = wish.halls.terrace;
  const { roof, slab, between } = wish.promenade;
  const meetsWalk = (x: number, v: number): boolean => {
    const y = spot(x, v, inset)[1];
    return x > between[0] - every && x < between[1] + every && y > floor - slab - 1 && y < floor + roof + slab + 1;
  };
  const [liftX, liftZ] = liftPlan(wish).at;
  const meetsLift = (a: number, b: number, here: number, next: number): boolean => {
    const [one, other] = [spot(liftX, here, inset), spot(liftX, next, inset)];
    return a < liftX && b > liftX && one[1] < 0 && (one[2] - liftZ) * (other[2] - liftZ) < 0;
  };
  const frames = Array.from({ length: Math.floor((to - from) / every) + 1 }, (_, index) => from + index * every);
  const round = spars * 2;
  frames.forEach((x) => {
    const { aside } = hullAt(wish, x);
    for (let piece = 0; piece < round; piece++) {
      if (meetsWalk(x, piece / round) || meetsWalk(x, (piece + 1) / round)) continue;
      const turnAt = (u: number): number => (piece + u) / round;
      for (const side of SIDES) grid(lattice, [1, 1], (u, v) => ({ at: spot(x + side * 1.1, turnAt(u), inset + v * deep), normal: [side, 0, 0], on: [(turnAt(u) * TURN * aside) / deep, v] }));
      for (const v of [0, 1]) grid(lattice, [1, 1], (u, w) => ({ at: spot(x + (2 * w - 1) * 1.7, turnAt(u), inset + v * deep), normal: [0, (v === 0 ? 1 : -1) * Math.sin(turnAt(u) * TURN), (v === 0 ? 1 : -1) * Math.cos(turnAt(u) * TURN)], on: [0, 0] }));
    }
  });
  for (let index = 0; index + 1 < frames.length; index++) {
    const [a, b] = [frames[index]!, frames[index + 1]!];
    for (let spar = 0; spar < spars; spar++) {
      const [here, next] = [(spar + 0.5) / spars, (spar + 1.5) / spars];
      if (meetsWalk(a, here) || meetsWalk(b, here)) continue;
      const [inner, outer] = [inset + deep * 0.62, inset];
      const normal: Vec3 = [0, -Math.cos(here * TURN), Math.sin(here * TURN)];
      grid(lattice, [2, 1], (u, v) => ({ at: spot(a + (b - a) * u, here, outer + (inner - outer) * v), normal, on: [(u * every) / (deep * 0.62), v] }));
      if (meetsWalk(a, next) || meetsWalk(b, next) || meetsLift(a, b, here, next)) continue;
      rod(wire, spot(a, here, inset + deep * 0.5), spot(b, next, inset + deep * 0.5), wires, 3);
      rod(wire, spot(b, here, inset + deep * 0.5), spot(a, next, inset + deep * 0.5), wires, 3);
    }
  }
  return laid(lattice);
}

export function promenadeMesh(wish: AirshipWish): Float32Array<ArrayBuffer> {
  const { wide, off, parapet: [thick, tall], roof, slab, between: [from, to], bridges, bridgeHalf } = wish.promenade;
  const { floor } = wish.halls.terrace;
  const [smooth, paved, light] = [brushOf('smooth'), brushOf('floor'), brushOf('strip')];
  const gaps = bridges.flatMap((x) => [x - bridgeHalf, x + bridgeHalf]);
  const stops = [...Array.from({ length: Math.ceil((to - from) / H.promenadeEvery) + 1 }, (_, index) => Math.min(to, from + index * H.promenadeEvery)), ...gaps].toSorted((one, other) => one - other);
  const edge = (x: number, past: number, side: number): number => side * (hullSideAt(wish, x, floor) - off - past);
  for (const side of SIDES) for (let index = 0; index + 1 < stops.length; index++) {
    const [a, b] = [stops[index]!, stops[index + 1]!];
    if (b - a < 0.01) continue;
    const isOpen = bridges.some((x) => Math.abs((a + b) / 2 - x) < bridgeHalf);
    const band = (brush: Brush, y: number, inner: number, outer: number, up: number): void => flat(brush, [[a, y, edge(a, inner, side)], [b, y, edge(b, inner, side)], [b, y, edge(b, outer, side)], [a, y, edge(a, outer, side)]], [0, up, 0]);
    const wall = (brush: Brush, past: number, low: number, top: number, out: number): void => flat(brush, [[a, low, edge(a, past, side)], [b, low, edge(b, past, side)], [b, top, edge(b, past, side)], [a, top, edge(a, past, side)]], [0, 0, out * side]);
    const parapet = isOpen ? 0 : tall;
    band(paved, floor, -off, wide - thick, 1);
    band(smooth, floor + parapet, wide - thick, wide, 1);
    band(smooth, floor - slab, -off, wide, -1);
    wall(smooth, wide, floor - slab, floor + parapet, -1);
    if (!isOpen) wall(smooth, wide - thick, floor, floor + tall, 1);
    band(smooth, floor + roof, -off, wide, -1);
    band(smooth, floor + roof + slab, -off, wide, 1);
    wall(smooth, wide, floor + roof, floor + roof + slab, -1);
    band(light, floor + roof - 0.3, 6, 7.6, -1);
    for (let lamp = Math.ceil(a / H.lampEvery) * H.lampEvery; lamp < b; lamp += H.lampEvery) flat(light, [[lamp, floor + 0.1, edge(lamp, 1.6, side)], [lamp + 5, floor + 0.1, edge(lamp + 5, 1.6, side)], [lamp + 5, floor + 0.7, edge(lamp + 5, 1.6, side)], [lamp, floor + 0.7, edge(lamp, 1.6, side)]], [0, 0, -side]);
  }
  return laid({ data: smooth.data.concat(paved.data, light.data) });
}

export function noseMesh(wish: AirshipWish): Float32Array<ArrayBuffer> {
  const brush = brushOf('gilt');
  const { nose } = wish.windows;
  for (const [step, deep] of [[0, 2.2], [9, 1.4], [16, 1]] as const) {
    const { axis, over, aside } = hullAt(wish, nose - step);
    smoothGrid(brush, [72, 8], (u, v) => {
      const [round, section] = [u * TURN, v * TURN];
      const sunk = 1.5 + deep + Math.sin(section) * deep;
      return [nose - step + Math.cos(section) * deep, axis + Math.sin(round) * (over - sunk), Math.cos(round) * (aside - sunk)];
    }, (u, v) => [u, v], (at) => at);
  }
  return laid(brush);
}
