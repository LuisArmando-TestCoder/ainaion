/** @central Draws a chalet and everything in it, then its glass and its flames once whatever stands behind them is there. The large parts are seen from across the valley, the furniture from the shore, the smallest things from the room; what throws shade is a plainer copy of the whole. CHALET_SEEN holds how far off each is drawn. */
import { castingMesh, chaletMesh, flameMesh, paneMesh } from '../mesh/chalet/chalet-mesh.ts';
import { type Chalet, chaletOutlook, openingsOf } from '../world/chalet/index.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { createBakedFaces, type Faces } from './baked-faces.ts';
import { standingOn } from './bridge-works.ts';
import { createChaletLight } from './chalet-light.ts';
import { LIGHT_KINDS } from './shaders/chalet-light.wgsl.ts';
import { type CastShelf, createWorksPass, type MountainWorksPass, shelveCasts, shelveWorks, shownIn, type StandingWork, type WorksShelf } from './mountain-works-pass.ts';
import { CHALET_BAKE_WGSL, CHALET_LAYERS, CHALET_LEAN_WGSL } from './shaders/chalet-bake.wgsl.ts';
import { chaletGlassWgsl, type ChaletOutdoors, chaletWgsl, finishRows } from './shaders/chalet.wgsl.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export const CHALET_SEEN = { whole: 1800, detail: 220, fine: 26, glass: 900, flames: 160 } as const;

const CHALET_FACES_BAKED: Faces = { label: 'chalet faces', layers: CHALET_LAYERS.length, heights: CHALET_BAKE_WGSL, leans: CHALET_LEAN_WGSL };
const OVER_THE_SCENE: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'zero', dstFactor: 'one', operation: 'add' } };

export interface ChaletShelf {
  readonly chalet: Chalet;
  readonly solid: WorksShelf;
  readonly clear: WorksShelf;
  readonly casting: CastShelf;
}

export function createChaletShelf(device: GPUDevice, chalet: Chalet): ChaletShelf {
  const { whole, detail, fine } = chaletMesh(chalet);
  const standing = (mesh: Float32Array<ArrayBuffer>, within: number): StandingWork => standingOn(chalet, mesh, within, 0);
  return {
    chalet,
    solid: shelveWorks(device, 'chalet', [standing(fine, CHALET_SEEN.fine), standing(detail, CHALET_SEEN.detail), standing(whole, CHALET_SEEN.whole)]),
    clear: shelveWorks(device, 'chalet glass', [standing(paneMesh(chalet), CHALET_SEEN.glass), standing(flameMesh(chalet), CHALET_SEEN.flames)]),
    casting: shelveCasts(device, 'chalet shade', [standing(castingMesh(chalet.pieces, chalet.house), 0)]),
  };
}

export interface ChaletPass extends MountainWorksPass {
  readonly drawGlass: MountainWorksPass['draw'];
  readonly bakeSome: () => boolean;
  readonly outlook: (view: Pick<FrameView, 'camera' | 'viewProjection'>) => ScreenRegion | null;
}

export function createChaletPass(device: GPUDevice, world: Pick<WorldResources, 'layout' | 'group'>, outdoors: ChaletOutdoors, { chalet, solid, clear }: ChaletShelf): ChaletPass {
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const faces = createBakedFaces(device, CHALET_FACES_BAKED);
  const light = createChaletLight(device, chalet);
  const rows = finishRows();
  const finishes = device.createBuffer({ label: 'chalet finishes', size: rows.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  device.queue.writeBuffer(finishes, 0, rows);
  const layout: readonly GPUBindGroupLayoutEntry[] = [
    { binding: 1, visibility: VERTEX, buffer: { type: 'read-only-storage' } },
    { binding: 2, visibility: VERTEX | FRAGMENT, buffer: { type: 'uniform' } },
    { binding: 3, visibility: FRAGMENT, texture: { sampleType: 'float', viewDimension: '2d-array' } },
    ...[4, 5].map((binding): GPUBindGroupLayoutEntry => ({ binding, visibility: FRAGMENT, sampler: { type: 'filtering' } })),
    ...LIGHT_KINDS.map((_, index): GPUBindGroupLayoutEntry => ({ binding: 6 + index, visibility: FRAGMENT, texture: { sampleType: 'float', viewDimension: '3d' } })),
  ];
  const entries: readonly GPUBindGroupEntry[] = [
    { binding: 1, resource: { buffer: finishes } }, { binding: 2, resource: { buffer: light.room } }, { binding: 3, resource: faces.view }, { binding: 4, resource: faces.sampler }, { binding: 5, resource: light.sampler },
    ...light.views.map((resource, index) => ({ binding: 6 + index, resource })),
  ];
  const solids = createWorksPass(device, world, solid, { label: 'chalet', code: chaletWgsl(outdoors), vertex: 'chaletVertex', fragment: 'chaletFragment', layout, entries });
  const glass = createWorksPass(device, world, clear, { label: 'chalet glass', code: chaletGlassWgsl(outdoors), vertex: 'glassVertex', fragment: 'glassFragment', layout, entries, blend: OVER_THE_SCENE });
  const openings = openingsOf(chalet);
  return {
    bakeSome: light.bakeSome,
    outlook: ({ camera, viewProjection }) => chaletOutlook(chalet, openings, camera, viewProjection),
    draw: (pass, view) => {
      if (!solid.works.some(shownIn(view))) return 0;
      faces.bake();
      light.bakeSome();
      return solids.draw(pass, view);
    },
    drawGlass: glass.draw,
  };
}
