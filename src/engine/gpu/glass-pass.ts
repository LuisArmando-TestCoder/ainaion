/** @central Lays glass over the finished light, before it is graded, so the glass is lit like the world it shows. It keeps two smaller copies of the picture to look through while there is any glass, and nothing at all while there is none. Glass over the whole menu is drawn on the menu's own picture; the few signs over the open world are drawn apart, and only the places around them are copied, softened and graded again. */
import { createFullscreenPass } from './fullscreen.ts';
import { renderPipeline } from './late-pipeline.ts';
import { SCENE_FORMAT, type Scissor } from './scene-targets.ts';
import { GLASS, GLASS_LIGHT_WGSL, GLASS_WGSL } from './shaders/glass.wgsl.ts';
import type { GlassPanel } from './view.ts';

export interface GlassApart {
  readonly picture: GPUTextureView;
  readonly within: readonly Scissor[];
}

export interface GlassPass {
  readonly draw: (encoder: GPUCommandEncoder, picture: GPUTextureView, width: number, height: number, panels: readonly GlassPanel[]) => void;
  readonly drawApart: (encoder: GPUCommandEncoder, world: GPUTexture, panels: readonly GlassPanel[]) => GlassApart | undefined;
  readonly rest: () => void;
}

interface Copies {
  readonly width: number;
  readonly height: number;
  readonly clear: GPUTexture;
  readonly frosted: GPUTexture;
}

const HEAD_FLOATS = 4;
const CLEAR_DOWNSCALE = 2;
const FROSTED_DOWNSCALE = 4;
export const GLASS_FLOATS = HEAD_FLOATS + GLASS.mostPanels * GLASS.floatsPerPanel;

export function packGlass(panels: readonly GlassPanel[], width: number, height: number): Float32Array<ArrayBuffer> {
  const packed = new Float32Array(GLASS_FLOATS);
  packed.set([width, height]);
  panels.slice(0, GLASS.mostPanels).forEach((panel, index) => {
    const [wide, tall] = [panel.width * width, panel.height * height];
    packed.set([panel.x * width, panel.y * height, wide, tall, panel.corner * Math.min(wide, tall), panel.strength, panel.lit, 0], HEAD_FLOATS + index * GLASS.floatsPerPanel);
  });
  return packed;
}

const SOFTENED_AROUND = 8;

export function placesAround(panels: readonly GlassPanel[], width: number, height: number, beyond: number): readonly Scissor[] {
  const reach = (GLASS.shadowReach * height) / GLASS.drawnFor + beyond;
  return panels.slice(0, GLASS.mostPanels).flatMap((panel) => {
    const [left, right] = [panel.x * width - reach, (panel.x + panel.width) * width + reach].map((x) => Math.round(Math.max(0, Math.min(width, x)))) as [number, number];
    const [top, bottom] = [panel.y * height - reach, (panel.y + panel.height) * height + reach].map((y) => Math.round(Math.max(0, Math.min(height, y)))) as [number, number];
    return right > left && bottom > top ? [{ x: left, y: top, width: right - left, height: bottom - top }] : [];
  });
}

export function shrunk({ x, y, width, height }: Scissor, downscale: number): Scissor {
  const [left, top] = [Math.floor(x / downscale), Math.floor(y / downscale)];
  return { x: left, y: top, width: Math.ceil((x + width) / downscale) - left, height: Math.ceil((y + height) / downscale) - top };
}

export function createGlassPass(device: GPUDevice): GlassPass {
  const buffer = device.createBuffer({ label: 'glass panels', size: GLASS_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const smooth = device.createSampler({ label: 'glass', magFilter: 'linear', minFilter: 'linear' });
  const lightPass = createFullscreenPass(device, 'glass light', GLASS_LIGHT_WGSL, SCENE_FORMAT, ['color', 'sampler']);
  const { FRAGMENT, VERTEX } = GPUShaderStage;
  const layout = device.createBindGroupLayout({
    label: 'glass',
    entries: [
      { binding: 0, visibility: VERTEX | FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 1, visibility: FRAGMENT, texture: { sampleType: 'float' } },
      { binding: 2, visibility: FRAGMENT, texture: { sampleType: 'float' } },
      { binding: 3, visibility: FRAGMENT, sampler: { type: 'filtering' } },
    ],
  });
  const module = device.createShaderModule({ label: 'glass', code: GLASS_WGSL });
  const over: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' };
  const pipeline = renderPipeline(device, {
    label: 'glass',
    layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
    vertex: { module, entryPoint: 'vertexMain' },
    fragment: { module, entryPoint: 'fragmentMain', targets: [{ format: SCENE_FORMAT, blend: { color: over, alpha: over }, writeMask: GPUColorWrite.RED | GPUColorWrite.GREEN | GPUColorWrite.BLUE }] },
    primitive: { topology: 'triangle-strip' },
  });
  let kept: Copies | undefined;
  let apart: GPUTexture | undefined;

  const restApart = (): void => {
    apart?.destroy();
    apart = undefined;
  };
  const restCopies = (): void => {
    if (kept) [kept.clear, kept.frosted].forEach((texture) => texture.destroy());
    kept = undefined;
  };
  const copiesOf = (width: number, height: number): Copies => {
    if (kept?.width === width && kept.height === height) return kept;
    restCopies();
    const copy = (label: string, downscale: number): GPUTexture =>
      device.createTexture({ label, size: [Math.ceil(width / downscale), Math.ceil(height / downscale)], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    kept = { width, height, clear: copy('glass clear', CLEAR_DOWNSCALE), frosted: copy('glass frosted', FROSTED_DOWNSCALE) };
    return kept;
  };
  const apartOf = ({ width, height }: GPUTexture): GPUTexture => {
    if (apart?.width === width && apart.height === height) return apart;
    restApart();
    apart = device.createTexture({ label: 'glass over the world', size: [width, height], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    return apart;
  };
  const lay = (encoder: GPUCommandEncoder, world: GPUTextureView, onto: GPUTextureView, width: number, height: number, panels: readonly GlassPanel[], within?: readonly Scissor[]): void => {
    device.queue.writeBuffer(buffer, 0, packGlass(panels, width, height));
    const copies = copiesOf(width, height);
    const [clear, frosted] = [copies.clear.createView(), copies.frosted.createView()];
    const soften = (from: GPUTextureView, to: GPUTextureView, downscale: number): void =>
      lightPass.runLayers(encoder, to, [{ group: lightPass.bind(from, smooth), ...(within && { within: within.map((place) => shrunk(place, downscale)) }) }]);
    soften(world, clear, CLEAR_DOWNSCALE);
    soften(clear, frosted, FROSTED_DOWNSCALE);
    const pass = encoder.beginRenderPass({ label: 'glass', colorAttachments: [{ view: onto, loadOp: 'load', storeOp: 'store' }] });
    pass.setPipeline(pipeline.now);
    pass.setBindGroup(0, device.createBindGroup({ label: 'glass', layout, entries: [{ binding: 0, resource: { buffer } }, { binding: 1, resource: clear }, { binding: 2, resource: frosted }, { binding: 3, resource: smooth }] }));
    pass.draw(4, Math.min(panels.length, GLASS.mostPanels));
    pass.end();
  };

  return {
    draw: (encoder, picture, width, height, panels) => {
      restApart();
      if (panels.length > 0) lay(encoder, picture, picture, width, height, panels);
    },
    drawApart: (encoder, world, panels) => {
      const { width, height } = world;
      const softened = placesAround(panels, width, height, SOFTENED_AROUND);
      if (softened.length === 0) return undefined;
      const texture = apartOf(world);
      for (const { x, y, width: wide, height: tall } of softened) encoder.copyTextureToTexture({ texture: world, origin: [x, y] }, { texture, origin: [x, y] }, [wide, tall]);
      const picture = texture.createView();
      lay(encoder, world.createView(), picture, width, height, panels, softened);
      return { picture, within: placesAround(panels, width, height, 0) };
    },
    rest: () => {
      restCopies();
      restApart();
    },
  };
}
