/** @central The still water of the dome as a true mirror. The cave above it is drawn a second time, upside down and at a share of the picture's size, seen by an eye as far under the water as the real one is over it. It exists only while such water is in sight. */
import { type Mat4, mirrorOver, multiply } from '../math/mat4.ts';
import { add, dot, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { FRAME } from './frame-layout.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';

export const CAVE_MIRROR = { share: 0.5, sees: 34, forgetsAfter: 240, sizes: 3, sinks: -0.115 } as const;

export interface MirrorShot {
  readonly viewProjection: Mat4;
  readonly eye: Vec3;
}

export interface CaveMirror {
  readonly frame: GPUBuffer;
  readonly aim: (view: { readonly viewProjection: Mat4; readonly camera: Vec3; readonly seconds: number }, waterAt: Vec3, being: Vec3) => MirrorShot;
  readonly begin: (encoder: GPUCommandEncoder, width: number, height: number) => GPURenderPassEncoder;
  readonly picture: () => GPUTextureView;
  readonly rest: () => void;
}

interface Glass {
  readonly color: GPUTexture;
  readonly depth: GPUTexture;
  readonly view: GPUTextureView;
}

export function createCaveMirror(device: GPUDevice): CaveMirror {
  const label = 'cave mirror';
  const frame = device.createBuffer({ label, size: FRAME.floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const frameData = new Float32Array(FRAME.floats);
  const made = (width: number, height: number): Glass => {
    const color = device.createTexture({ label, size: [width, height], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    return { color, depth: device.createTexture({ label, size: [width, height], format: DEPTH_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT }), view: color.createView() };
  };
  const nothing = made(1, 1);
  const kept = new Map<string, Glass>();
  let latest = nothing;
  let rested = 0;
  const drop = (size: string): void => {
    kept.get(size)?.color.destroy();
    kept.get(size)?.depth.destroy();
    kept.delete(size);
  };
  const glassOf = (width: number, height: number): Glass => {
    const size = `${width} ${height}`;
    const glass = kept.get(size) ?? made(width, height);
    kept.delete(size);
    kept.set(size, glass);
    if (kept.size > CAVE_MIRROR.sizes) drop(kept.keys().next().value!);
    return glass;
  };
  return {
    frame,
    aim: ({ viewProjection, camera, seconds }, waterAt, being) => {
      const up = normalize(waterAt);
      const height = dot(up, waterAt);
      const eye = add(camera, scale(up, 2 * (height - dot(up, camera))));
      const lens = multiply(viewProjection, mirrorOver(up, height));
      const put = (name: string, values: ArrayLike<number>): void => frameData.set(values, FRAME.offsets[name]);
      put('viewProjection', lens);
      put('camera', [...eye, seconds]);
      put('walker', [...being, 0]);
      put('clip', [...up, CAVE_MIRROR.sinks - height]);
      device.queue.writeBuffer(frame, 0, frameData);
      return { viewProjection: lens, eye };
    },
    begin: (encoder, width, height) => {
      latest = glassOf(Math.max(1, Math.round(width * CAVE_MIRROR.share)), Math.max(1, Math.round(height * CAVE_MIRROR.share)));
      rested = 0;
      return encoder.beginRenderPass({ label, colorAttachments: [{ view: latest.view, loadOp: 'clear', storeOp: 'store', clearValue: { r: 0, g: 0, b: 0, a: 1 } }], depthStencilAttachment: { view: latest.depth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'discard' } });
    },
    picture: () => latest.view,
    rest: () => {
      if (kept.size === 0 || ++rested < CAVE_MIRROR.forgetsAfter) return;
      [...kept.keys()].forEach(drop);
      latest = nothing;
    },
  };
}
