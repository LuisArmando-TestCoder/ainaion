/** @central A page to look at the medusas outside the world. It moves and draws them with the same code as the world, over a plain night, and the camera drifts beside the flock of the chosen kind, or stands back until all the flocks are in sight. */
import { NOTHING_CLEARED } from '../src/engine/world/roots/rift-haze.ts';
import { PLAIN_FILM } from '../src/engine/techniques/index.ts';
import { startFixedStepLoop, STEP_SECONDS } from '../src/engine/clock/index.ts';
import { compiled, createCaptureTexture, createCloudNoise, createFinishPass, NO_MEADOW, createGpuContext, createHallAir, createMedusaPass, EVERYWHERE, createSceneTargetCache, createStopwatch, FRAME, offsetInView, offsetLens, readTexture } from '../src/engine/gpu/index.ts';
import { add, anyPerpendicular, cross, distanceBetween, invert, lookAt, mix, multiply, normalize, perspectiveReversedInfinite, scale, sub, tangentPart, type Vec3 } from '../src/engine/math/index.ts';
import { createMedusaShoal, darkNear, FIRST_HOME, MEDUSA_FLOCKS, MEDUSA_KINDS, type MedusaKindName, OPEN_SPACE, PLANET, sunDirection } from '../src/engine/world/index.ts';
import { highestLevel, nextScale, pixelRatioOf, startingScale } from '../src/app/render-scale.ts';
import { createBackdrop } from './medusa-backdrop.ts';

const SEED = 7;
const FIELD_OF_VIEW = 0.6;
const NEAR = 0.1;
const LOOKS_BELOW = 0.6;
const FLOCK_REACH = 1.25;
const ALL_FIVE = { roomBeside: 12, fromAbove: 0.5 };
const FOLLOWS = { target: 1.6, reach: 1.2 };
const ZOOM = { nearest: 1.6, farthest: 30, start: 9.6, perWheel: 0.0012 };
const TURN = { perPixel: 0.006, idle: 0.05, steepest: 1.35 };
const KINDS = Object.keys(MEDUSA_KINDS) as MedusaKindName[];
const CHOICES = ['all', ...KINDS] as const;
type Choice = (typeof CHOICES)[number];
const OPENS_AT = 40;
const LEVEL = 0.02;

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

interface Looking {
  yaw: number;
  pitch: number;
  away: number;
}

interface Followed {
  readonly target: Vec3;
  readonly reach: number;
}

function cameraBeside({ target, reach }: Followed, { yaw, pitch, away }: Looking): { readonly eye: Vec3; readonly up: Vec3 } {
  const up = normalize(target);
  const right = normalize(tangentPart(anyPerpendicular(FIRST_HOME), up));
  const level = add(scale(right, Math.cos(yaw)), scale(cross(up, right), Math.sin(yaw)));
  return { eye: add(target, scale(add(scale(level, Math.cos(pitch)), scale(up, Math.sin(pitch))), reach * away)), up };
}

async function open(): Promise<void> {
  const canvas = byId<HTMLCanvasElement>('night');
  const gpu = await createGpuContext(canvas);
  const { device } = gpu;
  const data = new Float32Array(FRAME.floats);
  const frame = device.createBuffer({ label: 'frame', size: data.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const noise = createCloudNoise(device, SEED);
  const finish = createFinishPass(device, gpu.format);
  const targets = createSceneTargetCache(device);
  const backdrop = createBackdrop(device);
  const night = backdrop.bind({ buffer: frame });
  const stopwatch = createStopwatch<string>(device);
  const viewerAt = (seconds: number): Vec3 => scale(darkNear(FIRST_HOME, sunDirection(seconds)), PLANET.radius);
  const shoal = createMedusaShoal(MEDUSA_FLOCKS, { skyline: () => PLANET.radius, closed: [] }, viewerAt(OPENS_AT), OPENS_AT);
  const medusas = createMedusaPass(device, frame, noise, shoal.medusas, createHallAir(device));
  await compiled(device);
  let choice: Choice = 'blossom';
  const looking: Looking = { yaw: 0.35, pitch: LEVEL, away: ZOOM.start };
  const reachAround = (middle: Vec3): number => {
    const widest = Math.max(...MEDUSA_FLOCKS.map((_, flock) => distanceBetween(shoal.middleOf(flock), middle))) + ALL_FIVE.roomBeside;
    const widthSeen = 2 * Math.tan(FIELD_OF_VIEW / 2) * Math.max(1, canvas.clientWidth / canvas.clientHeight);
    return (2 * widest) / (widthSeen * ZOOM.start);
  };
  const wantedNow = (): Followed => {
    const flocks = choice === 'all' ? MEDUSA_FLOCKS.map((_, flock) => flock) : [KINDS.indexOf(choice)];
    const middle = scale(flocks.reduce<Vec3>((sum, flock) => add(sum, shoal.middleOf(flock)), [0, 0, 0]), 1 / flocks.length);
    return { target: sub(middle, scale(normalize(middle), LOOKS_BELOW)), reach: choice === 'all' ? reachAround(middle) : FLOCK_REACH };
  };
  let followed = wantedNow();
  const follow = (passed: number): void => {
    const wanted = wantedNow();
    followed = { target: mix(followed.target, wanted.target, 1 - Math.exp(-passed * FOLLOWS.target)), reach: followed.reach + (wanted.reach - followed.reach) * (1 - Math.exp(-passed * FOLLOWS.reach)) };
  };
  let before = followed;
  const seenBetween = (blend: number): Followed => ({ target: mix(before.target, followed.target, blend), reach: before.reach + (followed.reach - before.reach) * blend });
  const advance = (seconds: number, passed: number): void => {
    before = followed;
    shoal.step(viewerAt(seconds), seconds);
    follow(passed);
  };
  let frameIndex = 0;

  const drawInto = (output: GPUTexture, seconds: number, blend: number): void => {
    frameIndex += 1;
    const narrow = Math.min(1.9, Math.max(1, output.height / output.width));
    const { eye, up } = cameraBeside(seenBetween(blend), { ...looking, away: looking.away * narrow });
    const viewProjection = multiply(perspectiveReversedInfinite(FIELD_OF_VIEW, output.width / output.height, NEAR), lookAt(eye, seenBetween(blend).target, up));
    const steady = { viewProjection, inverseViewProjection: invert(viewProjection) };
    const lens = offsetLens(steady, offsetInView(frameIndex, output.width, output.height));
    const sun = sunDirection(seconds);
    const put = (name: string, values: ArrayLike<number>): void => data.set(values, FRAME.offsets[name]);
    put('viewProjection', lens.viewProjection);
    put('inverseViewProjection', lens.inverseViewProjection);
    put('camera', [...eye, seconds]);
    put('sun', [...sun, 1]);
    put('screen', [output.width, output.height, frameIndex, 0]);
    put('clip', OPEN_SPACE);
    device.queue.writeBuffer(frame, 0, data);
    const scene = targets(output.width, output.height);
    const picture = finish.pictureFor(output);
    const view = { camera: eye, viewProjection, medusas: shoal.poses(blend), sun, seconds, window: undefined };
    stopwatch.wind(true);
    const encoder = stopwatch.time(device.createCommandEncoder());
    stopwatch.part('strands');
    medusas.step(encoder, view, [{ view }], EVERYWHERE);
    stopwatch.part('night');
    encoder.beginRenderPass({ colorAttachments: [], depthStencilAttachment: { view: scene.depth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } }).end();
    backdrop.run(encoder, night, picture.createView());
    stopwatch.part('medusa');
    medusas.draw(encoder, view, scene, picture, undefined, EVERYWHERE);
    stopwatch.part('finish');
    finish.draw(encoder, scene, output, { steady, camera: eye, sun, seconds, frameIndex, prism: undefined, telescope: undefined, lens: undefined, ember: 0, meadow: NO_MEADOW, night: 0, noon: 0, tree: { base: [0, PLANET.radius, 0], rage: 0 }, haze: 0, cleared: NOTHING_CLEARED, streaksWithSpeed: false, sweep: 0, riding: undefined, film: PLAIN_FILM, whiteness: 0 });
    stopwatch.gather(encoder);
    device.queue.submit([encoder.finish()]);
    stopwatch.read();
  };

  let held: { readonly x: number; readonly y: number } | undefined;
  let hasTurned = false;
  canvas.addEventListener('pointerdown', ({ pointerId, clientX: x, clientY: y }) => {
    canvas.setPointerCapture(pointerId);
    held = { x, y };
    hasTurned = true;
  });
  canvas.addEventListener('pointermove', ({ clientX: x, clientY: y }) => {
    if (!held) return;
    looking.yaw += (x - held.x) * TURN.perPixel;
    looking.pitch = Math.min(TURN.steepest, Math.max(-TURN.steepest, looking.pitch + (y - held.y) * TURN.perPixel));
    held = { x, y };
  });
  ['pointerup', 'pointercancel'].forEach((name) => canvas.addEventListener(name, () => (held = undefined)));
  const zoomTo = (away: number): void => {
    looking.away = Math.min(ZOOM.farthest, Math.max(ZOOM.nearest, away));
    nearness.value = `${100 * (1 - Math.log(looking.away / ZOOM.nearest) / Math.log(ZOOM.farthest / ZOOM.nearest))}`;
  };
  const nearness = byId<HTMLInputElement>('near');
  nearness.addEventListener('input', () => (looking.away = ZOOM.nearest * (ZOOM.farthest / ZOOM.nearest) ** (1 - Number(nearness.value) / 100)));
  canvas.addEventListener('wheel', (event) => {
    event.preventDefault();
    zoomTo(looking.away * Math.exp(event.deltaY * ZOOM.perWheel));
  }, { passive: false });
  zoomTo(ZOOM.start);

  const choose = (name: Choice): void => {
    choice = name;
    looking.pitch = name === 'all' ? ALL_FIVE.fromAbove : LEVEL;
    CHOICES.forEach((other) => byId(other).setAttribute('aria-pressed', String(other === name)));
  };
  CHOICES.forEach((name) => byId(name).addEventListener('click', () => choose(name)));
  choose(choice);

  Object.assign(window, {
    medusa: {
      look: (wanted: Partial<Looking> & { readonly kind?: Choice }) => {
        if (wanted.kind) choose(wanted.kind);
        Object.assign(looking, wanted);
      },
      shoot: async (seconds: number, width: number, height: number, frames: number) => {
        const output = createCaptureTexture(device, gpu.format, width, height);
        const first = seconds - (frames - 1) * STEP_SECONDS;
        shoal.lay(viewerAt(first), first);
        followed = wantedNow();
        for (let index = 0; index < frames; index++) {
          advance(first + index * STEP_SECONDS, STEP_SECONDS);
          drawInto(output, first + index * STEP_SECONDS, 1);
        }
        const { rgba } = await readTexture(device, output);
        output.destroy();
        const paper = new OffscreenCanvas(width, height);
        paper.getContext('2d')!.putImageData(new ImageData(rgba, width, height), 0, 0);
        const bytes = new Uint8Array(await (await paper.convertToBlob({ type: 'image/png' })).arrayBuffer());
        return bytes.reduce((text, byte) => text + String.fromCharCode(byte), '');
      },
      costs: stopwatch.costs,
    },
  });

  let seconds = OPENS_AT;
  let quality = startingScale();
  let average = STEP_SECONDS;
  const speed = byId('speed');
  document.body.dataset.state = 'running';
  if (new URLSearchParams(location.search).has('frozen')) return;
  startFixedStepLoop({
    stopped: (error) => console.error(error),
    step: (passed) => {
      seconds += passed;
      advance(seconds, passed);
      if (!hasTurned) looking.yaw += TURN.idle * passed;
    },
    draw: (blend, frameSeconds) => {
      quality = nextScale(quality, frameSeconds, highestLevel(devicePixelRatio));
      const ratio = pixelRatioOf(quality);
      const output = gpu.present(Math.max(1, Math.floor(canvas.clientWidth * ratio)), Math.max(1, Math.floor(canvas.clientHeight * ratio)));
      drawInto(output, seconds + (blend - 1) * STEP_SECONDS, blend);
      average += (frameSeconds - average) * 0.05;
      speed.textContent = `${Math.round(1 / Math.max(average, 1e-3))} frames a second at ${output.width} × ${output.height}, medusas ${((stopwatch.costs()['medusa'] ?? 0) + (stopwatch.costs()['strands'] ?? 0)).toFixed(1)} ms`;
    },
  });
}

open().catch((error: unknown) => {
  document.body.dataset.state = 'failed';
  byId('speed').textContent = error instanceof Error ? error.message : String(error);
});
