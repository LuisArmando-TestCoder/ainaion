import type { Segment } from '../anim/gait.ts';
import type { Mat4, Vec3 } from '../math/mat4.ts';
import { FOOTPRINT } from '../world/terrain-params.ts';
import { createFigurePass } from './figure-pass.ts';
import { FRAME } from './frame-layout.ts';
import { createRenderTargets } from './render-targets.ts';
import { GRID_EXTENT, GRID_SNAP } from './shaders/common.wgsl.ts';
import { createTerrainPass } from './terrain-pass.ts';

export interface FrameView {
  readonly viewProjection: Mat4;
  readonly camera: Vec3;
  readonly seconds: number;
  readonly sun: Vec3;
  readonly sunIntensity: number;
  readonly walker: Vec3;
  readonly walkerLight: number;
  readonly walkerShadow: readonly [number, number, number];
  readonly figure: readonly Segment[];
  readonly footprints: Float32Array;
  readonly footprintCount: number;
}

export interface Renderer {
  readonly render: (view: FrameView, output: GPUTexture) => void;
}

const SUN_REBAKE_COSINE = Math.cos(0.002);

function snap(value: number): number {
  return Math.round(value / GRID_SNAP) * GRID_SNAP;
}

export function createRenderer(device: GPUDevice, format: GPUTextureFormat, seed: number): Renderer {
  const frameData = new Float32Array(FRAME.floats);
  const frame = device.createBuffer({ size: frameData.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const targets = createRenderTargets(device, format);
  const terrain = createTerrainPass(device, targets, frame, seed);
  const figure = createFigurePass(device, targets, frame, seed);
  const footprintData = new Float32Array(FOOTPRINT.capacity * 4);
  let bakedCenter: readonly [number, number] | undefined;
  let bakedSun: Vec3 = [0, 1, 0];
  let frameIndex = 0;

  const put = (name: string, values: ArrayLike<number>): void => {
    frameData.set(values, FRAME.offsets[name]);
  };

  const needsBake = (center: readonly [number, number], sun: Vec3): boolean =>
    !bakedCenter ||
    bakedCenter[0] !== center[0] ||
    bakedCenter[1] !== center[1] ||
    sun[0] * bakedSun[0] + sun[1] * bakedSun[1] + sun[2] * bakedSun[2] < SUN_REBAKE_COSINE;

  return {
    render: (view, output) => {
      const center: readonly [number, number] = [snap(view.camera[0]), snap(view.camera[2])];
      const bake = needsBake(center, view.sun);
      put('viewProjection', view.viewProjection);
      put('camera', [...view.camera, view.seconds]);
      put('sun', [...view.sun, view.sunIntensity]);
      put('grid', [center[0], center[1], GRID_EXTENT, view.footprintCount]);
      put('walker', [...view.walker, view.walkerLight]);
      put('walkerShadow', [...view.walkerShadow, 0]);
      put('screen', [output.width, output.height, frameIndex++, 0]);
      device.queue.writeBuffer(frame, 0, frameData);
      footprintData.set(view.footprints.subarray(0, footprintData.length));
      device.queue.writeBuffer(terrain.footprints, 0, footprintData);
      figure.upload(view.figure);

      const encoder = device.createCommandEncoder();
      if (bake) {
        terrain.bake(encoder);
        bakedCenter = center;
        bakedSun = view.sun;
      }
      const { color, depth } = targets.attachments(output);
      const pass = encoder.beginRenderPass({ colorAttachments: [color], depthStencilAttachment: depth });
      terrain.draw(pass);
      figure.draw(pass);
      pass.end();
      device.queue.submit([encoder.finish()]);
    },
  };
}
