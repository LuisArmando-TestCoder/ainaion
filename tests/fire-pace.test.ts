import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FIRE_KINDS, FIRE_LAYERS, FIRE_PACE, FLAME, FLAME_WGSL, fireBodyOf, flameOn, LIGHT_BEATS, puffsPerSecond } from '../src/engine/mappings/fire/index.ts';

const HEARTH = [flameOn('hearth', [0, 3000, 0]), flameOn('hearth', [0.1, 3000, 0]), flameOn('hearth', [0, 3000, 0.2])];
const beatsOf = (pace: number, { cells, rises }: { readonly cells: number; readonly rises: number }): number => (pace * cells * rises * FLAME.stretched) / FIRE_PACE.waveInCells;

test('no layer of a fire, nor its light, moves faster than a real fire of its width puffs', () => {
  for (const [name, { across }] of Object.entries(FIRE_KINDS)) {
    const { pace } = fireBodyOf([flameOn(name as keyof typeof FIRE_KINDS, [0, 3000, 0])]);
    for (const layer of Object.values(FIRE_LAYERS)) assert.ok(beatsOf(pace, layer) <= puffsPerSecond(across), name);
  }
  for (const beat of Object.values(LIGHT_BEATS)) assert.ok(beat / (2 * Math.PI) <= puffsPerSecond(FIRE_KINDS.hearth.across));
});

test('a flame that grows, shrinks or leans keeps its pace, so its flow never jumps however long one has played', () => {
  const { pace, own } = fireBodyOf(HEARTH);
  const changed = fireBodyOf(HEARTH.map((flame) => ({ ...flame, tall: flame.tall * 0.93, heat: 0.5, lean: [0.4, 0, 0] as const })).reverse());
  assert.deepEqual([changed.pace, changed.own], [pace, own]);
});

test('time enters a flame once, multiplied by its steady pace alone', () => {
  assert.deepEqual([...FLAME_WGSL.matchAll(/seconds \*[^;]*|\* seconds[^;]*/g)].map(([found]) => found), ['seconds * body.flow.w']);
});
