/** @central Compiles the whole text of every listed shader on every planet, without a graphics card. Dawn, the compiler inside Chrome, runs here with nothing behind it, so a value of the frame that is gone, a function nobody wrote or a wrong type is refused as the game itself would refuse it. Types and lint cannot see any of this, because to them a shader is only text. A shader is known here as soon as it is in verify/shader-sources.ts, and `tests/shader-registry.test.ts` sees to it that all of them are. `npm run shaders:compile`, and part of `npm run hand:over`. */
import { fileURLToPath } from 'node:url';
import { COMPARED } from '../verify/compared-planets.ts';
import { shadersOf } from '../verify/shader-sources.ts';

const SEED = 7;
const WITHOUT_A_CARD = ['backend=null'];
const LONGEST_LINE = 160;
const heldWhileItRuns = new Set();

export function textsOf(planets) {
  const texts = new Map();
  for (const [planet, recipe] of Object.entries(planets)) {
    for (const [shader, code] of Object.entries(shadersOf({ recipe, seed: SEED }))) {
      if (!texts.has(code)) texts.set(code, `${shader} on ${planet}`);
    }
  }
  return texts;
}

async function cardlessDevice() {
  const { create } = await import('webgpu').catch(() => {
    throw new Error('The shader compiler is not installed here yet. Run `npm install` once.');
  });
  const compiler = create(WITHOUT_A_CARD);
  heldWhileItRuns.add(compiler);
  const adapter = await compiler.requestAdapter();
  return adapter.requestDevice({ requiredFeatures: [...adapter.features] });
}

export async function refusalsOf(texts) {
  const device = await cardlessDevice();
  const refusals = [];
  for (const [code, shader] of texts) {
    device.pushErrorScope('validation');
    const { messages } = await device.createShaderModule({ label: shader, code }).getCompilationInfo();
    await device.popErrorScope();
    const lines = code.split('\n');
    refusals.push(...messages.filter(({ type }) => type === 'error').map(({ lineNum, message }) => `${shader}, line ${lineNum}: ${message}\n    ${(lines[lineNum - 1] ?? '').trim().slice(0, LONGEST_LINE)}`));
  }
  return refusals;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const texts = textsOf(COMPARED);
  const refused = await refusalsOf(texts);
  console.log(refused.length > 0 ? refused.join('\n') : `${texts.size} shader texts compile.`);
  process.exit(refused.length > 0 ? 1 : 0);
}
