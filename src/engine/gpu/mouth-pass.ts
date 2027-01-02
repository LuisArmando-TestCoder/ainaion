/** @central Draws the one wormhole mouth a view looks into, and decides which view beyond is drawn for it in each frame. That is the wide view through the middle, `front`, or one face of the two globes around the mouths, never both, so a mouth costs one view like any portal. A small mouth rests for some pictures between two views and shows the last one (MOUTH_RESTS). A globe is drawn face by face while its mouth is first seen and afterwards renewed one face at a time, except while somebody is passing through; until the near one is whole, nothing outside is bent, and then the bending grows over GLOBES.nearSeenAfter seconds. The far one comes first, a face in every frame; what it does not show yet is mist in the colours of the wide view. Globes belong to a mouth, not to a direction, so whoever steps through finds both already drawn. */
import { smoothstep } from '../math/smoothstep.ts';
import type { Vec3 } from '../math/vec3.ts';
import type { GlobeSide } from '../world/wormhole.ts';
import { BENDING, nearOpened } from '../world/wormhole.ts';
import { type Late, renderPipeline, shaderOf } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { MOUTH, MOUTH_WGSL } from './shaders/mouth.wgsl.ts';
import type { FrameView, MouthShown, PortalWindow } from './view.ts';

export const GLOBES = { size: 512, faces: 6, kept: 4, renewsEvery: 6, firstEvery: 1, farSeenAfter: 0.25, nearSeenAfter: 1, longestStep: 0.1 } as const;

export const MOUTH_RESTS = { noneFrom: 0.3, most: 5, staleAfter: 0.5 } as const;

export interface MouthTurn {
  readonly side: GlobeSide | 'front';
  readonly view: FrameView;
  readonly target: GPUTexture;
  readonly done: (encoder: GPUCommandEncoder) => void;
}

export interface MouthPass {
  readonly turn: (window: PortalWindow, shown: MouthShown, output: GPUTexture) => MouthTurn | undefined;
  readonly place: (shown: MouthShown, seconds: number) => void;
  readonly cutHole: (pass: GPURenderPassEncoder) => void;
  readonly deepenHole: (encoder: GPUCommandEncoder, scene: SceneTargets) => void;
  readonly drawer: (encoder: GPUCommandEncoder, scene: SceneTargets, output: GPUTexture) => (pass: GPURenderPassEncoder) => void;
}

interface Globe {
  readonly texture: GPUTexture;
  readonly cube: GPUTextureView;
  drawn: number;
  known: number;
}

interface Front {
  readonly texture: GPUTexture;
  readonly entry: Vec3;
  lens: Float32Array;
}

export function isFrontsTurn(sinceFace: number, missing: number, isUrgent: boolean): boolean {
  if (missing > GLOBES.faces) return false;
  if (missing > 0) return sinceFace < GLOBES.firstEvery;
  return isUrgent || sinceFace < GLOBES.renewsEvery;
}

export function restsAfterTurn({ spans, isUrgent }: Pick<MouthShown, 'spans' | 'isUrgent'>): number {
  return isUrgent ? 0 : Math.min(MOUTH_RESTS.most, Math.max(0, Math.ceil(MOUTH_RESTS.noneFrom / spans) - 1));
}

export const sizeShare = (fineness: number): number => (fineness > 0.5 ? 1 : fineness > 0.25 ? 0.5 : 0.25);

export function createMouthPass(device: GPUDevice, frame: GPUBuffer): MouthPass {
  const module = shaderOf(device, { label: 'mouth', code: MOUTH_WGSL });
  const shape = device.createBuffer({ label: 'mouth', size: MOUTH.floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const shapeData = new Float32Array(MOUTH.floats);
  const smoothly = device.createSampler({ label: 'mouth', magFilter: 'linear', minFilter: 'linear' });
  const bending = device.createTexture({ label: 'bending', size: [BENDING.rows, 1], format: 'rg32float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  const both = GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT;
  const seen = (binding: number, texture: GPUTextureBindingLayout): GPUBindGroupLayoutEntry => ({ binding, visibility: GPUShaderStage.FRAGMENT, texture });
  const shapeLayout = device.createBindGroupLayout({ label: 'mouth shape', entries: [{ binding: 0, visibility: both, buffer: {} }, { binding: 1, visibility: both, buffer: {} }, seen(2, { sampleType: 'unfilterable-float' })] });
  const picturesLayout = device.createBindGroupLayout({
    label: 'mouth pictures',
    entries: [seen(0, {}), seen(1, { viewDimension: 'cube' }), seen(2, { viewDimension: 'cube' }), seen(3, {}), seen(4, { sampleType: 'depth' }), { binding: 5, visibility: GPUShaderStage.FRAGMENT, sampler: {} }],
  });
  const markLayout = device.createBindGroupLayout({ label: 'mouth hole', entries: [seen(0, {})] });
  const nothing = device.createBindGroupLayout({ label: 'nothing', entries: [] });
  const unused = device.createBindGroup({ layout: nothing, entries: [] });
  const pipelineOf = (entryPoint: string, targets: GPUColorTargetState[], others: GPUBindGroupLayout[], depthWriteEnabled: boolean, depthCompare: GPUCompareFunction): Late<GPURenderPipeline> => renderPipeline(device, {
    label: entryPoint,
    layout: device.createPipelineLayout({ bindGroupLayouts: [shapeLayout, ...others] }),
    vertex: { module, entryPoint: 'mouthVertex' },
    fragment: { module, entryPoint, targets },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled, depthCompare },
  });
  const hole = pipelineOf('mouthHole', [{ format: SCENE_FORMAT }], [], true, 'greater');
  const deeper = pipelineOf('mouthDepth', [], [nothing, markLayout], true, 'always');
  const window = pipelineOf('mouthFragment', [{ format: SCENE_FORMAT }], [picturesLayout], false, 'greater');
  const shapeGroup = device.createBindGroup({ layout: shapeLayout, entries: [{ binding: 0, resource: { buffer: frame } }, { binding: 1, resource: { buffer: shape } }, { binding: 2, resource: bending.createView() }] });

  const globes = new Map<Vec3, Globe>();
  let face: GPUTexture | undefined;
  let front: Front | undefined;
  let around: GPUTexture | undefined;
  let written: Float32Array | undefined;
  let sinceFace = 0;
  let rested = 0;
  let placedAt = 0;
  let nextRenewed = 0;
  let placed: MouthShown | undefined;

  const globeAt = (middle: Vec3): Globe => {
    const known = globes.get(middle);
    if (known) {
      globes.delete(middle);
      globes.set(middle, known);
      return known;
    }
    const texture = device.createTexture({ label: 'globe', size: [GLOBES.size, GLOBES.size, GLOBES.faces], format: SCENE_FORMAT, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    const made: Globe = { texture, cube: texture.createView({ dimension: 'cube' }), drawn: 0, known: 0 };
    globes.set(middle, made);
    for (const [oldest, { texture: old }] of [...globes].slice(0, -GLOBES.kept)) {
      old.destroy();
      globes.delete(oldest);
    }
    return made;
  };
  const drawable = (label: string, width: number, height: number, alsoFor: number): GPUTexture => device.createTexture({ label, size: [width, height], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | alsoFor });
  const frontFor = ({ entry, fineness }: MouthShown, output: GPUTexture): Front => {
    const share = sizeShare(fineness);
    const [width, height] = [output.width, output.height].map((pixels) => Math.max(1, Math.ceil(pixels * share))) as [number, number];
    const isSame = front?.texture.width === width && front.texture.height === height;
    if (front && isSame && front.entry === entry.origin) return front;
    if (!isSame) front?.texture.destroy();
    front = { texture: isSame ? front!.texture : drawable('mouth front', width, height, 0), entry: entry.origin, lens: new Float32Array() };
    return front;
  };
  const pictureAround = (output: GPUTexture): GPUTexture => {
    if (around?.width === output.width && around.height === output.height) return around;
    around?.destroy();
    around = device.createTexture({ label: 'around the mouth', size: [output.width, output.height], format: SCENE_FORMAT, usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    return around;
  };
  const faceTurn = (shown: MouthShown, side: GlobeSide, globe: Globe, index: number): MouthTurn => {
    face ??= drawable('globe face', GLOBES.size, GLOBES.size, GPUTextureUsage.COPY_SRC);
    const target = face;
    return {
      side,
      view: shown.face(side, index),
      target,
      done: (encoder) => {
        encoder.copyTextureToTexture({ texture: target }, { texture: globe.texture, origin: [0, 0, index] }, [GLOBES.size, GLOBES.size]);
        globe.drawn |= 1 << index;
      },
    };
  };
  const whole = (1 << GLOBES.faces) - 1;
  const fill = (pass: GPURenderPassEncoder, pipeline: Late<GPURenderPipeline>): void => {
    pass.setPipeline(pipeline.now);
    pass.setBindGroup(0, shapeGroup);
    pass.draw(6);
  };

  return {
    turn: ({ beyond }, shown, output) => {
      const sides = [['far', globeAt(shown.exit.origin)], ['near', globeAt(shown.entry.origin)]] as const;
      const missing = sides.flatMap(([side, globe]) => Array.from({ length: GLOBES.faces }, (_, index) => ({ side, globe, index })).filter(({ index }) => !(globe.drawn & (1 << index))));
      const known = frontFor(shown, output);
      const isStale = known.lens.length === 0 || beyond.seconds - placedAt > MOUTH_RESTS.staleAfter;
      if (!isStale && rested < restsAfterTurn(shown)) {
        rested += 1;
        return undefined;
      }
      rested = 0;
      if (isStale || isFrontsTurn(sinceFace, missing.length, shown.isUrgent)) {
        sinceFace += 1;
        known.lens = shown.front;
        return { side: 'front', view: beyond, target: known.texture, done: () => undefined };
      }
      sinceFace = 0;
      const [first] = missing;
      if (first) return faceTurn(shown, first.side, first.globe, first.index);
      nextRenewed = (nextRenewed + 1) % (2 * GLOBES.faces);
      const [side, globe] = sides[nextRenewed % 2]!;
      return faceTurn(shown, side, globe, nextRenewed >> 1);
    },
    place: (shown, seconds) => {
      placed = shown;
      const passed = Math.max(0, Math.min(GLOBES.longestStep, seconds - placedAt));
      placedAt = seconds;
      const { entry, exit, radius, reach, bending: table } = shown;
      if (written !== table) device.queue.writeTexture({ texture: bending }, table, { bytesPerRow: BENDING.rows * 8 }, [BENDING.rows, 1]);
      written = table;
      const put = (name: string, values: ArrayLike<number>): void => shapeData.set(values, MOUTH.offsets[name]);
      const knownShare = (middle: Vec3, after: number): number => {
        const globe = globes.get(middle);
        if (!globe || globe.drawn !== whole) return 0;
        globe.known = Math.min(1, globe.known + passed / after);
        return smoothstep(0, 1, globe.known);
      };
      put('front', front!.lens);
      put('through', shown.straight.through);
      put('middle', [...entry.origin, radius]);
      put('exitMiddle', [...exit.origin, reach]);
      put('ring', [shown.straight.ring, shown.straight.opening, nearOpened(shown.straight.opening)]);
      put('entryRight', entry.right);
      put('entryUp', entry.up);
      put('entryNormal', entry.normal);
      put('exitRight', exit.right);
      put('exitUp', exit.up);
      put('exitNormal', exit.normal);
      put('known', [knownShare(exit.origin, GLOBES.farSeenAfter), knownShare(entry.origin, GLOBES.nearSeenAfter), 1 / shown.turns ** 2, shown.straight.share]);
      device.queue.writeBuffer(shape, 0, shapeData);
    },
    cutHole: (pass) => fill(pass, hole),
    deepenHole: (encoder, scene) => {
      const pass = encoder.beginRenderPass({ label: 'depth in the mouth', colorAttachments: [], depthStencilAttachment: { view: scene.depth.createView(), depthLoadOp: 'load', depthStoreOp: 'store' } });
      pass.setBindGroup(1, unused);
      pass.setBindGroup(2, device.createBindGroup({ layout: markLayout, entries: [{ binding: 0, resource: scene.color.createView() }] }));
      fill(pass, deeper);
      pass.end();
    },
    drawer: (encoder, scene, output) => {
      if (!placed || !front) return () => undefined;
      const copied = pictureAround(output);
      encoder.copyTextureToTexture({ texture: output }, { texture: copied }, [output.width, output.height]);
      const views = [front.texture.createView(), globeAt(placed.exit.origin).cube, globeAt(placed.entry.origin).cube, copied.createView(), scene.depth.createView(), smoothly];
      const pictures = device.createBindGroup({ layout: picturesLayout, entries: views.map((resource, binding) => ({ binding, resource })) });
      return (pass) => {
        pass.setBindGroup(1, pictures);
        fill(pass, window);
      };
    },
  };
}
