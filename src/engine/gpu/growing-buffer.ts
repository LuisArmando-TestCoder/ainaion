export interface GrowingBuffer {
  readonly atLeast: (bytes: number) => GPUBuffer;
}

const FIRST_BYTES = 1 << 15;

export function createGrowingBuffer(device: GPUDevice, label: string, usage: GPUBufferUsageFlags): GrowingBuffer {
  let buffer: GPUBuffer | undefined;
  return {
    atLeast: (bytes) => {
      if (buffer && buffer.size >= bytes) return buffer;
      const size = Math.max(FIRST_BYTES, 2 ** Math.ceil(Math.log2(bytes)));
      buffer = device.createBuffer({ label, size, usage });
      return buffer;
    },
  };
}
