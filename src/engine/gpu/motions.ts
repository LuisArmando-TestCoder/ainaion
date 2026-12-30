/** @central The three sheets of baked movement on the card, each a texture of its own with its own label: players, for show and tracked. The two sheets of the animals are the same in every world, so they are laid once for a card, when the first pass asks; the sheet of the players comes when it has been worked out. */
import { type AnimalTier, bakedAnimals } from '../mesh/motions/animals.ts';
import { MOTION_SHEET, type MotionSheet, type MotionTier } from '../math/baked-motion.ts';
import { madeOnce } from '../math/made-once.ts';
import type { Shown } from './scattered-pass.ts';

const LABELS: Readonly<Record<MotionTier, string>> = { players: 'motions: players', shown: 'motions: for show', tracked: 'motions: tracked' };

export const motionLayout = madeOnce((device: GPUDevice) => device.createBindGroupLayout({ label: 'motions', entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, texture: { sampleType: 'unfilterable-float' } }] }));

export function motionsShown(device: GPUDevice, { tier, height, texels }: MotionSheet): Shown {
  const { width, channels } = MOTION_SHEET;
  const label = LABELS[tier];
  const size = [width, height];
  const texture = device.createTexture({ label, size, format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  device.queue.writeTexture({ texture }, texels, { bytesPerRow: width * channels * texels.BYTES_PER_ELEMENT }, size);
  const layout = motionLayout(device);
  return { layout, group: device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: texture.createView() }] }) };
}

const ofAnimals: Readonly<Record<AnimalTier, (device: GPUDevice) => Shown>> = {
  shown: madeOnce((device: GPUDevice) => motionsShown(device, bakedAnimals('shown'))),
  tracked: madeOnce((device: GPUDevice) => motionsShown(device, bakedAnimals('tracked'))),
};

export const animalMotions = (device: GPUDevice, tier: AnimalTier): Shown => ofAnimals[tier](device);
