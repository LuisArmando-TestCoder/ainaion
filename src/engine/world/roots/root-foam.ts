/** @central The stone foam the land of roots is made of, like the inside of a bone or a cheese. Bubbles stand round scattered middles, and the stone is what is left between them: walls where two bubbles meet, filaments where three do. `holes` is the one knob, from 0 to 1. Every step along it opens the walls by the same factor, from closed bubbles to bare filaments. The filaments have a girth of their own that the knob never touches, so however far it is turned they stay whole and joined. The foam is drawn out downward and wound about the heart, so from afar the filaments run down like roots. */
import { smoothstep } from '../../math/smoothstep.ts';
import { smoothMax } from '../noise.ts';

export const ROOT_FOAM = {
  heart: [0, 118],
  bubble: 54,
  drawn: 1.8,
  twist: 1.9,
  strays: 0.94,
  wall: 3.4,
  shut: 27,
  bare: 1.6,
  girth: { thin: 1.25, thick: 8, metres: 95, ragged: 2.2 },
  blend: 2.2,
  sway: { by: 7, metres: 74 },
  flare: { crown: 104, foot: -165, narrow: 10, wide: 156, frays: 34 },
  terrace: { rise: 5.2, share: 0.3, soft: 0.5 },
  seed: 1907,
} as const;

const scrambled = (i: number, j: number, k: number, salt: number): number => {
  let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263) ^ Math.imul(k, 1440662683) ^ Math.imul(salt, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2654435761);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};

const flareAt = (y: number): number => {
  const { crown, foot, narrow, wide } = ROOT_FOAM.flare;
  const down = Math.max(0, Math.min(1.1, (crown - y) / (crown - foot)));
  return narrow + (wide - narrow) * down ** 0.42;
};

const levelled = (y: number): number => {
  const { rise, share, soft } = ROOT_FOAM.terrace;
  const level = y / rise;
  const step = Math.floor(level);
  return y + ((step + smoothstep(0.5 - soft / 2, 0.5 + soft / 2, level - step)) * rise - y) * share;
};

export function foamOf(holes: number): (x: number, y: number, z: number, rugged?: number) => number {
  const { heart, bubble, drawn, twist, strays, wall, shut, bare, girth, blend, sway, flare, seed } = ROOT_FOAM;
  const reach = shut * (bare / shut) ** holes;
  const sites = new Map<number, Float64Array>();
  const siteAt = (i: number, j: number, k: number): Float64Array => {
    const key = (i + 128) + (j + 128) * 256 + (k + 128) * 65536;
    let site = sites.get(key);
    if (!site) {
      const at = (cell: number, salt: number): number => (cell + 0.5 + (scrambled(i, j, k, seed + salt) - 0.5) * strays) * bubble;
      site = Float64Array.of(at(i, 1), at(j, 2), at(k, 3));
      sites.set(key, site);
    }
    return site;
  };
  return (x, y, z, rugged = 0) => {
    const [fromX, fromZ] = [x - heart[0], z - heart[1]];
    const out = Math.hypot(fromX, fromZ);
    const edge = flareAt(y);
    if (out > edge + 12 || y > flare.crown + 12) return -12;
    const turn = twist * ((flare.crown - y) / (flare.crown - flare.foot));
    const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
    const wave = 2 * Math.PI / sway.metres;
    const px = fromX * cos - fromZ * sin + sway.by * Math.sin(y * wave + fromZ * wave * 0.6);
    const pz = fromX * sin + fromZ * cos + sway.by * Math.sin(y * wave * 0.83 + 1.7 + fromX * wave * 0.7);
    const py = levelled(y) / drawn + 0.5 * sway.by * Math.sin((fromX + fromZ) * wave * 0.8);
    const [i, j, k] = [Math.floor(px / bubble), Math.floor(py / bubble), Math.floor(pz / bubble)];
    let [first, second, third] = [Infinity, Infinity, Infinity];
    for (let c = k - 1; c <= k + 1; c++) for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
      const site = siteAt(a, b, c);
      const [dx, dy, dz] = [px - site[0]!, py - site[1]!, pz - site[2]!];
      const metres = dx * dx + dy * dy + dz * dz;
      if (metres < first) [first, second, third] = [metres, first, second];
      else if (metres < second) [second, third] = [metres, second];
      else if (metres < third) third = metres;
    }
    first = Math.sqrt(first);
    const toWall = (Math.sqrt(second) - first) * 0.58;
    const toOther = (Math.sqrt(third) - first) * 0.58;
    const toFilament = Math.sqrt(Math.max(0, toWall * toWall + toOther * toOther - toWall * toOther)) * 1.155;
    const swell = 0.5 + 0.5 * Math.sin(px * 2 * Math.PI / girth.metres + 1.3) * Math.cos(pz * 2 * Math.PI / (girth.metres * 1.2) + py * 0.021);
    const frays = 1 - smoothstep(edge - Math.min(flare.frays, edge / 2), edge + 6, out);
    const thick = (girth.thin + (girth.thick - girth.thin) * swell ** girth.ragged) * frays - 3 * (1 - frays);
    const web = Math.min(wall * (1 - toFilament / reach), wall) - toWall;
    return smoothMax(thick - toFilament, web - 8 * (1 - frays), blend) * 0.75 - rugged * Math.max(0.12, Math.min(1, thick / 4.5));
  };
}
