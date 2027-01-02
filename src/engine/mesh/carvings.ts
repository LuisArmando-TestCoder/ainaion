/** @central Every figure that is carved out of one stone, by name, and where one stands: in the plain frame of its own middle, so it is never bent with the ground. Each is worked out once, whoever asks first; a name can be sent to another thread, its formulas cannot. `soiledBy` is how dark the soil in its folds leaves the stone, for the plain body and for the carved skin alike. */
import { add, cross, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { carved, type Carved } from '../mappings/geometry/index.ts';
import { GUARDIAN } from './temple-guardian.ts';
import type { Paint, Place } from './work-shapes.ts';

const once = (make: () => Carved): (() => Carved) => {
  let made: Carved | undefined;
  return () => (made ??= make());
};

export const CARVINGS = { guardian: once(() => carved(GUARDIAN)) } as const;

export const SOILED_FOLDS = 0.5;
export const soiledBy = (open: number): number => 1 - SOILED_FOLDS * (1 - open);

export interface PlacedCarving {
  readonly figure: keyof typeof CARVINGS;
  readonly paint: Paint;
  readonly at: Vec3;
  readonly ahead: Vec3;
  readonly up: Vec3;
  readonly aside: Vec3;
}

export function placedCarving(figure: PlacedCarving['figure'], paint: Paint, place: Place): PlacedCarving {
  const at = place(0, 0, 0);
  const up = normalize(sub(place(0, 1, 0), at));
  const aside = normalize(cross(sub(place(1, 0, 0), at), up));
  return { figure, paint, at, up, aside, ahead: cross(up, aside) };
}

export const turnedWith = ({ ahead, up, aside }: PlacedCarving, [x, y, z]: Vec3): Vec3 => add(scale(ahead, x), add(scale(up, y), scale(aside, z)));
