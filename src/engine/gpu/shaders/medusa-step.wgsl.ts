/** @central Moves the arms and threads of the medusas. Every strand is a chain of knots: the first is held by the body, and each one after it is carried by the water, slowed by drag and kept one link from the knot above, which feels the pull, so a move at the root travels down the strand late and softened. Each squeeze of the bell pushes a pulse of water down along them. Each knot also carries a side, turned as little as the bend asks for, so a ribbon never flips. */
import { f } from './wgsl-values.ts';
import { MEDUSA_BODY_WGSL } from './medusa-body.wgsl.ts';

export const MEDUSA_WATER = {
  sinks: 0.7,
  carries: 0.86,
  armEddies: 0.24,
  threadEddies: 0.16,
  winds: 0.17,
  windTurns: 0.9,
  windRate: 0.55,
  ownWater: 1.9,
  eddyScale: 0.42,
  eddyRate: 0.3,
  jet: 0.16,
  jetFades: 0.35,
  jetTravel: 0.07,
  armSpreads: 0.08,
  threadSpreads: 0.07,
  armDrag: 7,
  threadDrag: 9,
  armStraightens: 3.4,
  threadStraightens: 2.2,
  pullsBack: 0.9,
  fastest: 14,
  lostBeyond: 2.5,
  mostSteps: 12,
  longestStep: 1 / 40,
} as const;

const W = MEDUSA_WATER;

export function medusaStepWgsl(): string {
  return `
${MEDUSA_BODY_WGSL}
@group(0) @binding(2) var<storage, read_write> knots: array<Knot>;

fn eddy(p: vec3f, time: f32) -> vec3f {
  let q = p * ${f(W.eddyScale)};
  let t = time * ${f(W.eddyRate)};
  let wide = vec3f(sin(q.y + t) + cos(q.z * 1.3 - t), sin(q.z - t * 0.7) + cos(q.x * 1.2 + t), sin(q.x + t * 0.8) + cos(q.y * 1.1 - t));
  let r = q * 2.1 + wide;
  return wide + 0.5 * vec3f(sin(r.y - t * 1.7), sin(r.z + t * 1.9), sin(r.x - t * 1.5));
}

fn jetAt(beat: f32, depth: f32) -> f32 {
  let late = beat - depth * ${f(W.jetTravel)};
  return max(squeezeAt(late) - squeezeAt(late - 0.05), 0.0) * 20.0 * ${f(W.jet)} * exp(-depth * ${f(W.jetFades)});
}

@compute @workgroup_size(1)
fn sway(@builtin(global_invocation_id) id: vec3u) {
  let strand = id.x;
  let i = u32(medusas[id.y].bend.w);
  let body = medusas[i];
  let radius = body.place.w;
  let first = (i * STRANDS + strand) * KNOTS;
  let isArm = strand < ARMS;
  let link = strandLength(i, strand) * radius / f32(KNOTS - 1u);
  let steps = u32(body.wasAxis.w);
  let seconds = body.look.w;
  let isLost = knots[first].at.w < 0.5 || distance(knots[first].at.xyz, body.place.xyz) > ${f(W.lostBeyond)} * radius;
  if (isLost) {
    let axes = mat3x3f(body.side.xyz, body.axis.xyz, cross(body.side.xyz, body.axis.xyz));
    let root = body.place.xyz + axes * rootOf(i, strand, body.axis.w) * radius;
    let outward = normalize(root - body.place.xyz - body.axis.xyz * dot(root - body.place.xyz, body.axis.xyz));
    for (var k = 0u; k < KNOTS; k++) {
      knots[first + k] = Knot(vec4f(root - body.axis.xyz * link * f32(k), 1.0), vec4f(0.0), vec4f(outward, 0.0));
    }
  }
  let travelled = (body.place.xyz - body.wasPlace.xyz) / max(seconds * f32(steps), 1e-4);
  let drift = (travelled - body.axis.xyz * dot(travelled, body.axis.xyz)) * ${f(W.carries)};
  let drag = exp(-select(${f(W.threadDrag)}, ${f(W.armDrag)}, isArm) * seconds);
  for (var pass_index = 1u; pass_index <= min(steps, ${W.mostSteps}u); pass_index++) {
    let share = f32(pass_index) / f32(steps);
    let axis = normalize(mix(body.wasAxis.xyz, body.axis.xyz, share));
    let side = normalize(mix(body.wasSide.xyz, body.side.xyz, share));
    let over = cross(side, axis);
    let axes = mat3x3f(side, axis, over);
    let place = mix(body.wasPlace.xyz, body.place.xyz, share);
    let beat = mix(body.wasPlace.w, body.axis.w, share);
    let held = rootOf(i, strand, beat);
    var above = place + axes * held * radius;
    var heading = -axis;
    var across = normalize(axes * vec3f(held.x, 0.0, held.z) + side * 1e-4);
    knots[first] = Knot(vec4f(above, 1.0), vec4f(0.0), vec4f(across, 0.0));
    for (var k = 1u; k < KNOTS; k++) {
      let own = knots[first + k];
      let from_body = (own.at.xyz - place) / radius;
      let depth = max(-dot(from_body, axis), 0.0);
      let outward = from_body + axis * depth;
      let wound = depth * ${f(W.windTurns)} - body.look.z * ${f(W.windRate)} + body.side.w * TAU + f32(strand) * 0.35;
      let winds = (side * cos(wound) + over * sin(wound)) * ${f(W.winds)} * min(depth * 0.4, 1.0);
      let water = winds - axis * (${f(W.sinks)} + jetAt(beat, depth)) + eddy(own.at.xyz / radius + vec3f(f32(strand) * ${f(W.ownWater)}), body.look.z) * select(${f(W.threadEddies)}, ${f(W.armEddies)}, isArm) * min(depth * 0.6 + 0.1, 1.0) + outward / max(length(outward), 0.2) * select(${f(W.threadSpreads)}, ${f(W.armSpreads)} * exp(-depth * 0.5), isArm);
      let speed = mix(water * radius + drift, own.speed.xyz, drag);
      let carried = own.at.xyz + speed * seconds;
      let wanted = carried - above;
      let along = wanted / max(length(wanted), 1e-4);
      let stiff = 1.0 - exp(-select(${f(W.threadStraightens)}, ${f(W.armStraightens)}, isArm) * seconds * (1.0 + 8.0 / f32(k)));
      let turned = normalize(mix(along, heading, stiff));
      let settled = above + turned * link;
      let moved = (settled - own.at.xyz) / max(seconds, 1e-4);
      if (k > 1u) {
        knots[first + k - 1u].speed -= vec4f((settled - carried) * ${f(W.pullsBack)} / max(seconds, 1e-4), 0.0);
      }
      let quick = length(moved);
      across = normalize(across - turned * dot(across, turned));
      knots[first + k] = Knot(vec4f(settled, 1.0), vec4f(moved * min(1.0, ${f(W.fastest)} * radius / max(quick, 1e-4)), 0.0), vec4f(across, 0.0));
      above = settled;
      heading = turned;
    }
  }
}
`;
}
