/** @central The one door to layered collision: what a hand, a foot or a stone meets is the same function that draws the thing, never a second set of boxes. A `LayeredBody` is a ball that holds all of it and one function that says how far outside its skin a point lies. It is asked from rough to exact and stops at the first layer that settles the question, so whatever is far away costs next to nothing, and whoever touches always feels the exact skin. `body.ts` holds the contract, `shapes.ts` and `limb-body.ts` the makers, `joining.ts` puts bodies together, `gathering.ts` finds those that stand round a point, `remembering.ts` keeps what was just asked, `asking.ts` finds where a body is met and whether there is room, and `attention.ts` says how near anybody is. It knows no walker, no world and no physics core: it only tells them where things are. */
export * from './asking.ts';
export * from './attention.ts';
export * from './body.ts';
export * from './gathering.ts';
export * from './joining.ts';
export * from './limb-body.ts';
export * from './remembering.ts';
export * from './shapes.ts';
