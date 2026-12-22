import { WIND, WIND_CELL_FLOATS } from '../world/wind-params.ts';

export interface WindTexture {
  readonly view: GPUTextureView;
  readonly write: (cells: Float32Array) => void;
}

export function createWindTexture(device: GPUDevice): WindTexture {
  const size = [WIND.cells, WIND.cells];
  const texture = device.createTexture({ label: 'wind field', size, format: 'rg32float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  return {
    view: texture.createView(),
    write: (cells) => device.queue.writeTexture({ texture }, cells as Float32Array<ArrayBuffer>, { bytesPerRow: WIND.cells * WIND_CELL_FLOATS * 4 }, size),
  };
}
