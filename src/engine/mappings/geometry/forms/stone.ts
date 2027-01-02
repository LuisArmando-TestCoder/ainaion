/** @central What stone is shaped like, from the mass that broke loose down to the last chip a finger can feel. What is lower than that belongs to the skin of layered textures. `sunk` is how far the layers together are drawn into the plain body, so a stone never grows past the room it was given. `boulder` is measured in shares of its own reach, as one shape serves pebbles and blocks; `sandstone` is a cliff in metres. */
import { checkedForm } from '../form-grammar.ts';
import type { StoneForm } from '../stone-grammar.ts';

export const STONE_FORMS = {
  boulder: {
    courses: { metres: 0.21, dips: [0.3, -0.16], bends: 0.1, bendMetres: 1.1 },
    sunk: 0.07,
    layers: checkedForm([
      { name: 'slab', like: 'the great faces along which a block fell off its mountain', made: 'breaks', metres: 0.72, longer: 0.8, stands: 0.085 },
      { name: 'bed', like: 'hard and soft layers that weather into low steps', made: 'beds', perCourse: 1, soft: 0.22, seam: 0.5, stands: 0.022, heeds: [{ of: 1, by: -0.5 }] },
      { name: 'split', like: 'pieces that frost has parted but not yet thrown off', made: 'blocks', metres: 0.46, longer: 0.55, cut: 0.75, stands: 0.026, heeds: [{ of: 2, by: 0.5 }] },
      { name: 'chip', like: 'scars where a corner was knocked off', made: 'breaks', metres: 0.17, longer: 0.7, stands: 0.02, heeds: [{ of: 3, by: 0.6 }] },
      { name: 'knap', like: 'small scallops along a broken edge', made: 'breaks', metres: 0.065, longer: 0.8, stands: 0.007, heeds: [{ of: 1, by: 0.6 }] },
    ]),
  },
  sandstone: {
    courses: { metres: 1.7, dips: [0.05, -0.03], bends: 0.9, bendMetres: 9 },
    sunk: 0.3,
    layers: checkedForm([
      { name: 'column', like: 'tall blocks that the upright joints have parted', made: 'blocks', metres: 2.5, longer: 2.6, cut: 0.6, stands: 0.18 },
      { name: 'ledge', like: 'hard beds left standing over soft ones', made: 'beds', perCourse: 1, soft: 0.1, seam: 0.8, stands: 0.34 },
      { name: 'slab', like: 'faces where a slab came off', made: 'breaks', metres: 1.15, longer: 1.3, stands: 0.13, heeds: [{ of: 2, by: 0.5 }] },
      { name: 'course', like: 'the thinner beds within a bed, worn round', made: 'beds', perCourse: 4, soft: 0.3, seam: 0.8, stands: 0.075, heeds: [{ of: 2, by: -0.5 }] },
      { name: 'chip', like: 'edges a hand can close on', made: 'breaks', metres: 0.42, longer: 0.8, stands: 0.05, heeds: [{ of: 3, by: 0.6 }] },
    ]),
  },
} as const satisfies Readonly<Record<string, StoneForm>>;
