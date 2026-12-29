/** @central The world as one field of density, and the router that keeps it cheap. A land gives its base. Biome volumes take the land over inside their boxes and hand it back over their rims, the first in the list before the next, so the shares of all of them and of the base always sum to one and no border shows. Carvers then take their air out of the whole, and leave a roof of rock near the surface except where they open. A spot that no volume and no carver touches costs the base alone, and a land without any of them is its base, the very same function. `plain` tells where the base is nothing but a height. `techniqueIn` names the cheapest technique that can draw a box, and mesh/roots/stone-lattice.ts asks it before it asks for any stone. */
import { type Box, carved, type Corner, type Density, doMeet, handedOver, isIn, shareIn } from './density.ts';

export const TECHNIQUES_BY_COST = ['height', 'columns', 'volume'] as const;
export type Technique = (typeof TECHNIQUES_BY_COST)[number];

export interface Shaper {
  readonly name: string;
  readonly technique: Technique;
  readonly density: Density;
}

export interface Plain {
  readonly holds: (box: Box) => boolean;
  readonly heightAt: (x: number, z: number) => number;
}

export interface BiomeVolume extends Shaper {
  readonly box: Box;
  readonly rim: number;
  readonly escapes?: number;
}

export interface Carver {
  readonly name: string;
  readonly box: Box;
  readonly air: Density;
  readonly soft: number;
  readonly roof?: { readonly thick: number; readonly opens: Density };
}

export interface FieldPlan {
  readonly base: Shaper;
  readonly plain?: Plain;
  readonly volumes?: readonly BiomeVolume[];
  readonly carvers?: readonly Carver[];
}

export interface DensityField {
  readonly density: Density;
  readonly techniqueIn: (box: Box) => Technique;
}

const dearest = (techniques: readonly Technique[]): Technique => TECHNIQUES_BY_COST[Math.max(...techniques.map((technique) => TECHNIQUES_BY_COST.indexOf(technique)))]!;

function shapedBy({ density }: Shaper, volumes: readonly BiomeVolume[]): Density {
  return volumes.reduceRight<Density>((under, { box, rim, escapes = 1, density: own }) => (x, y, z) => {
    if (!isIn(box, x, y, z)) return under(x, y, z);
    const share = shareIn(box, rim, x, y, z) * escapes;
    return share === 1 ? own(x, y, z) : handedOver(under(x, y, z), own(x, y, z), share);
  }, density);
}

function carvedBy(shaped: Density, carvers: readonly Carver[]): Density {
  if (carvers.length === 0) return shaped;
  return (x, y, z) => {
    const whole = shaped(x, y, z);
    let rock = whole;
    for (const { box, air, soft, roof } of carvers) {
      if (!isIn(box, x, y, z)) continue;
      const open = air(x, y, z);
      const kept = roof ? handedOver(Math.min(open, whole - roof.thick), open, roof.opens(x, y, z)) : open;
      rock = carved(rock, kept, soft);
    }
    return rock;
  };
}

export function densityField({ base, plain, volumes = [], carvers = [] }: FieldPlan): DensityField {
  const density = carvedBy(shapedBy(base, volumes), carvers);
  return {
    density,
    techniqueIn: (box) => dearest([
      plain?.holds(box) === true ? 'height' : base.technique,
      ...volumes.filter((volume) => doMeet(volume.box, box)).map(({ technique }) => technique),
      ...carvers.filter((carver) => doMeet(carver.box, box)).map((): Technique => 'volume'),
    ]),
  };
}

export interface SolidPart {
  readonly technique: Technique;
  readonly holds: (point: Corner) => boolean;
}

export function solidWorld(parts: readonly SolidPart[]): (point: Corner) => boolean {
  const cheapestFirst = [...parts].sort((one, other) => TECHNIQUES_BY_COST.indexOf(one.technique) - TECHNIQUES_BY_COST.indexOf(other.technique));
  return (point) => cheapestFirst.some(({ holds }) => holds(point));
}
