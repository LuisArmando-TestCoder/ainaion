import { type Compared, COMPARED } from './compared-planets.ts';
import { shadersOf } from './shader-sources.ts';

const SEED = 7;

export interface CompileReport {
  readonly shader: string;
  readonly errors: readonly string[];
}

async function compileShaders(planet: Compared = 'first'): Promise<CompileReport[]> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice();
  return Promise.all(
    Object.entries(shadersOf({ recipe: COMPARED[planet], seed: SEED })).map(async ([shader, code]) => {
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
