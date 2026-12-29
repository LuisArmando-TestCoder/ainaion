/** @central Sows the jungle on the very triangles of the plateau one walks on. Where each may stand is decided by the rules of Voluna's jungle biome, as for any biome of any planet: the triangles only offer spots. Toward the edge the giants thin out first and stand younger, the low plants go on farther, so no wall of trees ends the jungle. The plants are packed in runs, one for each square of land, so that what is behind the eyes or far away is never drawn. */
import type { Patient } from '../../math/patience.ts';
import { type Candidate, clumpAt, sowBiomePatiently } from '../../world/placement-rules.ts';
import { VOLUNA_BIOMES } from '../../world/planets/voluna.ts';
import { isBuiltOn } from '../../world/planets/voluna-ways.ts';
import { diceOf } from '../../world/sanctuary-plan.ts';
import { groundRound, holdsGiant, JUNGLE, JUNGLE_LAND, type JungleKind, jungleShare, offSalt, windDwarfs } from '../../world/roots/jungle.ts';
import { joinedLays, layRound } from '../../world/roots/ground-lay.ts';
import { isGiant, JUNGLE_TREES, planTree, type Post, postsOf, type GiantKind } from '../../world/roots/jungle-trees.ts';
import type { Spot } from '../../world/roots/root-plan.ts';
import { SALT_FRINGE } from '../../world/salt-fringe.ts';
import { groundBelowPatiently } from './ground-below.ts';
import type { RootSolid } from './root-mesh.ts';

export const JUNGLE_SOWN = { square: 48, fits: 0.7, keepsFromStones: { plants: 1.3, trunks: 1.5 } } as const;
export const JUNGLE_ROW_FLOATS = 16;
export const TRUNK_FLOATS = 4;

export interface JungleRun {
  readonly kind: JungleKind;
  readonly form: number;
  readonly centre: Spot;
  readonly first: number;
  readonly count: number;
}

export interface Jungle {
  readonly rows: Float32Array<ArrayBuffer>;
  readonly runs: readonly JungleRun[];
  readonly trunks: Float32Array<ArrayBuffer>;
  readonly lays: Float32Array<ArrayBuffer>;
}

export const LEVEL_GROUND: readonly number[] = [0, 0, 0, 0];

export function* sowJunglePatiently(solid: RootSolid, path: readonly Spot[]): Patient<Jungle> {
  const { corners, normals, triangles } = solid;
  const groundAt = yield* groundBelowPatiently(solid);
  const { seed, above, level, keepsFromPath, thinsToEdge: { flora, youngest } } = JUNGLE_LAND;
  const dice = diceOf(seed, 9);
  const trodden = path.filter(([, y]) => y > above - 20);
  function* candidatesOf(name: string): Generator<Candidate> {
    const { perSquare: scattered, sizes, trunk, minds, clumps, inClump, fromSalt } = JUNGLE[name as JungleKind];
    const thinsOver = trunk === undefined ? flora.plants : flora.trees;
    const perSquare = inClump?.perSquare ?? scattered;
    for (let at = 0; at < triangles.length; at += 3) {
      const [a, b, c] = [triangles[at]! * 3, triangles[at + 1]! * 3, triangles[at + 2]! * 3];
      const flat = Math.min(normals[a + 1]!, normals[b + 1]!, normals[c + 1]!);
      if (Math.min(corners[a + 1]!, corners[b + 1]!, corners[c + 1]!) < above || flat < level) continue;
      const square = Math.abs((corners[b]! - corners[a]!) * (corners[c + 2]! - corners[a + 2]!) - (corners[b + 2]! - corners[a + 2]!) * (corners[c]! - corners[a]!)) / 2;
      const share = jungleShare(corners[a]!, corners[a + 2]!, thinsOver, fromSalt);
      if (share <= 0) continue;
      const wanted = Math.floor((square * perSquare * share) / JUNGLE_SOWN.fits + dice());
      for (let plant = 0; plant < wanted; plant++) {
        const [u, v] = [Math.sqrt(dice()), dice()];
        const [x, y, z] = [0, 1, 2].map((axis) => corners[a + axis]! * (1 - u) + corners[b + axis]! * u * (1 - v) + corners[c + axis]! * u * v) as unknown as Spot;
        const grows = jungleShare(x, z, thinsOver, fromSalt);
        if (grows <= 0) continue;
        const dwarfed = windDwarfs(x, y, z);
        if (minds === 'wind' && dwarfed < 0.8) continue;
        if (trodden.some(([px, , pz]) => Math.hypot(px - x, pz - z) < keepsFromPath + (trunk ?? 0))) continue;
        const clump = clumps && clumpAt(clumps, x, z);
        if (clumps && !clump) continue;
        const inward = clump && inClump ? 1 + (inClump.tallest - 1) * (1 - clump.outward) ** 2 : 1;
        const size = (sizes[0] + (sizes[1] - sizes[0]) * dice()) * (trunk === undefined ? (0.8 + 0.2 * dwarfed) * (SALT_FRINGE.smallest + (1 - SALT_FRINGE.smallest) * offSalt(x, z, fromSalt)) : dwarfed * (youngest + (1 - youngest) * grows)) * inward;
        if (isGiant(name as JungleKind) && !holdsGiant(groundRound([x, y, z], JUNGLE_LAND.rootsReach * size, groundAt))) continue;
        yield { spot: [x, y, z], ground: { slope: 1 - flat, wet: 0, light: 1 }, size };
      }
    }
  }
  const placed = yield* sowBiomePatiently(VOLUNA_BIOMES.jungle!, candidatesOf);
  const sown = new Map<string, number[][]>();
  const trunks: number[] = [];
  const lays: Float32Array<ArrayBuffer>[] = [];
  const liesOn = (spot: Spot, size: number): readonly number[] => {
    const lay = layRound(spot, size, groundAt);
    const uneven = lay.reduce((most, metres, at) => (at % 2 ? Math.max(most, Math.abs(metres)) : most), 0);
    return [lays.push(lay) - 1, uneven * size, 0, 0];
  };
  const posts = new Map<string, readonly Post[]>();
  const postsFor = (kind: GiantKind, form: number): readonly Post[] => {
    const key = `${kind},${form}`;
    const known = posts.get(key) ?? postsOf(planTree(kind, form));
    posts.set(key, known);
    return known;
  };
  for (const { kind: name, spot: [x, y, z], size } of placed) {
    const kind = name as JungleKind;
    const { seen, yields, stem } = JUNGLE[kind];
    const form = isGiant(kind) ? Math.floor(dice() * JUNGLE_TREES[kind].forms) : 0;
    const key = [kind, form, Math.floor(x / JUNGLE_SOWN.square), Math.floor(z / JUNGLE_SOWN.square)].join();
    const { clumps, inClump } = JUNGLE[kind];
    const clump = clumps && inClump ? clumpAt(clumps, x, z) : undefined;
    const bouquet = clump && inClump ? [clump.away[0], clump.away[1], inClump.leans * clump.outward * (0.7 + 0.6 * dice()), 1 + (inClump.swaysMore - 1) * clump.outward] : [0, 0, 0, 1];
    const turn = dice() * 2 * Math.PI;
    const own = [dice(), dice()] as const;
    const { trunk } = JUNGLE[kind];
    if (isBuiltOn(x, z, trunk === undefined ? JUNGLE_SOWN.keepsFromStones.plants * size : trunk * size + JUNGLE_SOWN.keepsFromStones.trunks)) continue;
    const row = [x, y, z, turn, size, ...own, seen, bouquet[0]!, bouquet[1]!, bouquet[2]!, yields ? bouquet[3]! : -bouquet[3]!, ...(isGiant(kind) ? liesOn([x, y, z], size) : LEVEL_GROUND)];
    const group = sown.get(key);
    if (group) group.push(row);
    else sown.set(key, [row]);
    if (stem) trunks.push(x, y, z, stem * size);
    if (!isGiant(kind)) continue;
    for (const [out, over, girth] of postsFor(kind, form)) trunks.push(x + (out * Math.cos(turn) - over * Math.sin(turn)) * size, y, z + (out * Math.sin(turn) + over * Math.cos(turn)) * size, girth * size);
  }
  let first = 0;
  const runs = [...sown].map(([key, group]): JungleRun => {
    const [name, form] = key.split(',');
    const kind = name as JungleKind;
    const centre = [0, 1, 2].map((axis) => group.reduce((sum, row) => sum + row[axis]!, 0) / group.length) as unknown as Spot;
    const run = { kind, form: Number(form), centre, first, count: group.length };
    first += group.length;
    return run;
  });
  const rows = new Float32Array(Math.max(1, first) * JUNGLE_ROW_FLOATS);
  let at = 0;
  for (const group of sown.values()) for (const row of group) {
    rows.set(row, at);
    at += JUNGLE_ROW_FLOATS;
  }
  return { rows, runs, trunks: Float32Array.from(trunks), lays: joinedLays(lays) };
}
