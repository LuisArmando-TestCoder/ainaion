export const SCENE_FORMAT: GPUTextureFormat = 'rgba16float';
export const DEPTH_FORMAT: GPUTextureFormat = 'depth32float';

export interface SceneTargets {
  readonly color: GPUTexture;
  readonly depth: GPUTexture;
}

export function createSceneTargetCache(device: GPUDevice): (width: number, height: number) => SceneTargets {
  let current: SceneTargets | undefined;
  return (width, height) => {
    if (current && current.color.width === width && current.color.height === height) return current;
    current?.color.destroy();
    current?.depth.destroy();
    const usage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING;
    current = {
      color: device.createTexture({ label: 'scene color', size: [width, height], format: SCENE_FORMAT, usage }),
      depth: device.createTexture({ label: 'scene depth', size: [width, height], format: DEPTH_FORMAT, usage }),
    };
    return current;
  };
}
