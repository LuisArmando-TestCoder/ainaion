/** @central The most that each place may ask of the graphics card in one picture: points and passes, and where a place names them the `groups` that reckoning runs in. `stands` puts the being on one spot that no button leads to, and `farCaves` on the floor of the far caves, looking from the first spot to the second, and `chord` so many metres into the straight tunnel. Each limit sits just above what the live world draws; make the place cheaper before raising one. A place that sees running water pays one pass more than its neighbours: water asks how deep the ground lies under it, and no pass may read the depth that it draws on. WIDEST_BOUNDS holds how far the bounds may reach inside which every lit pixel asks about a shadow body or the giants' prints: one bound around things that stand far apart makes the whole view pay for them. A place with few prints near it reaches for far ones and may name a wider limit of its own. */
import { FARTHEST_ZOOM } from '../src/app/follow-camera.ts';

export const DRAWING_LIMITS = {
  opening: { points: 3.7e6, passes: 37 },
  grass: { points: 3.3e6, passes: 40 },
  wood: { points: 4.5e6, passes: 39 },
  boat: { points: 1.1e6, passes: 38 },
  garden: { points: 6.6e6, passes: 51 },
  'far-portal': { points: 4.1e6, passes: 49 },
  'sand-grass': { points: 1.7e6, passes: 39, hour: 'noon' },
  medusas: { points: 3.3e6, passes: 41 },
  evening: { points: 4.8e6, passes: 49 },
  stairs: { points: 1.2e6, passes: 40, hour: 'noon' },
  mountain: { points: 2.9e6, passes: 39 },
  temple: { points: 3.2e6, passes: 43 },
  sierra: { points: 2e6, passes: 38 },
  cave: { points: 2e6, passes: 40, zoom: 1, opens: 'roots' },
  jungle: { points: 7e6, passes: 24, zoom: 1, opens: 'roots' },
  'giant-forest': { points: 2.5e6, passes: 26, zoom: 1, opens: 'roots' },
  'tall-grove': { points: 3.5e6, passes: 26, zoom: 1, opens: 'roots', stands: { at: [2186.465589890746, 1972.9993541593583, -3757.9200767945727], facing: [0.5468358069845127, 0.5671157000938778, 0.6159142658736098] } },
  salt: { points: 2e6, passes: 25, zoom: 1, opens: 'roots' },
  gallery: { points: 0.3e6, passes: 30 },
  space: { points: 2e6, passes: 39, zoom: FARTHEST_ZOOM },
  'medusas-in-temple': { points: 5.7e6, passes: 41, hall: { hour: 15.6, being: [8, 0, 6], eye: [7.6, 1.7, 0.4], target: [-1, 1.35, 0] } },
  tree: { points: 1.2e6, passes: 37 },
  rift: { points: 3.7e6, passes: 43, zoom: 1, opens: 'roots' },
  'falls-garden': { points: 4e6, passes: 26, zoom: 1, groups: 45000, opens: 'roots', hour: 'noon', stands: { at: [2206.8812647805125, 3322.451735247939, -2812.0334747701745], facing: [-0.8129040064806119, 0.5120470662768133, 0.27747950945083866] } },
  'stone-roots': { points: 2.9e6, passes: 24, zoom: 1, opens: 'roots', along: 0.3 },
  'light-tree': { points: 2.7e6, passes: 27, zoom: 1, opens: 'roots', farCaves: [[-30, -85], [-28, -150]] },
  'cave-mountain': { points: 2.7e6, passes: 27, zoom: 1, opens: 'roots', farCaves: [[-161, -236], [-212, -322]] },
  'cave-temple': { points: 2.4e6, passes: 27, zoom: 1, opens: 'roots', farCaves: [[-207.4, -317.4], [-212, -322]] },
  glowworms: { points: 2.4e6, passes: 27, zoom: 1, opens: 'roots', farCaves: [[-346, -120], [-346, -60]] },
  doline: { points: 2.4e6, passes: 24, zoom: 1, opens: 'roots', farCaves: [[-343, 350], [-343, 420]] },
  'straight-tunnel': { points: 3e5, passes: 24, zoom: 1, opens: 'roots', chord: 2550 },
  'tunnel-mouth': { points: 1e6, passes: 24, zoom: 1, opens: 'roots', chord: 5070 },
};

export const WIDEST_BOUNDS = {
  'the being\'s own shadow': { buffer: 'shadow casters', metres: 2 },
  'any shadow body': { buffer: 'shadow casters', metres: 60 },
  'giant prints': { buffer: 'giant prints', metres: 300 },
};
