/** @central The most that each place may ask of the graphics card in one picture: points and passes. Each limit sits just above what the live world draws; make the place cheaper before raising one. */
import { FARTHEST_ZOOM } from '../src/app/follow-camera.ts';

export const DRAWING_LIMITS = {
  opening: { points: 3.8e6, passes: 36 },
  grass: { points: 3.3e6, passes: 39 },
  wood: { points: 5.6e6, passes: 39 },
  boat: { points: 1.6e6, passes: 38 },
  garden: { points: 6.7e6, passes: 51 },
  'far-portal': { points: 5e6, passes: 49 },
  'sand-grass': { points: 2.2e6, passes: 39, hour: 'noon' },
  medusas: { points: 3.3e6, passes: 41 },
  evening: { points: 5.5e6, passes: 49 },
  stairs: { points: 1.6e6, passes: 40, hour: 'noon' },
  mountain: { points: 3.3e6, passes: 39 },
  temple: { points: 3.5e6, passes: 43 },
  sierra: { points: 2.3e6, passes: 38 },
  cave: { points: 2.2e6, passes: 40 },
  gallery: { points: 0.3e6, passes: 30 },
  space: { points: 2e6, passes: 39, zoom: FARTHEST_ZOOM },
  'medusas-in-temple': { points: 6.3e6, passes: 41, hall: { hour: 15.6, being: [8, 0, 6], eye: [7.6, 1.7, 0.4], target: [-1, 1.35, 0] } },
  tree: { points: 1.2e6, passes: 36 },
};
