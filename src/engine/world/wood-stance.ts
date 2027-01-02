/** @central How each form of wood carries its weight, which decides whether the wind can move it: what stands goes straight down into the ground, what reaches hangs out to one side, and what lies on or in the ground never moves. */
import type { WoodForm } from '../mappings/geometry/index.ts';
import type { Stance } from '../mappings/swaying/index.ts';

export const WOOD_STANCE: Readonly<Record<WoodForm, Stance>> = { trunk: 'stands', standing: 'stands', giant: 'stands', log: 'lies', root: 'lies', bough: 'reaches', arm: 'reaches', twig: 'reaches' };
