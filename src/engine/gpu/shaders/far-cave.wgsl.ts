/** @central The light of the far caves. Nothing there is lit by the great cave: the tree of light shines blue into its hall, the glowworms lay a faint teal over the gallery, a lamp burns in the small temple, moss breathes a little light of its own, and the day comes down the doline and in through the arch at the top of the slope. deepLit and deepShine choose between these and the holes of the great cave, softly at the gate, so stone, grass, water, motes and mist all ask one question. It needs the light of the great cave and the grain and uniforms of the roots around it. */
import { CHIMNEY, DOLINE, STONE_BOAT } from '../../world/roots/far-cave.ts';
import { FAR_TEMPLE } from '../../world/roots/far-temple.ts';
import { FAR_ZONE } from '../../world/roots/far-zone.ts';
import { GORGE } from '../../world/roots/gorge.ts';
import { LIGHT_TREE } from '../../world/roots/light-tree.ts';
import { f, vec3 } from './wgsl-values.ts';

export const FAR_CAVE_LOOK = {
  tree: { colour: [0.13, 0.62, 1], gain: 10, wide: 17, wraps: 0.3, clearTo: 62, hides: 34 },
  lamp: { colour: [1, 0.5, 0.16], gain: 5, wide: 3.4, hides: 26 },
  worms: { colour: [0.05, 0.5, 0.52], gain: 0.2, within: { x: [-262, -300], z: [48, 90] }, below: 0.35 },
  chimney: { gain: 13, wide: 34, wraps: 0.25, clearTo: 95, hides: 34, leans: [0.16, -0.12], pillar: [9, 0.05], beam: 3, glow: 1.1, hue: [0.62, 0.95, 1] },
  boat: { river: { aside: 15, level: -244, colour: [0.1, 0.72, 0.8], gain: 8, wide: 15, clearTo: 40, hides: 9 }, bow: { ahead: 28, level: -234, colour: [1, 0.55, 0.2], gain: 7, wide: 5, clearTo: 14, hides: 11 }, wraps: 0.15 },
  shadow: { tree: 0.1, sky: 0.14 },
  mossPatches: 0.42,
  green: { from: [180, 380], grown: [0.42, 0.62], gain: 1.5, sunny: [1.15, 1.1, 0.5] },
  moss: { colour: [0.05, 0.16, 0.13], gain: 0.08 },
  day: { gain: 8, wraps: 0.2, bounce: 0.3, hides: 100, arch: { at: [DOLINE.at[0], -46, 402], wide: 60, gain: 13, hides: 190 } },
  mist: { boat: 0.05, tree: 0.24, treeWide: 19, lamp: 0.16, worms: 0.16, moss: 0.03, day: 0.55, arch: 0.8, thick: [1, 0.36], sun: 0.022 },
} as const;

const L = FAR_CAVE_LOOK;
const { halls, west } = FAR_ZONE;
const range = ([from, to]: readonly [number, number]): string => `${f(from)}, ${f(to)}`;
const TREE_HEART = [LIGHT_TREE.at[0], LIGHT_TREE.foot + LIGHT_TREE.heart, LIGHT_TREE.at[1]] as const;
const besideBoat = (ahead: number, aside: number, level: number): readonly [number, number, number] => {
  const { at, ahead: [x, z] } = STONE_BOAT;
  return [at[0] + x * ahead - z * aside, level, at[1] + z * ahead + x * aside];
};
const RIVER_GLOW = besideBoat(0, L.boat.river.aside, L.boat.river.level);
const BOW_LAMP = besideBoat(L.boat.bow.ahead, 0, L.boat.bow.level);
const boatLight = (at: readonly [number, number, number], { colour, gain, wide, clearTo, hides }: typeof L.boat.river | typeof L.boat.bow, where: string): string =>
  `${vec3([...colour])} * ${f(gain)} * shineFrom(${vec3([...at])}, ${where}, ${f(wide)}, ${f(clearTo)}, ${f(hides)})`;
const LIP = GORGE.rim - 2;

export const FAR_CAVE_WGSL = `
struct LightSeen {
  tree: f32,
  sky: f32,
}

const UNSHADED = LightSeen(1.0, 1.0);

fn farShare(local: vec3f) -> f32 {
  let isUnderLid = step(local.y, select(${f(halls.lids.east)}, ${f(halls.lids.west)}, local.x < ${f(halls.lids.parts)}));
  let inHalls = isUnderLid * step(${f(halls.x[0])}, local.x) * step(local.x, ${f(halls.x[1])}) * step(${f(halls.from)}, local.z) * (1.0 - smoothstep(${range(halls.gate)}, local.z));
  let inWest = step(${f(west.x[0])}, local.x) * step(local.x, ${f(west.x[1])}) * step(${f(west.z[0])}, local.z) * step(local.z, ${f(west.z[1])}) * (1.0 - smoothstep(${range(west.opens)}, local.y));
  return max(inHalls, inWest);
}

fn sunInDoline(local: vec3f) -> f32 {
  let sun = roots.sunWay.xyz;
  if (local.x > ${f(west.x[1])} || local.y < ${f(DOLINE.foot - 50)} || local.z < 280.0 || sun.y <= 0.0) {
    return 0.0;
  }
  let lean = sun.xz / max(sun.y, 0.05);
  let middle = ${`vec2f(${f(DOLINE.at[0])}, ${f(DOLINE.at[1])})`};
  let atLip = local.xz + lean * max(${f(LIP)} - local.y, 0.0) - middle;
  let throughLip = 1.0 - smoothstep(${f(DOLINE.radius - 6)}, ${f(DOLINE.radius + 8)}, length(atLip));
  let toArch = max(${f(DOLINE.at[1] - DOLINE.radius + 6)} - local.z, 0.0);
  let underArch = select(1.0 - smoothstep(-52.0, -40.0, local.y + toArch / max(lean.y, 1e-3)), 1.0, toArch <= 0.0);
  return throughLip * underArch;
}

fn wormShare(local: vec3f) -> f32 {
  return smoothstep(${range(L.worms.within.x)}, local.x) * (1.0 - smoothstep(${range(L.worms.within.z)}, local.z));
}

fn shineFrom(heart: vec3f, local: vec3f, wide: f32, clearTo: f32, hides: f32) -> f32 {
  let far = distance(heart, local);
  return wide * wide / (far * far + wide * wide) * exp(-max(far - clearTo, 0.0) / hides);
}

fn facingTo(heart: vec3f, local: vec3f, n: vec3f, wraps: f32) -> f32 {
  return max(dot(n, normalize(heart - local)) * (1.0 - wraps) + wraps, 0.0);
}

fn treeBreath() -> f32 {
  return 1.0 + 0.06 * sin(frame.camera.w * 0.7) + 0.03 * sin(frame.camera.w * 1.9 + 1.0);
}

fn dolineSees(local: vec3f) -> f32 {
  return smoothstep(${f(DOLINE.at[1] - DOLINE.radius - 26)}, ${f(DOLINE.at[1] - DOLINE.radius + 16)}, local.z) * step(local.x, ${f(west.x[1])});
}

fn chimneyDay() -> vec3f {
  return greatDay() * ${vec3([...L.chimney.hue])};
}

fn farThick(p: vec3f) -> f32 {
  return mix(${f(L.mist.thick[0])}, ${f(L.mist.thick[1])}, step(p.x, ${f(west.x[1])}) * smoothstep(120.0, 300.0, p.z));
}

fn greenInWest(local: vec3f, n: vec3f) -> f32 {
  let inDay = step(local.x, ${f(west.x[1])}) * smoothstep(${L.green.from.map(f).join(', ')}, local.z) * farShare(local);
  let hangs = grittyAt(local * vec3f(0.035, 0.009, 0.035) + 0.2) * 0.75 + grittyAt(local * vec3f(0.11, 0.03, 0.11)) * 0.4;
  return inDay * smoothstep(${L.green.grown.map(f).join(', ')}, hangs + 0.45 * n.y);
}

fn chimneyPillar(p: vec3f, ragged: f32) -> f32 {
  let down = max(${f(CHIMNEY.foot)} - p.y, 0.0);
  let heart = ${`vec2f(${f(CHIMNEY.at[0])}, ${f(CHIMNEY.at[1])})`} + ${`vec2f(${f(L.chimney.leans[0])}, ${f(L.chimney.leans[1])})`} * down;
  return 1.0 - smoothstep(0.5, 1.15, length(p.xz - heart) / (${f(L.chimney.pillar[0])} + ${f(L.chimney.pillar[1])} * down) + ragged);
}

fn farLit(local: vec3f, n: vec3f, open: f32, seen: LightSeen) -> vec3f {
  let skySeen = mix(${f(L.shadow.sky)}, 1.0, seen.sky);
  let tree = ${vec3([...TREE_HEART])};
  let lamp = ${vec3([...FAR_TEMPLE.lamp])};
  var light = ${vec3([...L.tree.colour])} * ${f(L.tree.gain)} * treeBreath() * shineFrom(tree, local, ${f(L.tree.wide)}, ${f(L.tree.clearTo)}, ${f(L.tree.hides)}) * facingTo(tree, local, n, ${f(L.tree.wraps)}) * mix(0.3, 1.0, open) * mix(${f(L.shadow.tree)}, 1.0, seen.tree);
  light += ${vec3([...L.lamp.colour])} * ${f(L.lamp.gain)} * shineFrom(lamp, local, ${f(L.lamp.wide)}, 14.0, ${f(L.lamp.hides)}) * facingTo(lamp, local, n, 0.2);
  light += (${boatLight(RIVER_GLOW, L.boat.river, 'local')} * facingTo(${vec3([...RIVER_GLOW])}, local, n, ${f(L.boat.wraps)}) + ${boatLight(BOW_LAMP, L.boat.bow, 'local')} * facingTo(${vec3([...BOW_LAMP])}, local, n, ${f(L.boat.wraps)})) * mix(0.3, 1.0, open);
  light += ${vec3([...L.worms.colour])} * ${f(L.worms.gain)} * wormShare(local) * mix(${f(L.worms.below)}, 1.0, 0.5 + 0.5 * n.y) * open;
  light += ${vec3([...L.moss.colour])} * ${f(L.moss.gain)} * (0.6 + 0.4 * n.y) * (0.3 + 0.7 * open);
  let chimney = ${vec3([CHIMNEY.at[0], CHIMNEY.foot, CHIMNEY.at[1]])};
  light += chimneyDay() * ${f(L.chimney.gain)} * shineFrom(chimney, local, ${f(L.chimney.wide)}, ${f(L.chimney.clearTo)}, ${f(L.chimney.hides)}) * (facingTo(chimney, local, n, ${f(L.chimney.wraps)}) * (0.35 + 1.3 * chimneyPillar(local, 0.0)) * skySeen + 0.12) * mix(0.4, 1.0, open);
  if (local.x > ${f(west.x[1])} || local.z < 0.0) {
    return light;
  }
  let inside = dolineSees(local);
  let sky = vec3f(${f(DOLINE.at[0])}, ${f(LIP)}, ${f(DOLINE.at[1])});
  let sees = shineFrom(sky, local, ${f(DOLINE.radius)}, 400.0, 100.0) * inside;
  let arch = ${vec3([...L.day.arch.at])};
  let entering = shineFrom(arch, local, ${f(L.day.arch.wide)}, 20.0, ${f(L.day.arch.hides)}) * (1.0 - inside);
  let day = ${f(L.day.gain)} * sees * (facingTo(sky, local, n, ${f(L.day.wraps)}) * mix(0.45, 1.0, open) * skySeen + ${f(L.day.bounce)} * open) + ${f(L.day.arch.gain)} * entering * facingTo(arch, local, n, 0.35) * mix(0.4, 1.0, open) * skySeen;
  return light + greatDay() * day + roots.sunlight.rgb * max(dot(n, roots.sunWay.xyz), 0.0) * sunInDoline(local) * sunPierces(rootsWorld(local + n * 0.5)) * open;
}

fn farShine(p: vec3f, wisp: f32) -> vec3f {
  let tree = ${vec3([...TREE_HEART])};
  let day = ${f(L.mist.day)} * shineFrom(vec3f(${f(DOLINE.at[0])}, ${f(LIP)}, ${f(DOLINE.at[1])}), p, ${f(DOLINE.radius * 1.6)}, 400.0, 100.0) * dolineSees(p) + ${f(L.mist.arch)} * shineFrom(${vec3([...L.day.arch.at])}, p, ${f(L.day.arch.wide)}, 10.0, ${f(L.day.arch.hides * 0.6)}) * step(p.x, ${f(west.x[1])});
  return ${vec3([...L.tree.colour])} * ${f(L.mist.tree * L.tree.gain)} * treeBreath() * shineFrom(tree, p, ${f(L.mist.treeWide)}, ${f(L.tree.clearTo)}, ${f(L.tree.hides)})
    + ${vec3([...L.lamp.colour])} * ${f(L.mist.lamp * L.lamp.gain)} * shineFrom(${vec3([...FAR_TEMPLE.lamp])}, p, ${f(L.lamp.wide * 1.5)}, 10.0, ${f(L.lamp.hides)})
    + ${f(L.mist.boat)} * (${boatLight(BOW_LAMP, L.boat.bow, 'p')} + ${boatLight(RIVER_GLOW, L.boat.river, 'p')})
    + chimneyDay() * 0.42 * (${f(L.chimney.beam)} * chimneyPillar(p, (wisp - 0.5) * 0.5) * step(p.x, -120.0) + ${f(L.chimney.glow)} * shineFrom(${vec3([CHIMNEY.at[0], CHIMNEY.foot, CHIMNEY.at[1]])}, p, 34.0, ${f(L.chimney.clearTo)}, ${f(L.chimney.hides)}))
    + ${vec3([...L.worms.colour])} * ${f(L.mist.worms)} * wormShare(p)
    + ${vec3([...L.moss.colour])} * ${f(L.mist.moss)} * (0.5 + wisp)
    + greatDay() * 0.42 * day + roots.sunlight.rgb * ${f(L.mist.sun)} * sunInDoline(p);
}

fn deepShare(local: vec3f) -> f32 {
  return max(greatShare(local), farShare(local));
}

fn deepLit(local: vec3f, n: vec3f, open: f32, seen: LightSeen) -> vec3f {
  let far = farShare(local);
  var light = vec3f(0.0);
  if (far < 1.0) {
    light = greatLit(local, n, open, mix(${f(L.shadow.sky)}, 1.0, seen.sky)) * (1.0 - far);
  }
  if (far > 0.0) {
    light += farLit(local, n, open, seen) * far;
  }
  return light;
}
`;
