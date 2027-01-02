/** @central Draws a chalet and everything in it, then its glass and its flames once whatever stands behind them is there. The large parts are seen from across the valley, the furniture from the shore, its legs and dishes from the deck, the smallest things from the room; farther off the same house is laid for a wider pixel, and what throws shade is laid for the texel of its picture. Both lays of one thing are measured from one ball, so at every distance exactly one of them is drawn. CHALET_SEEN holds how far off each is drawn. */
import { castingMesh, CHALET_LEVELS, CHALET_MESH, chaletMesh, type ChaletLevel, flameMesh, paneMesh } from '../mesh/chalet/chalet-mesh.ts';
import { type Chalet, chaletOutlook, laidIn, openingsOf } from '../world/chalet/index.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { standingOn } from './bridge-works.ts';
import { createChaletLight } from './chalet-light.ts';
import { gritSampler } from './grit-bake.ts';
import { LIGHT_KINDS } from './shaders/chalet-light.wgsl.ts';
import { type CastShelf, createWorksCover, createWorksPass, type MountainWorksPass, shelveCasts, shelveStillWorks, shelveWorks, shownIn, type StandingWork, type StillShelf, type WorksShelf } from './mountain-works-pass.ts';
import { chaletGlassWgsl, type ChaletOutdoors, chaletWgsl, finishRows } from './shaders/chalet.wgsl.ts';
import { THING_LEASH, THING_ROW_FLOATS } from '../world/laid-things.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export const CHALET_SEEN = { whole: 1800, detail: 180, small: 48, things: 26, fine: 26, glass: 900, flames: 160 } as const;

const THING_ROW_BYTES = THING_ROW_FLOATS * Float32Array.BYTES_PER_ELEMENT;
const OVER_THE_SCENE: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'zero', dstFactor: 'one', operation: 'add' } };

export interface ChaletShelf {
  readonly chalet: Chalet;
  readonly solid: StillShelf;
  readonly clear: WorksShelf;
  readonly casting: CastShelf;
}

function laidWorks(chalet: Chalet): readonly StandingWork[] {
  const { laidFrom } = CHALET_MESH;
  const lays = laidFrom.map((metres) => chaletMesh(chalet, metres));
  return CHALET_LEVELS.toReversed().flatMap((level: ChaletLevel) => {
    const { middle, reach } = level === 'things' ? { middle: chalet.foot, reach: chalet.reach + THING_LEASH.out + THING_LEASH.atArm } : standingOn(chalet, lays[0]![level], 0, 0);
    return lays.flatMap((meshes, nth): readonly StandingWork[] => {
      const beyond = nth === 0 ? 0 : laidFrom[nth]!;
      const within = Math.min(CHALET_SEEN[level], laidFrom[nth + 1] ?? Infinity);
      return beyond < within ? [{ ...standingOn(chalet, meshes[level], within, 0), middle, reach, beyond }] : [];
    });
  });
}

export function createChaletShelf(device: GPUDevice, chalet: Chalet): ChaletShelf {
  const standing = (mesh: Float32Array<ArrayBuffer>, within: number): StandingWork => standingOn(chalet, mesh, within, 0);
  return {
    chalet,
    solid: shelveStillWorks(device, 'chalet', laidWorks(chalet)),
    clear: shelveWorks(device, 'chalet glass', [standing(paneMesh(chalet), CHALET_SEEN.glass), standing(flameMesh(chalet), CHALET_SEEN.flames)]),
    casting: shelveCasts(device, 'chalet shade', [standing(castingMesh(chalet.pieces, chalet.house), 0)]),
  };
}

export interface ChaletNoise {
  readonly grit: GPUTexture;
  readonly lumps: GPUTexture;
}

export interface ChaletPass extends MountainWorksPass {
  readonly drawGlass: MountainWorksPass['draw'];
  readonly layThings: (rows: Float32Array) => void;
  readonly bakeSome: () => boolean;
  readonly outlook: (view: Pick<FrameView, 'camera' | 'viewProjection'>) => ScreenRegion | null;
}

export function createChaletPass(device: GPUDevice, world: Pick<WorldResources, 'layout' | 'group'>, outdoors: ChaletOutdoors, { chalet, solid, clear }: ChaletShelf, { grit, lumps }: ChaletNoise): ChaletPass {
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const light = createChaletLight(device, chalet);
  const rows = finishRows();
  const finishes = device.createBuffer({ label: 'chalet finishes', size: rows.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(finishes, 0, rows);
  const laid = device.createBuffer({ label: 'chalet things', size: Math.max(1, laidIn(chalet).things.length) * THING_ROW_BYTES, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const layout: readonly GPUBindGroupLayoutEntry[] = [
    { binding: 1, visibility: FRAGMENT, buffer: { type: 'read-only-storage' } },
    { binding: 2, visibility: VERTEX | FRAGMENT, buffer: { type: 'uniform' } },
    ...[3, 10].map((binding): GPUBindGroupLayoutEntry => ({ binding, visibility: FRAGMENT, texture: { sampleType: 'float', viewDimension: '3d' } })),
    ...[4, 5].map((binding): GPUBindGroupLayoutEntry => ({ binding, visibility: FRAGMENT, sampler: { type: 'filtering' } })),
    ...LIGHT_KINDS.map((_, index): GPUBindGroupLayoutEntry => ({ binding: 6 + index, visibility: FRAGMENT, texture: { sampleType: 'float', viewDimension: '3d' } })),
    { binding: 11, visibility: VERTEX, buffer: { type: 'read-only-storage' } },
  ];
  const entries: readonly GPUBindGroupEntry[] = [
    { binding: 1, resource: { buffer: finishes } }, { binding: 2, resource: { buffer: light.room } }, { binding: 3, resource: grit.createView() }, { binding: 4, resource: gritSampler(device) }, { binding: 5, resource: light.sampler }, { binding: 10, resource: lumps.createView() },
    ...light.views.map((resource, index) => ({ binding: 6 + index, resource })),
    { binding: 11, resource: { buffer: laid } },
  ];
  const code = chaletWgsl(outdoors);
  const solids = createWorksPass(device, world, solid, { label: 'chalet', code, vertex: 'chaletVertex', fragment: 'chaletFragment', layout, entries, isCovered: true });
  const cover = createWorksCover(device, world, solid, { label: 'chalet cover', code, vertex: 'coverVertex', fragment: 'coverFragment', layout, entries });
  const glass = createWorksPass(device, world, clear, { label: 'chalet glass', code: chaletGlassWgsl(outdoors), vertex: 'glassVertex', fragment: 'glassFragment', layout, entries, blend: OVER_THE_SCENE });
  const openings = openingsOf(chalet);
  return {
    layThings: (rows) => device.queue.writeBuffer(laid, 0, rows as Float32Array<ArrayBuffer>, 0, Math.min(rows.length, laid.size / Float32Array.BYTES_PER_ELEMENT)),
    bakeSome: light.bakeSome,
    outlook: ({ camera, viewProjection }) => chaletOutlook(chalet, openings, camera, viewProjection),
    draw: (pass, view) => {
      if (!solid.works.some(shownIn(view))) return 0;
      light.bakeSome();
      cover(pass, view);
      return solids.draw(pass, view);
    },
    drawGlass: glass.draw,
  };
}
