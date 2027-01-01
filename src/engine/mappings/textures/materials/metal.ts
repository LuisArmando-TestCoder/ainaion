/** @central The skin of any metal that hands have made and used: brass, iron, copper, steel, gold. Colour and shine belong to whoever wears it; the list says where it is dented, scratched, tarnished and eaten. Its frame has z along the way it was drawn or brushed, x across it and y out of it, in metres. It hears how `damp`, how `worn`, which scratches it and keeps it bright, and how `aged`, which spreads the tarnish and the pits. `METAL_PAINT` is what tarnish does to the colour and how much of the shine it leaves. */
import type { LayeredGrammar } from '../material-grammar.wgsl.ts';

export const METAL_PAINT = { tarnish: [0.34, 0.27, 0.2], verdigris: [0.24, 0.42, 0.33], keeps: 0.35 } as const;

export const METAL_GRAMMAR = {
  wanders: { metres: 1, by: 0 },
  hears: ['damp', 'worn', 'aged'],
  bands: [
    { name: 'tarnish', like: 'brown clouds on a brass lamp nobody has polished', made: 'creases', metres: 0.14, stands: 0, shades: 0.38, tints: [0.05, 0, -0.1], alone: 0.8, heeds: [{ of: 'aged', by: 0.8 }, { of: 'worn', by: -0.5 }] },
    { name: 'dent', like: 'the flat marks of the hammer', made: 'lumps', metres: 0.028, stands: -0.0016, shades: -0.14, rare: 0, worn: 0.6, tints: [0, 0, 0] },
    { name: 'pit', like: 'pits that rust or salt has eaten', made: 'lumps', metres: 0.0075, stands: -0.0011, shades: -0.55, rare: 0.55, worn: 0.8, tints: [-0.02, 0, 0.02], alone: 0.25, heeds: [{ of: 2, by: 0.8 }, { of: 'aged', by: 1 }, { of: 'damp', by: 0.5 }] },
    { name: 'scratch', like: 'scratches of keys and rings', made: 'furrows', metres: 0.0065, stands: 0.00009, shades: -0.16, crisp: 15, ways: [[0.9, 0.1, 0.25], [0.5, 0.1, 0.8]], crosses: 0.5, leans: 0.5, bends: 1.1, tints: [0, 0, 0], alone: 0.6, heeds: [{ of: 'worn', by: 1 }] },
    { name: 'brush', like: 'the fine lines of the polishing cloth', made: 'plates', metres: 0.0014, longer: 14, cut: 0.5, stands: 0.00003, shades: 0.12, tints: [0, 0, 0] },
  ],
} as const satisfies LayeredGrammar;
