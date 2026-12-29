/** @central What running water has to know of the ground it runs over: how far away the solid world is at every pixel. The picture's own depth cannot be read while water is drawn into it, so it is copied once all that is solid stands, and only in views that hold water. A mirrored view is spared the copy and a pass of its own: there the ground counts as endlessly far. The water binds the copy as its third group and thins out by the metres of water that really lie over the ground, however coarsely that ground is drawn. */
import { DEPTH_FORMAT, type SceneTargets } from './scene-targets.ts';

const GROUND_GROUP = 2;

export interface GroundUnderWater {
  readonly unmeasured: (pass: GPURenderPassEncoder) => void;
  readonly passOver: (encoder: GPUCommandEncoder, scene: SceneTargets) => GPURenderPassEncoder;
  readonly forget: (scene: SceneTargets) => void;
}

const label = 'ground under water';

export const groundLayout = (device: GPUDevice): GPUBindGroupLayout =>
  device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: GPUShaderStage.FRAGMENT, texture: { sampleType: 'depth' } }] });

export function createGroundUnderWater(device: GPUDevice): GroundUnderWater {
  const layout = groundLayout(device);
  const held = new WeakMap<SceneTargets, { readonly ground: GPUTexture; readonly group: GPUBindGroup }>();
  const heldFor = (scene: SceneTargets) => {
    const known = held.get(scene);
    if (known) return known;
    const { width, height } = scene.depth;
    const ground = device.createTexture({ label, size: [width, height], format: DEPTH_FORMAT, usage });
    const made = { ground, group: groupOf(ground) };
    held.set(scene, made);
    return made;
  };
  const groupOf = (ground: GPUTexture): GPUBindGroup => device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: ground.createView() }] });
  const usage = GPUTextureUsage.COPY_DST | GPUTextureUsage.TEXTURE_BINDING;
  const nowhere = groupOf(device.createTexture({ label, size: [1, 1], format: DEPTH_FORMAT, usage }));
  return {
    unmeasured: (pass) => pass.setBindGroup(GROUND_GROUP, nowhere),
    passOver: (encoder, scene) => {
      const { ground, group } = heldFor(scene);
      encoder.copyTextureToTexture({ texture: scene.depth }, { texture: ground }, [ground.width, ground.height]);
      const pass = encoder.beginRenderPass({
        label: 'running water',
        colorAttachments: [{ view: scene.color.createView(), loadOp: 'load', storeOp: 'store' }],
        depthStencilAttachment: { view: scene.depth.createView(), depthLoadOp: 'load', depthStoreOp: 'store' },
      });
      pass.setBindGroup(GROUND_GROUP, group);
      return pass;
    },
    forget: (scene) => {
      held.get(scene)?.ground.destroy();
      held.delete(scene);
    },
  };
}
