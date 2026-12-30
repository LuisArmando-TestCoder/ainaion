/** @central Which bodies hang together. Everything that touches or is joined forms one island, and an island falls asleep only as a whole, so that no board goes to sleep on top of one that still slides. What does not move by itself joins nothing: two boards on one floor are two islands. */
import type { Body } from './body.ts';

export function islandsOf(bodies: readonly Body[], links: readonly (readonly [Body, Body])[]): readonly (readonly Body[])[] {
  const roots = new Map(bodies.map((body) => [body, body]));
  const rootOf = (body: Body): Body => {
    let root = body;
    while (roots.get(root) !== root) root = roots.get(root)!;
    roots.set(body, root);
    return root;
  };
  links.filter(([one, other]) => roots.has(one) && roots.has(other)).forEach(([one, other]) => roots.set(rootOf(one), rootOf(other)));
  const islands = new Map<Body, Body[]>();
  bodies.forEach((body) => {
    const root = rootOf(body);
    islands.set(root, [...(islands.get(root) ?? []), body]);
  });
  return [...islands.values()];
}
