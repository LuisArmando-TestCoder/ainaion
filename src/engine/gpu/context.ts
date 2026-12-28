const WANTED_FEATURES: readonly GPUFeatureName[] = ['timestamp-query'];

export interface GpuContext {
  readonly device: GPUDevice;
  readonly context: GPUCanvasContext;
  readonly format: GPUTextureFormat;
  readonly canvas: HTMLCanvasElement;
  readonly present: (width: number, height: number) => GPUTexture;
}

const askForCard = async (): Promise<GPUAdapter | null | undefined> => navigator.gpu?.requestAdapter({ powerPreference: 'high-performance' });

export const cardAnswers = async (): Promise<boolean> => Boolean(await askForCard());

async function openDevice(): Promise<GPUDevice> {
  const adapter = await askForCard();
  if (!adapter) throw new Error('WebGPU non es disponibile in iste navigator.');
  return adapter.requestDevice({ requiredFeatures: WANTED_FEATURES.filter((feature) => adapter.features.has(feature)) });
}

export async function createGpuContext(canvas: HTMLCanvasElement, alphaMode: GPUCanvasAlphaMode = 'opaque', shared?: GPUDevice): Promise<GpuContext> {
  const device = shared ?? (await openDevice());
  const context = canvas.getContext('webgpu');
  if (!context) throw new Error('Iste navigator non pote crear un contexto WebGPU.');
  const format = navigator.gpu.getPreferredCanvasFormat();
  context.configure({ device, format, alphaMode, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
  const present = (width: number, height: number): GPUTexture => {
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width;
      canvas.height = height;
    }
    return context.getCurrentTexture();
  };
  return { device, context, format, canvas, present };
}
