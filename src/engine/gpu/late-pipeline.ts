/** @central The one place shaders are read and drawing and computing programs are compiled. A shader text is read by the card once, however many passes ask for it letter for letter. They compile beside the running picture, never in its way, so each is ready only a while after it was asked for: read `now` once `compiled` has settled for the part that asked. A part is named by building it inside `partOf`, and `isReady` tells when everything it asked for can be used. A part built with `partLater` waits until every program asked for before it is done, so what the first picture needs is never held up by what may come after. */
export interface Late<Pipeline> {
  readonly now: Pipeline;
}

interface Compiler {
  readonly shaders: Map<string, GPUShaderModule>;
  readonly underWay: Set<Promise<void>>;
  readonly unfinished: Map<string, number>;
  part: string | undefined;
  isLater: boolean;
  first: number;
  waiting: (() => void)[];
  failure: Error | undefined;
}

const compilers = new WeakMap<GPUDevice, Compiler>();

function compilerOf(device: GPUDevice): Compiler {
  const known = compilers.get(device);
  if (known) return known;
  const fresh: Compiler = { shaders: new Map(), underWay: new Set(), unfinished: new Map(), part: undefined, isLater: false, first: 0, waiting: [], failure: undefined };
  compilers.set(device, fresh);
  return fresh;
}

export function shaderOf(device: GPUDevice, descriptor: GPUShaderModuleDescriptor): GPUShaderModule {
  const { shaders } = compilerOf(device);
  const known = shaders.get(descriptor.code);
  if (known) return known;
  const read = device.createShaderModule(descriptor);
  shaders.set(descriptor.code, read);
  return read;
}

function inTurn<Pipeline>(compiler: Compiler, ask: () => Promise<Pipeline>): Promise<Pipeline> {
  if (compiler.isLater) return compiler.first === 0 ? ask() : new Promise<void>((resolve) => compiler.waiting.push(resolve)).then(ask);
  compiler.first += 1;
  return ask().finally(() => {
    compiler.first -= 1;
    if (compiler.first === 0) compiler.waiting.splice(0).forEach((start) => start());
  });
}

function late<Pipeline>(device: GPUDevice, label: string, ask: () => Promise<Pipeline>): Late<Pipeline> {
  const compiler = compilerOf(device);
  const { part, underWay, unfinished } = compiler;
  const count = (change: number): void => {
    if (part !== undefined) unfinished.set(part, (unfinished.get(part) ?? 0) + change);
  };
  let compiledPipeline: Pipeline | undefined;
  count(1);
  const settled = inTurn(compiler, ask).then(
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
  return late(device, descriptor.label ?? 'a drawing program', () => device.createRenderPipelineAsync(descriptor));
}

export function computePipeline(device: GPUDevice, descriptor: GPUComputePipelineDescriptor): Late<GPUComputePipeline> {
  return late(device, descriptor.label ?? 'a computing program', () => device.createComputePipelineAsync(descriptor));
}

function within<Built>(device: GPUDevice, name: string, isLater: boolean, build: () => Built): Built {
  const compiler = compilerOf(device);
  const outer = { part: compiler.part, isLater: compiler.isLater };
  Object.assign(compiler, { part: name, isLater });
  try {
    return build();
  } finally {
    Object.assign(compiler, outer);
  }
}

export const partOf = <Built>(device: GPUDevice, name: string, build: () => Built): Built => within(device, name, false, build);

export const partLater = <Built>(device: GPUDevice, name: string, build: () => Built): Built => within(device, name, true, build);

export function isReady(device: GPUDevice, name: string): boolean {
  return (compilerOf(device).unfinished.get(name) ?? 0) === 0;
}

export async function compiled(device: GPUDevice): Promise<void> {
  const compiler = compilerOf(device);
  while (compiler.underWay.size > 0) await Promise.all(compiler.underWay);
  if (compiler.failure) throw compiler.failure;
}
