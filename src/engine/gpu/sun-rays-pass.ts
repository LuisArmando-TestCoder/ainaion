/** @central Keeps one small picture of each flyer as the sun sees it, and the beams they stand in, ready for whoever walks through the air of a world. It knows no flyer: every pass that draws something in the air hands over a `SilhouetteKind`, which says what flies this moment and draws it plainly. Of all that fly only the beams worth seeing get a picture; whoever has not arrived yet, or whose beam no viewer could see, costs nothing. */
import type { Vec3 } from '../math/vec3.ts';
import { BEAM_FLOATS, type Flyer, type LandBelow, packBeam, type ShownBeam, strongestBeams, SUN_RAYS } from '../world/sun-rays.ts';
import type { CloudNoise } from './cloud-noise.ts';
import { type Late, renderPipeline, shaderOf } from './late-pipeline.ts';
import type { PassName } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export interface SilhouetteForm {
  readonly group: () => GPUBindGroup;
  readonly constants?: Readonly<Record<string, number>>;
  readonly draw: (pass: GPURenderPassEncoder, which: number) => void;
}

export interface SilhouetteKind {
  readonly part: PassName;
  readonly code: string;
  readonly layout: GPUBindGroupLayout;
  readonly buffers?: readonly GPUVertexBufferLayout[];
  readonly forms: readonly SilhouetteForm[];
  readonly flyers: (eye: Vec3, seconds: number) => readonly Flyer[];
}

export interface SunRays {
  readonly layout: GPUBindGroupLayout;
  readonly group: GPUBindGroup;
}

export interface UnderTheSun {
  readonly seconds: number;
  readonly sun: Vec3;
  readonly eye: Vec3;
}

export interface SunRaysPass extends SunRays {
  readonly add: (kind: SilhouetteKind) => void;
  readonly cast: (encoder: GPUCommandEncoder, under: UnderTheSun, hasArrived: (part: PassName) => boolean) => void;
  readonly show: (isShown: boolean) => void;
  readonly isEmpty: () => boolean;
}

interface Standing {
  readonly kind: SilhouetteKind;
  readonly forms: readonly (SilhouetteForm & { readonly pipeline: Late<GPURenderPipeline> })[];
}

type Cast = Flyer & { readonly standing: Standing };

const SHADE_FORMAT: GPUTextureFormat = 'r8unorm';
const NOTHING = { r: 0, g: 0, b: 0, a: 0 };
const APART = 256;

export function createSunRaysPass(device: GPUDevice, world: Pick<WorldResources, 'layout' | 'group'>, noise: Pick<CloudNoise, 'shape'>, land: LandBelow): SunRaysPass {
  const label = 'sun rays';
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const slots = Array.from({ length: SUN_RAYS.beams }, (_, slot) => slot);
  const beams = new Float32Array(SUN_RAYS.beams * BEAM_FLOATS);
  const uniform = (size: number): GPUBuffer => device.createBuffer({ label, size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const [together, apart] = [uniform(beams.byteLength), uniform(APART * SUN_RAYS.beams)];
  const shades = device.createTexture({ label, size: [SUN_RAYS.shadeCells, SUN_RAYS.shadeCells, SUN_RAYS.beams], format: SHADE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
  const layers = slots.map((layer) => shades.createView({ dimension: '2d', baseArrayLayer: layer, arrayLayerCount: 1 }));
  const beamLayout = device.createBindGroupLayout({ label: 'silhouette', entries: [{ binding: 0, visibility: VERTEX, buffer: { type: 'uniform' } }] });
  const beamGroups = slots.map((slot) => device.createBindGroup({ label: 'silhouette', layout: beamLayout, entries: [{ binding: 0, resource: { buffer: apart, offset: slot * APART, size: BEAM_FLOATS * 4 } }] }));
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 0, visibility: FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 1, visibility: FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d-array' } },
      { binding: 2, visibility: FRAGMENT, sampler: { type: 'filtering' } },
      { binding: 3, visibility: FRAGMENT, texture: { sampleType: 'float', viewDimension: '3d' } },
      { binding: 4, visibility: FRAGMENT, sampler: { type: 'filtering' } },
    ],
  });
  const group = device.createBindGroup({
    label,
    layout,
    entries: [
      { binding: 0, resource: { buffer: together } },
      { binding: 1, resource: shades.createView({ dimension: '2d-array' }) },
      { binding: 2, resource: device.createSampler({ magFilter: 'linear', minFilter: 'linear' }) },
      { binding: 3, resource: noise.shape.createView() },
      { binding: 4, resource: device.createSampler({ addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat', magFilter: 'linear', minFilter: 'linear' }) },
    ],
  });
  const kinds: Standing[] = [];
  let isOn = true;
  let isLit = false;

  const draw = (encoder: GPUCommandEncoder, { flyer: { standing, which } }: ShownBeam<Cast>, slot: number): void => {
    const pass = encoder.beginRenderPass({ label: 'silhouette', colorAttachments: [{ view: layers[slot]!, loadOp: 'clear', storeOp: 'store', clearValue: NOTHING }] });
    pass.setBindGroup(0, world.group);
    pass.setBindGroup(2, beamGroups[slot]!);
    standing.forms.forEach((form) => {
      pass.setPipeline(form.pipeline.now);
      pass.setBindGroup(1, form.group());
      form.draw(pass, which);
    });
    pass.end();
  };

  return {
    layout,
    group,
    isEmpty: () => !isLit,
    show: (isShown) => {
      isOn = isShown;
    },
    add: (kind) => {
      const name = `${kind.part} before the sun`;
      const module = shaderOf(device, { label: name, code: kind.code });
      const forms = kind.forms.map((form) => ({
        ...form,
        pipeline: renderPipeline(device, {
          label: name,
          layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, kind.layout, beamLayout] }),
          vertex: { module, entryPoint: 'shadeVertex', buffers: [...(kind.buffers ?? [])], ...(form.constants && { constants: form.constants }) },
          fragment: { module, entryPoint: 'shadeFragment', targets: [{ format: SHADE_FORMAT }] },
          primitive: { topology: 'triangle-list', cullMode: 'none' },
        }),
      }));
      kinds.push({ kind, forms });
    },
    cast: (encoder, { seconds, sun, eye }, hasArrived) => {
      const aloft = isOn ? kinds.filter(({ kind }) => hasArrived(kind.part)).flatMap((standing) => standing.kind.flyers(eye, seconds).map((flyer): Cast => ({ ...flyer, standing }))) : [];
      const shown = strongestBeams(aloft, sun, eye, land);
      if (shown.length === 0 && !isLit) return;
      isLit = shown.length > 0;
      beams.fill(0);
      shown.forEach((beam, slot) => {
        packBeam(beam, sun, beams, slot);
        device.queue.writeBuffer(apart, slot * APART, beams, slot * BEAM_FLOATS, BEAM_FLOATS);
      });
      device.queue.writeBuffer(together, 0, beams);
      shown.forEach((beam, slot) => draw(encoder, beam, slot));
    },
  };
}
