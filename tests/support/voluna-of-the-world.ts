/** @central Voluna as the world itself holds it, standing at the rift of the first planet as `WORLD_SEED` opens it, for everything that has to look at the very land a visitor walks. */
import type { Frame } from '../../src/engine/world/planet-sky.ts';
import { volunaAt } from '../../src/engine/world/planets/voluna.ts';

export const RIFT_OF_THE_WORLD: Frame = {
  up: [0.7219399698146127, 0.18750966277742462, -0.6660651667435946],
  across: [0.6669377690729482, -0.4450564479320487, 0.5975941518606974],
  inward: [0.18438191930901152, 0.8756511203208753, 0.44636131475825847],
};

export const VOLUNA_OF_THE_WORLD = volunaAt(RIFT_OF_THE_WORLD);
