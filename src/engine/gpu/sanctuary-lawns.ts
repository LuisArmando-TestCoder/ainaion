/** @central Grows the meadow's own grass in the beds of the sanctuaries. They stand far enough apart that a walker has the grass of one at a time round them, so all share one set of layers, which moves to the nearest that stands and rises with it out of the sea. */
import { dot, normalize, type Vec3 } from '../math/vec3.ts';
import type { LaidSods } from '../mesh/strewn/sods.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { turfOf } from '../world/turf-plan.ts';
import { COURT_WEATHER } from './shaders/lawn-light.wgsl.ts';
import { growAhead } from './scattered-pass.ts';
import { createSodGrass, createSodLayout, layOnCard, type SodLawn } from './sod-grass.ts';
import type { SodBall } from './sower.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export interface PlantedLawn {
  readonly laid: LaidSods;
  readonly group: GPUBindGroup;
}

export interface StandingLawn {
  readonly lawn: PlantedLawn;
  readonly ball: SodBall;
}

export interface SanctuaryLawns {
  readonly plant: (laid: LaidSods) => PlantedLawn;
  readonly grow: (pass: GPUComputePassEncoder, view: FrameView, standing: readonly StandingLawn[]) => void;
  readonly draw: (pass: GPURenderPassEncoder, view: FrameView) => void;
}

export function nearestLawn<Each extends Pick<StandingLawn, 'ball'>>(standing: readonly Each[], walker: Vec3): Each | undefined {
  const way = normalize(walker);
  return standing.reduce<Each | undefined>((best, next) => (best && dot(best.ball.up, way) >= dot(next.ball.up, way) ? best : next), undefined);
}

export function createSanctuaryLawns(device: GPUDevice, world: WorldResources, plan: PlanetPlan): SanctuaryLawns {
  const layout = createSodLayout(device);
  const revisions = new Map<PlantedLawn, number>();
  let near: StandingLawn | undefined;
  const lawnNow = (): SodLawn => {
    if (!near) throw new Error('No sanctuary stands to grow grass in');
    const { lawn, ball } = near;
    return { group: lawn.group, ball, revision: revisions.get(lawn)!, runs: [lawn.laid.runs] };
  };
  const { layers } = createSodGrass(device, world, { plan: turfOf(plan), weather: COURT_WEATHER }, layout, lawnNow);
  return {
    plant: (laid) => {
      const lawn = { laid, group: layOnCard(device, 'sanctuary lawn', layout, laid.rows) };
      revisions.set(lawn, revisions.size);
      return lawn;
    },
    grow: (pass, view, standing) => {
      near = nearestLawn(standing.filter(({ lawn }) => lawn.laid.runs.length > 0), view.centre);
      if (near) growAhead(pass, layers, view);
    },
    draw: (pass, { camera, centre }) => {
      if (near) layers.forEach((layer) => layer.draw(pass, camera, centre));
    },
  };
}
