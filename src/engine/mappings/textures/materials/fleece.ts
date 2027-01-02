/** @central A sheepskin or a fur throw that lies still: locks, tufts and single hairs, laid flat on what it covers. An animal that wears its coat has a pelt (pelt.wgsl.ts) and not this. Its frame has z the way the hair falls, x across it and y out of the skin, in metres. It hears how `damp`, which clumps it, how `worn`, which mats it flat, and how `aged`, which yellows it in patches. */
import type { LayeredGrammar } from '../material-grammar.wgsl.ts';

export const FLEECE_GRAMMAR = {
  wanders: { metres: 1, by: 0 },
  hears: ['damp', 'worn', 'aged'],
  bands: [
    { name: 'stain', like: 'the yellow stretches of an old sheepskin', made: 'creases', metres: 0.31, stands: 0.004, shades: 0.1, tints: [0.04, 0, -0.07], heeds: [{ of: 'aged', by: 0.9 }] },
    { name: 'lock', like: 'curled locks that part and show the shade between them', made: 'lumps', metres: 0.042, stands: 0.013, shades: 0.52, rare: 0, worn: 0.8, tints: [0.03, 0, -0.03], heeds: [{ of: 'worn', by: -0.4 }, { of: 'damp', by: 0.3 }] },
    { name: 'tuft', like: 'tufts that cling together at their tips', made: 'plates', metres: 0.013, longer: 3.5, cut: 0.6, stands: 0.0024, shades: 0.34, tints: [0.02, 0, -0.02], heeds: [{ of: 2, by: 0.6 }, { of: 'worn', by: -0.3 }] },
    { name: 'hair', like: 'single hairs lying side by side', made: 'plates', metres: 0.0029, longer: 15, cut: 0.5, stands: 0.0006, shades: 0.34, tints: [0.03, 0.01, -0.01], heeds: [{ of: 2, by: 0.5 }] },
    { name: 'fibre', like: 'the crimp of a fibre of wool', made: 'plates', metres: 0.0007, longer: 12, cut: 0.5, stands: 0.00012, shades: 0.26, tints: [0.01, 0.01, 0] },
  ],
} as const satisfies LayeredGrammar;
