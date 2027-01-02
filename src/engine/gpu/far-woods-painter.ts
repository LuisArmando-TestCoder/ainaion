/** @central Draws the groves of the far woods, all of them in one instanced draw. The groves of a plot are laid out once as rows, and each view gathers the rows of the plots it sees. */
import { type Plane, sphereTouches } from '../math/frustum.ts';
import { normalize, type Vec3 } from '../math/vec3.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import type { FarKind, FarPlot, PlanetWoods } from '../world/woodland/index.ts';
import { createGrowingBuffer } from './growing-buffer.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { farWoodsWgsl, GROVE_FLOATS, GROVE_POINTS } from './shaders/far-woods.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export type FarPaints = Readonly<Record<FarKind, Vec3>>;

export const farPaintsOf = (paintOf: (kind: FarKind) => Vec3): FarPaints => ({
  oldTree: paintOf('oldTree'), conifer: paintOf('conifer'), autumn: paintOf('autumn'), golden: paintOf('golden'), crimsonOak: paintOf('crimsonOak'), amberOak: paintOf('amberOak'),
});

export interface FarLists {
  readonly gather: (eye: Vec3, planes: readonly Plane[], paints: FarPaints) => number;
  readonly rows: () => Float32Array<ArrayBuffer>;
}

export interface FarWoodsView {
  readonly sort: (eye: Vec3, planes: readonly Plane[], paints: FarPaints) => void;
  readonly draw: (pass: GPURenderPassEncoder) => number;
}

export interface FarWoodsPainter {
  readonly forEye: () => FarWoodsView;
}

const FLOAT = 4;
const CONE: ReadonlySet<FarKind> = new Set(['conifer']);
const ALONE: ReadonlySet<FarKind> = new Set(['golden']);

export function createFarLists({ far, isAround }: Pick<PlanetWoods, 'far' | 'isAround'>): FarLists {
  let rows = new Float32Array(256 * GROVE_FLOATS);
  const laid = new WeakMap<FarPlot, Float32Array>();
  const laidOut = (plot: FarPlot, paints: FarPaints): Float32Array => {
    const found = laid.get(plot) ?? Float32Array.from(plot.groves.flatMap(({ kind, foot, tall, wide, crownFrom, own }) => [...foot, tall, ...paints[kind], own, wide, crownFrom, Number(CONE.has(kind)), Number(ALONE.has(kind))]));
    laid.set(plot, found);
    return found;
  };
  return {
    rows: () => rows,
    gather: (eye, planes, paints) => {
      if (!isAround(eye)) return 0;
      return far.plotsNear(normalize(eye)).reduce((count, each) => {
        const plot = far.grownAt(each);
        if (!plot || plot.groves.length === 0 || !sphereTouches(planes, plot.middle, plot.reach)) return count;
        const own = laidOut(plot, paints);
        if (count * GROVE_FLOATS + own.length > rows.length) {
          const larger = new Float32Array(rows.length * 2);
          larger.set(rows);
          rows = larger;
        }
        rows.set(own, count * GROVE_FLOATS);
        return count + plot.groves.length;
      }, 0);
    },
  };
}

export function createFarWoodsPainter(device: GPUDevice, world: WorldResources, plan: PlanetPlan, woods: PlanetWoods): FarWoodsPainter {
  const label = 'far woods';
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility: VERTEX | FRAGMENT, buffer: { type: 'read-only-storage' } }] });
  const module = shaderOf(device, { label, code: farWoodsWgsl(plan) });
  const pipeline = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
    vertex: { module, entryPoint: 'groveVertex' },
    fragment: { module, entryPoint: 'groveLight', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const lists = createFarLists(woods);
  const forEye = (): FarWoodsView => {
    const held = createGrowingBuffer(device, label, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
    let count = 0;
    let group: GPUBindGroup | undefined;
    return {
      sort: (eye, planes, paints) => {
        count = lists.gather(eye, planes, paints);
        if (count === 0) return;
        const buffer = held.atLeast(count * GROVE_FLOATS * FLOAT);
        device.queue.writeBuffer(buffer, 0, lists.rows(), 0, count * GROVE_FLOATS);
        group = device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer } }] });
      },
      draw: (pass) => {
        if (count === 0 || !group) return 0;
        pass.setPipeline(pipeline.now);
        pass.setBindGroup(0, world.group);
        pass.setBindGroup(1, group);
        pass.draw(GROVE_POINTS, count);
        return (count * GROVE_POINTS) / 3;
      },
    };
  };
  return { forEye };
}
