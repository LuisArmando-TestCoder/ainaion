/** @central The picture that the film on the salt flat mirrors: the world drawn a second time, at a share of the size, by an eye as far under the water as the real one is over it. The picture is turned left to right, so that every face still winds the way it was built, and sees a little wider than the real eye, because the film is round and mirrors past the edges. It is made only while the flat can be in sight, and lets go of its memory when it has not been for a while. What it holds is in MIRRORED; plants that grow on dry land far behind the shore are left out. On a planet with rivers the same picture is made at the height of the nearest reach while the lens is close to it. The look of the film is shaders/salt-mirror.wgsl.ts. */
import { type Plane as Side, sidePlanes, sphereTouches } from '../math/frustum.ts';
import { invert, type Mat4, mirrorOver, multiply } from '../math/mat4.ts';
import { add, dot, length, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { smoothstep } from '../world/noise.ts';
import { metresFromSaltFlat, SALT_FLAT, saltFlatOf } from '../world/salt-flat.ts';
import { FAR_PLAIN, pastShore } from '../world/roots/salar.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import type { RiverLand } from '../world/rivers/index.ts';
import type { Spot } from '../world/roots/root-plan.ts';
import { CAVE_RIVER, RIFT_RIVER } from '../world/roots/cave-rivers.ts';
import { farShareAt } from '../world/roots/far-zone.ts';
import { ROOT_SPACE } from '../world/roots/root-space.ts';
import { PLANET, TERRAIN } from '../world/terrain-params.ts';
import type { ScreenRegion } from '../world/portal.ts';
import type { ViewingLens } from '../world/in-view.ts';
import { type LevelWater, mirroredPart, waterInPicture } from '../world/water-in-picture.ts';
import { DEPTH_FORMAT, SCENE_FORMAT, type SceneTargets } from './scene-targets.ts';
import { SALT_MIRROR } from './shaders/salt-mirror.wgsl.ts';
import type { FrameView, PassName } from './view.ts';

export const MIRROR_SEEN = { fullBelow: 60, goneBy: 120, forgetsAfter: 240, ashore: [60, 130], river: { above: [4, 14], ashore: [4, 20] }, rift: { above: [24, 40], ashore: [30, 60], besideBrook: [6, 14] } } as const;

export const MIRRORED: ReadonlySet<PassName> = new Set(['fog', 'terrain', 'trees', 'woods', 'rocks', 'figure', 'creatures', 'wendigo', 'human', 'giants', 'boats', 'mountain works', 'chalet', 'airship', 'glider', 'held book', 'great ship', 'sky', 'glow tree', 'whales', 'ships', 'composite', 'nightwings', 'medusas', 'plumes', 'embers', 'brea']);

export const SEA_RADIUS = PLANET.radius + TERRAIN.seaLevel;
const WIDTH = SALT_FLAT.crustFrom + SALT_FLAT.wanders;

export function mirrorShare(view: Pick<FrameView, 'camera' | 'viewProjection' | 'white'>, seed: number): number {
  const flat = saltFlatOf(seed);
  const above = length(view.camera) - SEA_RADIUS;
  if (!flat || view.white || above <= 0 || above >= MIRROR_SEEN.goneBy) return 0;
  const horizon = Math.acos(SEA_RADIUS / (SEA_RADIUS + above)) * SEA_RADIUS;
  if (metresFromSaltFlat(seed, normalize(view.camera)) > horizon + WIDTH) return 0;
  const sides: readonly Side[] = sidePlanes(view.viewProjection);
  if (!sphereTouches(sides, scale(flat.up, SEA_RADIUS), WIDTH)) return 0;
  return 1 - smoothstep(MIRROR_SEEN.fullBelow, MIRROR_SEEN.goneBy, above);
}

export const VOLUNA_FILM = ROOT_SPACE.radius + FAR_PLAIN;

export interface MirrorLevel {
  readonly share: number;
  readonly radius: number;
  readonly water?: ScreenRegion | undefined;
}

export function heldInWater(level: MirrorLevel, lens: ViewingLens, piecesIn?: () => readonly LevelWater[]): MirrorLevel {
  const water = level.share > 0 ? waterInPicture(level.radius, lens, piecesIn?.()) : null;
  return water ? { ...level, water } : { ...level, share: 0 };
}

export const sidesSeen = ({ viewProjection, mirror }: Pick<FrameView, 'viewProjection' | 'mirror'>): Side[] => sidePlanes(viewProjection, mirror?.shows);

export function volunaMirror([x, y, z]: Spot): MirrorLevel {
  const above = y - FAR_PLAIN;
  const ashore = Math.max(pastShore(x, z), 0);
  const share = above <= 0 ? 0 : (1 - smoothstep(MIRROR_SEEN.fullBelow, MIRROR_SEEN.goneBy, above)) * (1 - smoothstep(...MIRROR_SEEN.ashore, ashore));
  return { share, radius: VOLUNA_FILM };
}

export function riftMirror([x, y, z]: Spot): MirrorLevel {
  const course = y < (CAVE_RIVER.plan.still.level + RIFT_RIVER.plan.still.level) / 2 || farShareAt([x, y, z]) > 0 ? CAVE_RIVER : RIFT_RIVER;
  const { plan: { still } } = course;
  const { above: heights, ashore, besideBrook } = MIRROR_SEEN.rift;
  const brook = course.isLaid() ? course.waterAt(x, z) : undefined;
  const isByBrook = brook !== undefined && brook.toBank < still.past(x, z);
  const level = isByBrook ? brook.level : still.level;
  const near = isByBrook ? 1 - smoothstep(...besideBrook, brook.toBank) : 1 - smoothstep(...ashore, still.past(x, z));
  const above = y - level;
  return { share: above <= 0 ? 0 : (1 - smoothstep(...heights, above)) * near, radius: ROOT_SPACE.radius + level };
}

export const timesFartherIn = ({ mirror }: Partial<Pick<FrameView, 'mirror'>>): number => (mirror?.isMirrored ? 1 / SALT_MIRROR.share : 1);

export const mirroredBy = ({ mirror }: Pick<FrameView, 'mirror'>): number | undefined => (mirror?.isMirrored ? (mirror.radius ?? VOLUNA_FILM) : undefined);

export type Mirroring = 'salt' | 'river' | 'rift';

export const mirroringAt = (radius: number): Mirroring => (radius === VOLUNA_FILM ? 'salt' : radius < ROOT_SPACE.radius ? 'rift' : 'river');

export const riverMirror = ({ riverAt }: Pick<RiverLand, 'riverAt'>, { recipe: { shape }, seed }: PlanetPlan) => (camera: Vec3): MirrorLevel => {
  const reach = riverAt(normalize(camera), seed);
  if (!reach) return { share: 0, radius: shape.radius };
  const radius = shape.radius + reach.level;
  const above = length(camera) - radius;
  const { above: heights, ashore } = MIRROR_SEEN.river;
  return { share: above <= 0 ? 0 : (1 - smoothstep(...heights, above)) * (1 - smoothstep(...ashore, reach.toBank)), radius };
};

export interface MirrorLens {
  readonly viewProjection: Mat4;
  readonly inverseViewProjection: Mat4;
  readonly camera: Vec3;
}

export function mirrorLens({ viewProjection, camera }: Pick<FrameView, 'viewProjection' | 'camera'>, radius: number = SEA_RADIUS): MirrorLens {
  const up = normalize(camera);
  const wide = SALT_MIRROR.widens;
  const turned = new Float32Array([-wide, 0, 0, 0, 0, wide, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);
  const lens = multiply(turned, multiply(viewProjection, mirrorOver(up, radius)));
  return { viewProjection: lens, inverseViewProjection: invert(lens), camera: add(camera, scale(up, 2 * (radius - dot(up, camera)))) };
}

export function mirroredView(view: FrameView): FrameView {
  const lens = mirrorLens(view, view.mirror?.radius);
  const isOwnLens = view.figure?.viewProjection === view.viewProjection;
  return { ...view, ...lens, figure: isOwnLens && view.figure ? { ...lens, clip: view.clip } : undefined, ownBodyShown: 1, window: undefined, portals: [], mirror: { isMirrored: true, share: 0, radius: view.mirror?.radius, shows: view.mirror?.water && mirroredPart(view.mirror.water, SALT_MIRROR.widens), over: view.camera } };
}

export interface MirrorHeld {
  readonly picture: GPUTexture;
  readonly scene: SceneTargets;
}

export interface SaltMirror {
  readonly heldFor: (output: GPUTexture) => MirrorHeld;
  readonly rest: () => void;
}

export function createSaltMirror(device: GPUDevice, forget: (scene: SceneTargets) => void): SaltMirror {
  let held: MirrorHeld | undefined;
  let rested = 0;
  const letGo = (): void => {
    if (!held) return;
    forget(held.scene);
    [held.picture, held.scene.color, held.scene.depth].forEach((texture) => texture.destroy());
    held = undefined;
  };
  return {
    heldFor: (output) => {
      rested = 0;
      const [width, height] = [output.width, output.height].map((side) => Math.max(1, Math.round(side * SALT_MIRROR.share))) as [number, number];
      if (held?.picture.width === width && held.picture.height === height) return held;
      letGo();
      const made = (format: GPUTextureFormat): GPUTexture => device.createTexture({ label: 'salt mirror', size: [width, height], format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC });
      held = { picture: made(SCENE_FORMAT), scene: { color: made(SCENE_FORMAT), depth: made(DEPTH_FORMAT) } };
      return held;
    },
    rest: () => {
      if (held && ++rested > MIRROR_SEEN.forgetsAfter) letGo();
    },
  };
}
