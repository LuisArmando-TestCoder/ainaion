/** @central What the picture needs to know about a ship between the planets. The ship is drawn where it left the first planet's space, for only there are numbers fine enough for its rivets, and `metres` says how far it really is from that spot. The heavens are drawn from the true place, so Saturn, its rings and the black hole fall behind and Jupiter and Voluna come nearer, each a ball counted from the eye. */
import { sub, type Vec3 } from '../../math/vec3.ts';
import type { Body, BodyName } from './star-map.ts';

export interface SeenBall {
  readonly at: Vec3;
  readonly radius: number;
}

export interface Adrift {
  readonly metres: Vec3;
  readonly jupiter: SeenBall;
  readonly voluna: SeenBall;
}

export function adriftAt(place: Vec3, drawnAt: Vec3, bodies: readonly Body[]): Adrift {
  const ballOf = (name: BodyName): SeenBall => {
    const { at, radius } = bodies.find((body) => body.name === name)!;
    return { at: sub(at, place), radius };
  };
  return { metres: sub(place, drawnAt), jupiter: ballOf('jupiter'), voluna: ballOf('voluna') };
}
