/** @central The down of the white giants, from the lock a climber can lie in to the fibres of a single hair. */
import type { Pelt } from '../pelt.wgsl.ts';

export const DOWN_PELT = {
  stands: 0.66,
  seed: 178,
  combed: [-0.8, -0.62, 0],
  hears: ['matted'],
  layers: [
    { name: 'lock', like: 'heavy locks that part and lie over each other on a white lion', metres: 0.56, longer: 2.3, shortest: 0.62, narrows: 1.5, rounds: 0.55, draws: 0.34, parts: 0.35, ragged: 0.5, shades: 0.14, tints: [0.05, 0.035, 0.01] },
    { name: 'tuft', like: 'the pointed tufts in the winter coat of an arctic fox', metres: 0.17, longer: 3, shortest: 0.6, narrows: 1.5, rounds: 0.5, draws: 0.4, parts: 0.3, ragged: 0.45, shades: 0.14, tints: [0.03, 0.03, 0.035], heeds: [{ of: 'matted', by: 0.7 }] },
    { name: 'strand', like: 'strands of silk that cling together', metres: 0.042, longer: 6, shortest: 0.45, narrows: 1.4, rounds: 0.5, draws: 0.3, parts: 0.2, ragged: 0.2, shades: 0.2, tints: [0.05, 0.045, 0.03], heeds: [{ of: 1, by: -0.5 }, { of: 'matted', by: 0.5 }] },
    { name: 'hair', like: 'single hairs, a few of them pale gold', metres: 0.012, longer: 11, shortest: 0.6, narrows: 2, rounds: 0.5, draws: 0.2, parts: 0, ragged: 0, shades: 0.24, tints: [0.05, 0.03, -0.02], heeds: [{ of: 1, by: -0.3 }, { of: 2, by: -0.3 }, { of: 'matted', by: -0.7 }] },
    { name: 'fibre', like: 'the fibres a hair frays into', metres: 0.0035, longer: 16, shortest: 0.6, narrows: 2, rounds: 0.4, draws: 0, parts: 0, ragged: 0, shades: 0.16, tints: [0.04, 0.04, 0.05], heeds: [{ of: 1, by: 0.4 }] },
  ],
} as const satisfies Pelt;
