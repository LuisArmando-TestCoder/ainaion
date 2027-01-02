/** @central Runs the finish once per frame on the finished HDR picture of the main view: settle, the glass of the telescope, what lies on the lens, bloom, shafts, eye, the menu's prism, grade. Portal windows never pass through here on their own, so nothing is graded twice. */
import { smoothstep } from '../math/smoothstep.ts';
import type { LensShown } from '../mappings/lens/index.ts';
import type { Clearing } from '../world/roots/rift-haze.ts';
import type { Mat4 } from '../math/mat4.ts';
import { distanceBetween, dot, length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { type Film, filmRow, goneOver, rideStreaks, speedStreaks, type Streaks, sweepStreaks } from '../techniques/index.ts';
import type { Passage } from '../world/portal.ts';
import { createFullscreenPass } from './fullscreen.ts';
import { createLensResiduePass } from './lens-residue-pass.ts';
import { createPrismPass } from './prism-pass.ts';
import { SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { BLOOM_SPREAD_WGSL, bloomGatherWgsl, EYE_WGSL, FINISH, FINISH_LENS, GRADE_WGSL, SETTLE_WGSL, SHAFT_POOL_WGSL, SHAFTS_WGSL } from './shaders/finish.wgsl.ts';
import { carriedPast, type Lens, type Past, sameShot, wayBack } from './temporal.ts';
import { createTelescopePass } from './telescope-pass.ts';
import type { PrismShown, TelescopeShown } from './view.ts';

export interface MeadowFinish {
  readonly softness: number;
  readonly warmth: number;
  readonly sharpWithin: number;
  readonly softestAt: number;
}

export const NO_MEADOW: MeadowFinish = { softness: 0, warmth: 0, sharpWithin: 0, softestAt: 1 };

export interface FinishShot {
  readonly steady: Lens;
  readonly camera: Vec3;
  readonly sun: Vec3;
  readonly seconds: number;
  readonly frameIndex: number;
  readonly prism: PrismShown | undefined;
  readonly telescope: TelescopeShown | undefined;
  readonly lens: LensShown | undefined;
  readonly ember: number;
  readonly night: number;
  readonly noon: number;
  readonly meadow: MeadowFinish;
  readonly haze: number;
  readonly cleared: Clearing;
  readonly streaksWithSpeed: boolean;
  readonly riding: number | undefined;
  readonly sweep: number;
  readonly film: Film;
  readonly tree: { readonly base: Vec3; readonly rage: number };
  readonly whiteness: number;
}

export interface FinishPass {
  readonly pictureFor: (output: GPUTexture) => GPUTexture;
  readonly settled: () => GPUTextureView;
  readonly carry: (passage: Passage) => void;
  readonly draw: (encoder: GPUCommandEncoder, scene: SceneTargets, output: GPUTexture, shot: FinishShot) => void;
}

interface Level {
  readonly view: GPUTextureView;
  readonly gather: GPUBindGroup;
}

interface Bound {
  readonly picture: GPUTexture;
  readonly owned: readonly GPUTexture[];
  readonly settled: readonly GPUTextureView[];
  readonly levels: readonly (readonly Level[])[];
  readonly spreads: readonly GPUBindGroup[];
  readonly shaftView: GPUTextureView;
  readonly pooledShafts: GPUTextureView;
  readonly poolingShafts: GPUBindGroup;
}

const HISTORIES = [0, 1] as const;

export function noonUnder(camera: Vec3, sun: Vec3, metresAboveGround: number, sheltered: number): number {
  const [low, high] = FINISH.noonSun;
  const risen = Math.min(1, Math.max(0, (dot(normalize(camera), sun) - low) / (high - low)));
  const surfaced = Math.min(1, Math.max(0, 1 + metresAboveGround / FINISH.noonFadesDownMetres));
  return risen * risen * (3 - 2 * risen) * surfaced * (1 - sheltered);
}

export function meadowFinish(meadowShare: number, sunHeight: number, metresAboveGround: number, sheltered: number): MeadowFinish {
  const daylight = smoothstep(...FINISH.meadowSun, sunHeight);
  const standing = metresAboveGround < 0 ? 0 : 1 - smoothstep(...FINISH.meadowBelowMetres, metresAboveGround);
  const softness = meadowShare * standing * (1 - sheltered);
  const { day, night } = FINISH.softBetweenMetres;
  const byHour = (atNight: number, byDay: number): number => atNight + (byDay - atNight) * daylight;
  return { softness, warmth: softness * daylight, sharpWithin: byHour(night[0], day[0]), softestAt: byHour(night[1], day[1]) };
}

export function sunOnScreen(viewProjection: Mat4, camera: Vec3, sun: Vec3): readonly [x: number, y: number, strength: number] {
  const clip = (row: number): number => viewProjection[row]! * sun[0] + viewProjection[4 + row]! * sun[1] + viewProjection[8 + row]! * sun[2];
  const w = clip(3);
  if (w <= 1e-3) return [0, 0, 0];
  const x = (clip(0) / w) * 0.5 + 0.5;
  const y = 0.5 - (clip(1) / w) * 0.5;
  const beyondEdge = Math.max(0, Math.abs(x - 0.5) - 0.5, Math.abs(y - 0.5) - 0.5);
  const height = (camera[0] * sun[0] + camera[1] * sun[1] + camera[2] * sun[2]) / Math.hypot(...camera);
  const risen = Math.min(1, Math.max(0, (height + 0.12) / 0.14));
  return [x, y, Math.max(0, 1 - beyondEdge / 0.35) * risen];
}

const FLARES_FROM = 2.5;
const FLARES_PAST_EDGE = { calm: 0.5, raging: 2.5 } as const;

export function treeOnScreen(viewProjection: Mat4, base: Vec3, rage: number): readonly [x: number, y: number, strength: number] {
  const heart = scale(base, 1 + FLARES_FROM / length(base));
  const clip = (row: number): number => viewProjection[row]! * heart[0] + viewProjection[4 + row]! * heart[1] + viewProjection[8 + row]! * heart[2] + viewProjection[12 + row]!;
  const w = clip(3);
  if (w <= 0.2 || rage <= 0) return [0, 0, 0];
  const x = (clip(0) / w) * 0.5 + 0.5;
  const y = 0.5 - (clip(1) / w) * 0.5;
  const beyondEdge = Math.max(0, Math.abs(x - 0.5) - 0.5, Math.abs(y - 0.5) - 0.5);
  return [x, y, rage * Math.max(0, 1 - beyondEdge / (FLARES_PAST_EDGE.calm + (FLARES_PAST_EDGE.raging - FLARES_PAST_EDGE.calm) * rage))];
}

const NO_STREAKS: Streaks = { share: 0, longest: 0 };

function streaksOf({ streaksWithSpeed, sweep, riding, camera, seconds }: FinishShot, before: Past | undefined): Streaks {
  const passed = before ? seconds - before.seconds : 0;
  if ((!streaksWithSpeed && sweep <= 0 && !riding) || !before || !sameShot(before.camera, camera, passed)) return NO_STREAKS;
  const pace = distanceBetween(before.camera, camera) / Math.max(passed, 1e-3);
  const ridden = rideStreaks(pace, passed, riding ?? 0);
  return { longest: ridden.longest, share: Math.max(riding === undefined && streaksWithSpeed ? speedStreaks(pace, passed) : 0, sweep * sweepStreaks(pace, passed), ridden.share) };
}

export function createFinishPass(device: GPUDevice, format: GPUTextureFormat): FinishPass {
  const lens = device.createBuffer({ label: 'finish lens', size: FINISH_LENS.floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const lensData = new Float32Array(FINISH_LENS.floats);
  const smooth = device.createSampler({ label: 'finish', magFilter: 'linear', minFilter: 'linear' });
  const adding: GPUBlendComponent = { srcFactor: 'one', dstFactor: 'one', operation: 'add' };
  const settle = createFullscreenPass(device, 'settle', SETTLE_WGSL, SCENE_FORMAT, ['uniform', 'depth', 'color', 'color', 'sampler']);
  const gatherBright = createFullscreenPass(device, 'bloom bright', bloomGatherWgsl(true), SCENE_FORMAT, ['color', 'sampler', 'uniform', 'color']);
  const gather = createFullscreenPass(device, 'bloom gather', bloomGatherWgsl(false), SCENE_FORMAT, ['color', 'sampler']);
  const spread = createFullscreenPass(device, 'bloom spread', BLOOM_SPREAD_WGSL, SCENE_FORMAT, ['color', 'sampler'], { color: adding, alpha: adding });
  const shafts = createFullscreenPass(device, 'sun shafts', SHAFTS_WGSL, SCENE_FORMAT, ['uniform', 'depth', 'color']);
  const poolShafts = createFullscreenPass(device, 'sun shafts pool', SHAFT_POOL_WGSL, SCENE_FORMAT, ['color', 'sampler']);
  const eye = createFullscreenPass(device, 'eye', EYE_WGSL, SCENE_FORMAT, ['uniform', 'color', 'color']);
  const grade = createFullscreenPass(device, 'grade', GRADE_WGSL, format, ['uniform', 'color', 'color', 'color', 'color', 'sampler', 'depth']);

  const prism = createPrismPass(device);
  const telescope = createTelescopePass(device);
  const residue = createLensResiduePass(device);

  const target = (label: string, width: number, height: number, alsoFor = 0): GPUTexture =>
    device.createTexture({ label, size: [Math.max(1, Math.ceil(width)), Math.max(1, Math.ceil(height))], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | alsoFor });
  const eyes = HISTORIES.map(() => target('eye', 1, 1).createView());
  let film: Film | undefined;
  let bound: Bound | undefined;
  let latest: GPUTextureView = eyes[0]!;
  let past: Past | undefined;

  const build = (width: number, height: number): Bound => {
    const picture = target('hdr picture', width, height, GPUTextureUsage.COPY_SRC);
    const settledTextures = HISTORIES.map(() => target('settled picture', width, height));
    const bloom = Array.from({ length: FINISH.bloomLevels }, (_, level) => target(`bloom ${level}`, width / 2 ** (level + 1), height / 2 ** (level + 1)));
    const [shaft, pooled] = ['sun shafts', 'sun shafts pooled'].map((label) => target(label, width / FINISH.shaftDownscale, height / FINISH.shaftDownscale)) as [GPUTexture, GPUTexture];
    const shaftView = shaft.createView();
    const views = bloom.map((texture) => texture.createView());
    const settled = settledTextures.map((texture) => texture.createView());
    return {
      picture,
      owned: [picture, ...settledTextures, ...bloom, shaft, pooled],
      settled,
      levels: settled.map((source, now) => views.map((view, level) => ({ view, gather: level === 0 ? gatherBright.bind(source, smooth, { buffer: lens }, eyes[1 - now]!) : gather.bind(views[level - 1]!, smooth) }))),
      spreads: views.slice(1).map((view) => spread.bind(view, smooth)),
      shaftView,
      pooledShafts: pooled.createView(),
      poolingShafts: poolShafts.bind(shaftView, smooth),
    };
  };
  const boundTo = (output: GPUTexture): Bound => {
    if (bound && bound.picture.width === output.width && bound.picture.height === output.height) return bound;
    bound?.owned.forEach((texture) => texture.destroy());
    past = undefined;
    bound = build(output.width, output.height);
    return bound;
  };

  const seenThroughMenu = (encoder: GPUCommandEncoder, output: GPUTexture, world: GPUTextureView, { prism: shown, frameIndex }: FinishShot): GPUTextureView => {
    if (shown) return prism.draw(encoder, world, output.width, output.height, shown, frameIndex);
    prism.rest();
    return world;
  };

  const seenThroughTelescope = (encoder: GPUCommandEncoder, output: GPUTexture, world: GPUTextureView, { telescope: shown, seconds }: FinishShot): GPUTextureView => {
    if (shown) return telescope.draw(encoder, world, output.width, output.height, shown, seconds);
    telescope.rest();
    return world;
  };

  const seenThroughLens = (encoder: GPUCommandEncoder, output: GPUTexture, world: GPUTextureView, { lens: shown }: FinishShot): GPUTextureView => {
    if (shown) return residue.draw(encoder, world, output.width, output.height, shown);
    residue.rest();
    return world;
  };

  const describe = (shot: FinishShot, before: Past | undefined): void => {
    const put = (name: string, values: ArrayLike<number>): void => lensData.set(values, FINISH_LENS.offsets[name]);
    const passed = before ? Math.max(0, shot.seconds - before.seconds) : 0;
    const { inverseViewProjection, previousViewProjection } = wayBack(shot.steady, before);
    put('inverseViewProjection', inverseViewProjection);
    put('previousViewProjection', previousViewProjection);
    put('camera', [...shot.camera, before && sameShot(before.camera, shot.camera, passed) ? FINISH.historyShare : 0]);
    put('sun', [...sunOnScreen(shot.steady.viewProjection, shot.camera, shot.sun), shot.frameIndex % 64]);
    put('eye', [before ? Math.exp(-FINISH.eyeRate * passed) : 0, shot.ember, shot.whiteness, shot.noon]);
    put('tree', [...treeOnScreen(shot.steady.viewProjection, shot.tree.base, shot.tree.rage), shot.seconds % 1000]);
    put('meadow', [shot.meadow.softness, shot.meadow.warmth, shot.meadow.sharpWithin, shot.meadow.softestAt]);
    const streaks = streaksOf(shot, before);
    put('haze', [shot.haze * (1 - shot.cleared.aroundEyes), streaks.share, streaks.longest, shot.night]);
    put('cleared', [...shot.cleared.within, shot.cleared.share, 0]);
    film = film && before ? goneOver(film, shot.film, passed) : shot.film;
    put('filmShadows', filmRow(film));
    device.queue.writeBuffer(lens, 0, lensData);
  };

  return {
    pictureFor: (output) => boundTo(output).picture,
    settled: () => latest,
    carry: (passage) => {
      past = past && carriedPast(past, passage);
    },
    draw: (encoder, scene, output, shot) => {
      const { picture, settled, levels, spreads, shaftView, pooledShafts, poolingShafts } = boundTo(output);
      describe(shot, past);
      past = { viewProjection: shot.steady.viewProjection, camera: shot.camera, seconds: shot.seconds };
      const now = shot.frameIndex % 2;
      const before = 1 - now;
      latest = settled[now]!;
      const buffer = { buffer: lens };
      const depth = scene.depth.createView();
      settle.run(encoder, settle.bind(buffer, depth, picture.createView(), settled[before]!, smooth), settled[now]!);
      const world = seenThroughLens(encoder, output, seenThroughTelescope(encoder, output, settled[now]!, shot), shot);
      const [first, ...rest] = levels[now]!;
      gatherBright.run(encoder, world === settled[now] ? first!.gather : gatherBright.bind(world, smooth, buffer, eyes[before]!), first!.view);
      rest.forEach(({ view, gather: group }) => gather.run(encoder, group, view));
      for (let level = spreads.length - 1; level >= 0; level--) spread.run(encoder, spreads[level]!, levels[now]![level]!.view, 'load');
      shafts.run(encoder, shafts.bind(buffer, depth, settled[now]!), shaftView);
      poolShafts.run(encoder, poolingShafts, pooledShafts);
      eye.run(encoder, eye.bind(buffer, settled[now]!, eyes[before]!), eyes[now]!);
      const seen = seenThroughMenu(encoder, output, world, shot);
      grade.run(encoder, grade.bind(buffer, seen, levels[now]![0]!.view, pooledShafts, eyes[now]!, smooth, depth), output.createView());
    },
  };
}
