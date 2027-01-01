/** @central The bark of every living tree, from the plates a hand can grip to the grain on a single fibre. Its frame is the limb: x and y from its heart, z along it. Every layer grows on the plates above it, so flakes lift on their crests and nothing lies in a cut that the plates did not leave. */
import type { LayeredGrammar } from '../material-grammar.wgsl.ts';

export const BARK_GRAMMAR = {
  wanders: { metres: 1, by: 0 },
  bands: [
    { name: 'ridge', like: 'the broad ropes of an old trunk that still show from across a clearing', made: 'plates', metres: 0.24, longer: 7, cut: 0.42, stands: 0.014, shades: 0.5, tints: [-0.03, 0, 0.03] },
    { name: 'plate', like: 'the long plates of an old oak that part and join again round deep furrows', made: 'plates', metres: 0.085, longer: 5.5, cut: 0.26, stands: 0.02, shades: 1.05, tints: [-0.06, 0, 0.05], heeds: [{ of: 1, by: 0.5 }] },
    { name: 'split', like: 'the cracks that break a long plate into blocks', made: 'plates', metres: 0.08, longer: 0.7, cut: 0.13, stands: 0.0022, shades: 0.16, tints: [0, 0, 0], heeds: [{ of: 1, by: 1.4 }] },
    { name: 'flake', like: 'thin scales that lift from a plate at their lower edge', made: 'plates', metres: 0.028, longer: 2.4, cut: 0.16, stands: 0.0022, shades: 0.42, tints: [0.05, 0.02, -0.02], heeds: [{ of: 2, by: 0.8 }] },
    { name: 'fibre', like: 'the stringy fibres that show where bark has torn', made: 'plates', metres: 0.0065, longer: 13, cut: 0.28, stands: 0.0006, shades: 0.34, tints: [0.05, 0.02, -0.02], heeds: [{ of: 3, by: -0.7 }, { of: 1, by: -0.4 }] },
    { name: 'grain', like: 'cork crumbs and dust on every scale', made: 'creases', metres: 0.0016, stands: 0.00018, shades: 0.2, tints: [0, 0, 0] },
  ],
} as const satisfies LayeredGrammar;
