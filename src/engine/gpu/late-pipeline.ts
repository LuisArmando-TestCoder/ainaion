/** @central The one place drawing and computing programs are compiled. They compile beside the running picture, never in its way, so each is ready only a while after it was asked for: read `now` once `compiled` has settled for the part that asked. A part is named by building it inside `partOf`, and `isReady` tells when everything it asked for can be used. */
export interface Late<Pipeline> {
  readonly now: Pipeline;
}

interface Compiler {
  readonly underWay: Set<Promise<void>>;
  readonly unfinished: Map<string, number>;
  part: string | undefined;
  failure: Error | undefined;
}

const compilers = new WeakMap<GPUDevice, Compiler>();

function compilerOf(device: GPUDevice): Compiler {
  const known = compilers.get(device);
  if (known) return known;
  const fresh: Compiler = { underWay: new Set(), unfinished: new Map(), part: undefined, failure: undefined };
  compilers.set(device, fresh);
  return fresh;
}

function late<Pipeline>(device: GPUDevice, label: string, asked: Promise<Pipeline>): Late<Pipeline> {
  const compiler = compilerOf(device);
  const { part, underWay, unfinished } = compiler;
  const count = (change: number): void => {
    if (part !== undefined) unfinished.set(part, (unfinished.get(part) ?? 0) + change);
  };
  let compiledPipeline: Pipeline | undefined;
  count(1);
  const settled = asked.then(
    (pipeline) => {
      compiledPipeline = pipeline;
      count(-1);
    },
    (reason: unknown) => {
      compiler.failure ??= new Error(`${label} did not compile: ${reason instanceof Error ? reason.message : String(reason)}`);
    },
  ).finally(() => underWay.delete(settled));
  underWay.add(settled);
  return {
    get now() {
      if (!compiledPipeline) throw new Error(`${label} was used before it had compiled.`);
      return compiledPipeline;
    },
  };
}

export function renderPipeline(device: GPUDevice, descriptor: GPURenderPipelineDescriptor): Late<GPURenderPipeline> {
  return late(device, descriptor.label ?? 'a drawing program', device.createRenderPipelineAsync(descriptor));
}

export function computePipeline(device: GPUDevice, descriptor: GPUComputePipelineDescriptor): Late<GPUComputePipeline> {
  return late(device, descriptor.label ?? 'a computing program', device.createComputePipelineAsync(descriptor));
}

export function partOf<Built>(device: GPUDevice, name: string, build: () => Built): Built {
  const compiler = compilerOf(device);
  const outer = compiler.part;
  compiler.part = name;
  try {
    return build();
  } finally {
    compiler.part = outer;
  }
}

export function isReady(device: GPUDevice, name: string): boolean {
  return (compilerOf(device).unfinished.get(name) ?? 0) === 0;
}

export async function compiled(device: GPUDevice): Promise<void> {
  const compiler = compilerOf(device);
  while (compiler.underWay.size > 0) await Promise.all(compiler.underWay);
  if (compiler.failure) throw compiler.failure;
}
