/** @central Draws the rivers of a planet over the land that is already there. A piece that is behind the eye, too far off or under the horizon costs nothing, and a planet without rivers draws none. */
import { distanceBetween, length } from '../math/vec3.ts';
import { farthestFirst, riverBody, type RiverPiece } from '../mesh/river-mesh.ts';
import { seenBy, type ViewingLens } from '../world/in-view.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { type ScreenRegion, WHOLE_SCREEN } from '../world/portal.ts';
import { createHeldMirror } from './held-mirror.ts';
import { shaderOf } from './late-pipeline.ts';
import { RIVER_LOOK, riverWgsl } from './shaders/river.wgsl.ts';
import { type MirrorHeld, type MirrorLevel, riverMirror } from './salt-mirror.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';
import { createWaterPipelines } from './water-pipelines.ts';

export const RIVERS_SEEN = { within: 1400 } as const;

export interface RiverPass {
  readonly mirrorsAt: (view: Pick<FrameView, 'viewProjection' | 'camera'>, outlook: ScreenRegion | null) => MirrorLevel;
  readonly mirrorIn: (held: MirrorHeld | undefined) => void;
  readonly draw: (overGround: () => GPURenderPassEncoder, view: Pick<FrameView, 'viewProjection' | 'camera'>) => number;
}

export function createRiverPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan): RiverPass {
  const { rivers } = plan.recipe;
  if (!rivers) return { mirrorsAt: () => ({ share: 0, radius: plan.recipe.shape.radius }), mirrorIn: () => undefined, draw: () => 0 };
  const label = 'rivers';
  const { corners, triangles, pieces } = riverBody(rivers, plan.seed);
  const laid = (data: Float32Array<ArrayBuffer> | Uint32Array<ArrayBuffer>, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ label, size: Math.max(4, data.byteLength), usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const [vertices, indices] = [laid(corners, GPUBufferUsage.VERTEX), laid(triangles, GPUBufferUsage.INDEX)];
  const module = shaderOf(device, { label, code: riverWgsl(plan) });
  const mirror = createHeldMirror(device, label);
  const pipelineOf = createWaterPipelines(device, { label, module, vertex: 'riverVertex', fragment: 'riverFragment', layouts: [world.layout, mirror.layout] });
  const levelOver = riverMirror(rivers, plan);
  const shownIn = ({ viewProjection, camera }: ViewingLens, outlook: ScreenRegion = WHOLE_SCREEN): readonly RiverPiece[] => {
    const sees = seenBy({ viewProjection, camera }, outlook);
    return pieces.filter(({ middle, reach }) => distanceBetween(middle, camera) - reach < RIVERS_SEEN.within && sees(middle, reach));
  };
  return {
    mirrorsAt: (view, outlook) => {
      const level = levelOver(view.camera);
      const isLevelSeen = level.share > 0 && outlook !== null && shownIn(view, outlook).some(({ middle, reach }) => Math.abs(length(middle) - level.radius) < reach + RIVER_LOOK.banks.level[1]);
      return isLevelSeen ? level : { ...level, share: 0 };
    },
    mirrorIn: mirror.mirrorIn,
    draw: (overGround, view) => {
      const shown = farthestFirst(shownIn(view), view.camera);
      if (shown.length === 0) return 0;
      const pass = overGround();
      pass.setBindGroup(0, world.group);
      pass.setBindGroup(1, mirror.group());
      pass.setVertexBuffer(0, vertices);
      pass.setIndexBuffer(indices, 'uint32');
      return shown.reduce((sum, piece) => {
        pass.setPipeline(pipelineOf(piece));
        pass.drawIndexed(piece.count, 1, piece.first);
        return sum + piece.count / 3;
      }, 0);
    },
  };
}
