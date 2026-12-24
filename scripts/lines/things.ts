/** @central The things that stand, float and fly in the world as low-poly forms, each made from the shapes the world builds it from: ships from their prisms, boats, gates and lamps from their lofts, rocks and sanctuaries from their meshes, trees from their skeletons, medusas and butterflies from the formulas they are drawn with. */
import { rotateByQuaternion } from '../../src/engine/math/dual-quaternion.ts';
import { add, cross, dot, normalize, scale, sub, type Vec3 } from '../../src/engine/math/vec3.ts';
import { skeletonOf } from '../../src/engine/mesh/forest/tree-skeleton.ts';
import { rockSurface } from '../../src/engine/mesh/rock-surface.ts';
import { BOAT_DETAIL, BOAT_VERTEX_FLOATS, oarMesh, rowboatMesh } from '../../src/engine/mesh/rowboat-mesh.ts';
import { loftSurface, stitchedRings } from '../../src/engine/mesh/solid-mesh.ts';
import { NIGHTWING_LOOK } from '../../src/engine/gpu/shaders/nightwing.wgsl.ts';
import { MEDUSA_SHAPE as BELL } from '../../src/engine/gpu/shaders/medusa-body.wgsl.ts';
import { GREAT_PIECES } from '../../src/engine/world/great-ship.ts';
import { GLOW_TREE, treeFlow } from '../../src/engine/world/glow-tree.ts';
import type { GardenPart } from '../../src/engine/world/garden-part.ts';
import { GARDEN_FURNITURE, type GardenObjectKind } from '../../src/engine/world/garden-objects.ts';
import { MEDUSA_KINDS, squeezeAt } from '../../src/engine/world/medusa.ts';
import { PORTAL } from '../../src/engine/world/portal.ts';
import { type Prism, prismChain, prismEnd } from '../../src/engine/world/prism.ts';
import { type RockKind, rockModel } from '../../src/engine/world/rock-shapes.ts';
import { barRods, clothPoint, CREASES, type Fan, GLIDER, restRods, ribPoint, wingAt } from '../../src/engine/world/glider.ts';
import { OAR } from '../../src/engine/world/rowboat.ts';
import { CACTI, PILLARS } from '../../src/engine/world/sand-landmarks.ts';
import { diceOf, floorAt, type WallRing, wallTop } from '../../src/engine/world/sanctuary-plan.ts';
import { sanctuariesOf } from '../../src/engine/world/sanctuary-site.ts';
import { CANNON, SHIP, SHIP_BREAKS, type ShipBreak } from '../../src/engine/world/ship.ts';
import { SNOW_WILD_SOLIDS, type SnowWildKind } from '../../src/engine/world/snow-flora.ts';
import type { TreeKind } from '../../src/engine/world/forest.ts';
import { type Face, type Form, joined, listed, moved, moving, outward, placed, round, strand, strandMoving, strided, welded, withCreases } from './form.ts';
import { wireBall } from '../../src/app/pictures/line-form.ts';
import { simplified } from './simplify.ts';

const TURN = 2 * Math.PI;
const SEED = 7;
const wave = (share: number, times = 1): number => Math.sin(TURN * share * times);

export function lowPoly(points: readonly Vec3[], indices: ArrayLike<number>, target: number, crease = 12): Form {
  return withCreases(outward(simplified(welded(points, indices), target)), crease);
}

export function tube(nodes: readonly { readonly at: Vec3; readonly wide: number }[], sides = 5): Form {
  let across: Vec3 = [1, 0, 0];
  const points = nodes.flatMap(({ at, wide }, index) => {
    const along = normalize(sub(nodes[Math.min(nodes.length - 1, index + 1)]!.at, nodes[Math.max(0, index - 1)]!.at));
    const steady = sub(across, scale(along, dot(across, along)));
    across = normalize(dot(steady, steady) < 1e-6 ? cross(along, [0.3, 0.2, 0.9]) : steady);
    const beside = cross(along, across);
    return listed(sides, (_, side): Vec3 => add(at, add(scale(across, wide * Math.cos((TURN * side) / sides)), scale(beside, wide * Math.sin((TURN * side) / sides)))));
  });
  const faces = nodes.slice(1).flatMap((_, ring) => listed(sides, (_, side) => {
    const next = (side + 1) % sides;
    const [a, b, c, d] = [ring * sides + side, ring * sides + next, (ring + 1) * sides + side, (ring + 1) * sides + next];
    return [[a, b, d], [a, d, c]] as readonly Face[];
  }).flat());
  const lines = nodes.flatMap((_, ring) => listed(sides, (_, side) => (ring + 1 < nodes.length ? [[ring * sides + side, (ring + 1) * sides + side], [ring * sides + side, ring * sides + ((side + 1) % sides)]] as const : [[ring * sides + side, ring * sides + ((side + 1) % sides)]] as const)).flat());
  return { ...outward({ frames: [points], faces, lines: [] }), lines };
}

export const ball = (wide: number, tall = wide, splits = 1): Form => moved(wireBall(splits), ([x, y, z]) => [x * wide, y * tall, z * wide]);

function ofParts(parts: readonly Pick<GardenPart, 'shape'>[], target: number, sides = 8): Form {
  const forms = parts.map(({ shape }) => {
    const few = { rings: shape.rings, sides: Math.min(shape.sides, sides) };
    return welded(loftSurface(few).points, stitchedRings(few, 0));
  });
  return withCreases(outward(simplified(joined(...forms), target)), 24);
}

const furnishing = new Map<string, Form>();
export function furniture(kind: GardenObjectKind | SnowWildKind, target: number): Form {
  const key = `${kind}${target}`;
  if (!furnishing.has(key)) furnishing.set(key, ofParts((kind in GARDEN_FURNITURE ? GARDEN_FURNITURE[kind as GardenObjectKind] : SNOW_WILD_SOLIDS[kind as SnowWildKind]).parts, target));
  return furnishing.get(key)!;
}

export function rock(kind: RockKind, variant: number, target: number): Form {
  const surface = rockSurface(rockModel(kind, variant, SEED), 2);
  const points = strided(surface, 6);
  return lowPoly(points, points.map((_, index) => index), target, 9);
}

function prismForm({ form, across, from, to }: Prism<string>): Form {
  const sides = form === 'tube' ? 5 : 4;
  const along = sub(to.at, from.at);
  const u: Vec3 = (across as unknown) === 'z' ? [0, 0, 1] : [1, 0, 0];
  const v = normalize(cross(along, u));
  const points = [from, to].flatMap(({ at, half }) => listed(sides, (_, side): Vec3 => {
    const angle = ((side + 0.5) * TURN) / sides;
    const reach = 1 / Math.cos(Math.PI / sides);
    return add(at, add(scale(u, Math.cos(angle) * reach * half[0]), scale(v, Math.sin(angle) * reach * half[1])));
  }));
  const faces: Face[] = listed(sides, (_, side): readonly Face[] => {
    const next = (side + 1) % sides;
    return [[side, next, sides + next], [side, sides + next, sides + side]];
  }).flat();
  for (let side = 1; side < sides - 1; side++) faces.push([0, side + 1, side], [sides, sides + side, sides + side + 1]);
  const mesh = welded(points, faces.flat());
  return withCreases(outward(mesh), 4);
}

const hull = (shapes: readonly Prism<string>[]): Form => joined(...shapes.map(prismForm));
const tailward = (form: Form): Form => moved(form, ([x, y, z]) => [-x, y, -z]);

const prismSize = ({ from, to }: Prism<string>): number => Math.hypot(...sub(from.at, to.at)) + 2 * Math.max(...from.half, ...to.half);
const isCannon = ({ from, to }: Prism<string>): boolean => [from, to].every(({ at: [x] }) => Math.abs(x) === CANNON.x);

function outlined(shapes: readonly Prism<string>[], least: number): readonly Prism<string>[] {
  const cannons = [1, -1].flatMap((side): readonly Prism<string>[] => {
    const parts = shapes.filter((shape) => isCannon(shape) && shape.from.at[0] * side > 0);
    return parts.length > 0 ? prismChain('block', 'x', 'metal', [prismEnd(CANNON.x * side, CANNON.y, CANNON.from, 0.2), prismEnd(CANNON.x * side, CANNON.y, CANNON.to, 0.06)]) : [];
  });
  return [...shapes.filter((shape) => !isCannon(shape) && (shape.paint === 'hull' || shape.paint === 'glass') && prismSize(shape) >= least), ...cannons];
}

export const ship = (least = 1): Form => hull(outlined(SHIP, least));
export const shipPart = (name: ShipBreak): Form => hull(outlined(SHIP_BREAKS[name], 2));
export const greatShip = (): Form => joined(...GREAT_PIECES.filter(({ name }) => name !== 'legs').map(({ shapes, centre, mount }) => moved(hull(outlined(shapes, 2.4)), (point) => add(mount.at, scale(rotateByQuaternion(mount.turn, sub(point, centre)), mount.size)))));
export { tailward };

export function boat(target = 190): Form {
  const mesh = rowboatMesh(BOAT_DETAIL.far);
  return lowPoly(strided(mesh.vertices, BOAT_VERTEX_FLOATS), mesh.indices, target, 14);
}

export function gliderForm(spreadAt: (share: number) => number): Form {
  const openAt = (share: number): number => Math.max(0, Math.min(1, spreadAt(share)));
  const fanLines = (fanAt: (spread: number) => Fan): Form => joined(
    ...fanAt(1).ribs.map((rib, index) => strandMoving((share) => [0, rib.length].map((reach) => ribPoint(fanAt(openAt(share)), index, reach)))),
    ...fanAt(1).ribs.slice(1).flatMap((_, panel) => [1, 0.8].map((reach) => strandMoving((share) => listed(5, (across) => clothPoint(fanAt(openAt(share)), panel, Math.round((across * CREASES) / 2) * 2, reach))))),
  );
  const wings = ([1, -1] as const).flatMap((side) => (['inner', 'outer', 'tail'] as const).map((name) => fanLines((spread) => wingAt(spread, side)[name])));
  const rods = [barRods, restRods].flatMap((rodsAt) => rodsAt(1).map((_, index) => strandMoving((share) => { const { from, to } = rodsAt(openAt(share))[index]!; return [from, to]; })));
  return joined(tube(listed(5, (share) => ({ at: [0, 0, GLIDER.tail + share * (GLIDER.head - GLIDER.tail)] as Vec3, wide: GLIDER.casing })), 5), ...wings, ...rods);
}

export function oars(target = 60): Form {
  const mesh = oarMesh();
  const one = lowPoly(strided(mesh.vertices, BOAT_VERTEX_FLOATS), mesh.indices, target, 14);
  const { low, high } = { low: Math.min(...one.frames[0]!.map(([, , z]) => z)), high: Math.max(...one.frames[0]!.map(([, , z]) => z)) };
  const isAlongZ = high - low > 1;
  const rowed = (side: number): Form => moving(one, (share) => {
    const [sweep, dip] = [0.5 * Math.cos(TURN * share), -0.2 + 0.16 * Math.sin(TURN * share)];
    return ([x, y, z]) => {
      const [far, up, wide] = isAlongZ ? [z, y, x] : [x, y, z];
      return [side * (OAR.lockAcross + far * Math.cos(sweep) * Math.cos(dip) - wide * Math.sin(sweep)), OAR.lockHeight + up + far * Math.sin(dip), OAR.lockAlong + far * Math.sin(sweep) + wide * Math.cos(sweep)];
    };
  });
  return joined(rowed(1), rowed(-1));
}

export function tree(kind: TreeKind, salt: number, { boughs = 9, clumps = 9 } = {}): Form {
  const skeleton = skeletonOf(kind, diceOf(SEED + salt, 5));
  const few = <T>(list: readonly T[], most: number): readonly T[] => (list.length <= most ? list : listed(most, (share) => list[Math.round(share * (list.length - 1))]!));
  const limb = (sides: number, most: number) => ({ nodes }: { readonly nodes: readonly { readonly at: Vec3; readonly wide: number }[] }): Form => tube(few(nodes, most), sides);
  const stoutest = [...skeleton.boughs].sort((a, b) => b.nodes[0]!.wide - a.nodes[0]!.wide).slice(0, boughs);
  const largest = [...skeleton.clumps].sort((a, b) => b.wide - a.wide).slice(0, clumps);
  return joined(...skeleton.trunks.map(limb(5, 6)), ...stoutest.map(limb(3, 4)), ...largest.map(({ at, wide, tall }) => placed(ball(wide * 0.9, tall * 0.9, 0), { at, turn: at[0] * 3 })));
}

const isGate = ({ sill, halfWidth }: WallRing['openings'][number]): boolean => sill === 0 && halfWidth > 0.9;

export function sanctuary(): Form {
  const { plan } = [...sanctuariesOf(SEED)].sort((a, b) => a.plan.floorRadius - b.plan.floorRadius)[0]!;
  const at = (radius: number, angle: number, height: number): Vec3 => [radius * Math.cos(angle), height, radius * Math.sin(angle)];
  const ring = (radius: number, height: number, count = 48): Form => strand(listed(count, (_, step) => at(radius, (TURN * step) / count, height)), true);
  const wall = (each: WallRing): Form => {
    const count = Math.max(20, Math.round(each.radius * 2.4));
    const angles = listed(count, (_, step) => (TURN * step) / count);
    const base = floorAt(plan, each.radius);
    const tops = angles.map((angle) => base + wallTop(plan, each, angle));
    const crown = strand(angles.map((angle, index) => at(each.radius, angle, tops[index]!)), true);
    const posts = angles.flatMap((angle, index) => (index % 3 === 0 ? [strand([at(each.radius, angle, base), at(each.radius, angle, tops[index]!)])] : []));
    const gates = each.openings.filter(isGate).map(({ at: middle, halfWidth, spring }) => strand(listed(11, (share) => {
      const [across, up] = [-Math.cos(Math.PI * Math.min(1, Math.max(0, share * 1.4 - 0.2))), share === 0 || share === 1 ? 0 : spring + halfWidth * Math.sin(Math.PI * Math.min(1, Math.max(0, share * 1.4 - 0.2)))];
      return at(each.radius, middle + (across * halfWidth) / each.radius, base + up);
    })));
    return joined(crown, ring(each.radius, base, count), ...posts, ...gates);
  };
  const { walls, columns } = plan;
  const shown = [...walls].sort((a, b) => a.radius - b.radius).filter((_, index, { length }) => index === 0 || index === length - 1 || index === Math.floor(length / 2));
  const post = ({ angle, radius, girth, height, isWhole }: (typeof columns)[number]): Form => tube(listed(2, (share) => ({ at: at(radius, angle, floorAt(plan, radius) + height * share * (isWhole ? 1 : 0.5)), wide: girth * 1.4 })), 4);
  return joined(...shown.map(wall), ...columns.map(post), ring(plan.floorRadius + 1.2, -0.4, 60), ring(plan.floorRadius + 2.6, -1, 60));
}

export function cactus(): Form {
  const [tall, wide] = [3.6, CACTI.radius * 1.5];
  const trunk = tube(listed(6, (share) => ({ at: [0.1 * share, tall * share, 0], wide: wide * (share === 1 ? 0.35 : 1) })), 7);
  const arm = (side: number, from: number, rise: number): Form => tube(listed(6, (share) => {
    const bend = Math.min(1, share * 1.7) * (Math.PI / 2);
    return { at: [side * (0.95 * Math.sin(bend)), tall * from + 0.45 * (1 - Math.cos(bend)) + rise * Math.max(0, share - 0.55), 0], wide: wide * CACTI.armRadius * (share === 1 ? 0.35 : 1) };
  }), 6);
  return joined(trunk, arm(1, 0.36, 2), arm(-1, 0.52, 1.4));
}

export function pillar(tall: number, isBroken = false): Form {
  const { radius, baseHeight, baseWide, capitalHeight, capitalWide, entasis } = PILLARS;
  const ring = (height: number, wide: number): { readonly at: Vec3; readonly wide: number } => ({ at: [0, height, 0], wide });
  const shaft = listed(4, (share) => ring(baseHeight + (tall - baseHeight) * share, radius * (1 + entasis * Math.sin(Math.PI * share) - entasis * share)));
  const foot = tube([ring(0, radius * baseWide), ring(baseHeight, radius * baseWide)], 8);
  if (isBroken) return joined(foot, moved(tube(shaft, 8), ([x, y, z]) => [x, y > tall - 0.01 ? y + 1.1 * x - 0.5 * z : y, z]));
  return joined(foot, tube(shaft, 8), tube([ring(tall, radius), ring(tall + capitalHeight, radius * capitalWide), ring(tall + capitalHeight * 1.4, radius * capitalWide)], 8));
}

export const drum = (long: number): Form => moved(tube(listed(2, (share) => ({ at: [0, long * share, 0], wide: PILLARS.radius })), 8), ([x, y, z]) => [y, x + PILLARS.radius * 0.9, z]);

export function portal(): Form {
  const arch = (grown: number): readonly Vec3[] => {
    const [half, tall] = [PORTAL.width / 2 + grown, PORTAL.height];
    const shoulder = tall - PORTAL.width / 2;
    return [[-half, 0, 0], ...listed(13, (share): Vec3 => [-half * Math.cos(Math.PI * share), shoulder + half * Math.sin(Math.PI * share), 0]), [half, 0, 0]];
  };
  const [front, back] = [arch(PORTAL.rim), arch(PORTAL.rim)].map((points, side) => points.map(([x, y]): Vec3 => [x, y, side === 0 ? 0.14 : -0.14])) as unknown as [readonly Vec3[], readonly Vec3[]];
  const inner = arch(0);
  const ribs = front.map((point, index) => strand([point, back[index]!]));
  const ripples = [0.72, 0.46, 0.22].map((size, index) => strandMoving((share) => {
    const now = size + 0.13 * share * (index === 2 ? 1.3 : 1);
    return listed(28, (turn): Vec3 => [PORTAL.width * 0.5 * now * Math.cos(TURN * turn), PORTAL.height * 0.46 + PORTAL.height * 0.4 * now * Math.sin(TURN * turn), 0]);
  }));
  return joined(strand(front), strand(back), strand(inner), ...ribs, ...ripples);
}

export function treeOfLight(strands = 26): Form {
  const site = { rise: GLOW_TREE.canopyHeight };
  const paths = listed(strands, (share, index) => {
    const isBound = index % 7 === 3;
    const turn = share * TURN * 5;
    const points: Vec3[] = [];
    let [radius, height, around] = [GLOW_TREE.rootRadius * (0.35 + 0.65 * ((index * 0.618) % 1)), 0, turn];
    for (let step = 0; step < 1500 && height < site.rise * (isBound ? 1.9 : 3); step++) {
      if (step % 24 === 0) points.push([radius * Math.cos(around), height, radius * Math.sin(around)]);
      const { radial, upward, around: spin } = treeFlow(radius, height, GLOW_TREE.canopyTurn, isBound);
      radius = Math.max(0.5, radius + radial * 0.02 + (height > 60 ? 0.05 + 0.1 * ((index * 0.37) % 1) : 0));
      height = Math.max(0, height + upward * 0.02);
      around += (spin / Math.max(radius, 2)) * 0.02 + 0.002;
    }
    return points;
  });
  return joined(...paths.filter((path) => path.length > 2).map((path, index) => strandMoving((share) => path.map(([x, y, z], at) => {
    const loose = 5 * (at / path.length);
    return [x + loose * wave(share + index * 0.31 + at * 0.07), y, z + loose * wave(share + 0.25 + index * 0.17 + at * 0.05)];
  }))));
}

export function medusa(kind: keyof typeof MEDUSA_KINDS, strands = 7, phase = 0): Form {
  const { tall } = MEDUSA_KINDS[kind];
  const [rows, sides] = [6, 11];
  const smooth = (from: number, to: number, value: number): number => {
    const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
    return t * t * (3 - 2 * t);
  };
  const bell = (v: number, turn: number, beat: number): Vec3 => {
    const squeeze = squeezeAt(beat - BELL.rimDelay * v * v);
    const grip = v * v;
    const hem = smooth(BELL.hemFrom, 1, v);
    const out = Math.sin(v * BELL.bends) * (1 + grip * (BELL.rests - BELL.narrows * squeeze)) * (1 - hem * BELL.curlsIn * hem);
    const high = Math.cos(v * BELL.bends) * tall * (1 + BELL.rises * squeeze) - hem * BELL.hemDrops;
    return [out * Math.cos(turn), high, out * Math.sin(turn)];
  };
  const at = (row: number, side: number): number => 1 + (row - 1) * sides + ((side + sides) % sides);
  const faces = listed(sides, (_, side): readonly Face[] => [[0, at(1, side + 1), at(1, side)], ...listed(rows - 1, (_, row): readonly Face[] => [[at(row + 1, side), at(row + 1, side + 1), at(row + 2, side + 1)], [at(row + 1, side), at(row + 2, side + 1), at(row + 2, side)]]).flat()]).flat();
  const skin = outward({ frames: [round((share) => share)].map(() => [bell(0, 0, 0), ...listed(rows, (_, row) => listed(sides, (_, side) => bell((row + 1) / rows, (TURN * side) / sides, 0))).flat()]), faces, lines: [] });
  const lines = listed(rows, (_, row) => listed(sides, (_, side) => [[at(row + 1, side), at(row + 1, side + 1)] as const, [row === 0 ? 0 : at(row, side), at(row + 1, side)] as const]).flat()).flat();
  const swimming: Form = { faces: skin.faces, lines, frames: round((share) => [bell(0, 0, share + phase), ...listed(rows, (_, row) => listed(sides, (_, side) => bell((row + 1) / rows, (TURN * side) / sides, share + phase))).flat()]) };
  const arms = listed(strands, (_, index) => {
    const [turn, isArm] = [(TURN * index) / strands, index % 2 === 0];
    const [ring, from, long] = isArm ? [BELL.armRing, BELL.armRootHeight * tall, 2.6] : [0.92, -0.18, 1.9];
    return strandMoving((share) => listed(isArm ? 11 : 9, (along): Vec3 => {
      const trail = 0.24 * along * wave(share + phase - along * 0.9 + index * 0.13);
      const pinch = isArm ? 1 + along : 1 - 0.3 * squeezeAt(share + phase - 0.15) * (1 - along);
      return [ring * pinch * Math.cos(turn) + trail, from - long * along, ring * pinch * Math.sin(turn) + trail * 0.6];
    }));
  });
  return joined(swimming, ...arms);
}

const WING_FORE: readonly (readonly [number, number])[] = [[0, 0.05], [0.34, 0.62], [0.78, 0.86], [0.98, 0.7], [0.86, 0.3], [0.5, 0.02]];
const WING_HIND: readonly (readonly [number, number])[] = [[0, -0.02], [0.5, 0.02], [0.74, -0.34], [0.56, -0.8], [0.26, -0.84], [0.05, -0.4]];

export function butterfly({ beats = 3, phase = 0 } = {}): Form {
  const { span, chord, beatRaise, beatSwing } = NIGHTWING_LOOK;
  const wing = (side: number, outline: readonly (readonly [number, number])[]): Form => {
    const flat = strand(outline.map(([x, y]): Vec3 => [x, y, 0]), true);
    const veined: Form = { ...flat, lines: [...flat.lines, ...[2, 3, 4].map((corner) => [0, corner] as const)] };
    return moving(veined, (share) => {
      const raised = beatRaise + beatSwing * wave(share + phase, beats);
      return ([x, y]) => [side * x * span * Math.cos(raised), x * span * Math.sin(raised), -y * chord];
    });
  };
  const body = strand([[0, 0, -chord * 0.5], [0, 0.004, 0], [0, -0.004, chord * 0.6]]);
  const feelers = [-1, 1].map((side) => strand([[0, 0, -chord * 0.5], [side * span * 0.22, span * 0.14, -chord * 0.98]]));
  return joined(...[-1, 1].flatMap((side) => [wing(side, WING_FORE), wing(side, WING_HIND)]), body, ...feelers);
}

export function blade(at: Vec3, tall: number, lean: number, turn: number, phase: number, bend = 0.12): Form {
  return strandMoving((share) => listed(4, (up): Vec3 => {
    const swing = (lean + bend * wave(share + phase - up * 0.12)) * tall * up * up;
    return [at[0] + swing * Math.cos(turn), at[1] + tall * up * (1 - 0.12 * up), at[2] + swing * Math.sin(turn)];
  }));
}

export function flower(at: Vec3, tall: number, petals: number, phase: number): Form {
  const head = (share: number): Vec3 => [at[0] + 0.08 * tall * wave(share + phase), at[1] + tall, at[2] + 0.05 * tall * wave(share + phase + 0.25)];
  const stem = strandMoving((share) => [at, [at[0], at[1] + tall * 0.5, at[2]], head(share)]);
  const size = tall * 0.3;
  const petal = (index: number): Form => {
    const turn = (TURN * index) / petals;
    const [ahead, beside]: [Vec3, Vec3] = [[Math.cos(turn), 0, Math.sin(turn)], [-Math.sin(turn), 0, Math.cos(turn)]];
    return strandMoving((share) => [[0, 0, 0], [0.55, 0.26, 0.28], [1, 0.2, 0], [0.55, 0.26, -0.28]].map(([out, up, aside]) => add(head(share), scale(add(add(scale(ahead, out!), [0, up!, 0]), scale(beside, aside!)), size))), true);
  };
  return joined(stem, ...listed(petals, (_, index) => petal(index)));
}
