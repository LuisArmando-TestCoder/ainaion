/** @central The menu pictures of the rooms aboard the flying palace. Each room is the one plain shape that nobody can mistake for its neighbour's: the terrace a deck open to the sky, the throne hall its row of arches, the gallery two floors of them, and so on. PALACE_ROOMS holds one for every room there is. */
import type { Vec3 } from '../../src/engine/math/index.ts';
import type { RoomPlace } from '../../src/engine/world/index.ts';
import { type Form, joined, listed, moving, strand, strandMoving } from './form.ts';
import { sun } from './lands.ts';
import { TURN, wave } from './setting.ts';
import { palaceAloft } from './voluna-lands.ts';

const SIDES = [-1, 1] as const;

const arch = (x: number, z: number, half: number, foot: number, tall: number): Form => strand([[x - half, foot, z], ...listed(11, (share): Vec3 => [x - half * Math.cos(Math.PI * share), foot + tall - half + half * Math.sin(Math.PI * share), z]), [x + half, foot, z]]);
const ring = (radius: number, y: number, z = 0, corners = 32): Form => strand(listed(corners, (share): Vec3 => [radius * Math.cos(TURN * share), y, z + radius * Math.sin(TURN * share)]), true);
const slab = (x: number, y: number, z: number): Form => strand([[-x, y, -z], [x, y, -z], [x, y, z], [-x, y, z]], true);
const rail = (z: number, foot: number, half: number, posts: number): Form => joined(strand([[-half, foot + 0.17, z], [half, foot + 0.17, z]]), ...listed(posts, (share) => {
  const x = half * (2 * share - 1);
  return strand([[x, foot, z], [x, foot + 0.17, z]]);
}));
const nave = (foot: number, tall: number, depths: readonly number[], half: number): Form => joined(...depths.map((z) => arch(0, z, half, foot, tall)), ...SIDES.map((side) => strand([[side * half, foot, depths[0]!], [side * half, foot, depths.at(-1)!]])));

const terrace = (): Form => joined(slab(0.95, -0.3, 0.6), slab(0.95, -0.38, 0.6), rail(0.6, -0.3, 0.95, 13), rail(-0.6, -0.3, 0.95, 13), sun([0.35, 0.45, -0.7], 0.17, { rays: 12 }), ...SIDES.map((side) => arch(side * 0.55, -0.1, 0.2, -0.3, 0.62)));

const throne = (): Form => joined(
  nave(-0.5, 1.15, [-0.8, -0.4, 0, 0.4, 0.8], 0.62),
  strand([[-0.18, -0.4, -0.6], [-0.18, 0.32, -0.6], [0, 0.48, -0.6], [0.18, 0.32, -0.6], [0.18, -0.4, -0.6]]),
  strand([[-0.18, -0.12, -0.6], [-0.18, -0.12, -0.35], [0.18, -0.12, -0.35], [0.18, -0.12, -0.6]]),
  ...SIDES.map((side) => strand([[side * 0.18, -0.12, -0.35], [side * 0.18, -0.4, -0.35]])),
  ...[0.3, 0.4].map((half, step) => slab(half, -0.4 - 0.05 * step, half)),
);

const gallery = (): Form => joined(...[-0.6, 0.02].flatMap((foot) => [-0.72, -0.24, 0.24, 0.72].map((x) => arch(x, 0, 0.2, foot, 0.52))), ...[-0.6, 0, 0.62].map((y) => slab(0.98, y, 0.18)), rail(0.18, 0.02, 0.98, 15));

const rotunda = (): Form => joined(
  ...[0.8, 0.88].map((radius) => ring(radius, -0.45)),
  ring(0.8, 0.12),
  ...listed(10, (share) => {
    const [x, z] = [0.8 * Math.cos(TURN * share), 0.8 * Math.sin(TURN * share)];
    return joined(strand([[x, -0.45, z], [x, 0.12, z]]), strand(listed(9, (up): Vec3 => [x * Math.cos((TURN / 4) * up), 0.12 + 0.55 * Math.sin((TURN / 4) * up), z * Math.cos((TURN / 4) * up)])));
  }),
  ...[0.2, 0.34].map((radius, index) => strandMoving((time) => listed(24, (share): Vec3 => [radius * Math.cos(TURN * share), -0.42 + 0.02 * wave(time + index / 2), radius * Math.sin(TURN * share)]), true)),
);

const observatory = (): Form => joined(
  ...[0.95, 0.65, 0.35].map((radius) => strand(listed(32, (share): Vec3 => [radius * Math.cos(TURN * share), radius * Math.sin(TURN * share), 0]), true)),
  ...listed(12, (share) => strand([[0.35 * Math.cos(TURN * share), 0.35 * Math.sin(TURN * share), 0], [0.95 * Math.cos(TURN * share), 0.95 * Math.sin(TURN * share), 0]])),
  ...listed(5, (share, index) => {
    const [x, y] = [0.22 * Math.cos(TURN * share), 0.22 * Math.sin(TURN * share)];
    return strandMoving((time) => {
      const far = 0.05 + 0.02 * wave(time + index / 5);
      return [[x - far, y, -0.2], [x + far, y, -0.2]];
    });
  }),
);

const promenade = (): Form => joined(
  ...listed(7, (share) => {
    const x = 1.8 * (share - 0.5);
    return strand(listed(12, (turn): Vec3 => [x, -0.4 + 0.95 * Math.sin((TURN / 4) * turn), 0.55 - 0.95 * (1 - Math.cos((TURN / 4) * turn))]));
  }),
  ...[0, 0.35, 0.7, 1].map((turn) => strand([[-0.9, -0.4 + 0.95 * Math.sin((TURN / 4) * turn), 0.55 - 0.95 * (1 - Math.cos((TURN / 4) * turn))], [0.9, -0.4 + 0.95 * Math.sin((TURN / 4) * turn), 0.55 - 0.95 * (1 - Math.cos((TURN / 4) * turn))]])),
  slab(0.9, -0.4, 0.55),
  rail(0.42, -0.4, 0.9, 13),
);

const lobby = (): Form => joined(nave(-0.5, 0.95, [-0.5, 0.5], 0.85), ...listed(9, (share) => {
  const [y, z] = [-0.5 + 0.8 * share, 0.45 - 0.9 * share];
  return strand([[-0.32, y, z], [0.32, y, z], [0.32, y + 0.1, z], [-0.32, y + 0.1, z]], true);
}));

const ramp = (): Form => joined(
  strand([[-0.95, -0.5, -0.24], [0.5, 0.15, -0.24], [0.5, 0.15, 0.24], [-0.95, -0.5, 0.24]], true),
  ...listed(9, (share) => strand([[-0.95 + 1.45 * share, -0.5 + 0.65 * share, -0.24], [-0.95 + 1.45 * share, -0.5 + 0.65 * share, 0.24]])),
  ...SIDES.map((side) => strand([[-0.95, -0.32, side * 0.24], [0.5, 0.33, side * 0.24]])),
  strand([[0.5, 0.15, -0.5], [0.5, 0.75, -0.5], [0.5, 0.75, 0.5], [0.5, 0.15, 0.5]], true),
  ...SIDES.map((side) => strand([[0.5, 0.15, side * 0.5], [0.95, 0.15, side * 0.5], [0.95, 0.75, side * 0.5], [0.5, 0.75, side * 0.5]])),
);

const beneath = (): Form => joined(
  moving(palaceAloft(), () => ([x, y, z]) => [0.8 * x, 0.8 * y + 0.35, 0.8 * z]),
  strand(listed(16, (share): Vec3 => [0.05 * Math.cos(TURN * share), -0.32 + 0.05 * Math.sin(TURN * share), 0.5]), true),
  strand([[0, -0.37, 0.5], [0, -0.55, 0.5], [-0.05, -0.72, 0.5]]),
  strand([[0, -0.55, 0.5], [0.05, -0.72, 0.5]]),
  strand([[-0.08, -0.52, 0.5], [0, -0.42, 0.5], [0.1, -0.3, 0.5]]),
);

export const PALACE_ROOMS: Readonly<Record<RoomPlace, () => Form>> = {
  'airship-terrace': terrace,
  'airship-throne': throne,
  'airship-gallery': gallery,
  'airship-rotunda': rotunda,
  'airship-observatory': observatory,
  'airship-promenade': promenade,
  'airship-lobby': lobby,
  'airship-ramp': ramp,
  'airship-beneath': beneath,
};
