export interface GrowingBuffer {
  readonly atLeast: (bytes: number) => GPUBuffer;
}

const FIRST_BYTES = 1 << 15;

export function grownBytes(bytes: number, mostBytes: number): number {
  if (bytes > mostBytes) throw new Error(`The graphics card holds at most ${mostBytes} bytes in one buffer, not ${bytes}.`);
  return Math.min(mostBytes, Math.max(FIRST_BYTES, 2 ** Math.ceil(Math.log2(bytes))));
}

export function createGrowingBuffer(device: GPUDevice, label: string, usage: GPUBufferUsageFlags): GrowingBuffer {
  let buffer: GPUBuffer | undefined;
  return {
    atLeast: (bytes) => {
      if (buffer && buffer.size >= bytes) return buffer;
      const { maxBufferSize, maxStorageBufferBindingSize } = device.limits;
      buffer = device.createBuffer({ label, size: grownBytes(bytes, Math.min(maxBufferSize, maxStorageBufferBindingSize)), usage });
      return buffer;
    },
  };
}
