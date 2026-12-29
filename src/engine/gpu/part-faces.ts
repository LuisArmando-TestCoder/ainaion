/** @central Gives the faces of repeated parts to whoever draws such parts: baked once on the graphics card, and handed on as the bindings that `partCoatWgsl` reads. Every building that repeats something asks here, so all of them share one way of making stone, gold and steel. */
import { createBakedFaces, type Faces } from './baked-faces.ts';
import { PART_BAKE_WGSL, PART_COAT_BAKE_WGSL, PART_FACES, PART_LEAN_WGSL, PART_PICTURE } from './shaders/part-bake.wgsl.ts';

const PARTS: Faces = { label: 'part faces', layers: Object.keys(PART_FACES).length, heights: PART_BAKE_WGSL, leans: PART_LEAN_WGSL, coats: PART_COAT_BAKE_WGSL, texels: PART_PICTURE.texels };

export interface PartFaces {
  readonly layout: readonly GPUBindGroupLayoutEntry[];
  readonly entries: readonly GPUBindGroupEntry[];
  readonly bake: () => void;
}

export function createPartFaces(device: GPUDevice, first: number): PartFaces {
  const { view, coats, sampler, bake } = createBakedFaces(device, PARTS);
  const visibility = GPUShaderStage.FRAGMENT;
  const picture = { sampleType: 'float', viewDimension: '2d-array' } as const;
  return {
    layout: [{ binding: first, visibility, texture: picture }, { binding: first + 1, visibility, texture: picture }, { binding: first + 2, visibility, sampler: { type: 'filtering' } }],
    entries: [{ binding: first, resource: view }, { binding: first + 1, resource: coats! }, { binding: first + 2, resource: sampler }],
    bake,
  };
}
