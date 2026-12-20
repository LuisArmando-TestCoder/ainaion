import { meshChunk } from '../mesh/hexel-mesher.ts';
import { BYTES_PER_VERTEX } from '../mesh/hexel-mesher.ts';
import { type Vec3 } from '../math/vec3.ts';
import type { Planet } from '../world/planet.ts';
import { PLANET } from '../world/terrain-params.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { terrainWgsl } from './shaders/terrain.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

interface ChunkDraw {
  readonly direction: Vec3;
  readonly angularRadius: number;
  readonly baseVertex: number;
  readonly firstIndex: number;
  readonly indexCount: number;
}

export interface TerrainPass {
  readonly draw: (pass: GPURenderPassEncoder, camera: Vec3) => number;
  readonly triangleCount: number;
}

function tintOf(planet: Planet): (cell: number) => number {
  return (cell) => {
    const h = Math.imul(cell ^ planet.seed, 0x9e3779b1) >>> 0;
    return (h & 0xff) / 255;
  };
}

function visible(chunk: ChunkDraw, camera: Vec3): boolean {
  const distance = Math.hypot(camera[0], camera[1], camera[2]);
  const cosine = (chunk.direction[0] * camera[0] + chunk.direction[1] * camera[1] + chunk.direction[2] * camera[2]) / distance;
  const top = PLANET.radius + PLANET.layers * PLANET.layerHeight;
  const horizon = Math.acos(Math.min(PLANET.radius / Math.max(distance, PLANET.radius), 1)) + Math.acos(PLANET.radius / top);
  return Math.acos(Math.max(-1, Math.min(1, cosine))) < horizon + chunk.angularRadius;
}

export function createTerrainPass(device: GPUDevice, world: WorldResources, planet: Planet): TerrainPass {
  const meshes = planet.chunks.cellsOf.map((cells) => meshChunk(planet.grid, planet.columns, cells, tintOf(planet)));
  const vertexBytes = meshes.reduce((sum, mesh) => sum + mesh.vertices.byteLength, 0);
  const indexCount = meshes.reduce((sum, mesh) => sum + mesh.indices.length, 0);
  const vertices = device.createBuffer({ label: 'terrain vertices', size: vertexBytes, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  const indices = device.createBuffer({ label: 'terrain indices', size: indexCount * 4, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
  const chunks: ChunkDraw[] = [];
  let vertexOffset = 0;
  let indexOffset = 0;
  meshes.forEach((mesh, chunk) => {
    device.queue.writeBuffer(vertices, vertexOffset * BYTES_PER_VERTEX, mesh.vertices);
    device.queue.writeBuffer(indices, indexOffset * 4, mesh.indices);
    const c = planet.chunks.centers;
    chunks.push({
      direction: [c[chunk * 3]!, c[chunk * 3 + 1]!, c[chunk * 3 + 2]!],
      angularRadius: (2.2 / PLANET.chunkFrequency) * 0.6,
      baseVertex: vertexOffset,
      firstIndex: indexOffset,
      indexCount: mesh.indices.length,
    });
    vertexOffset += mesh.vertexCount;
    indexOffset += mesh.indices.length;
  });

  const module = device.createShaderModule({ label: 'terrain', code: terrainWgsl(planet.seed) });
  const pipeline = device.createRenderPipeline({
    label: 'terrain',
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout] }),
    vertex: {
      module,
      entryPoint: 'vertexMain',
      buffers: [
        {
          arrayStride: BYTES_PER_VERTEX,
          attributes: [
            { shaderLocation: 0, offset: 0, format: 'float32x3' },
            { shaderLocation: 1, offset: 12, format: 'snorm8x4' },
            { shaderLocation: 2, offset: 16, format: 'unorm8x4' },
          ],
        },
      ],
    },
    fragment: { module, entryPoint: 'fragmentMain', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'back' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });

  return {
    triangleCount: indexCount / 3,
    draw: (pass, camera) => {
      pass.setPipeline(pipeline);
      pass.setBindGroup(0, world.group);
      pass.setVertexBuffer(0, vertices);
      pass.setIndexBuffer(indices, 'uint32');
      let drawn = 0;
      for (const chunk of chunks) {
        if (chunk.indexCount === 0 || !visible(chunk, camera)) continue;
        pass.drawIndexed(chunk.indexCount, 1, chunk.firstIndex, chunk.baseVertex);
        drawn++;
      }
      return drawn;
    },
  };
}
