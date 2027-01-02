/** @central A page to look at the towering clouds outside the world. The sky, the clouds, the water and the finish are drawn by the same code as the world; only the land is missing, so the page opens fast and shows what the clouds cost by themselves. `?frozen` stops the loop, so a script can take pictures through `window.clouds`. */
import { NOTHING_CLEARED } from '../src/engine/world/roots/rift-haze.ts';
import { PLAIN_FILM } from '../src/engine/techniques/index.ts';
import { startFixedStepLoop } from '../src/engine/clock/index.ts';
import { type CloudShadePass, type CloudShell, compiled, type CompositePass, type GiantWeather, createAtmosphereLuts, createCaptureTexture, createCloudNoise, createCloudShadePass, createCloudShellPatiently, createCompositePass, createFinishPass, createGiantWeather, createGpuContext, createOcclusionPass, createPassingShadeMaps, createSceneTargetCache, createStopwatch, FRAME, NO_MEADOW, offsetInView, offsetLens, readTexture, shadeLens, type SunRays } from '../src/engine/gpu/index.ts';
import { add, anyPerpendicular, cross, hurried, invert, lookAt, multiply, normalize, perspectiveReversedInfinite, scale, type Vec3 } from '../src/engine/math/index.ts';
import { type Cloudscape, FIRST_HOME, firstPlan, impressionOver, OPEN_SPACE, PLANET, type PlanetPlan, RIPPLE_SLOTS, SEA_OF_CLOUDS, SEA_RADIUS, skyLightOver, SUNSET_TOWERS, WHALES } from '../src/engine/world/index.ts';
import { wayTo } from '../src/engine/world/roots/salar.ts';
import { RIFT_OF_THE_WORLD, VOLUNA_OF_THE_WORLD } from '../tests/support/voluna-of-the-world.ts';
import { highestLevel, nextScale, pixelRatioOf, startingScale } from '../src/app/render-scale.ts';

const SEED = 7;
const planWith = (clouds: Cloudscape | undefined): PlanetPlan => ({ recipe: { ...firstPlan(SEED).recipe, ...(clouds && { clouds }) }, seed: SEED });
const VOLUNA: PlanetPlan = { recipe: VOLUNA_OF_THE_WORLD, seed: SEED };
const PLANS = { towers: planWith(SUNSET_TOWERS), sea: planWith(SEA_OF_CLOUDS), thin: planWith(undefined), voluna: VOLUNA } as const;
const STANDS: Readonly<Record<keyof typeof PLANS, Vec3>> = { towers: FIRST_HOME, sea: FIRST_HOME, thin: FIRST_HOME, voluna: wayTo(RIFT_OF_THE_WORLD, -2600, 400) };
const SUN_INTENSITY = 5.5;
const DRIFT_PER_SECOND = 0.0012;
const THIN_COVERAGE = 0.6;
const FIELD_OF_VIEW = 0.85;
const NEAR = 0.1;
const TURN_PER_PIXEL = 0.003;
const STEEPEST = 1.4;
const FLIES = 14;
const RAY_BYTES = WHALES.length * 48;

interface Looking {
  over: keyof typeof PLANS;
  height: number;
  sun: number;
  yaw: number;
  pitch: number;
  along: number;
}

const PLACES = {
  among: { over: 'sea', height: 104, sun: 0.05, yaw: 0.1, pitch: -0.03, along: 820 },
  ground: { over: 'towers', height: 8, sun: 0.1, yaw: 0.4, pitch: 0.42, along: 0 },
  thin: { over: 'thin', height: 8, sun: 0.1, yaw: 0.4, pitch: 0.42, along: 0 },
  voluna: { over: 'voluna', height: 14, sun: 0.75, yaw: 0.4, pitch: 0.3, along: 0 },
  above: { over: 'sea', height: 190, sun: 0.05, yaw: 0.35, pitch: -0.4, along: 820 },
} as const satisfies Readonly<Record<string, Looking>>;
type Place = keyof typeof PLACES;

const byId = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

function withoutWhales(device: GPUDevice): SunRays {
  const label = 'no whales';
  const visibility = GPUShaderStage.FRAGMENT;
  const layout = device.createBindGroupLayout({ label, entries: [{ binding: 0, visibility, buffer: { type: 'uniform' } }, { binding: 1, visibility, texture: { sampleType: 'float', viewDimension: '2d-array' } }, { binding: 2, visibility, sampler: { type: 'filtering' } }] });
  const beams = device.createBuffer({ label, size: RAY_BYTES, usage: GPUBufferUsage.UNIFORM });
  const shades = device.createTexture({ label, size: [1, 1, WHALES.length], format: 'r8unorm', usage: GPUTextureUsage.TEXTURE_BINDING });
  return { layout, group: device.createBindGroup({ label, layout, entries: [{ binding: 0, resource: { buffer: beams } }, { binding: 1, resource: shades.createView({ dimension: '2d-array' }) }, { binding: 2, resource: device.createSampler({ magFilter: 'linear', minFilter: 'linear' }) }] }) };
}

function clearAir(device: GPUDevice): GPUTextureView {
  const texture = device.createTexture({ label: 'no fog', size: [1, 1, 1], dimension: '3d', format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
  device.queue.writeTexture({ texture }, new Uint16Array([0, 0, 0, 0x3c00]), {}, [1, 1, 1]);
  return texture.createView();
}

function giantOver(device: GPUDevice, { recipe: { sky } }: PlanetPlan): GiantWeather | undefined {
  return sky && createGiantWeather(device, sky);
}

async function open(): Promise<void> {
  const canvas = byId<HTMLCanvasElement>('sky');
  const gpu = await createGpuContext(canvas);
  const { device } = gpu;
  const data = new Float32Array(FRAME.floats);
  const frame = device.createBuffer({ label: 'frame', size: data.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const ripples = device.createBuffer({ label: 'ripples', size: RIPPLE_SLOTS * 32, usage: GPUBufferUsage.UNIFORM });
  const [occlusion, noise, luts, whales, fog] = [createOcclusionPass(device, frame), createCloudNoise(device, SEED), createAtmosphereLuts(device), withoutWhales(device), clearAir(device)];
  const skyWith = (plan: PlanetPlan): { readonly shell: CloudShell | undefined; readonly composite: CompositePass; readonly shade: CloudShadePass } => {
    const shell = hurried(createCloudShellPatiently(device, plan));
    const { clouds: shaded } = createPassingShadeMaps(device);
    return { shell, composite: createCompositePass(device, occlusion, frame, ripples, noise, luts, whales, fog, shaded, plan, shell, giantOver(device, plan)), shade: createCloudShadePass(device, frame, noise, shaded, plan, shell) };
  };
  const skies = { towers: skyWith(PLANS.towers), sea: skyWith(PLANS.sea), thin: skyWith(PLANS.thin), voluna: skyWith(PLANS.voluna) };
  const finish = createFinishPass(device, gpu.format);
  const targets = createSceneTargetCache(device, (scene) => Object.values(skies).forEach(({ composite }) => composite.forget(scene)));
  const stopwatch = createStopwatch<string>(device);
  await compiled(device);
  const looking: Looking = { ...PLACES.among };
  let frameIndex = 0;

  const drawInto = (output: GPUTexture, seconds: number): void => {
    frameIndex += 1;
    const { radius } = PLANS[looking.over].recipe.shape;
    const stand = STANDS[looking.over];
    const aside = anyPerpendicular(stand);
    const up = normalize(add(stand, scale(aside, looking.along / radius)));
    const north = normalize(cross(cross(up, aside), up));
    const east = cross(north, up);
    const sun = normalize(add(scale(up, looking.sun), scale(north, Math.sqrt(1 - looking.sun ** 2))));
    const level = add(scale(north, Math.cos(looking.yaw)), scale(east, Math.sin(looking.yaw)));
    const eye = scale(up, radius + looking.height);
    const toward: Vec3 = add(scale(level, Math.cos(looking.pitch)), scale(up, Math.sin(looking.pitch)));
    const viewProjection = multiply(perspectiveReversedInfinite(FIELD_OF_VIEW, output.width / output.height, NEAR), lookAt(eye, add(eye, toward), up));
    const steady = { viewProjection, inverseViewProjection: invert(viewProjection) };
    const lens = offsetLens(steady, offsetInView(frameIndex, output.width, output.height));
    const cloudDrift = scale(normalize([0.62, 0.35, 0.7]), seconds * DRIFT_PER_SECOND);
    const impression = impressionOver(eye, sun, SEED);
    const light = skyLightOver(eye, sun, SEED);
    const put = (name: string, values: ArrayLike<number>): void => data.set(values, FRAME.offsets[name]);
    put('viewProjection', lens.viewProjection);
    put('inverseViewProjection', lens.inverseViewProjection);
    put('camera', [...eye, seconds]);
    put('sun', [...sun, SUN_INTENSITY]);
    put('screen', [output.width, output.height, frameIndex, 0]);
    put('clouds', [...cloudDrift, THIN_COVERAGE]);
    put('moon', [...scale(sun, -PLANET.radius * 2), 1]);
    put('lightTint', [...impression.light, 0]);
    put('shadeTint', [...impression.shade, 0]);
    put('skyToward', [...light.toward, 0]);
    put('skyAway', [...light.away, 0]);
    put('skyAcross', [...light.across, light.saturn]);
    put('groundBounce', [...light.bounce, 0]);
    const lit = shadeLens(eye, eye, sun);
    const { shell, composite, shade } = skies[looking.over];
    shade.follow({ sun, cloudDrift, cloudCoverage: THIN_COVERAGE, centre: eye, camera: eye });
    const cloudLens = shade.lens();
    put('cloudRight', [...cloudLens.right, cloudLens.middle]);
    put('cloudOver', [...cloudLens.over, 0]);
    put('sunRight', [...lit.right, lit.cloudsHeld]);
    put('sunOver', [...lit.over, lit.areCloudsDrawn ? 1 : 0]);
    put('mirror', [0, SEA_RADIUS, 0, 0]);
    put('clip', OPEN_SPACE);
    device.queue.writeBuffer(frame, 0, data);
    const scene = targets(output.width, output.height);
    stopwatch.wind(true);
    const encoder = stopwatch.time(device.createCommandEncoder());
    encoder.beginRenderPass({ colorAttachments: [{ view: scene.color.createView(), loadOp: 'clear', storeOp: 'store' }], depthStencilAttachment: { view: scene.depth.createView(), depthClearValue: 0, depthLoadOp: 'clear', depthStoreOp: 'store' } }).end();
    stopwatch.part('light');
    shell?.renew(encoder, { sun, cloudDrift });
    shade.draw(encoder);
    stopwatch.part('sky');
    composite.drawSky(encoder, scene);
    stopwatch.part('rest');
    composite.draw(encoder, scene, finish.pictureFor(output));
    finish.draw(encoder, scene, output, { steady, camera: eye, sun, seconds, frameIndex, prism: undefined, telescope: undefined, lens: undefined, ember: 0, meadow: NO_MEADOW, night: 0, noon: 0, tree: { base: [0, PLANET.radius, 0], rage: 0 }, haze: 0, cleared: NOTHING_CLEARED, streaksWithSpeed: false, sweep: 0, riding: undefined, film: PLAIN_FILM, whiteness: 0 });
    stopwatch.gather(encoder);
    device.queue.submit([encoder.finish()]);
    stopwatch.read();
  };

  const [sunSlider, heightSlider] = [byId<HTMLInputElement>('sun'), byId<HTMLInputElement>('height')];
  const choose = (place: Place): void => {
    Object.assign(looking, PLACES[place]);
    [sunSlider.value, heightSlider.value] = [`${looking.sun}`, `${looking.height}`];
    Object.keys(PLACES).forEach((name) => byId(name).setAttribute('aria-pressed', String(name === place)));
  };
  (Object.keys(PLACES) as Place[]).forEach((name) => byId(name).addEventListener('click', () => choose(name)));
  sunSlider.addEventListener('input', () => (looking.sun = Number(sunSlider.value)));
  heightSlider.addEventListener('input', () => (looking.height = Number(heightSlider.value)));
  choose('among');
  let held: { readonly x: number; readonly y: number } | undefined;
  canvas.addEventListener('pointerdown', ({ pointerId, clientX: x, clientY: y }) => {
    canvas.setPointerCapture(pointerId);
    held = { x, y };
  });
  canvas.addEventListener('pointermove', ({ clientX: x, clientY: y }) => {
    if (!held) return;
    looking.yaw -= (x - held.x) * TURN_PER_PIXEL;
    looking.pitch = Math.min(STEEPEST, Math.max(-STEEPEST, looking.pitch + (y - held.y) * TURN_PER_PIXEL));
    held = { x, y };
  });
  ['pointerup', 'pointercancel'].forEach((name) => canvas.addEventListener(name, () => (held = undefined)));

  Object.assign(window, {
    clouds: {
      costs: stopwatch.costs,
      shoot: async (wanted: Partial<Looking> & { readonly place?: Place }, seconds: number, width: number, height: number, frames: number) => {
        choose(wanted.place ?? 'among');
        Object.assign(looking, wanted);
        const output = createCaptureTexture(device, gpu.format, width, height);
        for (let index = 0; index < frames; index++) {
          drawInto(output, seconds);
          await device.queue.onSubmittedWorkDone();
        }
        const { rgba } = await readTexture(device, output);
        output.destroy();
        const paper = new OffscreenCanvas(width, height);
        paper.getContext('2d')!.putImageData(new ImageData(rgba, width, height), 0, 0);
        const bytes = new Uint8Array(await (await paper.convertToBlob({ type: 'image/png' })).arrayBuffer());
        return bytes.reduce((text, byte) => text + String.fromCharCode(byte), '');
      },
    },
  });

  document.body.dataset.state = 'running';
  if (new URLSearchParams(location.search).has('frozen')) return;
  let seconds = 0;
  let quality = startingScale();
  let average = 1 / 60;
  const speed = byId('speed');
  startFixedStepLoop({
    stopped: (error) => console.error(error),
    step: (passed) => {
      seconds += passed;
      if (byId<HTMLInputElement>('fly').checked) looking.along += passed * FLIES;
    },
    draw: (_, frameSeconds) => {
      quality = nextScale(quality, frameSeconds, highestLevel(devicePixelRatio));
      const ratio = pixelRatioOf(quality);
      const output = gpu.present(Math.max(1, Math.floor(canvas.clientWidth * ratio)), Math.max(1, Math.floor(canvas.clientHeight * ratio)));
      drawInto(output, seconds);
      average += (frameSeconds - average) * 0.05;
      const { sky = 0, light = 0 } = stopwatch.costs();
      speed.textContent = `${Math.round(1 / Math.max(average, 1e-3))} cuadros por segundo a ${output.width} × ${output.height}. Cielo y nubes ${sky.toFixed(1)} ms, su luz ${light.toFixed(1)} ms`;
    },
  });
}

open().catch((error: unknown) => {
  document.body.dataset.state = 'failed';
  byId('speed').textContent = error instanceof Error ? error.message : String(error);
});
