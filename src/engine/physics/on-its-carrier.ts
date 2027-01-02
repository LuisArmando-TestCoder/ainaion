/** @central The one rule for everything that is carried. Whoever carries is the carrier, and a thing it carries has no place of its own in a picture: what is kept of a step is where the thing stands from its carrier, and where it stands in the world is worked out from the carrier as it is drawn. So no speed, no jump in time and no slow picture can part the two. Only what is left to itself, such as a book that lies waiting or a board that drives home alone, keeps a place in the world, and there a move too long for one step is a jump and is shown where it ended. A `OnItsCarrier` can also be taken through a doorway and put back to an earlier moment, and the simulation does both for all of them in one place. */
import type { Restore } from '../math/restore.ts';
import { add, length, mix, sub, type Vec3 } from '../math/vec3.ts';
import type { Passage } from '../world/portal.ts';

export const LEFT_TO_ITSELF = { farthestMove: 2 } as const;

export interface OnItsCarrier {
  readonly isCarried: () => boolean;
  readonly carry: (passage: Passage) => void;
  readonly keep: () => Restore;
}

export interface Standing {
  readonly isCarried: boolean;
  readonly from: Vec3;
}

export interface Carriers {
  readonly before: Vec3;
  readonly after: Vec3;
  readonly shown: Vec3;
}

const inWorld = ({ isCarried, from }: Standing, carrier: Vec3): Vec3 => (isCarried ? add(carrier, from) : from);

export const standingFrom = (carrier: Vec3, at: Vec3, isCarried: boolean): Standing => ({ isCarried, from: isCarried ? sub(at, carrier) : at });

export const standingBeyond = ({ isCarried, from }: Standing, passage: Passage): Standing => ({ isCarried, from: isCarried ? passage.direction(from) : passage.point(from) });

export function shownAt(before: Standing, after: Standing, carriers: Carriers, blend: number): Vec3 {
  if (before.isCarried && after.isCarried) return add(carriers.shown, mix(before.from, after.from, blend));
  const [start, end] = [inWorld(before, carriers.before), inWorld(after, carriers.after)];
  return length(sub(end, start)) > LEFT_TO_ITSELF.farthestMove ? end : mix(start, end, blend);
}

export const keptTogether = (things: readonly OnItsCarrier[]): Restore => {
  const restores = things.map((thing) => thing.keep());
  return () => restores.forEach((restore) => restore());
};
