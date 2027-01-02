/** @central Dawn, the compiler of shaders inside Chrome, with no graphics card behind it. It is large and only checks, so it has a package of its own that neither the page nor the server installs when they are built; whoever asks for it the first time on a machine fetches it then. What `create` returns has to be held for as long as the device is used. */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const WITHOUT_A_CARD = ['backend=null'];
const heldWhileItRuns = new Set();

export async function cardlessDevice() {
  if (!existsSync(`${HERE}node_modules/webgpu`)) execFileSync('npm', ['ci', '--prefix', HERE], { stdio: ['ignore', 'ignore', 'inherit'] });
  const { create } = await import('webgpu');
  const compiler = create(WITHOUT_A_CARD);
  heldWhileItRuns.add(compiler);
  const adapter = await compiler.requestAdapter();
  return adapter.requestDevice({ requiredFeatures: [...adapter.features] });
}
