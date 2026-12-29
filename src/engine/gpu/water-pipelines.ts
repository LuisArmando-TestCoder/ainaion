/** @central How every running water of the worlds is laid over the picture, whatever its shader. Its pieces are drawn the farthest first, so that what lies behind shows through what lies before it. Water that lies on the ground leaves the depth of the picture as it is: whoever asks later how far away the world is, the mist or another water, finds the ground. Falling water stands free in the air, so it writes its own, unless it falls so far that it lands as loose spray: air with drops in it hides nothing. */
import { RIVER_MESH, type RiverPiece } from '../mesh/river-mesh.ts';
import { INK_BLEND } from './clue-ink.ts';
import { groundLayout } from './ground-under-water.ts';
import { type Late, renderPipeline } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';

export interface WaterShader {
  readonly label: string;
  readonly module: GPUShaderModule;
  readonly vertex: string;
  readonly fragment: string;
  readonly layouts: readonly GPUBindGroupLayout[];
}

export type WaterPipelines = (piece: Pick<RiverPiece, 'isFalling'>) => GPURenderPipeline;

export function createWaterPipelines(device: GPUDevice, { label, module, vertex, fragment, layouts }: WaterShader): WaterPipelines {
  const layout = device.createPipelineLayout({ bindGroupLayouts: [...layouts, groundLayout(device)] });
  const pipelineFor = (isFalling: boolean): Late<GPURenderPipeline> => renderPipeline(device, {
    label: isFalling ? `falling ${label}` : label,
    layout,
    vertex: { module, entryPoint: vertex, buffers: [{ arrayStride: RIVER_MESH.floats * 4, attributes: [...[0, 1, 2].map((slot) => ({ shaderLocation: slot, offset: slot * 16, format: 'float32x4' as const })), { shaderLocation: 3, offset: 48, format: 'float32x2' }] }] },
    fragment: { module, entryPoint: fragment, targets: [{ format: SCENE_FORMAT, blend: INK_BLEND }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: isFalling, depthCompare: 'greater' },
  });
  const [lying, falling] = [pipelineFor(false), pipelineFor(true)];
  return ({ isFalling = false }) => (isFalling ? falling : lying).now;
}
