/** @central The medusas of the caves as they are now: each drifts on its own way (medusa-path.ts) and opens the way before whoever walks there (medusa-parting.ts), its arms trailing behind as it goes. The rows are what the graphics card draws: the place, the way it looks along, and how far its arms trail. */
import type { Restore } from '../../math/restore.ts';
import { add, distanceBetween, scale, sub, type Vec3 } from '../../math/vec3.ts';
import type { CaveCreature } from './cave-life.ts';
import type { CaveShape } from './cave-shape.ts';
import { type IsOpen, MEDUSA_PARTING, parted, type Parting, type WalkersWay, wayAfter, UNPARTED } from './medusa-parting.ts';
import { MEDUSA_DRIFT, medusaDriftsAt, type Swirling, swirlTrailOf } from './medusa-path.ts';

export const CAVE_MEDUSA_ROW = { floats: 8, trails: 0.3 } as const;

export interface CaveMedusas {
  readonly rows: () => Float32Array;
  readonly places: () => readonly Vec3[];
  readonly step: (walker: Vec3 | undefined, now: number, secondsSwirling: number, seconds: number) => void;
  readonly keep: () => Restore;
}

export const openIn = ({ column, rock }: Pick<CaveShape, 'column' | 'rock'>): IsOpen => ([x, y, z]) => {
  const here = column(x, z);
  return here !== undefined && rock(here, y) < 0;
};

export function createCaveMedusas(medusas: readonly CaveCreature[], shape: CaveShape): CaveMedusas {
  const middle = shape.plan.places.at(-1)!.at;
  const isOpen = openIn(shape);
  const rows = new Float32Array(Math.max(1, medusas.length) * CAVE_MEDUSA_ROW.floats);
  let partings: readonly Parting[] = medusas.map(() => UNPARTED);
  let places: readonly Vec3[] = [];
  let way: WalkersWay | undefined;

  const crowdingFor = (own: number) => (place: Vec3): number =>
    places.reduce((sum, other, index) => (index === own ? sum : sum + Math.max(0, MEDUSA_PARTING.bellWide * (medusas[own]!.size + medusas[index]!.size) - distanceBetween(place, other))), 0);
  const lay = (now: number, swirling: Swirling): void => {
    places = medusas.map((medusa, index) => {
      const { aside, velocity } = partings[index]!;
      const drifts = medusaDriftsAt(medusa, now, swirling);
      const ways = [MEDUSA_DRIFT.looksOn, -MEDUSA_DRIFT.looksBack].map((later) => medusaDriftsAt(medusa, now + later, swirling)) as [Vec3, Vec3];
      const looks = sub(...ways);
      const at = add(drifts, aside);
      const trail = sub(swirlTrailOf(medusa, at, swirling), scale(velocity, CAVE_MEDUSA_ROW.trails * medusa.size));
      rows.set([...at, looks[0], ...trail, looks[2]], index * CAVE_MEDUSA_ROW.floats);
      return at;
    });
  };
  lay(0, { middle, secondsSince: 0 });

  return {
    rows: () => rows,
    places: () => places,
    step: (walker, now, secondsSwirling, seconds) => {
      const swirling = { middle, secondsSince: secondsSwirling };
      const onward = walker && wayAfter(way, walker, seconds);
      way = onward;
      partings = medusas.map((medusa, index) => parted(partings[index]!, onward, { at: medusaDriftsAt(medusa, now, swirling), size: medusa.size, crowding: crowdingFor(index) }, isOpen, seconds));
      lay(now, swirling);
    },
    keep: () => {
      const kept = { partings, places, way, rows: rows.slice() };
      return () => {
        ({ partings, places, way } = kept);
        rows.set(kept.rows);
      };
    },
  };
}
