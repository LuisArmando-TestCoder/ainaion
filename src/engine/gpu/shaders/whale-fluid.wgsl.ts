/** @central The gas around one space whale as a real fluid: the incompressible Navier-Stokes equations on a grid in the whale's own box, in whale lengths and seconds. The fluid itself is box-fluid.wgsl.ts; here every bone of the swimming body pushes it. `carry` then moves the gas: it keeps, for every cell, how far its gas has drifted from where it began, and how stirred it is. The nebula reads its clouds at the place the gas began, so the clouds bend, trail and curl with the flow. */
import { NEBULA } from '../../world/space-whale.ts';
import { WHALE_BONES } from '../../world/whale-rig.ts';
import { boxFluidWgsl } from './box-fluid.wgsl.ts';
import { f } from './wgsl-values.ts';

export const WHALE_FLUID = {
  grid: [32, 32, 64],
  stepsPerSecond: 15,
  pressurePasses: 14,
  slipstream: 0.03,
  whirl: 0.35,
  flowLastsSeconds: 26,
  gasReturnsSeconds: 17,
  stirLastsSeconds: 7,
  pushReach: 1.7,
  pushRoom: 0.022,
  pushStrength: 0.75,
  stirAt: 0.03,
  fastest: 0.4,
} as const;

const F = WHALE_FLUID;

export function whaleFluidWgsl(): string {
  return `
struct Pusher {
  at: vec4f,
  speed: vec4f,
}

@group(0) @binding(0) var<storage, read> pushers: array<Pusher, ${WHALE_BONES}>;
const SLIPSTREAM = vec3f(0.0, 0.0, ${f(-F.slipstream)});

fn slipstreamAt(place: vec3f) -> vec3f {
  return SLIPSTREAM;
}

${boxFluidWgsl({ ...F, least: NEBULA.least, most: NEBULA.most })}
@compute @workgroup_size(4, 4, 4)
fn push(@builtin(global_invocation_id) id: vec3u) {
  let cell = vec3i(id);
  let place = placeOf(cell);
  var flow = flowAt(cell) + whirlForce(cell) * SECONDS;
  var pushed = vec3f(0.0);
  var held = 0.0;
  for (var bone = 0; bone < ${WHALE_BONES}; bone++) {
    let pusher = pushers[bone];
    let reach = pusher.at.w * ${f(F.pushReach)} + ${f(F.pushRoom)};
    let share = 1.0 - smoothstep(0.55, 1.0, distance(place, pusher.at.xyz) / reach);
    pushed += (pusher.speed.xyz - SLIPSTREAM) * share;
    held += share;
  }
  flow = mix(flow, pushed / max(held, 1e-4), min(held, 1.0) * ${f(F.pushStrength)});
  textureStore(flowOut, cell, vec4f(heldBack(flow), 0.0));
}

@compute @workgroup_size(4, 4, 4)
fn carry(@builtin(global_invocation_id) id: vec3u) {
  let cell = vec3i(id);
  let flow = flowAt(cell);
  let gas = textureSampleLevel(otherIn, gridSampler, cameFrom(cell, flow), 0.0);
  let drifted = (gas.xyz - flow * SECONDS) * ${f(Math.exp(-1 / (F.stepsPerSecond * F.gasReturnsSeconds)))};
  let stirring = smoothstep(0.004, ${f(F.stirAt)}, length(flow));
  let stirred = max(gas.w * ${f(Math.exp(-1 / (F.stepsPerSecond * F.stirLastsSeconds)))}, stirring);
  textureStore(flowOut, cell, vec4f(drifted, stirred));
}
`;
}
