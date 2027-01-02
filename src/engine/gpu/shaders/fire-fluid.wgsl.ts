/** @central Fire as a real fluid: the incompressible Navier-Stokes equations of box-fluid.wgsl.ts in the box of air round one fire. Hot gas is lighter, so its heat lifts it; the air it leaves behind closes in, and that is what makes it roll, neck and pinch off. `carry` moves the gas with the flow and keeps for each cell where it left the wood, how long ago, and how hot it still is. The veils are read at the place and time the gas was born (`carriedFire`), so a fold is never made anew: it is stretched and curled by the air until it has cooled. A limb that moves drags the air, and its flames trail behind it. */
import { FIRE_LAWS as LAW, FIRE_LAYERS, FIRE_TANK, FLAME } from '../../mappings/fire/index.ts';
import type { Vec3 } from '../../math/vec3.ts';
import { boxFluidWgsl } from './box-fluid.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const FIRE_FLUID = {
  flowLastsSeconds: 5,
  whirl: 0.5,
  fastest: 12,
  drags: 0.35,
  borders: 0.4,
  parted: [9, 7.3, 8],
  sways: 0.45,
  swaysAcross: [4.6, 5.3, 3.7],
  swaysAt: [6.3, 4.7],
  litBetween: 4,
  mixes: 0.8,
  partsAt: [6.3, 4.1],
  leastHeat: 0.55,
  stride: 0.13,
  warmsBefore: 0.01,
  blockSees: 2,
  kindledAt: 0.22,
  risesAsAge: 1,
  freshWithin: 3,
  fullBy: 1.5,
  emptyBy: 4,
} as const;

const F = FIRE_FLUID;
const T = FIRE_TANK;
const { folds, swirl } = FIRE_LAYERS;

export const fireFluidWgsl = (): string => `
struct Source {
  root: vec4f,
  tip: vec4f,
  moves: vec4f,
}

struct Air {
  slips: vec4f,
  made: vec4f,
  shown: vec4f,
  sources: array<Source, ${T.sources}>,
}

@group(0) @binding(0) var<storage, read> air: Air;
@group(0) @binding(7) var gasNow: texture_3d<f32>;

fn slipstreamAt(place: vec3f) -> vec3f {
  return air.slips.xyz;
}

${boxFluidWgsl({ ...T, ...F })}
fn nearSource(source: Source, place: vec3f) -> f32 {
  let line = source.tip.xyz - source.root.xyz;
  let along = clamp(dot(place - source.root.xyz, line) / max(dot(line, line), 1e-6), 0.0, 1.0);
  return 1.0 - smoothstep(0.55, 1.0, distance(place, source.root.xyz + line * along) / source.root.w);
}

fn parted(place: vec3f, own: f32) -> f32 {
  let time = air.slips.w * air.made.w;
  let waves = sin(place.x * ${f(F.parted[0])} + own * 40.0 + sin(time * ${f(F.partsAt[1])}) * 1.3) * sin(place.z * ${f(F.parted[1])} + place.y * ${f(F.parted[2])} + own * 17.0 + time * ${f(F.partsAt[0])});
  let ring = 1.0 + ${f(LAW.swings / 2)} * sin(time * ${f(2 * Math.PI)});
  return ring * mix(${f(F.leastHeat)}, 1.0, smoothstep(-0.5, 0.6, waves));
}

fn swayed(place: vec3f) -> vec3f {
  let time = air.slips.w * air.made.w;
  let across = ${vec3(F.swaysAcross)};
  return vec3f(sin(place.z * across.x + place.y * across.z - time * ${f(F.swaysAt[0])}), 0.0, sin(place.x * across.y + place.y * across.z * 0.8 - time * ${f(F.swaysAt[1])})) * ${f(F.sways)};
}

fn withinWalls(place: vec3f) -> f32 {
  let room = min(place - LEAST, LEAST + CELL * vec3f(GRID) - place);
  return smoothstep(0.0, ${f(F.borders)}, min(room.x, min(room.y, room.z)));
}

@compute @workgroup_size(4, 4, 4)
fn push(@builtin(global_invocation_id) id: vec3u) {
  let cell = vec3i(id);
  let place = placeOf(cell);
  let heat = min(textureLoad(gasNow, cell, 0).w, 1.0);
  var flow = flowAt(cell) + (whirlForce(cell) + (vec3f(0.0, 1.0, 0.0) + swayed(place)) * heat * air.made.x) * SECONDS;
  for (var nth = 0; nth < i32(air.made.z); nth++) {
    let source = air.sources[nth];
    flow = mix(flow, source.moves.xyz, nearSource(source, place) * ${f(F.drags)} * min(dot(source.moves.xyz, source.moves.xyz) * 4.0, 1.0));
  }
  textureStore(flowOut, cell, vec4f(heldBack(flow) * mix(0.9, 1.0, withinWalls(place)), 0.0));
}

@compute @workgroup_size(4, 4, 4)
fn carry(@builtin(global_invocation_id) id: vec3u) {
  let cell = vec3i(id);
  let place = placeOf(cell);
  let drift = (flowAt(cell) + slipstreamAt(place)) * SECONDS;
  let came = textureSampleLevel(otherIn, gridSampler, cameFrom(cell, flowAt(cell)), 0.0);
  let mixed = max(length(drift.xz) - SECONDS * 0.6, 0.0) * ${f(F.mixes)};
  var heat = max(came.w - air.made.y - mixed, 0.0) * withinWalls(place);
  let share = 1.0 / max(came.w, 1e-3);
  var age = came.z * share + SECONDS;
  var left = came.xy * share;
  for (var part = ${F.litBetween - 1}; part >= 0; part--) {
    let ago = f32(part) / ${f(F.litBetween)};
    for (var nth = 0; nth < i32(air.made.z); nth++) {
      let source = air.sources[nth];
      let passed = place - (drift - source.moves.xyz * SECONDS) * ago;
      let near = nearSource(source, passed);
      if (near <= 0.0) {
        continue;
      }
      heat = max(heat, near * source.tip.w * parted(passed, source.moves.w));
      age = mix(age, ago * SECONDS, pow(near, ${f(F.freshWithin)}));
      left = mix(left, passed.xz, near);
    }
  }
  textureStore(flowOut, cell, vec4f(vec3f(left, age) * heat, heat));
}

@compute @workgroup_size(4, 4, 4)
fn show(@builtin(global_invocation_id) id: vec3u) {
  let cell = vec3i(id);
  let before = textureSampleLevel(otherIn, gridSampler, shareOf(placeOf(cell) + air.shown.xyz), 0.0);
  textureStore(flowOut, cell, mix(before, textureLoad(gasNow, cell, 0), air.shown.w));
}

@compute @workgroup_size(1, 1, 1)
fn hollow(@builtin(global_invocation_id) block: vec3u) {
  let first = vec3i(block) * ${FIRE_BLOCK} - ${F.blockSees};
  let last = first + ${FIRE_BLOCK + 2 * F.blockSees};
  var hottest = 0.0;
  for (var z = first.z; z < last.z; z++) {
    for (var y = first.y; y < last.y; y++) {
      for (var x = first.x; x < last.x; x++) {
        hottest = max(hottest, otherAt(vec3i(x, y, z)).w);
      }
    }
  }
  textureStore(flowOut, block, vec4f(hottest));
}
`;

export const FIRE_BLOCK = 4;
export const fireBlocks = T.grid.map((cells) => cells / FIRE_BLOCK) as unknown as Vec3;

export const TANK_FLOATS = 20;

export const TANK_FIRE_WGSL = `
struct Tank {
  origin: vec4f,
  along: vec4f,
  rises: vec4f,
  aside: vec4f,
  made: vec4f,
}

@group(2) @binding(1) var tankGas: texture_3d<f32>;
@group(2) @binding(3) var tankSampler: sampler;
@group(2) @binding(4) var<uniform> tank: Tank;
@group(2) @binding(5) var tankBlocks: texture_3d<f32>;

const TANK_BLOCKS = ${vec3(fireBlocks)};
const TANK_LEAST = ${vec3(T.least)};
const TANK_WIDE = ${vec3(T.most.map((most, axis) => most - T.least[axis]!))};

fn carriedShare() -> f32 {
  return tank.aside.w;
}

fn inTank(way: vec3f) -> vec3f {
  return vec3f(dot(way, tank.along.xyz), dot(way, tank.rises.xyz), dot(way, tank.aside.xyz)) / tank.origin.w;
}

fn toNextBlock(place: vec3f) -> f32 {
  let slope = inTank(fireWay) / TANK_WIDE * TANK_BLOCKS;
  let steep = select(vec3f(-1.0), vec3f(1.0), slope >= vec3f(0.0)) * max(abs(slope), vec3f(1e-5));
  let leaves = (floor(place) + step(vec3f(0.0), steep) - place) / steep;
  let stride = tank.origin.w * ${f(F.stride)};
  return stride * max(floor(min(leaves.x, min(leaves.y, leaves.z)) / (stride * ${f(FLAME.trusts)})), 1.0);
}

fn carriedFire(at: vec3f) -> InFire {
  let share = (inTank(at - tank.origin.xyz) - TANK_LEAST) / TANK_WIDE;
  if (any(share <= vec3f(0.0)) || any(share >= vec3f(1.0))) {
    return InFire(-9.0, 1.0, 0.0, 1.0);
  }
  let block = share * TANK_BLOCKS;
  if (textureLoad(tankBlocks, vec3i(block), 0).x < ${f(F.warmsBefore)}) {
    return InFire(-9.0, 1.0, toNextBlock(block), 1.0);
  }
  let gas = textureSampleLevel(tankGas, tankSampler, share, 0.0);
  let over = gas.w - ${f(F.kindledAt)};
  let full = min(over, 1.0) * select(${f(F.emptyBy)}, ${f(F.fullBy)}, over > 0.0);
  let apart = tank.origin.w * ${f(F.stride)};
  if (full < ${f(FLAME.coldBelow)}) {
    return InFire(-9.0, 1.0, apart, 1.0);
  }
  let gives = 1.0 / max(gas.w, 1e-3);
  let age = gas.z * gives;
  let high = pow(age / tank.made.x, ${f(F.risesAsAge)});
  let born = (tank.rises.w - age) * tank.made.y;
  let fold = flameNoise4(vec3f(gas.x * gives * tank.made.w, -born * ${f((FLAME.cellsInPuff * folds.cells) / swirl.cells)}, gas.y * gives * tank.made.w) + tank.made.z, ${f(folds.smooth)}).w;
  return InFire(full, clamp(high, 0.0, 1.0), apart, fold);
}

fn carriedSpan(eye: vec3f, way: vec3f) -> FireSpan {
  let stands = inTank(eye - tank.origin.xyz) - TANK_LEAST;
  let raw = inTank(way);
  let slope = select(vec3f(-1.0), vec3f(1.0), raw >= vec3f(0.0)) * max(abs(raw), vec3f(1e-6));
  let one = -stands / slope;
  let other = (TANK_WIDE - stands) / slope;
  let near = min(one, other);
  let far = max(one, other);
  return FireSpan(max(near.x, max(near.y, near.z)), min(far.x, min(far.y, far.z)));
}
`;
