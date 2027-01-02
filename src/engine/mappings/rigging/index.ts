/** @central The one door to rigging and anatomy: how any body moves, whatever it is built like. A body is a list in `anatomies/`, and every motion is a formula over that list, never a recorded gesture. `turn-chain.ts` shares a turn among the joints that can help, `springs.ts` lets a joint answer like a spring, `carriage.ts` carries a trunk that has weight over legs that hold it, `balance.ts` says whether the feet are under that weight and which foot has to step when they are not, `bearing.ts` shares the weight among all it rests on, `counterweight.ts` places free limbs so that the weight stays over its support, `hanging.ts` lets a body hang from the holds it has, and `still-moves.ts` drops whatever moves less than a pixel. It knows no being, no land and no controls: whoever drives a body, a player, a mind or a path, says only where it goes and what it looks at. It imports only math and the width of a pixel that layered geometry uses, so it can be lifted out as a library; the lint keeps it so. */
export * from './balance.ts';
export * from './bearing.ts';
export * from './carriage.ts';
export * from './counterweight.ts';
export * from './hanging.ts';
export * from './spin.ts';
export * from './springs.ts';
export * from './still-moves.ts';
export * from './turn-chain.ts';
export * from './anatomies/giant-bird.ts';
export * from './anatomies/person.ts';
