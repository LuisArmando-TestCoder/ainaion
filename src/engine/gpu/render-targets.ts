export interface RenderTargets {
  readonly format: GPUTextureFormat;
  readonly depthFormat: GPUTextureFormat;
  readonly sampleCount: number;
  readonly attachments: (output: GPUTexture) => { color: GPURenderPassColorAttachment; depth: GPURenderPassDepthStencilAttachment };
}

const DEPTH_FORMAT: GPUTextureFormat = 'depth32float';
const SAMPLE_COUNT = 4;

export function createRenderTargets(device: GPUDevice, format: GPUTextureFormat): RenderTargets {
  let color: GPUTexture | undefined;
  let depth: GPUTexture | undefined;

  const fit = (width: number, height: number): { color: GPUTexture; depth: GPUTexture } => {
    if (!color || !depth || color.width !== width || color.height !== height) {
      color?.destroy();
      depth?.destroy();
      color = device.createTexture({ size: [width, height], format, sampleCount: SAMPLE_COUNT, usage: GPUTextureUsage.RENDER_ATTACHMENT });
      depth = device.createTexture({ size: [width, height], format: DEPTH_FORMAT, sampleCount: SAMPLE_COUNT, usage: GPUTextureUsage.RENDER_ATTACHMENT });
    }
    return { color, depth };
  };

  return {
    format,
    depthFormat: DEPTH_FORMAT,
    sampleCount: SAMPLE_COUNT,
    attachments: (output) => {
      const textures = fit(output.width, output.height);
      return {
        color: {
          view: textures.color.createView(),
          resolveTarget: output.createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 1 },
          loadOp: 'clear',
          storeOp: 'discard',
        },
        depth: { view: textures.depth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'discard' },
      };
    },
  };
}
