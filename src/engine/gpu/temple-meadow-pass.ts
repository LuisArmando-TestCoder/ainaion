/** @central The prairie on the floors of the temple: the grass layers and the flowers of the open land, sown on the beds of temple-meadow.ts and lit by the air of the hall. It costs nothing until someone comes near the temple. */
import { distanceBetween } from '../math/vec3.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { TEMPLE_GRASS } from '../world/temple-flowers.ts';
import { TEMPLE_MEADOW } from '../world/temple-meadow.ts';
import type { Temple } from '../world/temple.ts';
import { createTempleGrassPass } from './grass-pass.ts';
import type { HallAir } from './hall-air.ts';
import type { GrassPass, PlantedPlace, Shown } from './scattered-pass.ts';
import { packBeds } from './shaders/temple-bed.wgsl.ts';
import { createTempleFlowerPass } from './wildflower-pass.ts';
import type { WorldResources } from './world-resources.ts';

function shownBeds(device: GPUDevice, temple: Temple): Shown {
  const label = 'temple beds';
  const packed = packBeds(temple);
  const buffer = device.createBuffer({ label, size: packed.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(buffer, 0, packed);
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } }] });
  return { layout, group: device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer } }] }) };
}

const nearTemple = ({ foot }: Temple, pass: GrassPass): GrassPass => {
  const isNear = (walker: Temple['foot']): boolean => distanceBetween(foot, walker) < TEMPLE_MEADOW.reach;
  return {
    scatter: (encoder, camera, walker, seconds) => {
      if (isNear(walker)) pass.scatter(encoder, camera, walker, seconds);
    },
    look: (choosing, camera, walker) => {
      if (isNear(walker)) pass.look(choosing, camera, walker);
    },
    cast: pass.cast,
    draw: (drawing, camera, walker) => {
      if (isNear(walker)) pass.draw(drawing, camera, walker);
    },
  };
};

export function templeMeadowParts(device: GPUDevice, world: WorldResources, plan: PlanetPlan, temple: Temple | undefined, air: HallAir): readonly (() => GrassPass)[] {
  if (!temple) return [];
  const place: PlantedPlace = { beds: shownBeds(device, temple), air };
  const parts = [...TEMPLE_GRASS.map((layer) => () => createTempleGrassPass(device, world, plan, layer, place)), () => createTempleFlowerPass(device, world, plan, place)];
  return parts.map((build) => () => nearTemple(temple, build()));
}
