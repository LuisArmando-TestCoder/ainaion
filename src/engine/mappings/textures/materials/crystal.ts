/** @central The skin of a crystal that grew in a cave: quartz, amethyst, flint or one with a film on it. Light goes through it, so its layers hardly have a colour and speak by how they tilt a reflection. Its frame is the crystal: y along its axis, in metres. It hears `side`, 1 on the long sides and 0 on the faces of its point, and how `milky` it is, for what grew fast and cloudy is rough to the finger. Its habit, the planes it is cut by, is shape and not skin (world/crystal/crystal-habit.ts). */
import type { LayeredGrammar } from '../material-grammar.wgsl.ts';

export const CRYSTAL_GRAMMAR = {
  wanders: { metres: 1, by: 0 },
  hears: ['side', 'milky'],
  bands: [
    { name: 'zone', like: 'stretches where it grew in haste, between others that stayed like glass', made: 'creases', metres: 0.43, stands: 0.0016, shades: 0.05, tints: [0, 0, 0], alone: 1 },
    { name: 'stria', like: 'the fine level steps in which the long sides of quartz have grown', made: 'furrows', metres: 0.021, stands: 0.0006, shades: 0.08, crisp: 2, ways: [[0.01, 1, 0.01], [0.02, 1, -0.02]], crosses: 0.9, leans: 0.85, bends: 0.5, tints: [0, 0, 0], alone: 0.02, heeds: [{ of: 1, by: 1.3 }, { of: 'side', by: 0.8 }] },
    { name: 'hillock', like: 'low hills on the faces of the point, where a new sheet began to grow', made: 'creases', metres: 0.07, stands: 0.0012, shades: 0.06, tints: [0, 0, 0], alone: 1, heeds: [{ of: 'side', by: -0.7 }] },
    { name: 'thread', like: 'finer steps between two steps', made: 'furrows', metres: 0.007, stands: 0.00014, shades: 0.08, crisp: 2, ways: [[0.02, 1, 0.01], [0.01, 1, -0.03]], crosses: 0.4, leans: 0.8, bends: 0.4, tints: [0, 0, 0], alone: 0.1, heeds: [{ of: 1, by: 0.7 }, { of: 'side', by: 0.8 }] },
    { name: 'etch', like: 'small pits that warm water has eaten', made: 'lumps', metres: 0.006, stands: -0.00016, shades: -0.2, rare: 0.7, worn: 0.8, tints: [0, 0, 0], alone: 0.5, heeds: [{ of: 'milky', by: 0.8 }] },
    { name: 'frost', like: 'the dull breath on a face that never grew clear', made: 'lumps', metres: 0.0014, stands: 0.00012, shades: 0.14, rare: 0, worn: 0.8, tints: [0, 0, 0], alone: 0, heeds: [{ of: 'milky', by: 1 }] },
  ],
} as const satisfies LayeredGrammar;
