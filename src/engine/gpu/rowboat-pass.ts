/** @central Draws the rowing boats, all from one shelf, in every scene that has water: the first planet, the land of the second one, and the halls under it. A scene brings its light and says which boats it holds. The hoverboards lie on the same shelf, in places of their own after the boats, one for each rider, and `drawBoards` draws them wherever their riders are, indoors too. A boat is three placed things: the hull and its two oars. Boats behind the eye, over the horizon or too far to make out cost nothing, and `hullAt` and `oarAt` say which level of the shape a boat is drawn from, by where its detail is lost in a pixel. */
import { WORN_STICK, wornUntil } from '../mappings/geometry/index.ts';
import type { CloudNoise } from './cloud-noise.ts';
import { gritSampler } from './grit-bake.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import { BOAT_DETAIL, BOAT_VERTEX_FLOATS, type BoatDetail, hoverboardMesh, OAR_DETAIL, oarMesh, rowboatMesh } from '../mesh/rowboat-mesh.ts';
import { farthestFrom } from '../mesh/measured.ts';
import type { SolidMesh } from '../mesh/solid-mesh.ts';
import { GORGE } from '../world/roots/gorge.ts';
import { BOARD_ROW, BOARD_ROW_FLOATS, HOVERBOARD } from '../world/hoverboard.ts';
import { ROWBOAT } from '../world/rowboat.ts';
import type { RootSpace } from '../world/roots/root-space.ts';
import { type SeesBall, seenBy } from '../world/in-view.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import { SUN_RAYS } from '../world/sun-rays.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { rowboatWgsl } from './shaders/rowboat.wgsl.ts';
import { BOAT_SILHOUETTE_WGSL } from './shaders/silhouettes.wgsl.ts';
import type { SilhouetteKind } from './sun-rays-pass.ts';
import type { FrameView } from './view.ts';

export const ROWBOATS_SEEN = { most: 40, rowsEach: 3, rowFloats: 8, closeWithin: wornUntil(WORN_STICK) + ROWBOAT.bow, plainFrom: 26, farFrom: 80, oarsPlainFrom: 9, oarsWithin: 90, within: 260, underRim: 22, mostBoards: 16 } as const;

export const BOARD_AT = ROWBOATS_SEEN.most * ROWBOATS_SEEN.rowsEach;

export type HullLevel = keyof typeof BOAT_DETAIL;
export type OarLevel = keyof typeof OAR_DETAIL;

const vec3At = (rows: Float32Array, at: number): Vec3 => [rows[at]!, rows[at + 1]!, rows[at + 2]!];

export function hullAt(metres: number): HullLevel {
  const { closeWithin, plainFrom, farFrom } = ROWBOATS_SEEN;
  if (metres < closeWithin) return 'close';
  if (metres < plainFrom) return 'near';
  return metres < farFrom ? 'far' : 'afar';
}

export const oarAt = (metres: number): OarLevel => (metres < ROWBOATS_SEEN.oarsPlainFrom ? 'near' : 'far');

export const isUnderStone = ({ localOf }: Pick<RootSpace, 'localOf'>, middle: Vec3): boolean => localOf(middle)[1] < GORGE.rim - ROWBOATS_SEEN.underRim;

export interface RowboatPass {
  readonly draw: (pass: GPURenderPassEncoder, view: Pick<FrameView, 'camera' | 'viewProjection'>) => number;
  readonly drawBoards: (pass: GPURenderPassEncoder, view: Pick<FrameView, 'camera' | 'viewProjection'>) => number;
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
  readonly uploadBoards: (rows: Float32Array) => void;
  readonly drawnIn: (scene: BoatScene) => RowboatPass;
}

interface Shelved {
  readonly vertices: GPUBuffer;
  readonly indices: GPUBuffer;
  readonly count: number;
}

export function createRowboatShelf(device: GPUDevice, { grit, lumps }: Pick<CloudNoise, 'grit' | 'lumps'>): RowboatShelf {
  const shelve = (label: string, mesh: SolidMesh): Shelved => {
    const vertices = device.createBuffer({ label, size: mesh.vertices.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    const indices = device.createBuffer({ label, size: mesh.indices.byteLength, usage: GPUBufferUsage.INDEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(vertices, 0, mesh.vertices as Float32Array<ArrayBuffer>);
    device.queue.writeBuffer(indices, 0, mesh.indices as Uint32Array<ArrayBuffer>);
    return { vertices, indices, count: mesh.indices.length };
  };
  const hullOf = (name: string, detail: BoatDetail): Shelved => shelve(`rowboat ${name}`, rowboatMesh(detail));
  const hulls: Readonly<Record<HullLevel, Shelved>> = { close: hullOf('close', BOAT_DETAIL.close), near: hullOf('near', BOAT_DETAIL.near), far: hullOf('far', BOAT_DETAIL.far), afar: hullOf('afar', BOAT_DETAIL.afar) };
  const oars: Readonly<Record<OarLevel, Shelved>> = { near: shelve('oar', oarMesh(OAR_DETAIL.near)), far: shelve('plain oar', oarMesh(OAR_DETAIL.far)) };
  const boards: Readonly<Record<OarLevel, Shelved>> = { near: shelve('hoverboard', hoverboardMesh(OAR_DETAIL.near)), far: shelve('plain hoverboard', hoverboardMesh(OAR_DETAIL.far)) };
  const reach = farthestFrom([0, 0, 0], rowboatMesh(BOAT_DETAIL.afar).vertices, BOAT_VERTEX_FLOATS) + farthestFrom([0, 0, 0], oarMesh(OAR_DETAIL.near).vertices, BOAT_VERTEX_FLOATS);
  const rowsLayout = device.createBindGroupLayout({ entries: [
    { binding: 0, visibility: GPUShaderStage.VERTEX, buffer: { type: 'read-only-storage' } },
    { binding: 1, visibility: GPUShaderStage.FRAGMENT, texture: { viewDimension: '3d' } },
    { binding: 2, visibility: GPUShaderStage.FRAGMENT, texture: { viewDimension: '3d' } },
    { binding: 3, visibility: GPUShaderStage.FRAGMENT, sampler: {} },
  ] });
  const placed = device.createBuffer({ label: 'placed rowboats', size: (BOARD_AT + ROWBOATS_SEEN.mostBoards) * ROWBOATS_SEEN.rowFloats * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const group = device.createBindGroup({ layout: rowsLayout, entries: [{ buffer: placed }, grit.createView(), lumps.createView(), gritSampler(device)].map((resource, binding) => ({ binding, resource })) });
  const castsWithin = 2 * reach * SUN_RAYS.mostLengths * 2;
  let riddenBoards: readonly Vec3[] = [];
  let middles: readonly Vec3[] = [];
  let turns: readonly (readonly [number, number, number, number])[] = [];
  const points: GPUVertexBufferLayout = { arrayStride: BOAT_VERTEX_FLOATS * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x4' }, { shaderLocation: 1, offset: 16, format: 'float32x4' }, { shaderLocation: 2, offset: 32, format: 'float32x4' }] };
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
          lay(pass, hulls.far, 1, boat * ROWBOATS_SEEN.rowsEach);
          lay(pass, oars.far, 2, boat * ROWBOATS_SEEN.rowsEach + 1);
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
    uploadBoards: (rows) => {
      const count = Math.min(ROWBOATS_SEEN.mostBoards, rows.length / BOARD_ROW_FLOATS);
      riddenBoards = Array.from({ length: count }, (_, which) => vec3At(rows, which * BOARD_ROW_FLOATS + BOARD_ROW.at));
      if (count > 0) device.queue.writeBuffer(placed, BOARD_AT * ROWBOATS_SEEN.rowFloats * 4, rows as Float32Array<ArrayBuffer>, 0, count * BOARD_ROW_FLOATS);
    },
    drawnIn: ({ label, light, layout, group: sceneGroup, holds = () => true, sees: seesFrom = seenBy }) => {
      const module = shaderOf(device, { label, code: rowboatWgsl(light, BOARD_AT) });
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
      const begin = (pass: GPURenderPassEncoder): void => {
        pass.setPipeline(pipeline.now);
        pass.setBindGroup(0, sceneGroup);
        pass.setBindGroup(1, group);
      };
      return {
        drawBoards: (pass, view) => {
          const sees = seesFrom(view);
          const shown = riddenBoards
            .map((at, which) => ({ at, which, metres: distanceBetween(at, view.camera) }))
            .filter(({ at, metres }) => metres < ROWBOATS_SEEN.within && sees(at, HOVERBOARD.long));
          if (shown.length === 0) return 0;
          begin(pass);
          return shown.reduce((corners, { which, metres }) => corners + lay(pass, boards[oarAt(metres)], 1, BOARD_AT + which), 0) / 3;
        },
        draw: (pass, view) => {
          const sees = seesFrom(view);
          const shown = middles
            .map((middle, boat) => ({ boat, middle, metres: distanceBetween(middle, view.camera) }))
            .filter(({ middle, metres }) => metres < ROWBOATS_SEEN.within && holds(middle) && sees(middle, reach));
          if (shown.length === 0) return 0;
          let corners = 0;
          begin(pass);
          shown.forEach(({ boat, metres }) => {
            const first = boat * ROWBOATS_SEEN.rowsEach;
            if (metres < ROWBOATS_SEEN.oarsWithin) corners += lay(pass, oars[oarAt(metres)], 2, first + 1);
            corners += lay(pass, hulls[hullAt(metres)], 1, first);
          });
          return corners / 3;
        },
      };
    },
  };
}
