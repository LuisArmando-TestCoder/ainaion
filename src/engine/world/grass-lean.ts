/** @central How meadow grass answers to where it is seen from, so that no bald ground shows between its blades from any side. A blade that points at the eye shrinks to a dot and one that lies across the view hides little behind it, so both would open the ground. Blades that lean away from the eye, or are seen from straight above, keep the full silk of their comb; those that point at it rise, give way a little backwards and, seen from higher up, part to either side, each to its own; and those that lie across rise part of the way. The wind does it: where a gust passes, a blade that rose is pressed back towards its comb. A blade seen edge-on also turns its flat side a little to the eye, and one seen from above grows a little wider. `leanSeen` is the rule in numbers and GRASS_LEAN_WGSL is the same rule for the shaders; nothing in it jumps while the eye moves. `bladeSpine` is the curve of a blade of one metre that is bent so far: it rises, bows and lets its tip fall. */
import { add, cross, dot, length, scale, sub, type Vec3 } from '../math/vec3.ts';

export const GRASS_LEAN = {
  rises: 1.25,
  gustPresses: 0.3,
  risesAcross: 0.5,
  givesWay: 0.5,
  partsAside: 2.4,
  leastAside: 0.45,
  turnsFlat: 0.8,
  widerFromAbove: 0.4,
  tipsBow: 0.3,
  tipsFall: 0.42,
} as const;

const L = GRASS_LEAN;
const f = (value: number): string => value.toFixed(4);

function asideOf(own: number): number {
  return (own < 0.5 ? -1 : 1) * (L.leastAside + (1 - L.leastAside) * Math.abs(2 * own - 1));
}

export function leanSeen(bend: Vec3, toEye: Vec3, up: Vec3, wave: number, own: number): Vec3 {
  const above = dot(toEye, up);
  const level = sub(toEye, scale(up, above));
  const towards = dot(bend, level);
  const across = sub(scale(bend, dot(level, level)), scale(level, towards));
  const rises = Math.max(towards, 0) * (L.rises - L.gustPresses * wave);
  const least = 1e-3;
  const pointed = (Math.max(towards, 0) * Math.max(above, 0)) / Math.max(length(bend), least);
  const aside = scale(cross(up, bend), (asideOf(own) * L.partsAside * pointed) / Math.max(length(bend), least));
  return add(sub(add(bend, scale(across, -L.risesAcross)), scale(level, rises + L.givesWay * Math.max(above, 0))), aside);
}

export const GRASS_LEAN_WGSL = `
fn leanSeen(bend: vec3f, toEye: vec3f, up: vec3f, wave: f32, own: f32) -> vec3f {
  let above = dot(toEye, up);
  let level = toEye - up * above;
  let towards = dot(bend, level);
  let across = bend * dot(level, level) - level * towards;
  let rises = max(towards, 0.0) * (${f(L.rises)} - ${f(L.gustPresses)} * wave);
  let long = max(length(bend), 1e-3);
  let pointed = max(towards, 0.0) * max(above, 0.0) / long;
  let side = select(1.0, -1.0, own < 0.5) * mix(${f(L.leastAside)}, 1.0, abs(2.0 * own - 1.0));
  let aside = cross(up, bend) / long * (side * ${f(L.partsAside)} * pointed);
  return bend - across * ${f(L.risesAcross)} - level * (rises + ${f(L.givesWay)} * max(above, 0.0)) + aside;
}

fn bladeSpine(up: vec3f, bend: vec3f, level: f32) -> vec3f {
  let curve = level * level * mix(1.0, level, ${f(L.tipsBow)});
  let shortening = 1.0 / (1.0 + 0.5 * dot(bend, bend));
  return (up * (level - ${f(L.tipsFall)} * level * curve * min(length(bend), 1.0)) + bend * curve) * shortening;
}

fn widthSeen(toEye: vec3f, up: vec3f) -> f32 {
  return 1.0 + ${f(L.widerFromAbove)} * max(dot(toEye, up), 0.0);
}

fn flatToEye(facing: vec3f, axis: vec3f, toEye: vec3f) -> vec3f {
  let flat = normalize(cross(axis, toEye) + facing * 1e-3);
  let shown = dot(facing, flat);
  return facing + flat * select(-1.0, 1.0, shown >= 0.0) * ${f(L.turnsFlat)} * (1.0 - abs(shown));
}
`;
