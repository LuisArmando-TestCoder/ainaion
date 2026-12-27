/** @central Draws the jungle of the planetoid, square by square: the full body of a plant close by, a sparer one far off, each giant near the eyes by its own distance, and nothing for the squares that no part of the picture can show, by the ball their plants were measured to reach (jungle-reach.ts), or past where the kind is seen. From deep in the rift only the trees along its lip are drawn. */
import { type Plane, sphereTouches } from '../math/frustum.ts';
import { distanceBetween } from '../math/vec3.ts';
import { isHiddenByHaze } from '../world/roots/rift-haze.ts';
import type { UprightBall } from '../mesh/measured.ts';
import { growSmallPlant } from '../mesh/roots/jungle-plants.ts';
import { growJungleTree } from '../mesh/roots/jungle-trees.ts';
import { JUNGLE_VERTEX_FLOATS, type PlantBody } from '../mesh/roots/plant-body.ts';
import type { TreeDetail } from '../mesh/roots/tree-trunk.ts';
import { type Jungle, JUNGLE_ROW_FLOATS, type JungleRun } from '../mesh/roots/jungle-sown.ts';
import { GORGE } from '../world/roots/gorge.ts';
import { JUNGLE, JUNGLE_KINDS, type JungleKind } from '../world/roots/jungle.ts';
import { isGiant, JUNGLE_TREES } from '../world/roots/jungle-trees.ts';
import type { Spot } from '../world/roots/root-plan.ts';
import type { RootSpace } from '../world/roots/root-space.ts';
import { bodyBall, plantReach, runReach } from './jungle-reach.ts';
import { renderPipeline } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { JUNGLE_WGSL } from './shaders/jungle.wgsl.ts';

export const JUNGLE_SEEN = { whole: 22, tree: { whole: 25, spare: 80, far: 170, distant: 260 }, sunk: 40, fromBelow: 300 } as const;

export const JUNGLE_CAST = { layers: [{ trees: 95, plants: 26, detail: 'spare' }, { trees: 290, plants: 0, detail: 'distant' }] } as const;

export const JUNGLE_BUFFERS: GPUVertexBufferLayout[] = [
  { arrayStride: JUNGLE_VERTEX_FLOATS * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'snorm8x4' }, { shaderLocation: 3, offset: 28, format: 'unorm8x4' }] },
  { arrayStride: JUNGLE_ROW_FLOATS * 4, stepMode: 'instance', attributes: [{ shaderLocation: 4, offset: 0, format: 'float32x4' }, { shaderLocation: 5, offset: 16, format: 'float32x4' }, { shaderLocation: 6, offset: 32, format: 'float32x4' }, { shaderLocation: 7, offset: 48, format: 'float32x4' }, { shaderLocation: 8, offset: 64, format: 'float32x4' }, { shaderLocation: 9, offset: 80, format: 'float32x4' }, { shaderLocation: 10, offset: 96, format: 'float32x4' }] },
];

type Bodies<Shape> = Readonly<Record<TreeDetail, Shape>>;

interface Form {
  readonly bodies: Bodies<Body>;
  readonly ball: UprightBall;
}

interface Body {
  readonly vertices: GPUBuffer;
  readonly triangles: GPUBuffer;
  readonly count: number;
}

export interface JungleDrawer {
  readonly draw: (pass: GPURenderPassEncoder, eye: Spot, planes: readonly Plane[]) => number;
  readonly cast: (pass: GPURenderPassEncoder, pipelines: JunglePipelines, layer: number, eye: Spot) => void;
}

export interface JunglePipelines {
  readonly trees: { readonly now: GPURenderPipeline };
  readonly plants: { readonly now: GPURenderPipeline };
}

export function createJunglePipelines(device: GPUDevice, layout: GPUBindGroupLayout): JunglePipelines {
  const module = device.createShaderModule({ label: 'jungle', code: JUNGLE_WGSL });
  const drawing = (label: string, isTree: boolean) => renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
    vertex: {
      module,
      entryPoint: 'plantVertex',
      constants: { isTree: Number(isTree) },
      buffers: JUNGLE_BUFFERS,
    },
    fragment: { module, entryPoint: 'plantFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  return { trees: drawing('jungle trees', true), plants: drawing('jungle plants', false) };
}

export function createJungleDrawer(device: GPUDevice, pipelines: JunglePipelines, space: RootSpace, { rows, runs }: Jungle): JungleDrawer {
  const filled = (bytes: ArrayBuffer | ArrayBufferView<ArrayBuffer>, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ label: 'jungle', size: bytes.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, bytes);
    return buffer;
  };
  const stored = ({ vertices, triangles }: PlantBody): Body => ({ vertices: filled(vertices, GPUBufferUsage.VERTEX), triangles: filled(triangles, GPUBufferUsage.INDEX), count: triangles.length });
  const grownAs = (kind: JungleKind, form: number): Bodies<PlantBody> => {
    if (isGiant(kind)) return { whole: growJungleTree(kind, form, 'whole'), spare: growJungleTree(kind, form, 'spare'), far: growJungleTree(kind, form, 'far'), distant: growJungleTree(kind, form, 'distant'), speck: growJungleTree(kind, form, 'speck') };
    const far = growSmallPlant(kind, false);
    return { whole: growSmallPlant(kind, true), spare: far, far, distant: far, speck: far };
  };
  const formOf = (kind: JungleKind, form: number): Form => {
    const grown = grownAs(kind, form);
    const kept = new Map([...new Set(Object.values(grown))].map((body) => [body, stored(body)]));
    const bodyOf = (detail: TreeDetail): Body => kept.get(grown[detail])!;
    return { bodies: { whole: bodyOf('whole'), spare: bodyOf('spare'), far: bodyOf('far'), distant: bodyOf('distant'), speck: bodyOf('speck') }, ball: bodyBall([...kept.keys()]) };
  };
  const forms = new Map(JUNGLE_KINDS.map((kind) => [kind, Array.from({ length: isGiant(kind) ? JUNGLE_TREES[kind].forms : 1 }, (_, form) => formOf(kind, form))]));
  const formFor = ({ kind, form }: JungleRun): Form => forms.get(kind)![form]!;
  const reaching = runs.map((run) => ({ run, reach: runReach(rows, run, formFor(run).ball) }));
  const sown = filled(rows, GPUBufferUsage.VERTEX);
  return {
    cast: (pass, { trees, plants }, layer, eye) => {
      const within = JUNGLE_CAST.layers[layer]!;
      const casting = reaching.filter(({ run, reach }) => distanceBetween(run.centre, eye) - reach < within[isGiant(run.kind) ? 'trees' : 'plants']);
      pass.setVertexBuffer(1, sown);
      for (const isTree of [true, false]) {
        pass.setPipeline((isTree ? trees : plants).now);
        casting.filter(({ run }) => isGiant(run.kind) === isTree).forEach(({ run }) => {
          const { vertices, triangles, count } = formFor(run).bodies[within.detail];
          pass.setVertexBuffer(0, vertices);
          pass.setIndexBuffer(triangles, 'uint32');
          pass.drawIndexed(count, run.count, 0, 0, run.first);
        });
      }
    },
    draw: (pass, eye, planes) => {
      const { whole, sunk, fromBelow } = JUNGLE_SEEN;
      const farthest = eye[1] < GORGE.rim - sunk ? fromBelow : Infinity;
      const wanted = reaching
        .map(({ run, reach }) => ({ run, reach, metres: distanceBetween(run.centre, eye) - reach }))
        .filter(({ run: { kind, centre }, reach, metres }) => metres < Math.min(farthest, JUNGLE[kind].seen) && !isHiddenByHaze(eye, centre, reach) && sphereTouches(planes, space.worldOf(centre), reach))
        .sort((a, b) => a.metres - b.metres);
      if (!wanted.length) return 0;
      let triangles = 0;
      pass.setVertexBuffer(1, sown);
      const put = (body: Body, first: number, count: number): void => {
        pass.setVertexBuffer(0, body.vertices);
        pass.setIndexBuffer(body.triangles, 'uint32');
        pass.drawIndexed(body.count, count, 0, 0, first);
        triangles += (body.count / 3) * count;
      };
      const putEach = (run: JungleRun): void => {
        const { bodies, ball } = formFor(run);
        const { whole: near, spare, far } = JUNGLE_SEEN.tree;
        for (let index = run.first; index < run.first + run.count; index++) {
          const { middle, reach } = plantReach(rows, index, ball);
          const at = index * JUNGLE_ROW_FLOATS;
          const [x, y, z, , size] = rows.subarray(at, at + 5) as unknown as readonly [number, number, number, number, number];
          const metres = distanceBetween([x, Math.max(y, Math.min(y + 2 * ball.height * size, eye[1])), z], eye) / size;
          if (sphereTouches(planes, space.worldOf(middle), reach)) put(bodies[metres < near ? 'whole' : metres < spare ? 'spare' : metres < far ? 'far' : 'distant'], index, 1);
        }
      };
      const draws = (isTree: boolean): void => wanted.filter(({ run }) => isGiant(run.kind) === isTree).forEach(({ run, metres }) => {
        if (isTree && metres < JUNGLE_SEEN.tree.far) putEach(run);
        else put(formFor(run).bodies[metres < whole ? 'whole' : metres < JUNGLE_SEEN.tree.distant ? 'distant' : 'speck'], run.first, run.count);
      });
      pass.setPipeline(pipelines.trees.now);
      draws(true);
      pass.setPipeline(pipelines.plants.now);
      draws(false);
      return triangles;
    },
  };
}
