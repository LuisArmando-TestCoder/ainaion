/** @central Draws the little flowers of a lawn of the rift or of its caves, from the very sods its grass is sown on: a plot near the eyes in full bloom, one farther off with plain petals, and the rest as blots of colour, by the stages of WILDFLOWER_STAGES unless the caller has others. */
import { FLOWER_VERTEX_FLOATS } from '../mesh/flower-mesh.ts';
import { WILDFLOWER_MESHES } from '../mesh/wildflower-mesh.ts';
import { ROOT_FLOWERS } from '../world/root-flowers.ts';
import { WILDFLOWER_STAGES } from '../world/wildflowers.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';

export interface FlowerPlot {
  readonly first: number;
  readonly flowers: number;
  readonly metres: number;
}

export interface RootFlowers {
  readonly draw: (pass: GPURenderPassEncoder, plots: readonly FlowerPlot[]) => number;
}

const SHAPES = [WILDFLOWER_MESHES.bloom, WILDFLOWER_MESHES.simple, WILDFLOWER_MESHES.blot] as const;
const [, GONE] = ROOT_FLOWERS.fades;

export interface PetalsSeen {
  readonly bloom: number;
  readonly simple: number;
}

const AMONG_GRASS: PetalsSeen = { bloom: WILDFLOWER_STAGES.bloom.within, simple: WILDFLOWER_STAGES.simple.within };

export function createRootFlowers(device: GPUDevice, code: string, bindGroupLayouts: GPUBindGroupLayout[], seen: PetalsSeen = AMONG_GRASS): RootFlowers {
  const label = 'root flowers';
  const shapeAt = (metres: number): number => (metres < seen.bloom ? 0 : metres < seen.simple ? 1 : 2);
  const module = shaderOf(device, { label, code });
  const filled = (data: ArrayBufferView<ArrayBuffer>, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const vertices = filled(Float32Array.from(SHAPES.flatMap((shape) => [...shape.vertices])), GPUBufferUsage.VERTEX);
  const indices = filled(Uint32Array.from(SHAPES.flatMap((shape) => [...shape.indices])), GPUBufferUsage.INDEX);
  const parts = SHAPES.map((shape, which) => ({
    corners: shape.indices.length,
    firstIndex: SHAPES.slice(0, which).reduce((sum, before) => sum + before.indices.length, 0),
    baseVertex: SHAPES.slice(0, which).reduce((sum, before) => sum + before.vertices.length, 0) / FLOWER_VERTEX_FLOATS,
  }));
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts }),
    vertex: { module, entryPoint: 'flowerVertex', buffers: [{ arrayStride: FLOWER_VERTEX_FLOATS * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }] }] },
    fragment: { module, entryPoint: 'flowerFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  return {
    draw: (pass, plots) => {
      const near = plots.filter(({ flowers, metres }) => flowers > 0 && metres < GONE);
      if (near.length === 0) return 0;
      pass.setPipeline(pipeline.now);
      pass.setVertexBuffer(0, vertices);
      pass.setIndexBuffer(indices, 'uint32');
      return near.reduce((triangles, { first, flowers, metres }) => {
        const { corners, firstIndex, baseVertex } = parts[shapeAt(metres)]!;
        pass.drawIndexed(corners, flowers, firstIndex, baseVertex, first);
        return triangles + (corners * flowers) / 3;
      }, 0);
    },
  };
}
