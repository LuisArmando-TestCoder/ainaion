/** @central What makes the front of the hotel a house out of a fairy tale: two round turrets with pointed caps, a steep roof of slate with three gables, lit attic windows, lanterns by the door and on the terrace. It is seen from afar and from the terrace, never from inside. */
import { block, HOTEL, type HotelSpot } from './hotel-measures.ts';
import { type Furnished, lantern, type Turned } from './hotel-furniture.ts';
import type { HotelPaint } from './hotel-paints.ts';

export const HOTEL_FRONT = {
  turret: { aside: 11.3, ahead: -0.25, radius: 1.45, core: 1.02, sinks: 1.6, tall: 13.3, cap: 17.6 },
  roof: { from: [-0.55, 13.45], to: [4.6, 17.9], half: 9.9 },
  gable: { asides: [-6.2, 0, 6.2], half: 1.95, ahead: -0.3, base: 13.1, apex: 17.3, eaves: 0.28 },
  attic: { up: 13.75, size: 1.05 },
} as const;

export interface Sheet {
  readonly corners: readonly HotelSpot[];
  readonly paint: HotelPaint;
}

const { turret, roof, gable, attic } = HOTEL_FRONT;
const [EAVES, RIDGE] = [roof.from, roof.to];
const slopeAt = (up: number): number => EAVES[0] + ((up - EAVES[1]) / (RIDGE[1] - EAVES[1])) * (RIDGE[0] - EAVES[0]);

const turrets: readonly Turned[] = [-1, 1].flatMap((side): readonly Turned[] => {
  const at: HotelSpot = [turret.ahead, 0, side * turret.aside];
  const { radius: r, tall, cap, sinks } = turret;
  const band = (up: number): Turned => ({ at, paint: 'carved', outline: [[r, up - 0.16], [r + 0.12, up - 0.08], [r + 0.12, up + 0.06], [r, up + 0.12]] });
  return [
    { at, paint: 'front', outline: [[r + 0.18, -sinks], [r + 0.12, 0.5], [r, 0.7], [r, tall - 0.9], [r + 0.3, tall - 0.2], [r + 0.3, tall]] },
    ...[HOTEL.storey, 2 * HOTEL.storey, 3 * HOTEL.storey].map(band),
    { at, paint: 'slate', outline: [[r + 0.62, tall - 0.12], [r + 0.3, tall + 0.35], [r * 0.62, tall + 1.7], [r * 0.24, tall + 3.1], [0.03, cap - 0.2]] },
    { at, paint: 'brass', outline: [[0.02, cap - 0.3], [0.13, cap - 0.1], [0.02, cap + 0.05], [0.004, cap + 0.55]] },
  ];
});

const lanterns: readonly Partial<Furnished>[] = [
  ...[-1, 1].map((side) => lantern([-0.42, 2.7, side * 1.75], 0.28, 5)),
  lantern([-5.92, 1.35, -10.92], 0.18, 3),
  lantern([-5.92, 1.35, 4.4], 0.18, 3),
];

export const FRONT_FURNISHED: Furnished = {
  blocks: [
    ...[-1, 1].map((side) => ({ ...block([-0.5, 0], [2.96, 3.02], [side * 1.75 - 0.03, side * 1.75 + 0.03]), paint: 'brass' as const, isSoft: true })),
    ...[-1, 1].map((side) => ({ ...block([turret.ahead - turret.core, turret.ahead + turret.core], [-turret.sinks, turret.tall], [side * turret.aside - turret.core, side * turret.aside + turret.core]), paint: 'ashlar' as const })),
  ],
  turned: [...turrets, ...lanterns.flatMap(({ turned = [] }) => turned)],
  lamps: lanterns.flatMap(({ lamps = [] }) => lamps),
};

const gables: readonly Sheet[] = gable.asides.flatMap((aside): readonly Sheet[] => {
  const { half, ahead, base, apex, eaves } = gable;
  const falls = (apex - base) / half;
  const tip: HotelSpot = [ahead - eaves, apex + 0.12, aside];
  return [
    { corners: [[ahead, base, aside - half], [ahead, apex, aside], [ahead, base, aside + half]], paint: 'front' },
    ...[-1, 1].map((side): Sheet => {
      const low = base - eaves * falls;
      const foot = aside + side * (half + eaves);
      return { corners: [[ahead - eaves, low + 0.12, foot], tip, [slopeAt(apex + 0.12), apex + 0.12, aside], [Math.max(0, slopeAt(low + 0.12)), low + 0.12, foot]], paint: 'slate' };
    }),
    ...[-1, 1].map((side): Sheet => ({ corners: [[ahead - eaves, base - eaves * falls - 0.12, aside + side * (half + eaves)], [ahead - eaves, base - eaves * falls + 0.14, aside + side * (half + eaves)], [ahead - eaves, apex + 0.14, aside], [ahead - eaves, apex - 0.3, aside]], paint: 'darkwood' })),
  ];
});

export const FRONT_SHEETS: readonly Sheet[] = [
  { corners: [[EAVES[0], EAVES[1], -roof.half], [EAVES[0], EAVES[1], roof.half], [RIDGE[0], RIDGE[1], roof.half], [RIDGE[0], RIDGE[1], -roof.half]], paint: 'slate' },
  { corners: [[EAVES[0], EAVES[1], -roof.half], [EAVES[0], EAVES[1], roof.half], [0, EAVES[1] - 0.25, roof.half], [0, EAVES[1] - 0.25, -roof.half]], paint: 'darkwood' },
  ...gables,
];

export const ATTIC_WINDOWS: readonly { readonly at: HotelSpot; readonly size: number }[] = gable.asides.map((aside) => ({ at: [gable.ahead, attic.up, aside], size: attic.size }));
export const TURRET_WINDOWS: readonly { readonly at: HotelSpot; readonly size: number }[] = [-1, 1].flatMap((side) => [1.2, 4.6, 8, 11.1].map((up) => ({ at: [turret.ahead - turret.radius + 0.05, up, side * turret.aside] as const, size: 0.72 })));
