import { elapsedMilliseconds, settledMilliseconds } from '../engine/clock/index.ts';
import { PASSES, type PassName } from '../engine/gpu/index.ts';

export interface FrameProfile {
  readonly pixels: number;
  readonly cpu: Readonly<Record<string, number>>;
  readonly gpuFrame: number;
  readonly gpuPasses: Readonly<Record<string, number>>;
}

export interface ProfileHooks {
  readonly device: GPUDevice;
  readonly step: () => void;
  readonly buildView: () => void;
  readonly render: (output: GPUTexture, skipped: ReadonlySet<PassName>) => void;
}

function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? 0;
}

const STEP_SAMPLES = 30;
const round = (value: number): number => Math.round(value * 100) / 100;

export async function profileFrames(hooks: ProfileHooks, output: GPUTexture, frames: number): Promise<FrameProfile> {
  const settled = (): Promise<unknown> => hooks.device.queue.onSubmittedWorkDone();
  const gpuTime = async (skipped: ReadonlySet<PassName>): Promise<number> => {
    const samples: number[] = [];
    for (let i = 0; i < frames; i++) samples.push(await settledMilliseconds(() => hooks.render(output, skipped), settled));
    return Math.min(...samples);
  };
  await settled();
  const steps = Array.from({ length: STEP_SAMPLES }, () => elapsedMilliseconds(hooks.step));
  const views = Array.from({ length: frames }, () => elapsedMilliseconds(hooks.buildView));
  const gpuFrame = await gpuTime(new Set());
  const gpuPasses: Record<string, number> = {};
  for (const pass of PASSES) gpuPasses[pass] = round(Math.max(0, gpuFrame - (await gpuTime(new Set([pass])))));
  return { pixels: output.width * output.height, cpu: { 'simulation step': round(median(steps)), 'frame view': round(median(views)) }, gpuFrame: round(gpuFrame), gpuPasses };
}
