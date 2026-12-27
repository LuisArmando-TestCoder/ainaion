/** @central The bodies of what floats toward Jupiter, each grown once with its head toward +z. A corner carries its own colour and glow, how much it beats like a wing, sways like a ribbon or pulses like a heart, and whether it is skin, glass or stone. */
import { add, cross, length, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { FloatingKind } from '../../world/roots/floating.ts';
import { gradientNoise3 } from '../../world/noise.ts';

export const FLOATING_VERTEX_BYTES = 24;
export const FLOATING_MATTER = { skin: 0, glass: 1, stone: 2 } as const;
export const FLOATING_MATTER_STEP = 64;

type Paint = readonly [number, number, number];

interface Corner {
  readonly at: Vec3;
  readonly paint: Paint;
  readonly glow?: number;
  readonly flap?: number;
  readonly sway?: number;
  readonly pulse?: number;
  readonly matter?: keyof typeof FLOATING_MATTER;
}

export interface FloatingBody {
  readonly vertices: ArrayBuffer;
  readonly triangles: Uint32Array<ArrayBuffer>;
}

const TURN = 2 * Math.PI;
const NEON = { emerald: [0.02, 1, 0.5], cyan: [0.04, 0.8, 1], blue: [0.03, 0.22, 1], violet: [0.5, 0.12, 1], magenta: [1, 0.08, 0.6], crimson: [1, 0.05, 0.1], gold: [1, 0.62, 0.05], lime: [0.55, 1, 0.12], white: [0.85, 0.95, 1] } as const;
const DARK = { ink: [0.012, 0.016, 0.03], teal: [0.01, 0.07, 0.07], slate: [0.03, 0.04, 0.08], leaf: [0.05, 0.2, 0.08], amber: [0.22, 0.1, 0.01], stone: [0.13, 0.115, 0.12], moss: [0.05, 0.15, 0.05] } as const;

const mix = (a: Paint, b: Paint, share: number): Paint => [0, 1, 2].map((channel) => a[channel]! + (b[channel]! - a[channel]!) * Math.max(0, Math.min(1, share))) as unknown as Paint;
const bump = (at: number, middle: number, wide: number): number => Math.exp(-(((at - middle) / wide) ** 2));

function createBody() {
  const corners: Corner[] = [];
  const triangles: number[] = [];
  const put = (corner: Corner): number => corners.push(corner) - 1;
  const grid = (rows: number, columns: number, cornerAt: (along: number, aside: number) => Corner, isClosed = false): void => {
    const first = corners.length;
    const wide = isClosed ? columns : columns + 1;
    for (let row = 0; row <= rows; row++) for (let column = 0; column < wide; column++) put(cornerAt(row / rows, column / columns));
    for (let row = 0; row < rows; row++) for (let column = 0; column < columns; column++) {
      const [a, b] = [first + row * wide + column, first + row * wide + ((column + 1) % wide)];
      triangles.push(a, b, a + wide, a + wide, b, b + wide);
    }
  };
  const tube = (rings: number, sides: number, spine: (along: number) => { readonly at: Vec3; readonly wide: number; readonly tall: number }, look: (along: number, up: number, turn: number) => Omit<Corner, 'at'>): void =>
    grid(rings + 2, sides, (share, aside) => {
      const ring = Math.round(share * (rings + 2)) - 1;
      const along = Math.max(0, Math.min(1, ring / rings));
      const { at, wide, tall } = spine(along);
      const turn = aside * TURN;
      const isTip = ring < 0 || ring > rings;
      const [open, beyond] = [isTip ? 0.04 : 1, isTip ? wide * (ring < 0 ? 1.1 : -0.8) : 0];
      return { at: [at[0] + Math.cos(turn) * wide * open, at[1] + Math.sin(turn) * tall * open, at[2] + beyond], ...look(along, Math.sin(turn), turn) };
    }, true);
  const limb = (from: Vec3, to: Vec3, girth: number, look: Omit<Corner, 'at'>, sides = 5): void => {
    const way = normalize(sub(to, from));
    const side = normalize(cross(way, Math.abs(way[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0]));
    const over = cross(way, side);
    grid(1, sides, (along, aside) => ({ at: add(add(from, scale(sub(to, from), along)), scale(add(scale(side, Math.cos(aside * TURN)), scale(over, Math.sin(aside * TURN))), girth * (1 - 0.35 * along))), ...look }), true);
  };
  const ball = (middle: Vec3, size: Vec3, look: (up: number, turn: number) => Omit<Corner, 'at'>, rows = 6, sides = 8): void =>
    grid(rows, sides, (along, aside) => {
      const [tilt, turn] = [along * Math.PI, aside * TURN];
      const way: Vec3 = [Math.sin(tilt) * Math.cos(turn), Math.cos(tilt), Math.sin(tilt) * Math.sin(turn)];
      return { at: [middle[0] + way[0] * size[0], middle[1] + way[1] * size[1], middle[2] + way[2] * size[2]], ...look(way[1], turn) };
    }, true);
  const packed = (): FloatingBody => {
    const normals: Vec3[] = corners.map(() => [0, 0, 0]);
    for (let at = 0; at < triangles.length; at += 3) {
      const three = [triangles[at]!, triangles[at + 1]!, triangles[at + 2]!];
      const [a, b, c] = three.map((index) => corners[index]!.at) as [Vec3, Vec3, Vec3];
      const face = cross(sub(b, a), sub(c, a));
      three.forEach((index) => (normals[index] = add(normals[index]!, face)));
    }
    const vertices = new ArrayBuffer(corners.length * FLOATING_VERTEX_BYTES);
    const [metres, small, bytes] = [new Float32Array(vertices), new Int8Array(vertices), new Uint8Array(vertices)];
    const unsigned = (share: number): number => Math.round(Math.max(0, Math.min(1, share)) * 255);
    corners.forEach(({ at, paint, glow = 0, flap = 0, sway = 0, pulse = 0, matter = 'skin' }, index) => {
      metres.set(at, index * 6);
      const normal = length(normals[index]!) > 1e-9 ? normalize(normals[index]!) : ([0, 1, 0] as const);
      small.set([...normal.map((share) => Math.round(share * 127)), Math.round(pulse * 127)], index * 24 + 12);
      bytes.set([...paint.map((channel) => unsigned(Math.sqrt(channel))), FLOATING_MATTER[matter] * FLOATING_MATTER_STEP], index * 24 + 16);
      bytes.set([unsigned(glow), unsigned(flap), unsigned(sway), 0], index * 24 + 20);
    });
    return { vertices, triangles: Uint32Array.from(triangles) };
  };
  return { put, triangles, grid, tube, limb, ball, packed };
}

type Body = ReturnType<typeof createBody>;
const SIDES = [-1, 1] as const;

const eyes = (body: Body, at: Vec3, size: number, paint: Paint, glow = 1): void =>
  SIDES.forEach((side) => body.ball([at[0] * side, at[1], at[2]], [size, size, size], (up) => ({ paint: up > 0.8 ? DARK.ink : paint, glow: up > 0.8 ? 0 : glow }), size > 0.06 ? 8 : 5, size > 0.06 ? 12 : 7));

function quetzal(body: Body): void {
  body.tube(12, 10, (along) => {
    const z = 0.62 - along * 1.35;
    const wide = 0.02 + 0.2 * Math.sin(Math.PI * Math.min(1, along * 0.92 + 0.06)) ** 0.8 * Math.min(1, 0.3 + along * 7) + 0.05 * bump(along, 0.13, 0.07);
    return { at: [0, 0.07 * bump(along, 0.12, 0.14), z], wide, tall: wide * 1.06 };
  }, (along, up) => (up < -0.25 && along > 0.32 ? { paint: NEON.crimson, glow: 0.65 } : { paint: along < 0.06 ? NEON.gold : mix(DARK.teal, NEON.emerald, 0.35 + 0.3 * up), glow: along < 0.06 ? 0.7 : 0.22 + 0.2 * Math.max(0, up) }));
  eyes(body, [0.115, 0.13, 0.48], 0.035, NEON.white, 0.6);
  for (let plume = 0; plume < 9; plume++) {
    const lean = (plume / 8 - 0.3) * 1.5;
    const [root, tip]: [Vec3, Vec3] = [[0, 0.2, 0.5 - plume * 0.022], [0, 0.2 + 0.24 * Math.cos(lean), 0.5 - 0.24 * Math.sin(lean) - plume * 0.022]];
    body.limb(root, tip, 0.026, { paint: NEON.lime, glow: 0.75 }, 3);
  }
  for (const side of SIDES) {
    body.grid(9, 5, (out, back) => {
      const feather = back > 0.9 ? 0.09 * Math.abs(Math.sin(out * 9 * Math.PI)) : 0;
      const chord = 0.52 * (1 - out * 0.45) * (back + feather);
      return { at: [side * (0.1 + 1.25 * out), 0.05 + 0.1 * Math.sin(out * Math.PI), 0.28 + 0.16 * Math.sin(out * 2.2) - 0.42 * out * out - chord], paint: mix(mix(NEON.emerald, NEON.cyan, out), DARK.ink, back * (1 - back) * 2.6), glow: 0.16 + 0.75 * Math.max(back ** 4, bump(back, 0, 0.12)), flap: out };
    });
    for (const [long, wide, low] of [[6.6, 0.15, 0], [4.6, 0.1, 0.05]] as const) {
      body.grid(30, 2, (along, aside) => {
        const eyeSpot = bump((along * 7) % 1, 0.5, 0.16);
        const taper = Math.min(1, along * 9) * (1 - along ** 5) + 0.02;
        return { at: [side * (0.05 + along * 0.22) + (aside - 0.5) * wide * 2 * taper, 0.03 - low - 0.03 * Math.abs(aside - 0.5), -0.6 - along * long], paint: mix(mix(NEON.emerald, NEON.cyan, along), NEON.violet, eyeSpot * along), glow: 0.24 + 0.55 * eyeSpot + 0.35 * bump(aside, 0.5, 0.2), sway: 0.1 + 0.9 * along };
      });
    }
  }
}

function glassFrog(body: Body): void {
  body.ball([0, 0, 0], [0.4, 0.27, 0.6], (up) => ({ paint: mix(NEON.lime, NEON.emerald, up * 0.5 + 0.5), glow: 0.2, matter: 'glass' }), 10, 14);
  body.ball([0, 0.06, 0.5], [0.36, 0.2, 0.28], (up) => ({ paint: mix(NEON.lime, DARK.leaf, 0.3 - 0.3 * up), glow: 0.22, matter: 'glass' }), 7, 12);
  body.ball([0, -0.02, 0.2], [0.085, 0.085, 0.11], () => ({ paint: NEON.crimson, glow: 1, pulse: 1 }), 6, 8);
  body.tube(12, 6, (along) => ({ at: [0.11 * Math.sin(along * 14), -0.08 + 0.04 * Math.cos(along * 9), 0.05 - along * 0.42], wide: 0.045, tall: 0.045 }), (along) => ({ paint: mix(NEON.white, NEON.cyan, along), glow: 0.5, pulse: 0.3 }));
  body.limb([0, 0.15, 0.4], [0, 0.13, -0.48], 0.022, { paint: NEON.white, glow: 0.45 });
  eyes(body, [0.2, 0.25, 0.56], 0.1, NEON.gold, 0.8);
  for (const side of SIDES) {
    const joints = { front: [[0.28, 0, 0.3], [0.72, 0.08, 0.62], [1.02, -0.02, 0.95]], hind: [[0.24, 0, -0.36], [0.95, 0.12, -0.28], [1.02, -0.05, -1.15]] } as const;
    for (const [hip, knee, foot] of Object.values(joints)) {
      const at = ([x, y, z]: readonly [number, number, number]): Vec3 => [side * x, y, z];
      body.limb(at(hip), at(knee), 0.075, { paint: NEON.lime, glow: 0.2, matter: 'glass', flap: 0.3 });
      body.limb(at(knee), at(foot), 0.052, { paint: NEON.lime, glow: 0.25, matter: 'glass', flap: 0.6 });
      const onward = foot[2] > 0 ? 1 : -1;
      const toes = [-0.7, -0.24, 0.24, 0.7].map((turn): Vec3 => [side * (foot[0] + 0.42 * Math.sin(turn + 0.5)), foot[1], foot[2] + onward * 0.42 * Math.cos(turn + 0.5)]);
      const heart = body.put({ at: at(foot), paint: NEON.emerald, glow: 0.3, matter: 'glass', flap: 0.7 });
      const rim = toes.map((toe) => body.put({ at: toe, paint: NEON.cyan, glow: 0.7, matter: 'glass', flap: 0.75 }));
      rim.slice(1).forEach((corner, index) => body.triangles.push(heart, rim[index]!, corner));
      toes.forEach((toe) => {
        body.limb(at(foot), toe, 0.02, { paint: NEON.lime, glow: 0.45, flap: 0.72 }, 3);
        body.ball(toe, [0.05, 0.03, 0.05], () => ({ paint: NEON.cyan, glow: 1, flap: 0.75 }), 3, 5);
      });
    }
    body.grid(8, 5, (along, out) => {
      const z = 0.75 - along * 1.6;
      const reach = 0.3 + (0.62 + 0.14 * Math.cos(along * TURN)) * out;
      return { at: [side * reach, 0.03 + 0.07 * Math.sin(out * Math.PI), z], paint: mix(NEON.emerald, NEON.cyan, out), glow: 0.07 + 0.75 * out ** 6, matter: 'glass', flap: 0.55 * out };
    });
  }
}

function morpho(body: Body): void {
  body.tube(8, 6, (along) => ({ at: [0, 0, 0.42 - along * 0.95], wide: 0.03 + 0.05 * Math.sin(along * Math.PI) + 0.025 * bump(along, 0.3, 0.12), tall: 0.075 }), (along) => ({ paint: mix(DARK.ink, NEON.cyan, bump((along * 6) % 1, 0.5, 0.2)), glow: 0.5 * bump((along * 6) % 1, 0.5, 0.2) }));
  for (const side of SIDES) {
    const wing = (reach: number, from: number, to: number, isHind: boolean): void => body.grid(9, 10, (out, across) => {
      const turn = from + (to - from) * across;
      const lobe = reach * (isHind ? 0.82 + 0.18 * Math.sin(across * Math.PI) + 0.07 * Math.sin(across * 22) + 1.1 * bump(across, 0.8, 0.07) * out ** 3 : 0.72 + 0.42 * bump(across, 0.12, 0.28) + 0.03 * Math.sin(across * 26));
      const vein = bump((across * 5) % 1, 0.5, 0.13);
      const rim = out ** 7;
      const window = isHind ? 0 : bump(out, 0.72, 0.16) * bump((across * 2.5) % 1, 0.5, 0.28);
      const paint = mix(mix(mix(NEON.blue, NEON.cyan, 0.25 + 0.55 * out), DARK.ink, 0.95 * bump(out, 0.88, 0.1)), rim > 0.5 ? NEON.violet : NEON.cyan, Math.max(rim, vein * 0.6));
      return { at: [side * (0.04 + Math.cos(turn) * lobe * out), 0.02, 0.08 + Math.sin(turn) * lobe * out], paint, glow: 0.3 + 0.45 * vein * out + 0.7 * rim, flap: Math.max(0, Math.cos(turn)) * lobe * out, matter: window > 0.45 ? 'glass' : 'skin' };
    });
    wing(1.25, 1.15, -0.12, false);
    wing(0.95, -0.02, -1.32, true);
    body.limb([side * 0.03, 0.05, 0.42], [side * 0.22, 0.16, 0.8], 0.011, { paint: NEON.white, glow: 0.5 }, 3);
    body.ball([side * 0.22, 0.16, 0.8], [0.03, 0.03, 0.03], () => ({ paint: NEON.magenta, glow: 1 }), 3, 5);
  }
}

function manta(body: Body): void {
  for (const isUnder of [false, true]) {
    body.grid(16, 26, (along, aside) => {
      const x = aside * 2 - 1;
      const out = Math.abs(x);
      const front = 0.5 - 0.62 * out ** 1.5 + 0.06 * bump(out, 0.2, 0.09);
      const back = -0.52 + 0.4 * out ** 0.7 - 0.45 * out ** 5;
      const z = front + (back - front) * along;
      const thick = 0.13 * (1 - out) ** 1.6 * Math.sin(Math.PI * Math.min(1, along * 0.95 + 0.03)) ** 0.7;
      const lines = bump((out * 5 + along * 0.8) % 1, 0.5, 0.07) * (1 - bump(along, 0, 0.1));
      const stars = gradientNoise3(x * 9, along * 9, 3, 17) > 0.36 ? 1 : 0;
      const edge = Math.max(bump(along, 0, 0.05), bump(along, 1, 0.05), bump(out, 1, 0.05));
      return { at: [x, isUnder ? -thick * 0.6 : thick, z], paint: mix(isUnder ? mix(DARK.slate, NEON.violet, 0.12) : DARK.ink, stars ? NEON.white : mix(NEON.cyan, NEON.violet, out), Math.max(edge, lines * 0.8, stars * 0.9)), glow: Math.max(edge * 0.9, lines * 0.55, stars * 0.8), flap: out ** 1.4 };
    });
  }
  for (const side of SIDES) body.grid(4, 2, (along, aside) => ({ at: [side * (0.13 + 0.07 * aside - 0.03 * along), -0.05 * along, 0.44 + 0.24 * along], paint: mix(DARK.ink, NEON.cyan, along), glow: 0.8 * along }));
  body.tube(16, 4, (along) => ({ at: [0, 0.01, -0.5 - along * 1.25], wide: 0.018 * (1 - along) + 0.003, tall: 0.018 * (1 - along) + 0.003 }), (along) => ({ paint: mix(DARK.slate, NEON.magenta, along), glow: along, sway: along * 0.8 }));
  eyes(body, [0.2, 0, 0.4], 0.018, NEON.gold);
}

function hammerhead(body: Body): void {
  const line = (up: number, turn: number, along: number): number => bump(up, 0.05, 0.22) * (0.55 + 0.45 * Math.sin(along * 40)) * (Math.abs(Math.cos(turn)) > 0.5 ? 1 : 0);
  body.tube(20, 10, (along) => {
    const girth = 0.17 * Math.sin(Math.PI * Math.min(1, along * 0.86 + 0.12)) ** 0.9 * (1 - along * 0.25) + 0.015;
    return { at: [0, 0, 1 - along * 2], wide: girth, tall: girth * 1.12 };
  }, (along, up, turn) => ({ paint: mix(mix(DARK.slate, [0.2, 0.24, 0.34], Math.max(0, -up)), NEON.violet, line(up, turn, along)), glow: 0.8 * line(up, turn, along), sway: along * 0.35 }));
  for (const isUnder of [false, true]) body.grid(4, 14, (along, aside) => {
    const x = aside * 2 - 1;
    const thick = 0.05 * Math.sin(along * Math.PI);
    return { at: [x * 0.44, isUnder ? -thick : thick, 1.12 - 0.12 * x * x + 0.02 * Math.cos(x * 9) - along * 0.24], paint: mix(DARK.slate, NEON.magenta, bump(along, 0, 0.16)), glow: 0.75 * bump(along, 0, 0.16) };
  });
  eyes(body, [0.45, 0, 0.94], 0.034, NEON.cyan);
  const fin = (root: Vec3, long: Vec3, tip: Vec3, sway: number, flap = 0): void => body.grid(4, 2, (out, back) => ({ at: add(add(root, scale(long, back * (1 - out * 0.72))), scale(tip, out)), paint: mix(DARK.slate, NEON.cyan, Math.max(out ** 4, back ** 6)), glow: 0.75 * Math.max(out ** 4, back ** 6), sway, flap: flap * out }));
  fin([0, 0.14, 0.38], [0, 0, -0.34], [0, 0.42, -0.24], 0.12);
  fin([0, 0.02, -0.84], [0, 0, -0.2], [0, 0.5, -0.42], 0.35);
  fin([0, -0.02, -0.84], [0, 0, -0.16], [0, -0.24, -0.2], 0.35);
  for (const side of SIDES) fin([side * 0.13, -0.06, 0.42], [0, 0, -0.26], [side * 0.46, -0.1, -0.22], 0.1, 0.7);
}

function viper(body: Body): void {
  const spine = (along: number): number => 0.55 - along * 7;
  body.tube(64, 9, (along) => {
    const head = bump(along, 0.022, 0.022);
    const girth = 0.13 * Math.min(1, along * 26 + 0.25) * (1 - along ** 2.2) + 0.008;
    return { at: [0, 0, spine(along)], wide: girth + 0.1 * head, tall: girth + 0.015 * head };
  }, (along, up) => {
    const diamond = bump((along * 17) % 1, 0.5, 0.17 + 0.1 * Math.max(0, up));
    return { paint: up < -0.55 ? NEON.lime : mix(mix(DARK.amber, NEON.gold, 0.55), NEON.magenta, diamond), glow: up < -0.55 ? 0.35 : 0.2 + 0.65 * diamond, sway: Math.min(1, 0.05 + along * 3) };
  });
  eyes(body, [0.15, 0.07, 0.43], 0.04, NEON.lime);
  for (const side of SIDES) {
    for (let lash = 0; lash < 4; lash++) body.limb([side * (0.12 + 0.02 * lash), 0.1, 0.48 - lash * 0.05], [side * (0.2 + 0.05 * lash), 0.27 - lash * 0.02, 0.52 - lash * 0.12], 0.014, { paint: NEON.white, glow: 0.9 }, 3);
    body.grid(44, 2, (along, out) => {
      const at = 0.06 + along * 0.82;
      const frill = 0.34 * Math.sin(along * Math.PI) ** 0.6 * (0.8 + 0.2 * Math.sin(along * 70));
      return { at: [side * (0.08 + frill * out), 0.05 + 0.07 * out, spine(at)], paint: mix(NEON.gold, NEON.magenta, out), glow: 0.1 + 0.8 * out ** 3, sway: Math.min(1, 0.05 + at * 3), flap: 0.35 * out, matter: 'glass' };
    });
  }
}

function beetle(body: Body): void {
  body.ball([0, 0, -0.1], [0.3, 0.2, 0.62], (up) => ({ paint: mix(DARK.ink, NEON.emerald, 0.1 + 0.1 * up), glow: 0.03 }), 5, 7);
  body.ball([0, 0.02, 0.5], [0.24, 0.17, 0.2], () => ({ paint: DARK.ink }), 4, 6);
  eyes(body, [0.17, 0.12, 0.5], 0.12, NEON.lime);
  body.ball([0, -0.14, -0.35], [0.13, 0.08, 0.2], () => ({ paint: NEON.gold, glow: 0.9, pulse: 0.6 }), 3, 5);
  for (const side of SIDES) body.grid(3, 2, (out, back) => ({ at: [side * (0.14 + 0.85 * out), 0.16 + 0.12 * out, 0.2 - 0.42 * back - 0.25 * out], paint: mix(NEON.lime, NEON.cyan, out), glow: 0.35 * (back + out) * 0.6, matter: 'glass', flap: out }));
}

function stone(body: Body, rows: number, sides: number, isIslet: boolean): void {
  body.grid(rows, sides, (along, aside) => {
    const [tilt, turn] = [along * Math.PI, aside * TURN];
    const way: Vec3 = [Math.sin(tilt) * Math.cos(turn), Math.cos(tilt), Math.sin(tilt) * Math.sin(turn)];
    const rough = 1 + 0.55 * gradientNoise3(way[0] * 1.6 + 3, way[1] * 1.6, way[2] * 1.6, 31) + 0.3 * gradientNoise3(way[0] * 4, way[1] * 4 + 7, way[2] * 4, 32);
    const root = isIslet && way[1] < 0 ? 1 + 1.1 * (-way[1]) ** 3 + 0.5 * Math.max(0, gradientNoise3(way[0] * 3.4, 1, way[2] * 3.4, 33)) * -way[1] : 1;
    const y = isIslet && way[1] > 0 ? way[1] * 0.3 : way[1] * (isIslet ? 0.75 : 0.8);
    const ember = Math.max(0, gradientNoise3(way[0] * 5, way[1] * 5, way[2] * 5 + 4, 34) - 0.32) * 3;
    return { at: [way[0] * rough, y * rough * root, way[2] * rough], paint: isIslet && way[1] > 0.2 ? DARK.moss : mix(DARK.stone, NEON.violet, ember), glow: way[1] > 0.2 && isIslet ? 0 : 0.7 * Math.min(1, ember), matter: 'stone' };
  }, true);
  if (!isIslet) return;
  for (let hung = 0; hung < 15; hung++) {
    const [turn, out, long] = [hung * 2.39996, 0.35 + 0.5 * ((hung * 0.618) % 1), 0.7 + 1.1 * ((hung * 0.377) % 1)];
    const [x, z] = [Math.cos(turn) * out, Math.sin(turn) * out];
    body.grid(8, 1, (along, aside) => ({ at: [x + (aside - 0.5) * 0.035 * (1 - along * 0.6), -0.3 - along * long, z], paint: mix(DARK.moss, hung % 3 ? NEON.cyan : NEON.magenta, along ** 2), glow: along ** 3, sway: along * 0.5 }));
  }
  for (let glowing = 0; glowing < 9; glowing++) {
    const [turn, out] = [glowing * 2.39996 + 1, 0.2 + 0.55 * ((glowing * 0.618) % 1)];
    body.ball([Math.cos(turn) * out, 0.27, Math.sin(turn) * out], [0.05, 0.07, 0.05], () => ({ paint: glowing % 2 ? NEON.cyan : NEON.magenta, glow: 0.9, pulse: 0.3 }), 3, 5);
  }
}

const GROWN: Readonly<Record<FloatingKind, (body: Body) => void>> = { quetzal, glassFrog, morpho, manta, hammerhead, viper, beetle, rock: (body) => stone(body, 8, 11, false), islet: (body) => stone(body, 16, 22, true) };

export function growFloating(kind: FloatingKind): FloatingBody {
  const body = createBody();
  GROWN[kind](body);
  return body.packed();
}
