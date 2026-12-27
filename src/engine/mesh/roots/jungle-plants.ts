/** @central The bodies of the jungle's plants, each grown once and set down many times. The giants are braided like strangler figs and carry moss, glowing beads and rosettes on their limbs; tree ferns arch over giant leaves; funnels wind upward and fold when one comes near. A body for far away has few and wide leaves. */
import { add, cross, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { JungleKind } from '../../world/roots/jungle.ts';
import { diceOf } from '../../world/sanctuary-plan.ts';

export const JUNGLE_VERTEX_FLOATS = 8;
export const JUNGLE_MATTER = { bark: 0, leaf: 1, fern: 2, petal: 3, beard: 4, cane: 5 } as const;
export const MATTER_STEP = 32;

export const GIANTS = {
  umbrella: { tall: 13, braids: 5, spreads: 2.7, limbs: 8, reach: [7, 11], rises: [3, 6.5], pads: [3, 4.5], flat: 0.36, crowns: 1, beards: 34 },
  spire: { tall: 19, braids: 4, spreads: 2, limbs: 10, reach: [3.5, 6], rises: [-1, 4], pads: [2.2, 3.2], flat: 0.55, crowns: 2, beards: 24 },
  gnarled: { tall: 7, braids: 4, spreads: 2.4, limbs: 6, reach: [5, 9], rises: [1, 3.5], pads: [2.4, 3.6], flat: 0.42, crowns: 1, beards: 40 },
} as const;
export const GIANT_LEAVES = { near: { each: 140, long: 0.84, wide: 0.42 }, far: { each: 15, long: 2.9, wide: 1.9 } } as const;
export const TREE_FERN = { tall: 4.6, fronds: 13, long: 3.3, pairs: 13, curls: 3, crown: { below: 0.7, rises: 0.75, girths: [0.14, 0.135, 0.115, 0.085, 0.045, 0.01], sheath: 0.1 } } as const;

export interface PlantBody {
  readonly vertices: ArrayBuffer;
  readonly triangles: Uint32Array<ArrayBuffer>;
}

type Dice = () => number;

const between = ([low, high]: readonly [number, number], share: number): number => low + (high - low) * share;
const unsigned = (share: number): number => Math.round(Math.max(0, Math.min(1, share)) * 255);
const signed = (share: number): number => Math.round(Math.max(-1, Math.min(1, share)) * 127);
const roundAt = (angle: number, reach: number, y: number): Vec3 => [Math.cos(angle) * reach, y, Math.sin(angle) * reach];

interface Paint {
  readonly matter: keyof typeof JUNGLE_MATTER;
  readonly glow?: number;
  readonly shade?: number;
  readonly sways?: number;
}

function createBody() {
  const rows: { readonly at: Vec3; readonly out: Vec3; readonly normal: Vec3; readonly paint: Paint; readonly along: number }[] = [];
  const triangles: number[] = [];
  const put = (at: Vec3, out: Vec3, normal: Vec3, paint: Paint, along: number): number => rows.push({ at, out, normal, paint, along }) - 1;
  const tube = (points: readonly Vec3[], girths: readonly number[], sides: number, paintAt: (share: number) => Paint): void => {
    let right: Vec3 = [1, 0, 0];
    points.forEach((point, piece) => {
      const way = normalize(sub(points[Math.min(points.length - 1, piece + 1)]!, points[Math.max(0, piece - 1)]!));
      const flat = sub(right, scale(way, right[0] * way[0] + right[1] * way[1] + right[2] * way[2]));
      right = normalize(length(flat) > 0.05 ? flat : cross(way, [0, 0, 1]));
      const over = cross(way, right);
      const share = piece / (points.length - 1);
      for (let side = 0; side < sides; side++) {
        const turn = (side / sides) * 2 * Math.PI;
        const out = add(scale(right, Math.cos(turn)), scale(over, Math.sin(turn)));
        const here = put(add(point, scale(out, girths[piece]!)), [0, 0, 0], out, paintAt(share), share);
        if (piece === 0) continue;
        const next = here - side + ((side + 1) % sides);
        triangles.push(here - sides, next - sides, here, here, next - sides, next);
      }
    });
  };
  const leaf = (at: Vec3, along: Vec3, side: Vec3, long: number, wide: number, normal: Vec3, paint: Paint, tipGlow = paint.glow ?? 0): void => {
    const base = put(at, scale(along, -long / 2), normal, paint, 0);
    put(at, scale(side, -wide / 2), normal, paint, 0.5);
    put(at, scale(side, wide / 2), normal, paint, 0.5);
    put(at, scale(along, long / 2), normal, { ...paint, glow: tipGlow }, 1);
    triangles.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
  };
  const ribbon = (points: readonly Vec3[], sideAt: (piece: number) => Vec3, wideAt: (share: number) => number, paintAt: (share: number) => Paint): void => {
    points.forEach((point, piece) => {
      const share = piece / (points.length - 1);
      const side = sideAt(piece);
      const way = sub(points[Math.min(points.length - 1, piece + 1)]!, points[Math.max(0, piece - 1)]!);
      const normal = normalize(cross(side, way));
      const here = put(point, scale(side, -wideAt(share) / 2), normal, paintAt(share), 0);
      put(point, scale(side, wideAt(share) / 2), normal, paintAt(share), 1);
      if (piece > 0) triangles.push(here - 2, here - 1, here, here, here - 1, here + 1);
    });
  };
  const fan = (middle: Vec3, rim: readonly Vec3[], normal: Vec3, inside: Paint, outside: Paint): void => {
    const heart = put(middle, [0, 0, 0], normal, inside, 0);
    rim.forEach((at) => put(at, [0, 0, 0], normalize(add(normal, scale(sub(at, middle), 0.25))), outside, 1));
    rim.forEach((_, index) => triangles.push(heart, heart + 1 + index, heart + 1 + ((index + 1) % rim.length)));
  };
  const packed = (): PlantBody => {
    const vertices = new ArrayBuffer(rows.length * JUNGLE_VERTEX_FLOATS * 4);
    const [metres, small, bytes] = [new Float32Array(vertices), new Int8Array(vertices), new Uint8Array(vertices)];
    rows.forEach(({ at, out, normal, paint: { matter, glow = 0, shade = 1, sways = 0 }, along }, index) => {
      metres.set([...at, ...out], index * JUNGLE_VERTEX_FLOATS);
      small.set([...normal.map(signed), signed(sways)], index * JUNGLE_VERTEX_FLOATS * 4 + 24);
      bytes.set([JUNGLE_MATTER[matter] * MATTER_STEP, unsigned(glow), unsigned(shade), unsigned(along)], index * JUNGLE_VERTEX_FLOATS * 4 + 28);
    });
    return { vertices, triangles: Uint32Array.from(triangles) };
  };
  return { tube, leaf, ribbon, fan, packed };
}

type Body = ReturnType<typeof createBody>;

function pad(body: Body, dice: Dice, middle: Vec3, wide: number, flat: number, isNear: boolean): void {
  const { each, long, wide: across } = isNear ? GIANT_LEAVES.near : GIANT_LEAVES.far;
  for (let index = 0; index < each; index++) {
    const up = 1 - 1.25 * ((index + 0.5) / each);
    const round = Math.sqrt(Math.max(0, 1 - up * up));
    const turn = index * 2.39996 + dice() * 0.7;
    const way: Vec3 = [Math.cos(turn) * round, up, Math.sin(turn) * round];
    const deep = 0.72 + 0.3 * dice();
    const at = add(middle, [way[0] * wide * deep, way[1] * wide * flat * deep, way[2] * wide * deep]);
    const along = normalize([way[0] + dice() - 0.5, -0.35 + 0.5 * dice(), way[2] + dice() - 0.5]);
    const normal = normalize([way[0] * 0.6, 0.45 + way[1], way[2] * 0.6]);
    const side = normalize(cross(along, normal));
    const size = 0.75 + 0.5 * dice();
    body.leaf(at, along, side, long * size, across * size, normal, { matter: 'leaf', shade: 0.42 + 0.58 * Math.max(0, up * 0.55 + 0.45) * deep, sways: 0.35 + 0.3 * dice(), glow: 0.02 }, dice() < 0.12 ? 0.55 : 0.05);
  }
}

function rosette(body: Body, dice: Dice, at: Vec3, size: number): void {
  const count = 9;
  for (let index = 0; index < count; index++) {
    const turn = (index / count) * 2 * Math.PI + dice() * 0.4;
    const along = normalize([Math.cos(turn), 0.55 + 0.7 * dice(), Math.sin(turn)]);
    const side = normalize(cross(along, [0, 1, 0]));
    body.leaf(add(at, scale(along, size * 0.5)), along, side, size, size * 0.24, normalize(cross(side, along)), { matter: 'petal', glow: 0.08, sways: 0.1 }, 0.9);
  }
}

function giant(kind: keyof typeof GIANTS, isNear: boolean): PlantBody {
  const { tall, braids, spreads, limbs, reach, rises, pads, flat, crowns, beards } = GIANTS[kind];
  const dice = diceOf(97 + tall, 3);
  const body = createBody();
  const pieces = isNear ? 11 : 4;
  const bark = (share: number): Paint => ({ matter: 'bark', shade: 0.55 + 0.45 * share });
  const leanWay = dice() * 2 * Math.PI;
  const lean = kind === 'gnarled' ? 2.6 : 0.9;
  const spineAt = (share: number): Vec3 => roundAt(leanWay, lean * Math.sin(share * Math.PI * 0.8) * share, share * tall);
  for (let braid = 0; braid < (isNear ? braids : 0); braid++) {
    const turnsBy = (braid % 2 ? -1 : 1) * (0.7 + 0.5 * dice());
    const points = Array.from({ length: pieces + 1 }, (_, piece): Vec3 => {
      const share = piece / pieces;
      const y = share * tall;
      const angle = (braid / braids) * 2 * Math.PI + turnsBy * Math.sin(share * 2.6) + 0.25 * Math.sin(share * 9 + braid);
      return add(spineAt(share), roundAt(angle, spreads * Math.exp(-y / 1.7) + 0.52, piece === 0 ? -0.8 : 0));
    });
    body.tube(points, points.map((_, piece) => 0.56 - 0.2 * (piece / pieces) + (piece === 0 ? 0.16 : 0)), 6, bark);
  }
  const core = Array.from({ length: pieces + 1 }, (_, piece) => add(spineAt(piece / pieces), [0, piece === 0 ? -0.6 : 0, 0]));
  body.tube(core, core.map((_, piece) => (isNear ? 0.62 : 0.95 + 1.3 * Math.exp(-piece * 2)) * (1 - 0.35 * (piece / pieces))), isNear ? 6 : 5, bark);
  const hung: Vec3[] = [];
  for (let limb = 0; limb < limbs; limb++) {
    const angle = (limb / limbs) * 2 * Math.PI + dice() * 0.5;
    const from = spineAt(kind === 'spire' ? 0.42 + 0.55 * (limb / limbs) : 0.8 + 0.19 * dice());
    const [long, rise] = [between(reach, dice()), between(rises, dice())];
    const steps = isNear ? 6 : 2;
    const wind = (dice() - 0.5) * 1.4;
    const points = Array.from({ length: steps + 1 }, (_, step): Vec3 => {
      const share = step / steps;
      return add(from, roundAt(angle + wind * share * share, long * share, rise * share ** 0.7 + 0.35 * Math.sin(share * 5 + limb)));
    });
    body.tube(points, points.map((_, step) => 0.34 * (1 - 0.72 * (step / steps))), isNear ? 5 : 3, () => ({ matter: 'bark', shade: 0.8 }));
    hung.push(...points.slice(1));
    pad(body, dice, points.at(-1)!, between(pads, dice()), flat, isNear);
    if (limb % 2 === 0) pad(body, dice, add(points[Math.ceil(steps / 2)]!, [0, 0.9, 0]), between(pads, dice()) * 0.72, flat, isNear);
  }
  for (let crown = 0; crown < crowns; crown++) pad(body, dice, add(spineAt(1), [0, between(rises, 0.75) * 0.8 + crown * 2.2, 0]), pads[1] * (1.05 - crown * 0.3), flat * 1.15, isNear);
  if (!isNear) return body.packed();
  for (let beard = 0; beard < beards; beard++) {
    const at = hung[Math.floor(dice() * hung.length)]!;
    const long = 0.9 + 4.2 * dice() ** 1.6;
    const turn = dice() * Math.PI;
    const from = add(at, [(dice() - 0.5) * 0.5, -0.05, (dice() - 0.5) * 0.5]);
    body.ribbon(Array.from({ length: 5 }, (_, piece): Vec3 => add(from, [0.07 * Math.sin(piece * 1.7 + beard), (-long * piece) / 4, 0.07 * Math.cos(piece * 1.3 + beard)])), () => [Math.cos(turn), 0, Math.sin(turn)], (share) => 0.15 * (1 - 0.7 * share), (share) => ({ matter: 'beard', glow: share ** 3 * 0.9, sways: share }));
  }
  for (let index = 0; index < 13; index++) rosette(body, dice, add(hung[Math.floor(dice() * hung.length)]!, [0, 0.25, 0]), 0.45 + 0.4 * dice());
  for (let index = 0; index < 7; index++) {
    const share = 0.12 + 0.6 * dice();
    rosette(body, dice, add(spineAt(share), roundAt(dice() * 2 * Math.PI, 1.05 + spreads * Math.exp((-share * tall) / 1.7), 0)), 0.4 + 0.35 * dice());
  }
  return body.packed();
}

function fern(isNear: boolean): PlantBody {
  const { tall, fronds, long, pairs, curls } = TREE_FERN;
  const dice = diceOf(131, 3);
  const body = createBody();
  const top: Vec3 = [0.35, tall, 0.1];
  const stem = Array.from({ length: isNear ? 7 : 3 }, (_, piece, ): Vec3 => {
    const share = piece / (isNear ? 6 : 2);
    return [0.35 * share * share, tall * share - (piece === 0 ? 0.3 : 0), 0.1 * share];
  });
  body.tube(stem, stem.map((_, piece) => 0.2 - 0.06 * (piece / (stem.length - 1)) + (piece === 0 ? 0.08 : 0)), isNear ? 6 : 3, (share) => ({ matter: 'cane', shade: 0.6 + 0.4 * share }));
  const { below, girths, rises } = TREE_FERN.crown;
  const crown = girths.map((_, piece): Vec3 => [top[0], tall - below + (rises + below) * (piece / (girths.length - 1)), top[2]]);
  body.tube(crown, girths, isNear ? 6 : 3, (share) => ({ matter: 'fern', shade: 0.85 + 0.15 * share }));
  for (let frond = 0; frond < fronds; frond++) {
    const angle = frond * 2.39996;
    const [reach, lift] = [long * (0.8 + 0.35 * dice()), 0.9 + 0.8 * dice()];
    const along = (share: number): Vec3 => add(top, roundAt(angle, reach * share * (1 - 0.12 * share), lift * Math.sin(share * 2.1) - 1.55 * share * share));
    const side: Vec3 = [-Math.sin(angle), 0, Math.cos(angle)];
    const steps = isNear ? 6 : 2;
    body.ribbon(Array.from({ length: steps + 1 }, (_, step) => along(step / steps)), () => side, (share) => 0.06 * (1 - 0.7 * share) + 0.01 + TREE_FERN.crown.sheath * Math.max(0, 1 - share * 5), (share) => ({ matter: 'fern', glow: 0.25, sways: share * 0.8 }));
    const each = isNear ? pairs : 4;
    for (let pair = 0; pair < each; pair++) {
      const share = (pair + 0.8) / (each + 0.6);
      const from = along(share);
      const ahead = normalize(sub(along(Math.min(1, share + 0.05)), from));
      const pinna = 0.85 * Math.sin(Math.PI * (0.16 + 0.8 * share)) ** 0.8;
      for (const hand of [-1, 1]) {
        const way = normalize(add(add(scale(side, hand), scale(ahead, 0.45)), [0, -0.22, 0]));
        body.leaf(add(from, scale(way, pinna / 2)), way, ahead, pinna, isNear ? 0.27 : 0.75, normalize([0.15 * way[0], 1, 0.15 * way[2]]), { matter: 'fern', shade: 0.65 + 0.35 * share, sways: 0.2 + share * 0.6 }, 0.5 * share);
      }
    }
  }
  if (!isNear) return body.packed();
  for (let curl = 0; curl < curls; curl++) {
    const angle = curl * 2.1 + 0.6;
    const points = Array.from({ length: 17 }, (_, piece): Vec3 => {
      const share = piece / 16;
      if (share < 0.4) return add(top, roundAt(angle, 0.12 + share * 0.5, share * 2.4));
      const wound = (share - 0.4) / 0.6;
      const turn = wound * 9.5;
      const radius = 0.26 * (1 - 0.85 * wound);
      return add(top, roundAt(angle, 0.32 + 0.26 - radius * Math.cos(turn), 0.96 + radius * Math.sin(turn)));
    });
    body.tube(points, points.map((_, piece) => 0.045 * (1 - 0.6 * (piece / 16))), 4, (share) => ({ matter: 'fern', glow: share, sways: 0.3 }));
  }
  return body.packed();
}

function parasol(isNear: boolean): PlantBody {
  const dice = diceOf(151, 3);
  const body = createBody();
  for (let index = 0; index < 5; index++) {
    const angle = index * 2.39996;
    const [out, tall, wide] = [0.5 + 0.75 * dice(), 0.8 + 1.1 * dice(), 0.62 + 0.55 * dice()];
    const points = [0, 0.5, 1].map((share): Vec3 => roundAt(angle, out * share * share + 0.06, tall * share - (share === 0 ? 0.1 : 0)));
    body.tube(points, [0.055, 0.045, 0.035], isNear ? 4 : 3, (share) => ({ matter: 'fern', glow: 0.2 * share, sways: 0.25 * share }));
    const middle = points[2]!;
    const normal = normalize(roundAt(angle, 0.42, 1));
    const right = normalize(cross(normal, [0, 0, 1]));
    const over = cross(right, normal);
    const rim = isNear ? 22 : 9;
    body.fan(middle, Array.from({ length: rim }, (_, at): Vec3 => {
      const turn = (at / rim) * 2 * Math.PI;
      const lobes = wide * (1 + (isNear ? 0.16 * (at % 2) - 0.08 : 0) + 0.12 * Math.sin(turn * 5));
      return add(middle, add(add(scale(right, Math.cos(turn) * lobes), scale(over, Math.sin(turn) * lobes)), scale(normal, 0.2 * wide - 0.05 * Math.sin(turn * 5))));
    }), normal, { matter: 'leaf', glow: 0.75, sways: 0.25 }, { matter: 'leaf', glow: 0.1, sways: 0.35 });
  }
  return body.packed();
}

function funnel(isNear: boolean): PlantBody {
  const body = createBody();
  const steps = isNear ? 34 : 12;
  const angleAt = (share: number): number => share * 2.6 * 2 * Math.PI;
  const points = Array.from({ length: steps + 1 }, (_, step): Vec3 => {
    const share = step / steps;
    return roundAt(angleAt(share), 0.05 + 0.62 * share ** 1.2, 0.05 + 1.25 * share ** 0.75);
  });
  body.ribbon(points, (piece) => normalize(roundAt(angleAt(piece / steps), 1, 1.1)), (share) => 0.09 + 0.42 * share, (share) => ({ matter: 'petal', glow: 0.18 + 0.6 * share, sways: 0.12 * share }));
  body.tube([[0, -0.1, 0], [0, 0.5, 0]], [0.06, 0.03], 4, () => ({ matter: 'fern', glow: 0.1 }));
  return body.packed();
}

function spike(isNear: boolean): PlantBody {
  const dice = diceOf(173, 3);
  const body = createBody();
  for (let stem = 0; stem < 4; stem++) {
    const angle = stem * 2.39996;
    const [out, tall] = [0.12 + 0.32 * dice(), 0.7 + 0.75 * dice()];
    const at = (share: number): Vec3 => roundAt(angle, 0.05 + out * share * share, tall * share);
    body.tube([at(0), at(0.5), at(1)], [0.02, 0.016, 0.009], 3, (share) => ({ matter: 'fern', glow: 0.25 * share, sways: 0.45 * share }));
    const bracts = isNear ? 7 : 3;
    for (let bract = 0; bract < bracts; bract++) {
      const share = 0.45 + (0.55 * bract) / bracts;
      const turn = angle + (bract % 2) * Math.PI + 0.3 * bract;
      const way = normalize(roundAt(turn, 1, 0.8));
      body.leaf(add(at(share), scale(way, 0.09)), way, normalize(cross(way, [0, 1, 0])), 0.2 * (1.2 - 0.5 * share), isNear ? 0.075 : 0.13, normalize(roundAt(turn, 0.4, 1)), { matter: 'petal', glow: 0.45, sways: 0.45 * share }, 1);
    }
    const blade = normalize(roundAt(angle + 1, 0.55, 1));
    body.leaf(scale(blade, 0.35), blade, normalize(cross(blade, [0, 1, 0])), 0.75, 0.15, normalize(roundAt(angle + 1, 1, 0.6)), { matter: 'fern', sways: 0.2 }, 0.2);
  }
  return body.packed();
}

const isGiant = (kind: JungleKind): kind is keyof typeof GIANTS => kind in GIANTS;

export const growJunglePlant = (kind: JungleKind, isNear: boolean): PlantBody => (isGiant(kind) ? giant(kind, isNear) : { fern, parasol, funnel, spike }[kind](isNear));
