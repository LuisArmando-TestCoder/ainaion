/** @central The library of nets: ways, labyrinths and paths that grow round whatever is there. It takes measures and surroundings, gives back threads, and knows no land. */
export { growLabyrinth, type LabyrinthRecipe, linkThreads } from './labyrinth.ts';
export { growMycelium, type MyceliumRecipe } from './mycelium.ts';
export { type Door, type PathRecipe, pathToDoor } from './path-to-door.ts';
export { clearBall, clearBox, clearPillar, clearWater, type Ground, isKeptClear, type KeptClear, OPEN_AIR, type Surroundings } from './surroundings.ts';
export { type Thread, type ThreadPoint } from './thread.ts';
