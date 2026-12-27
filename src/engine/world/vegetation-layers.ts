/** @central Which plants share the land out between them. A layer is one slow noise with a cut: over it one side of a pair grows, thicker the further the noise rises, and under it the other side takes over, thicker the further it falls, so at the cut itself both are thin and one can walk between them. Layers of several widths lie over one another, and a plant grows only as thickly as every layer that names it allows. `layeredShare` answers for one plant; a plant that no layer names grows as it did. `problemsOfLayers` finds a layer that names a plant twice or a plant that nobody sows. */
import { smoothstep } from '../math/smoothstep.ts';
import type { Vec3 } from '../math/vec3.ts';
import { gradientNoise3 } from './noise.ts';

export interface VegetationLayer {
  readonly metres: number;
  readonly cut: number;
  readonly full: number;
  readonly thinnest: number;
  readonly salt: number;
  readonly over: readonly string[];
  readonly under: readonly string[];
}

export type VegetationLayers = Readonly<Record<string, VegetationLayer>>;

export const layerAt = ({ metres, cut, salt }: VegetationLayer, up: Vec3, radius: number, seed: number): number => {
  const across = radius / metres;
  return gradientNoise3(up[0] * across, up[1] * across, up[2] * across, seed + salt) - cut;
};

const sideOf = ({ over, under }: VegetationLayer, kind: string): number => (over.includes(kind) ? 1 : under.includes(kind) ? -1 : 0);

export function shareBeside(layer: VegetationLayer, kind: string, risen: number): number {
  const side = sideOf(layer, kind);
  if (side === 0) return 1;
  return side * risen <= 0 ? 0 : layer.thinnest + (1 - layer.thinnest) * smoothstep(0, layer.full, side * risen);
}

export const layersOf = (layers: VegetationLayers, kind: string): readonly VegetationLayer[] => Object.values(layers).filter((layer) => sideOf(layer, kind) !== 0);

export const layeredShare = (layers: VegetationLayers, kind: string, up: Vec3, radius: number, seed: number): number =>
  layersOf(layers, kind).reduce((share, layer) => (share > 0 ? share * shareBeside(layer, kind, layerAt(layer, up, radius, seed)) : 0), 1);

export function problemsOfLayers(layers: VegetationLayers, sown: ReadonlySet<string>): readonly string[] {
  return Object.entries(layers).flatMap(([name, { over, under, full, thinnest }]) => [
    ...over.filter((kind) => under.includes(kind)).map((kind) => `${name}: ${kind} grows on both sides of the cut`),
    ...[...over, ...under].filter((kind) => !sown.has(kind)).map((kind) => `${name}: ${kind} is sown nowhere`),
    ...(over.length === 0 || under.length === 0 ? [`${name}: one side of the cut is empty`] : []),
    ...(full > 0 && thinnest >= 0 && thinnest <= 1 ? [] : [`${name}: a share cannot rise that way`]),
  ]);
}
