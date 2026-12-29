/** @central Keeps the shade that moves every frame: the maps of the meadow's and the clouds' shade, where they look from for each view, and the passes that draw them. */
import { distanceBetween, dot, normalize, type Vec3 } from '../math/vec3.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { onWholeTexels, type SunAxes, sunAxes } from '../world/sun-lens.ts';
import { CLOUD_LAYER } from './shaders/clouds.wgsl.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import type { CloudNoise } from './cloud-noise.ts';
import type { CloudShell } from './cloudscape.ts';
import type { FrameView } from './view.ts';
import { DEPTH_FORMAT } from './scene-targets.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { cloudShadeMapWgsl } from './shaders/cloud-shade.wgsl.ts';
import { PASSING_SHADE } from './shaders/passing-shade-look.ts';

const { meadow, clouds } = PASSING_SHADE;
const CLOUD_SHADE_FORMAT: GPUTextureFormat = 'r8unorm';

export interface PassingShadeMaps {
  readonly meadow: GPUTextureView;
  readonly blankMeadow: GPUTextureView;
  readonly clouds: GPUTextureView;
}

type Spot = readonly [number, number, number, number];

export interface ShadeLens {
  readonly right: Vec3;
  readonly over: Vec3;
  readonly meadow: Spot;
  readonly cloudsHeld: number;
  readonly areCloudsDrawn: boolean;
}

export function shadeLens(centre: Vec3, camera: Vec3, sun: Vec3): ShadeLens {
  const axes = sunAxes(sun);
  const height = dot(normalize(centre), sun);
  const meadowHeld = distanceBetween(centre, camera) > meadow.seenWithin ? 0 : smoothstep(meadow.sunFrom, meadow.sunBy, height);
  return {
    ...axes,
    meadow: [...onWholeTexels(centre, axes, (2 * meadow.reach) / meadow.pixels), meadowHeld],
    cloudsHeld: clouds.strength * smoothstep(clouds.sunFrom, clouds.sunBy, height),
    areCloudsDrawn: height > clouds.drawnFromSun,
  };
}

export const withoutPassingShade = ({ meadow: [x, y, z], ...lens }: ShadeLens): ShadeLens => ({ ...lens, meadow: [x, y, z, 0], cloudsHeld: 0, areCloudsDrawn: false });

export const castsMeadowShade = ({ centre, camera, sun }: Pick<FrameView, 'centre' | 'camera' | 'sun'>): boolean => shadeLens(centre, camera, sun).meadow[3] > 0;

export function createPassingShadeMaps(device: GPUDevice): PassingShadeMaps {
  const depth = (label: string, pixels: number): GPUTexture => device.createTexture({ label, size: [pixels, pixels], format: DEPTH_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
  return {
    meadow: depth('meadow shade', meadow.pixels).createView(),
    blankMeadow: depth('no meadow shade', 1).createView(),
    clouds: device.createTexture({ label: 'cloud shade', size: [clouds.pixels, clouds.pixels], format: CLOUD_SHADE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING }).createView(),
  };
}

type Sky = Pick<FrameView, 'sun' | 'cloudDrift' | 'cloudCoverage'>;

export interface CloudLens extends SunAxes {
  readonly middle: number;
}

export interface CloudShadePass {
  readonly follow: (sky: Sky & Pick<FrameView, 'centre' | 'camera'>) => void;
  readonly lens: () => CloudLens;
  readonly draw: (encoder: GPUCommandEncoder) => void;
}

export const cloudMiddle = ({ shape, clouds }: PlanetPlan['recipe']): number => {
  const { bottom, top } = clouds ?? CLOUD_LAYER;
  return shape.radius + (bottom + top) / 2;
};

export function hasSkyMoved(drawn: Sky | undefined, now: Sky): boolean {
  if (!drawn) return true;
  const { sunTurns, drifts, thickens } = clouds.redrawnAfter;
  return distanceBetween(drawn.sun, now.sun) > sunTurns || distanceBetween(drawn.cloudDrift, now.cloudDrift) > drifts || Math.abs(drawn.cloudCoverage - now.cloudCoverage) > thickens;
}

export function createCloudShadePass(device: GPUDevice, frame: GPUBuffer, noise: CloudNoise, view: GPUTextureView, plan: PlanetPlan, shell: CloudShell | undefined): CloudShadePass {
  const module = shaderOf(device, { label: 'cloud shade', code: cloudShadeMapWgsl(plan) });
  const visibility = GPUShaderStage.FRAGMENT;
  const volume: GPUTextureBindingLayout = { sampleType: 'float', viewDimension: '3d' };
  const layout = device.createBindGroupLayout({ label: 'cloud shade', entries: [{ binding: 0, visibility, buffer: { type: 'uniform' } }, { binding: 1, visibility, texture: volume }, { binding: 2, visibility, texture: volume }, { binding: 3, visibility, sampler: { type: 'filtering' } }, ...(shell ? [{ binding: 4, visibility, texture: volume }, { binding: 5, visibility, sampler: { type: 'filtering' as const } }] : [])] });
  const pipeline = renderPipeline(device, {
    label: 'cloud shade',
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
    vertex: { module, entryPoint: 'vertexMain' },
    fragment: { module, entryPoint: 'fragmentMain', targets: [{ format: CLOUD_SHADE_FORMAT }] },
    primitive: { topology: 'triangle-list' },
  });
  const sampler = device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', magFilter: 'linear', minFilter: 'linear' });
  const group = device.createBindGroup({
    layout,
    entries: [{ binding: 0, resource: { buffer: frame } }, { binding: 1, resource: noise.shape.createView() }, { binding: 2, resource: noise.detail.createView() }, { binding: 3, resource: sampler }, ...(shell ? [{ binding: 4, resource: shell.view }, { binding: 5, resource: shell.sampler }] : [])],
  });
  const middle = cloudMiddle(plan.recipe);
  let drawn: Sky | undefined;
  let lens: CloudLens = { ...sunAxes([0, 1, 0]), middle };
  let isDue = false;
  return {
    lens: () => lens,
    follow: ({ centre, camera, sun, cloudDrift, cloudCoverage }) => {
      const sky = { sun, cloudDrift, cloudCoverage };
      if (!shadeLens(centre, camera, sun).areCloudsDrawn || !hasSkyMoved(drawn, sky)) return;
      drawn = sky;
      lens = { ...sunAxes(sun), middle };
      isDue = true;
    },
    draw: (encoder) => {
      if (!isDue) return;
      isDue = false;
      const pass = encoder.beginRenderPass({ label: 'cloud shade', colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store', clearValue: { r: 1, g: 1, b: 1, a: 1 } }] });
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, group);
      pass.draw(3);
      pass.end();
    },
  };
}
