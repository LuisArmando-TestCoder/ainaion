import { FIGURE_BONES } from '../src/engine/body/figure-rig.ts';
import { bakeWgsl } from '../src/engine/gpu/height-bake.ts';
import { multiScatteringBakeWgsl, transmittanceBakeWgsl } from '../src/engine/gpu/shaders/atmosphere-bake.wgsl.ts';
import { worleyWgsl } from '../src/engine/gpu/shaders/cloud-noise.wgsl.ts';
import { compositeWgsl } from '../src/engine/gpu/shaders/composite.wgsl.ts';
import { figureWgsl } from '../src/engine/gpu/shaders/figure.wgsl.ts';
import { grassDrawWgsl, grassScatterWgsl } from '../src/engine/gpu/shaders/grass.wgsl.ts';
import { terrainWgsl } from '../src/engine/gpu/shaders/terrain.wgsl.ts';

const SEED = 7;

const SHADERS: Readonly<Record<string, string>> = {
  terrain: terrainWgsl(SEED),
  figure: figureWgsl(SEED, FIGURE_BONES.length),
  composite: compositeWgsl(SEED),
  'grass scatter': grassScatterWgsl(SEED),
  'grass blades': grassDrawWgsl(SEED),
  'height bake': bakeWgsl(SEED),
  transmittance: transmittanceBakeWgsl(),
  'multiple scattering': multiScatteringBakeWgsl(),
  worley: worleyWgsl([4, 8, 16, 32], SEED),
};

export interface CompileReport {
  readonly shader: string;
  readonly errors: readonly string[];
}

async function compileShaders(): Promise<CompileReport[]> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice();
  return Promise.all(
    Object.entries(SHADERS).map(async ([shader, code]) => {
      const info = await device.createShaderModule({ label: shader, code }).getCompilationInfo();
      return { shader, errors: info.messages.filter((message) => message.type === 'error').map((message) => `${message.lineNum}:${message.linePos} ${message.message}`) };
    }),
  );
}

declare global {
  interface Window {
    compileShaders?: typeof compileShaders;
  }
}

window.compileShaders = compileShaders;
