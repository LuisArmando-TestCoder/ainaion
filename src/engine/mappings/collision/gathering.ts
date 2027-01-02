/** @central The bodies that stand round a point, when things are sown or built by somebody else. `near` lists the things, `bodyOf` makes the body of one the first time it is asked for, and as long as `near` hands over the same list nothing is put together again. What moves is given apart, as `moving`, with the moment it was last moved at, because the answers of what stands still are remembered, and of what moves only the parts that can come near are asked. */
import type { Vec3 } from '../../math/vec3.ts';
import type { LayeredBody } from './body.ts';
import { closeBy } from './close-by.ts';
import { together } from './joining.ts';
import { remembered } from './remembering.ts';

export function keptFor<Thing extends object, Body extends LayeredBody>(bodyOf: (thing: Thing) => Body): (thing: Thing) => Body {
  const known = new WeakMap<Thing, Body>();
  return (thing) => {
    const body = known.get(thing) ?? bodyOf(thing);
    known.set(thing, body);
    return body;
  };
}

export interface Moving<Thing> {
  readonly bodyOf: (thing: Thing) => LayeredBody;
  readonly moment: () => number;
}

export function createGathering<Thing extends object>(near: (at: Vec3) => readonly Thing[], bodyOf: (thing: Thing) => LayeredBody, moving?: Moving<Thing>): (at: Vec3) => LayeredBody {
  const gathered = new WeakMap<readonly Thing[], LayeredBody>();
  const stillFor = keptFor(bodyOf);
  const movingFor = moving && keptFor(moving.bodyOf);
  const wholeOf = (things: readonly Thing[]): LayeredBody => {
    const still = things.map(stillFor);
    return moving && movingFor ? closeBy(together([...still, ...things.map(movingFor)]), moving.moment) : remembered(together(still));
  };
  return (at) => {
    const things = near(at);
    const whole = gathered.get(things) ?? wholeOf(things);
    gathered.set(things, whole);
    return whole;
  };
}
