import { STEP_SECONDS, startFixedStepLoop } from '../engine/clock/fixed-step.ts';
import { createGpuContext } from '../engine/gpu/context.ts';
import { createRenderer } from '../engine/gpu/renderer.ts';
import { createSimulation } from '../engine/physics/simulation.ts';
import { sunAzimuth } from '../engine/world/sky.ts';
import { FOOTPRINT, WORLD_SEED } from '../engine/world/terrain-params.ts';
import { createFollowCamera } from './follow-camera.ts';
import { buildFrameView } from './frame-view.ts';
import { exposeDebugHandle } from './debug-handle.ts';
import { createInput, journeyIntent } from './input.ts';

const JOURNEY_SIDE_LIGHT = 0.9;
const CAMERA_SIDE_ANGLE = -0.75;
const MAX_PIXEL_RATIO = 2;

function showFailure(message: string): void {
  const notice = document.getElementById('notice');
  if (notice) notice.textContent = message;
  document.body.dataset.state = 'failed';
}

async function start(): Promise<void> {
  const canvas = document.getElementById('world');
  if (!(canvas instanceof HTMLCanvasElement)) throw new Error('Missing #world canvas.');
  const params = new URLSearchParams(location.search);
  const seed = Number(params.get('seed') ?? WORLD_SEED);
  const gpu = await createGpuContext(canvas);
  const renderer = createRenderer(gpu.device, gpu.format, seed);
  const simulation = createSimulation(seed);
  const input = createInput(canvas);
  const footprints = new Float32Array(FOOTPRINT.capacity * 4);
  const firstWalker = simulation.walker();
  const camera = createFollowCamera(simulation.ground, [firstWalker.x, firstWalker.y, firstWalker.z], firstWalker.heading + CAMERA_SIDE_ANGLE);
  const probe = document.getElementById('probe');

  gpu.device.lost.then((info) => showFailure(`The GPU device was lost: ${info.message}`));
  gpu.device.addEventListener('uncapturederror', (event) => showFailure(`GPU error: ${(event as GPUUncapturedErrorEvent).error.message}`));

  const step = (seconds: number): void => {
    const controls = input.read();
    const walker = simulation.walker();
    const desired = sunAzimuth(simulation.sun()) + JOURNEY_SIDE_LIGHT;
    simulation.step(journeyIntent(controls, walker.heading, desired), seconds);
    const next = simulation.walker();
    camera.update([next.x, next.y, next.z], next.heading + CAMERA_SIDE_ANGLE + controls.orbit, controls.zoom, seconds);
  };

  const drawInto = (output: GPUTexture): void => {
    renderer.render(buildFrameView(simulation, camera.pose(), output.width / output.height, footprints), output);
  };

  const draw = (): void => {
    const ratio = Math.min(devicePixelRatio, MAX_PIXEL_RATIO);
    drawInto(gpu.present(Math.max(1, Math.floor(canvas.clientWidth * ratio)), Math.max(1, Math.floor(canvas.clientHeight * ratio))));
    const walker = simulation.walker();
    probe?.setAttribute('data-x', walker.x.toFixed(2));
    probe?.setAttribute('data-z', walker.z.toFixed(2));
  };

  exposeDebugHandle({
    device: gpu.device,
    format: gpu.format,
    step,
    stepSeconds: STEP_SECONDS,
    drawInto,
    state: () => {
      const walker = simulation.walker();
      return { x: walker.x, z: walker.z, footprints: simulation.footprints.at(simulation.seconds()).length, seconds: simulation.seconds() };
    },
  });
  document.body.dataset.state = 'running';
  if (params.has('frozen')) return;
  startFixedStepLoop({ step, draw });
}

start().catch((error: unknown) => showFailure(error instanceof Error ? error.message : String(error)));
