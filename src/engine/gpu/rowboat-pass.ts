/** @central Draws the rowing boats, all from one shelf, in every scene that has water: the first planet, the land of the second one, and the halls under it. A scene brings its light and says which boats it holds. A boat is three placed things: the hull and its two oars. Boats behind the eye, over the horizon or too far to make out cost nothing, and a boat some way off is drawn from a plain shape. */
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import { BOAT_DETAIL, BOAT_VERTEX_FLOATS, oarMesh, rowboatMesh } from '../mesh/rowboat-mesh.ts';
import { farthestFrom } from '../mesh/measured.ts';
import type { SolidMesh } from '../mesh/solid-mesh.ts';
import { GORGE } from '../world/roots/gorge.ts';
import type { RootSpace } from '../world/roots/root-space.ts';
import { type SeesBall, seenBy } from '../world/in-view.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { SUN_RAYS } from '../world/sun-rays.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { rowboatWgsl } from './shaders/rowboat.wgsl.ts';
import { BOAT_SILHOUETTE_WGSL } from './shaders/silhouettes.wgsl.ts';
import type { SilhouetteKind } from './sun-rays-pass.ts';
import type { FrameView } from './view.ts';

export const ROWBOATS_SEEN = { most: 40, rowsEach: 3, rowFloats: 8, plainFrom: 26, oarsWithin: 90, within: 260, underRim: 22 } as const;

export const isUnderStone = ({ localOf }: Pick<RootSpace, 'localOf'>, middle: Vec3): boolean => localOf(middle)[1] < GORGE.rim - ROWBOATS_SEEN.underRim;

export interface RowboatPass {
  readonly draw: (pass: GPURenderPassEncoder, view: Pick<FrameView, 'camera' | 'viewProjection'>) => number;
}

export interface BoatScene {
  readonly label: string;
  readonly light: string;
  readonly layout: GPUBindGroupLayout;
  readonly group: GPUBindGroup;
  readonly holds?: (middle: Vec3) => boolean;
  readonly sees?: (view: Pick<FrameView, 'camera' | 'viewProjection'>) => SeesBall;
}

export interface RowboatShelf {
  readonly silhouettes: SilhouetteKind;
  readonly upload: (rows: Float32Array) => void;
  readonly drawnIn: (scene: BoatScene) => RowboatPass;
}

interface Shelved {
  readonly vertices: GPUBuffer;
  readonly indices: GPUBuffer;
  readonly count: number;
}

export function createRowboatShelf(device: GPUDevice): RowboatShelf {
  const shelve = (label: string, mesh: SolidMesh): Shelved => {
    const vertices = device.createBuffer({ label, size: mesh.vertices.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    const indices = device.createBuffer({ label, size: mesh.indices.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(vertices, 0, mesh.vertices as Float32Array<ArrayBuffer>);
    device.queue.writeBuffer(indices, 0, mesh.indices as Uint32Array<ArrayBuffer>);
    return { vertices, indices, count: mesh.indices.length };
  };
  const whole = rowboatMesh(BOAT_DETAIL.near);
  const oars = oarMesh();
  const reach = farthestFrom([0, 0, 0], whole.vertices, BOAT_VERTEX_FLOATS) + farthestFrom([0, 0, 0], oars.vertices, BOAT_VERTEX_FLOATS);
  const hull = shelve('rowboat', whole);
  const plainHull = shelve('plain rowboat', rowboatMesh(BOAT_DETAIL.far));
  const oar = shelve('oar', oars);
  const rowsLayout = device.createBindGroupLayout({ entries: [{ binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } }] });
  const placed = device.createBuffer({ label: 'placed rowboats', size: ROWBOATS_SEEN.most * ROWBOATS_SEEN.rowsEach * ROWBOATS_SEEN.rowFloats * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const group = device.createBindGroup({ layout: rowsLayout, entries: [{ binding: 0, resource: { buffer: placed } }] });
  const castsWithin = 2 * reach * SUN_RAYS.mostLengths * 2;
  let middles: readonly Vec3[] = [];
  let turns: readonly (readonly [number, number, number, number])[] = [];
  const points: GPUVertexBufferLayout = { arrayStride: BOAT_VERTEX_FLOATS * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }, { shaderLocation: 1, offset: 16, format: 'float32x4' }, { shaderLocation: 2, offset: 32, format: 'float32x2' }] };
  const lay = (pass: GPURenderPassEncoder, { vertices, indices, count }: Shelved, copies: number, first: number): number => {
    pass.setVertexBuffer(0, vertices);
    pass.setIndexBuffer(indices, 'uint32');
    pass.drawIndexed(count, copies, 0, 0, first);
    return count * copies;
  };

  return {
    silhouettes: {
      part: 'boats',
      code: BOAT_SILHOUETTE_WGSL,
      layout: rowsLayout,
      buffers: [points],
      forms: [{
        group: () => group,
        draw: (pass, boat) => {
          lay(pass, plainHull, 1, boat * ROWBOATS_SEEN.rowsEach);
          lay(pass, oar, 2, boat * ROWBOATS_SEEN.rowsEach + 1);
        },
      }],
      flyers: (eye) => middles.flatMap((at, which) => (distanceBetween(at, eye) < castsWithin ? [{ at, heading: rotateByQuaternion(turns[which]!, [0, 0, 1]), back: rotateByQuaternion(turns[which]!, [0, 1, 0]), metres: 2 * reach, grain: which * 0.41, haze: 1, lands: true, share: 1, which }] : [])),
    },
    upload: (rows) => {
      const stride = ROWBOATS_SEEN.rowsEach * ROWBOATS_SEEN.rowFloats;
      const count = Math.min(ROWBOATS_SEEN.most, rows.length / stride);
      middles = Array.from({ length: count }, (_, boat) => [rows[boat * stride + 4]!, rows[boat * stride + 5]!, rows[boat * stride + 6]!]);
      turns = middles.map((_, boat) => [rows[boat * stride]!, rows[boat * stride + 1]!, rows[boat * stride + 2]!, rows[boat * stride + 3]!]);
      if (count > 0) device.queue.writeBuffer(placed, 0, rows as Float32Array<ArrayBuffer>, 0, count * stride);
    },
    drawnIn: ({ label, light, layout, group: sceneGroup, holds = () => true, sees: seesFrom = seenBy }) => {
      const module = shaderOf(device, { label, code: rowboatWgsl(light) });
      const pipeline = renderPipeline(device, {
        label,
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout, rowsLayout] }),
        vertex: {
          module,
          entryPoint: 'vertexMain',
          buffers: [points],
        },
        fragment: { module, entryPoint: 'fragmentMain', targets: [{ format: SCENE_FORMAT }] },
        primitive: { topology: 'triangle-list', cullMode: 'none' },
        depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
      });
      return {
        draw: (pass, view) => {
          const sees = seesFrom(view);
          const shown = middles
            .map((middle, boat) => ({ boat, middle, metres: distanceBetween(middle, view.camera) }))
            .filter(({ middle, metres }) => metres < ROWBOATS_SEEN.within && holds(middle) && sees(middle, reach));
          if (shown.length === 0) return 0;
          let corners = 0;
          pass.setPipeline(pipeline.now);
          pass.setBindGroup(0, sceneGroup);
          pass.setBindGroup(1, group);
          shown.forEach(({ boat, metres }) => {
            const first = boat * ROWBOATS_SEEN.rowsEach;
            corners += lay(pass, metres < ROWBOATS_SEEN.plainFrom ? hull : plainHull, 1, first);
            if (metres < ROWBOATS_SEEN.oarsWithin) corners += lay(pass, oar, 2, first + 1);
          });
          return corners / 3;
        },
      };
    },
  };
}
