/** @central What bare hide is made of, from the cushions between its furrows to the grit on every fold. */
import type { MaterialGrammar } from '../material-grammar.wgsl.ts';

export const HIDE_GRAMMAR = {
  wanders: { metres: 1, by: 0 },
  bands: [
    { name: 'cushion', like: 'the crossed furrows on the flank of an elephant', made: 'furrows', metres: 0.8, stands: 0.075, shades: 0.2, crisp: 5, ways: [[0.55, 0.75, -0.37], [-0.5, 0.7, 0.5]], crosses: 0.75, leans: 0.5, bends: 0.8 },
    { name: 'rope', like: 'thick folds of hide lying side by side', made: 'furrows', metres: 0.13, stands: 0.016, shades: 0.12, crisp: 2.5, ways: [[0.72, 0.42, 0.55], [-0.2, 0.85, -0.48]], crosses: 0.35, leans: 0.42, bends: 1.1 },
    { name: 'crumb', like: 'the rough crust on those folds', made: 'creases', metres: 0.034, stands: 0.0035, shades: 0.06 },
    { name: 'step', like: 'flowing terraces of the thinnest skin', made: 'furrows', metres: 0.011, stands: 0.0016, shades: 0.1, crisp: 1.6, ways: [[0.35, 0.8, 0.48], [0.8, -0.3, 0.52]], crosses: 0, leans: 0.78, bends: 1.5 },
    { name: 'grit', like: 'the grain on every terrace', made: 'creases', metres: 0.0022, stands: 0.00025, shades: 0.08 },
  ],
} as const satisfies MaterialGrammar;
