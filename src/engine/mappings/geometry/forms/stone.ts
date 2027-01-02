/** @central What stone is shaped like, from the mass that broke loose down to the last chip a finger can feel. What is lower than that belongs to the skin of layered textures. `sunk` is how far the layers together are drawn into the plain body, so a stone never grows past the room it was given; `treads` is how much of them is left where the stone lies level, little wherever stairs, trees and feet must rest on it. `boulder` is measured in shares of its own reach, as one shape serves pebbles and blocks; `limestone`, a piece that fell from a cave roof, and `meteor` are measured so too, the last of iron that air has melted thumbprints into; `sandstone` is a cliff in metres, `canyon` the same stone in the great coloured beds of the desert, `column` what wind and sand leave of a dressed one, and `tiledRoof` how an old roof of glazed tiles lies. */
import { checkedForm } from '../form-grammar.ts';
import type { StoneForm } from '../stone-grammar.ts';

export const STONE_FORMS = {
  boulder: {
    courses: { metres: 0.21, dips: [0.3, -0.16], bends: 0.1, bendMetres: 1.1 },
    sunk: 0.07,
    treads: 0.12,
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
    treads: 0.12,
    layers: checkedForm([
      { name: 'column', like: 'tall blocks that the upright joints have parted', made: 'blocks', metres: 2.5, longer: 2.6, cut: 0.6, stands: 0.18 },
      { name: 'ledge', like: 'hard beds left standing over soft ones', made: 'beds', perCourse: 1, soft: 0.1, seam: 0.8, stands: 0.34 },
      { name: 'slab', like: 'faces where a slab came off', made: 'breaks', metres: 1.15, longer: 1.3, stands: 0.13, heeds: [{ of: 2, by: 0.5 }] },
      { name: 'course', like: 'the thinner beds within a bed, worn round', made: 'beds', perCourse: 4, soft: 0.3, seam: 0.8, stands: 0.075, heeds: [{ of: 2, by: -0.5 }] },
      { name: 'chip', like: 'edges a hand can close on', made: 'breaks', metres: 0.42, longer: 0.8, stands: 0.05, heeds: [{ of: 3, by: 0.6 }] },
    ]),
  },
  canyon: {
    courses: { metres: 3.4, dips: [0.02, -0.014], bends: 1.3, bendMetres: 24 },
    sunk: 0.55,
    treads: 0.12,
    layers: checkedForm([
      { name: 'column', like: 'tall blocks that the upright joints have parted', made: 'blocks', metres: 4.6, longer: 2.4, cut: 0.7, stands: 0.34 },
      { name: 'ledge', like: 'hard red beds left standing over soft pale ones', made: 'beds', perCourse: 1, soft: 0.08, seam: 0.8, stands: 0.55 },
      { name: 'slab', like: 'faces where a slab came down', made: 'breaks', metres: 2.1, longer: 1.5, stands: 0.26, heeds: [{ of: 2, by: 0.5 }] },
      { name: 'course', like: 'the thinner beds within a bed, worn round', made: 'beds', perCourse: 4, soft: 0.3, seam: 0.8, stands: 0.15, heeds: [{ of: 2, by: -0.5 }] },
      { name: 'chip', like: 'blocks as large as a chest, broken off an edge', made: 'breaks', metres: 0.85, longer: 0.8, stands: 0.1, heeds: [{ of: 3, by: 0.6 }] },
    ]),
  },
  meteor: {
    courses: { metres: 0.5, dips: [0, 0], bends: 0, bendMetres: 1 },
    sunk: 0.06,
    treads: 0.85,
    layers: checkedForm([
      { name: 'face', like: 'the blunt sides it was torn off with', made: 'breaks', metres: 0.62, longer: 0.9, stands: 0.075 },
      { name: 'bowl', like: 'hollows the glowing air has dug', made: 'pits', metres: 0.4, longer: 0.9, often: 0.6, stands: 0.05 },
      { name: 'thumb', like: 'thumbprints, side by side in the melted iron', made: 'pits', metres: 0.21, longer: 0.9, often: 0.9, stands: 0.04, heeds: [{ of: 2, by: 0.5 }] },
      { name: 'dimple', like: 'small prints on the crests between the large', made: 'pits', metres: 0.1, longer: 1, often: 0.8, stands: 0.014, heeds: [{ of: 3, by: 0.6 }] },
    ]),
  },
  tiledRoof: {
    courses: { metres: 0.46, dips: [0, 0], bends: 0, bendMetres: 1 },
    sunk: 0.035,
    treads: 1,
    layers: checkedForm([
      { name: 'sag', like: 'the waves of a roof whose rafters have given way a little', made: 'swells', metres: 2.1, longer: 1, stands: 0.03 },
      { name: 'slip', like: 'a patch of tiles that has slid in its mortar', made: 'blocks', metres: 1, longer: 1, cut: 0.05, stands: 0.022, heeds: [{ of: 1, by: -0.4 }] },
      { name: 'knock', like: 'tiles that are broken or were pushed in', made: 'breaks', metres: 0.5, longer: 0.9, stands: 0.02, heeds: [{ of: 2, by: 0.5 }] },
    ]),
  },
  column: {
    courses: { metres: 0.6, dips: [0, 0], bends: 0, bendMetres: 1 },
    sunk: 0.02,
    treads: 1,
    layers: checkedForm([
      { name: 'spall', like: 'faces where the sun has split a shell off', made: 'breaks', metres: 0.55, longer: 1.2, stands: 0.02 },
      { name: 'bite', like: 'hollows the blown sand has ground out', made: 'pits', metres: 0.34, longer: 1.3, often: 0.4, stands: 0.028, heeds: [{ of: 1, by: -0.5 }] },
      { name: 'chip', like: 'arrises that were knocked off', made: 'breaks', metres: 0.16, longer: 1, stands: 0.012, heeds: [{ of: 1, by: 0.6 }] },
    ]),
  },
  limestone: {
    courses: { metres: 0.46, dips: [0.12, -0.2], bends: 0.12, bendMetres: 1.6 },
    sunk: 0.08,
    treads: 1,
    layers: checkedForm([
      { name: 'block', like: 'the square pieces a cave roof comes down in', made: 'blocks', metres: 1.05, longer: 0.8, cut: 0.35, stands: 0.07 },
      { name: 'bed', like: 'a hard bed left standing over a washed one', made: 'beds', perCourse: 1, soft: 0.25, seam: 0.5, stands: 0.05, heeds: [{ of: 1, by: -0.4 }] },
      { name: 'slab', like: 'faces where a piece split off in the fall', made: 'breaks', metres: 0.5, longer: 0.7, stands: 0.035, heeds: [{ of: 2, by: 0.5 }] },
      { name: 'chip', like: 'corners knocked off on the floor', made: 'breaks', metres: 0.2, longer: 0.7, stands: 0.016, heeds: [{ of: 1, by: 0.6 }] },
    ]),
  },
} as const satisfies Readonly<Record<string, StoneForm>>;
