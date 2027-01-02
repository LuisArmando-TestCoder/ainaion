/** @central The pass of the fireflies, on the shared scattered pass, one for each layer of FIREFLY_LAYERS. By day it sows and draws nothing. At night it adds them to a composited view, so that they shine against the sky too and keep their warm colour under the midnight inks; the scene's depth hides what stands behind things. */
import type { Vec3 } from '../math/vec3.ts';
import { areFirefliesOut, FIREFLY_FLOATS, FIREFLY_LAYERS, FIREFLY_ROOM, FIREFLY_VERTICES, sunStepOf } from '../world/fireflies.ts';
import { type GrassLayer, layoutOf } from '../world/grass-field.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { createScatteredPass, type GrassPass, growAhead } from './scattered-pass.ts';
import { confine, type SceneTargets } from './scene-targets.ts';
import { fireflyDrawWgsl, fireflyScatterWgsl, fireflyShowsWgsl } from './shaders/firefly.wgsl.ts';
import { patchSower, type Sower } from './sower.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

type Seen = Pick<FrameView, 'camera' | 'centre' | 'sun' | 'seconds'>;

export interface FireflyPass {
  readonly sow: (pass: GPUComputePassEncoder, view: Seen) => void;
  readonly draw: (encoder: GPUCommandEncoder, view: Seen, scene: SceneTargets, output: GPUTexture, region?: ScreenRegion) => void;
}

interface Swarm {
  readonly pass: GrassPass;
  readonly isOut: (centre: Vec3, sun: Vec3) => boolean;
}

const sowerUnder = (sunStep: () => string, { paramBytes, round }: Sower): Sower => ({
  paramBytes,
  round: (walker, lens) => {
    const sown = round(walker, lens);
    return { ...sown, key: `${sown.key} ${sunStep()}` };
  },
});

function createSwarm(device: GPUDevice, world: WorldResources, plan: PlanetPlan, layer: GrassLayer, fog: GPUTextureView | undefined, sunStep: () => string): Swarm {
  const layout = layoutOf(layer, plan.recipe.shape.radius);
  const pass = createScatteredPass(device, world, {
    layout,
    scatterWgsl: fireflyScatterWgsl(plan, layout),
    drawWgsl: fireflyDrawWgsl(plan, layout, fog !== undefined),
    instanceFloats: FIREFLY_FLOATS,
    vertices: FIREFLY_VERTICES,
    topology: 'triangle-list',
    vertexEntry: 'fireflyVertex',
    fragmentEntry: 'fireflyFragment',
    addsLight: true,
    sower: sowerUnder(sunStep, patchSower(layout)),
    ...(fog && { fog }),
    boundMetres: FIREFLY_ROOM,
    showsWgsl: fireflyShowsWgsl(layout),
  });
  return { pass, isOut: (centre, sun) => areFirefliesOut(layer, centre, sun) };
}

export function createFireflyPass(device: GPUDevice, world: WorldResources, plan: PlanetPlan, fog?: GPUTextureView): FireflyPass {
  let sunStep = '';
  const swarms = FIREFLY_LAYERS.map((layer) => createSwarm(device, world, plan, layer, fog, () => sunStep));
  const outAt = ({ centre, sun }: Seen): readonly GrassPass[] => swarms.filter(({ isOut }) => isOut(centre, sun)).map(({ pass }) => pass);
  return {
    sow: (pass, view) => {
      sunStep = sunStepOf(view.sun);
      growAhead(pass, outAt(view), view);
    },
    draw: (encoder, view, scene, output, region) => {
      const out = outAt(view);
      if (out.length === 0) return;
      const pass = encoder.beginRenderPass({
        label: 'fireflies',
        colorAttachments: [{ view: output.createView(), loadOp: 'load', storeOp: 'store' }],
        depthStencilAttachment: { view: scene.depth.createView(), depthReadOnly: true },
      });
      confine(pass, region, output);
      out.forEach((swarm) => swarm.draw(pass, view.camera, view.centre));
      pass.end();
    },
  };
}
