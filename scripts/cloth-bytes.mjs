import { drapeCloth } from '../src/engine/physics/index.ts';
import { cuts, packDrapes } from '../src/engine/world/index.ts';

export const clothBytes = () => packDrapes(cuts.map(drapeCloth));
