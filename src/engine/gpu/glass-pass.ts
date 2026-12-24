/** @central Lays the menu's glass over the finished light, before it is graded, so the glass is lit like the world it shows. It keeps two smaller copies of the picture to look through while there is any glass, and nothing at all while there is none. */
import { createFullscreenPass } from './fullscreen.ts';
import { renderPipeline } from './late-pipeline.ts';
import { SCENE_FORMAT } from './scene-targets.ts';
import { GLASS, GLASS_LIGHT_WGSL, GLASS_WGSL } from './shaders/glass.wgsl.ts';
import type { GlassPanel } from './view.ts';

export interface GlassPass {
  readonly draw: (encoder: GPUCommandEncoder, picture: GPUTextureView, width: number, height: number, panels: readonly GlassPanel[], openness: number) => void;
  readonly rest: () => void;
}

interface Copies {
  readonly width: number;
  readonly height: number;
  readonly clear: GPUTexture;
  readonly frosted: GPUTexture;
}

const HEAD_FLOATS = 4;
export const GLASS_FLOATS = HEAD_FLOATS + GLASS.mostPanels * GLASS.floatsPerPanel;

export function packGlass(panels: readonly GlassPanel[], width: number, height: number, openness: number): Float32Array<ArrayBuffer> {
  const packed = new Float32Array(GLASS_FLOATS);
  packed.set([width, height]);
  panels.slice(0, GLASS.mostPanels).forEach((panel, index) => {
    const [wide, tall] = [panel.width * width, panel.height * height];
    packed.set([panel.x * width, panel.y * height, wide, tall, panel.corner * Math.min(wide, tall), panel.strength * openness, panel.lit, 0], HEAD_FLOATS + index * GLASS.floatsPerPanel);
  });
  return packed;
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

  const rest = (): void => {
    if (kept) [kept.clear, kept.frosted].forEach((texture) => texture.destroy());
    kept = undefined;
  };
  const copiesOf = (width: number, height: number): Copies => {
    if (kept?.width === width && kept.height === height) return kept;
    rest();
    const copy = (label: string, downscale: number): GPUTexture =>
      device.createTexture({ label, size: [Math.ceil(width / downscale), Math.ceil(height / downscale)], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    kept = { width, height, clear: copy('glass clear', 2), frosted: copy('glass frosted', 4) };
    return kept;
  };

  return {
    draw: (encoder, picture, width, height, panels, openness) => {
      if (panels.length === 0) return;
      device.queue.writeBuffer(buffer, 0, packGlass(panels, width, height, openness));
      const copies = copiesOf(width, height);
      const [clear, frosted] = [copies.clear.createView(), copies.frosted.createView()];
      lightPass.run(encoder, lightPass.bind(picture, smooth), clear);
      lightPass.run(encoder, lightPass.bind(clear, smooth), frosted);
      const pass = encoder.beginRenderPass({ label: 'glass', colorAttachments: [{ view: picture, loadOp: 'load', storeOp: 'store' }] });
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(0, device.createBindGroup({ label: 'glass', layout, entries: [{ binding: 0, resource: { buffer } }, { binding: 1, resource: clear }, { binding: 2, resource: frosted }, { binding: 3, resource: smooth }] }));
      pass.draw(4, Math.min(panels.length, GLASS.mostPanels));
      pass.end();
    },
    rest,
  };
}
