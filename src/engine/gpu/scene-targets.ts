import type { ScreenRegion } from '../world/portal.ts';
export const SCENE_FORMAT: GPUTextureFormat = 'rgba16float';
export const DEPTH_FORMAT: GPUTextureFormat = 'depth32float';

export interface SceneTargets {
  readonly color: GPUTexture;
  readonly depth: GPUTexture;
}

const SIZES_KEPT = 2;

export function createSceneTargetCache(device: GPUDevice, retire: (old: SceneTargets) => void = () => undefined): (width: number, height: number) => SceneTargets {
  const known: SceneTargets[] = [];
  return (width, height) => {
    const at = known.findIndex(({ color }) => color.width === width && color.height === height);
    const [found] = at < 0 ? [] : known.splice(at, 1);
    if (found) {
      known.push(found);
      return found;
    }
    for (const old of known.splice(0, known.length - SIZES_KEPT + 1)) {
      retire(old);
      old.color.destroy();
      old.depth.destroy();
    }
    const usage = GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC;
    const made = {
      color: device.createTexture({ label: 'scene color', size: [width, height], format: SCENE_FORMAT, usage }),
      depth: device.createTexture({ label: 'scene depth', size: [width, height], format: DEPTH_FORMAT, usage: usage | GPUTextureUsage.COPY_SRC }),
    };
    known.push(made);
    return made;
  };
}

export interface Scissor {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export function scissorOf(region: ScreenRegion, width: number, height: number): Scissor {
  const x = Math.min(width - 1, Math.floor(region.left * width));
  const y = Math.min(height - 1, Math.floor(region.top * height));
  return { x, y, width: Math.max(1, Math.min(width, Math.ceil(region.right * width)) - x), height: Math.max(1, Math.min(height, Math.ceil(region.bottom * height)) - y) };
}

export function confine(pass: GPURenderPassEncoder, region: ScreenRegion | undefined, target: GPUTexture): void {
  if (!region) return;
  const scissor = scissorOf(region, target.width, target.height);
  pass.setScissorRect(scissor.x, scissor.y, scissor.width, scissor.height);
}
