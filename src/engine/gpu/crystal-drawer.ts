/** @central Draws the crystals of one land, cluster by cluster, and spends on each only what can be seen of it. A cluster counts as seen while any part of its ball may show anywhere in the picture. Those that look small are painted among the solids. The others wait until everything solid stands, being included: then the picture and its depth are copied once, and each crystal bends what is behind it. While every large cluster is hidden behind something, nothing is copied and no ray is sent. */
import { largeFrom, type CrystalLevel, CRYSTAL_LEVELS, lensLength, levelFor } from '../world/crystal/crystal-levels.ts';
import type { SeesBall } from '../world/in-view.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import { type CrystalField, type CrystalRun, crystalMatters, crystalShapes } from '../mesh/crystal/crystal-field.ts';
import { createHiddenMemory, type HiddenMemory } from './hidden-memory.ts';
import { type Late, renderPipeline, shaderOf } from './late-pipeline.ts';
import { confine, DEPTH_FORMAT, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';

export interface CrystalLand {
  readonly label: string;
  readonly code: string;
  readonly layout: GPUBindGroupLayout;
  readonly worldOf: (spot: Vec3) => Vec3;
}

export interface CrystalLook {
  readonly eye: Vec3;
  readonly viewProjection: ArrayLike<number>;
  readonly sees: SeesBall;
  readonly hides?: (middle: Vec3, reach: number) => boolean;
  readonly isMirrored?: boolean;
}

export interface CrystalDrawer {
  readonly fill: (field: CrystalField) => void;
  readonly drawSmall: (pass: GPURenderPassEncoder, look: CrystalLook) => number;
  readonly drawLarge: (encoder: GPUCommandEncoder, scene: SceneTargets, region: ScreenRegion | undefined, group: GPUBindGroup) => number;
  readonly forget: (scene: SceneTargets) => void;
}

interface Behind {
  readonly color: GPUTexture;
  readonly depth: GPUTexture;
  readonly group: GPUBindGroup;
  readonly memory: HiddenMemory;
}

interface Seen {
  readonly run: CrystalRun;
  readonly which: number;
  readonly large: number;
}

export function createCrystalDrawer(device: GPUDevice, { label, code, layout, worldOf }: CrystalLand): CrystalDrawer {
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const shapes = crystalShapes();
  const module = shaderOf(device, { label, code });
  const fieldLayout = device.createBindGroupLayout({ label, entries: [VERTEX, VERTEX, VERTEX | FRAGMENT, FRAGMENT].map((visibility, binding) => ({ binding, visibility, buffer: { type: 'read-only-storage' as const } })) });
  const behindLayout = device.createBindGroupLayout({ label: `${label} behind`, entries: [{ binding: 0, visibility: FRAGMENT, texture: { sampleType: 'float' } }, { binding: 1, visibility: FRAGMENT, texture: { sampleType: 'depth' } }] });
  const levelled = (level: CrystalLevel): Late<GPURenderPipeline> => {
    const { from, hits, rays } = CRYSTAL_LEVELS[level];
    return renderPipeline(device, {
      label: `${label} ${level}`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout, fieldLayout, behindLayout] }),
      vertex: { module, entryPoint: 'crystalVertex', constants: { CRYSTAL_CORNERS: shapes.cornersEach, CRYSTAL_FROM: Math.max(from, CRYSTAL_LEVELS.gone) } },
      fragment: { module, entryPoint: 'crystalFragment', constants: { CRYSTAL_HITS: hits, CRYSTAL_RAYS: rays }, targets: [{ format: SCENE_FORMAT }] },
      primitive: { topology: 'triangle-list', cullMode: 'back' },
      depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
    });
  };
  const levels: Readonly<Record<CrystalLevel, Late<GPURenderPipeline>>> = { plain: levelled('plain'), clear: levelled('clear'), spectral: levelled('spectral') };
  const kept = (bytes: Float32Array<ArrayBuffer>): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: bytes.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, bytes);
    return buffer;
  };
  const shared = [shapes.corners, shapes.planes, crystalMatters()].map(kept);
  const copied = (size: readonly [number, number], format: GPUTextureFormat): GPUTexture => device.createTexture({ label: `${label} behind`, size: [...size], format, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  const behindOf = (color: GPUTexture, depth: GPUTexture): GPUBindGroup => device.createBindGroup({ label: `${label} behind`, layout: behindLayout, entries: [{ binding: 0, resource: color.createView() }, { binding: 1, resource: depth.createView() }] });
  const nothingBehind = behindOf(copied([1, 1], SCENE_FORMAT), copied([1, 1], DEPTH_FORMAT));
  const behinds = new Map<SceneTargets, Behind>();
  let shown: { readonly rows: GPUBindGroup; readonly runs: readonly CrystalRun[] } | undefined;
  let waiting: readonly Seen[] = [];

  const forget = (scene: SceneTargets): void => {
    const behind = behinds.get(scene);
    if (!behind) return;
    [behind.color, behind.depth].forEach((texture) => texture.destroy());
    behind.memory.forget();
    behinds.delete(scene);
  };
  const behindIn = (scene: SceneTargets, things: number): Behind => {
    const known = behinds.get(scene);
    if (known) return known;
    const { width, height } = scene.color;
    const [color, depth] = [copied([width, height], SCENE_FORMAT), copied([width, height], DEPTH_FORMAT)];
    const made = { color, depth, group: behindOf(color, depth), memory: createHiddenMemory(device, things) };
    behinds.set(scene, made);
    return made;
  };
  const drawRun = (pass: GPURenderPassEncoder, { first, count }: CrystalRun): number => {
    pass.draw(shapes.cornersEach, count, 0, first);
    return (shapes.cornersEach / 3) * count;
  };

  return {
    fill: ({ rows, runs }) => {
      [...behinds.keys()].forEach(forget);
      shown = { rows: device.createBindGroup({ label, layout: fieldLayout, entries: [kept(rows), ...shared].map((buffer, binding) => ({ binding, resource: { buffer } })) }), runs };
    },
    drawSmall: (pass, { eye, viewProjection, sees, hides, isMirrored = false }) => {
      waiting = [];
      if (!shown) return 0;
      const lens = lensLength(viewProjection);
      const inPicture = shown.runs
        .map((run, which): Seen => ({ run, which, large: largeFrom(eye, run.middle, run.reach, lens) }))
        .filter(({ run: { middle, reach }, large }) => large >= CRYSTAL_LEVELS.gone && !hides?.(middle, reach) && sees(worldOf(middle), reach));
      const isSmall = ({ large }: Seen): boolean => levelFor(large, isMirrored) === 'plain';
      waiting = inPicture.filter((seen) => !isSmall(seen)).sort((one, other) => distanceBetween(eye, one.run.middle) - distanceBetween(eye, other.run.middle));
      const small = inPicture.filter(isSmall);
      if (small.length === 0) return 0;
      pass.setPipeline(levels.plain.now);
      pass.setBindGroup(1, shown.rows);
      pass.setBindGroup(2, nothingBehind);
      return small.reduce((triangles, { run }) => triangles + drawRun(pass, run), 0);
    },
    drawLarge: (encoder, scene, region, group) => {
      if (!shown || waiting.length === 0) return 0;
      const { color, depth, group: behind, memory } = behindIn(scene, shown.runs.length);
      memory.begin();
      const levelled = waiting.map((seen) => ({ ...seen, level: levelFor(seen.large, memory.isHidden(seen.which)) ?? 'plain' }));
      if (levelled.some(({ level }) => level !== 'plain')) {
        const size = [color.width, color.height];
        encoder.copyTextureToTexture({ texture: scene.color }, { texture: color }, size);
        encoder.copyTextureToTexture({ texture: scene.depth }, { texture: depth }, size);
      }
      const pass = encoder.beginRenderPass({
        label,
        colorAttachments: [{ view: scene.color.createView(), loadOp: 'load', storeOp: 'store' }],
        depthStencilAttachment: { view: scene.depth.createView(), depthLoadOp: 'load', depthStoreOp: 'store' },
        occlusionQuerySet: memory.querySet,
      });
      confine(pass, region, scene.color);
      pass.setBindGroup(0, group);
      pass.setBindGroup(1, shown.rows);
      pass.setBindGroup(2, behind);
      let triangles = 0;
      for (const { run, which, level } of levelled) {
        pass.setPipeline(levels[level].now);
        pass.beginOcclusionQuery(which);
        triangles += drawRun(pass, run);
        pass.endOcclusionQuery();
      }
      pass.end();
      memory.gather(encoder, levelled.map(({ which }) => which));
      return triangles;
    },
    forget,
  };
}
