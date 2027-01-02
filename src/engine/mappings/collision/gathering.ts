/** @central The bodies that stand round a point, when things are sown or built by somebody else. `near` lists the things, `bodyOf` makes the body of one the first time it is asked for, and as long as `near` hands over the same list nothing is put together again. */
import type { Vec3 } from '../../math/vec3.ts';
import type { LayeredBody } from './body.ts';
import { together } from './joining.ts';
import { remembered } from './remembering.ts';

export function createGathering<Thing extends object>(near: (at: Vec3) => readonly Thing[], bodyOf: (thing: Thing) => LayeredBody): (at: Vec3) => LayeredBody {
  const known = new WeakMap<Thing, LayeredBody>();
  const gathered = new WeakMap<readonly Thing[], LayeredBody>();
  const bodyFor = (thing: Thing): LayeredBody => {
    const body = known.get(thing) ?? bodyOf(thing);
    known.set(thing, body);
    return body;
  };
  return (at) => {
    const things = near(at);
    const whole = gathered.get(things) ?? remembered(together(things.map(bodyFor)));
    gathered.set(things, whole);
    return whole;
  };
}
