/** @central The titanic rift in the planetoid, before any root fills it. Two walls wander along it, bulge and step back in ledges, and are folded into great upright ribs. Above the rim lies the surface of the planetoid itself, a rolling plain. Lengths are metres, above zero in stone. */
import { keptByPlace } from '../../math/kept-by-place.ts';
import { smoothstep } from '../../math/smoothstep.ts';
import { gradientNoise3, smoothMax, smoothMin } from '../noise.ts';
import { SALT_FRINGE, shoreFloor } from '../salt-fringe.ts';
import { FAR_PLAIN, saltInland, saltLevel } from './salar.ts';

export const GORGE = {
  rim: 168,
  half: 158,
  wanders: { by: 34, metres: 940 },
  swells: { by: 30, metres: 430 },
  leans: 0.13,
  ledge: { every: 37, by: 7 },
  ribs: { metres: 34, tall: 210, by: 13 },
  vines: { girth: 5.6, every: [12.5, 17], slants: [0.34, -0.47], sways: { by: 6, metres: 71 } },
  hills: { by: 7, metres: 210 },
  lip: 16,
  noise: 907,
  solid: 24,
  ends: { near: [-500, -330], far: [620, 800], shut: 80 },
  levels: { across: [380, 480], near: [-520, -420], far: [720, 820] },
} as const;

const TURN = 2 * Math.PI;
export const wave = (at: number, metres: number, from: number): number => 0.65 * Math.sin((at / metres) * TURN + from) + 0.35 * Math.sin((at / metres) * TURN * 2.3 + from * 1.7);

export const rollingShare = (x: number, z: number): number => (1 - smoothstep(...GORGE.levels.across, Math.abs(x))) * (1 - smoothstep(...GORGE.levels.far, z)) * smoothstep(...GORGE.levels.near, z);

export const riftShuts = (z: number): number => smoothstep(...GORGE.ends.far, z) + 1 - smoothstep(...GORGE.ends.near, z);

export const plainAt = keptByPlace((x: number, z: number): number => {
  const rolling = rollingShare(x, z);
  const land = FAR_PLAIN + (GORGE.rim - FAR_PLAIN + GORGE.hills.by * wave(x, GORGE.hills.metres, 0.4) * wave(z, GORGE.hills.metres * 1.3, 2.1)) * rolling;
  const inland = saltInland(x, z);
  const { soft, letsGo } = SALT_FRINGE.rises;
  const byShore = rolling * (1 - smoothstep(...letsGo, inland));
  return saltLevel(byShore === 0 ? land : land + (smoothMax(land, FAR_PLAIN + shoreFloor(inland), soft) - land) * byShore, x, z);
});

const SIDES = [0, 2.4] as const;
const WANDERS_AT_HEART = wave(118, GORGE.wanders.metres, 0);
const level = { y: NaN, z: NaN, middle: 0, widths: [0, 0] as [number, number] };

export function intoWall(x: number, y: number, z: number): number {
  if (level.y !== y || level.z !== z) {
    const { rim, half, wanders, swells, leans, ledge } = GORGE;
    const shuts = riftShuts(z);
    const widthOn = (side: number): number => -GORGE.ends.shut * shuts + (1 - shuts) * (half + swells.by * wave(z, swells.metres, 1.2 + side) + leans * (y - rim * 0.4) + ledge.by * wave(y + 9 * wave(z, 160, side), ledge.every * 2, side));
    level.y = y;
    level.z = z;
    level.middle = wanders.by * (wave(z, wanders.metres, 0) - WANDERS_AT_HEART);
    level.widths = [widthOn(SIDES[0]), widthOn(SIDES[1])];
  }
  const off = x - level.middle;
  return Math.abs(off) - level.widths[off < 0 ? 0 : 1];
}

function vinesOn(y: number, z: number): number {
  const { girth, every, slants, sways } = GORGE.vines;
  let most = 0;
  for (let family = 0; family < 2; family++) {
    const across = (z + slants[family]! * y + sways.by * wave(y + 40 * family, sways.metres, family * 1.9)) / every[family]!;
    const aside = (across - Math.floor(across) - 0.5) * every[family]!;
    most = Math.max(most, Math.sqrt(Math.max(0, girth * girth - aside * aside)));
  }
  return most;
}

export function gorgeStone(x: number, y: number, z: number, bare: number = intoWall(x, y, z)): number {
  const { ribs, lip, noise, solid } = GORGE;
  const under = (plainAt(x, z) - y) * 0.92;
  if (bare > solid + ribs.by || bare < -solid - ribs.by) return smoothMin(bare, under, lip);
  const fold = 1 - Math.min(1, 3 * Math.abs(gradientNoise3(x / ribs.metres, y / ribs.tall, z / ribs.metres, noise)));
  return smoothMin(bare + (ribs.by * (fold * fold - 0.25) + vinesOn(y, z)) * smoothstep(0, 40, under), under, lip);
}
