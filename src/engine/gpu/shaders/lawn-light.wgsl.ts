/** @central The light and the air of the lawns that grow on carved ground: the rift with its rim and its deep halls, the first cave behind it, and the open courts of the sanctuaries, whose pale walls throw light back on it. Each is a `Weather` for the meadow's own grass (grass-soils.wgsl.ts), and the flowers among that grass stand in the very same light. A lawn gives two readings for a spot of its ground, from what its sods know of it: `lawnDay`, how much of the open day comes there, and `lawnGlow`, the light it has without any day, of glowing moss and of what falls in at the mouth. On the rim the rift hands over to the sun, the sky and the moon of the open meadow. */
import { CAVE_MEADOW } from '../../world/cave/cave-turf.ts';
import { GORGE } from '../../world/roots/gorge.ts';
import { turfNightWgsl } from '../../world/silk.ts';
import { CAVE_LAWN, glowOnGrass } from './cave-wall.wgsl.ts';
import { OPEN_LAND, SOD_KNOWN, type Weather } from './grass-soils.wgsl.ts';
import { BY_THE_SALT_WGSL, NO_SALT_WGSL, ROOTS_LOOK, rootsCommonWgsl } from './roots.wgsl.ts';
import { standaloneWgsl } from './standalone.wgsl.ts';
import { f, vec3 } from './wgsl-values.ts';

export const LAWN_LIGHT = { gorge: 2, fromAbove: [0.42, 0.31, 0.24], plainOver: [14, 8] } as const;

export const COURT_BOUNCE = 2.4;

export const CAVE_SKY = 'mistToward(normalize(vec3f(0.1, 0.35, 0.9))) * 1.15';

const L = LAWN_LIGHT;
const UP = 'vec3f(0.0, 1.0, 0.0)';
const mossOver = (spot: string): string => `mossRound(${spot}, ${UP}).baked.g`;
const glowOfMoss = (light: string): string => glowOnGrass(`lightOnGrass(vec3f(${light}), 1.0).g`);

const DAY_UNDERGROUND_WGSL = `
fn dayUnderground(seen: f32) -> f32 {
  return min(sqrt(seen) * ${f(ROOTS_LOOK.underground.day)}, 1.0);
}
`;

export const RIFT_LAWN_WGSL = `
${rootsCommonWgsl(BY_THE_SALT_WGSL)}
${DAY_UNDERGROUND_WGSL}
fn lawnDay(local: vec3f, known: f32) -> f32 {
  return smoothstep(${ROOTS_LOOK.carved.rises.map(f).join(', ')}, local.y) * (1.0 - farShare(local));
}

fn lawnGlow(local: vec3f, known: f32) -> vec3f {
  let byDoor = fromMouth(local);
  let deep = deepLit(local, ${UP}, 1.0, UNSHADED) * deepShare(local);
  return ${glowOfMoss(mossOver('byDoor'))} + mix(deep, ${CAVE_SKY} * dayUnderground(mouthDay(byDoor, ${UP})), byMouth(byDoor));
}
`;

export const CAVE_LAWN_WGSL = `
${rootsCommonWgsl(NO_SALT_WGSL)}
${DAY_UNDERGROUND_WGSL}
fn lawnDay(local: vec3f, known: f32) -> f32 {
  return dayUnderground(fract(known));
}

fn lawnGlow(local: vec3f, known: f32) -> vec3f {
  return ${glowOfMoss(`mix(${mossOver('local')}, floor(known) / ${f(CAVE_MEADOW.shades)}, sownShare(local.z))`)};
}
`;

const besideTheWorld = (wgsl: string): string => wgsl.replaceAll('@group(0)', '@group(2)');

const AIR_ON_LAWN_WGSL = `
fn airOnLawn(root: vec3f) -> vec3f {
  return rootsTurned(rootsWind(rootsLocal(root)));
}
`;

export const RIFT_WEATHER: Weather = {
  known: SOD_KNOWN,
  light: standaloneWgsl('lawn', ['airOnLawn', 'sunOnLawn', 'skyOnLawn', 'plainAt'], besideTheWorld(`${RIFT_LAWN_WGSL}${AIR_ON_LAWN_WGSL}
fn plainAt(root: vec3f) -> f32 {
  return smoothstep(${f(GORGE.rim - L.plainOver[0])}, ${f(GORGE.rim - L.plainOver[1])}, length(root) - roots.up.w);
}

fn sunOnLawn(world: vec3f, known: f32) -> vec3f {
  return roots.sunlight.rgb * sunAt(rootsLocal(world)) * known * known;
}

fn skyOnLawn(root: vec3f, ground: vec3f, known: f32) -> vec3f {
  let local = rootsLocal(root);
  let n = rootsWay(ground);
  let above = ${vec3([...L.fromAbove])} * max(n.y, 0.0) * known * roots.across.w;
  let open = roots.skyFill.rgb * (0.5 + 0.5 * n.y) * skyOver(local) * known;
  let gorge = (litByMist(n, known) + above + open) * skyLeft(local) * ${f(L.gorge)};
  return mix(lawnGlow(local, known) * ${f(CAVE_LAWN.shines)}, gorge, lawnDay(local, known)) + lampsOn(local, n, ${f(ROOTS_LOOK.lamps.onGrass)}) * ${f(L.gorge)};
}
`)),
  air: 'airOnLawn(root)',
  sunned: 'sunOnLawn(world, standsInSun(blade)) * bodiesShadow(world, frame.sun.xyz)',
  sky: 'mix(skyOnLawn(root, blade.ground.xyz, standsInSun(blade)), skyOver(root, blade.ground.xyz), plainAt(root))',
  moonUp: `${turfNightWgsl('in.ground')} * in.plain`,
  more: { carried: '\n  @location(11) @interpolate(flat) plain: f32,', worked: '\n  out.plain = plainAt(root);', seen: '' },
};

export const COURT_WEATHER: Weather = { ...OPEN_LAND.weather, sky: `skyOver(root, blade.ground.xyz) * ${f(COURT_BOUNCE)}` };

export const CAVE_WEATHER: Weather = {
  known: SOD_KNOWN,
  light: standaloneWgsl('lawn', ['airOnLawn', 'skyOnLawn'], besideTheWorld(`${CAVE_LAWN_WGSL}${AIR_ON_LAWN_WGSL}
fn skyOnLawn(root: vec3f, known: f32) -> vec3f {
  let local = rootsLocal(root);
  return (${CAVE_SKY} * lawnDay(local, known) + lawnGlow(local, known)) * ${f(CAVE_LAWN.shines)};
}
`)),
  air: 'airOnLawn(root)',
  sunned: 'vec3f(0.0)',
  sky: 'skyOnLawn(root, standsInSun(blade))',
  moonUp: '0.0',
  more: { carried: '', worked: '', seen: '' },
};
