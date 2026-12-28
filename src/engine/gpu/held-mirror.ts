/** @central What a water surface binds to read the mirrored view: its picture and its depth, or a blank one while nothing is mirrored. Every water that mirrors the land around it holds it through here. */
import type { MirrorHeld } from './salt-mirror.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';

export interface HeldMirror {
  readonly layout: GPUBindGroupLayout;
  readonly mirrorIn: (held: MirrorHeld | undefined) => void;
  readonly group: () => GPUBindGroup;
}

export function createHeldMirror(device: GPUDevice, label: string, sampler?: GPUSampler): HeldMirror {
  const { FRAGMENT } = GPUShaderStage;
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility: FRAGMENT, texture: { sampleType: 'float' } },
      { binding: 1, visibility: FRAGMENT, texture: { sampleType: 'depth' } },
      ...(sampler ? [{ binding: 2, visibility: FRAGMENT, sampler: { type: 'filtering' as const } }] : []),
    ],
  });
  const groupOf = (picture: GPUTexture, depth: GPUTexture): GPUBindGroup => device.createBindGroup({
    label,
    layout,
    entries: [{ binding: 0, resource: picture.createView() }, { binding: 1, resource: depth.createView() }, ...(sampler ? [{ binding: 2, resource: sampler }] : [])],
  });
  const blank = (format: GPUTextureFormat): GPUTexture => device.createTexture({ label, size: [1, 1], format, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT });
  const nothingMirrored = groupOf(blank(SCENE_FORMAT), blank(DEPTH_FORMAT));
  let mirrored: { readonly held: MirrorHeld; readonly group: GPUBindGroup } | undefined;
  return {
    layout,
    mirrorIn: (held) => {
      if (held !== mirrored?.held) mirrored = held && { held, group: groupOf(held.picture, held.scene.depth) };
    },
    group: () => mirrored?.group ?? nothingMirrored,
  };
}
