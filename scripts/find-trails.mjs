/** @central Looks for a `salt` of TRAIL_LOOPS whose paths need a bridge of every level, after the land or its rivers have changed: `node scripts/find-trails.mjs 700 740`. Each line names the salt, how many levels stand, how many paths there are, and the bridges. */
import { RIFT_OF_THE_WORLD } from '../tests/support/voluna-of-the-world.ts';
import { volunaAt } from '../src/engine/world/planets/voluna.ts';
import { WORLD_SEED } from '../src/engine/world/terrain-params.ts';
import { TRAIL_LOOPS } from '../src/engine/world/trails/index.ts';

const [from = TRAIL_LOOPS.salt, to = from + 1] = process.argv.slice(2).map(Number);
for (let salt = from; salt < to; salt++) {
  Object.assign(TRAIL_LOOPS, { salt });
  const { trails } = volunaAt(RIFT_OF_THE_WORLD);
  const standing = trails.bridgesOf(WORLD_SEED).map(({ level: { name } }) => name);
  const levels = [...new Set(standing)];
  console.log(salt, levels.length, trails.webOf(WORLD_SEED).loops.length, levels.map((name) => `${name} ${standing.filter((other) => other === name).length}`).join(', '), trails.bridgesOf(WORLD_SEED).map(({ long }) => long.toFixed(0)).join(' '));
}
