/** @central The shade an airship throws over a whole planet. The hull is taken for the ellipsoid it fills and the ring of its tail for a ring, so any point under any sun is answered by a few sums and no picture of depth is needed, however far the shade falls. It is hooked into the one light every shader asks for, `sunLightAt`, so land, woods, water, clouds, mist and bodies all go dark together; what stands inside the hull keeps the share its shell lets through. The edge softens with the way the shade has fallen, as the disc of a real sun makes it. `sunPastAirship` answers the same for whoever lights a whole place by one number. */
import { smoothstep } from '../../math/smoothstep.ts';
import { add, dot, length, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { f, vec3 } from '../../math/wgsl-values.ts';
import { type Airship, ashore, axisAt } from './airship-frame.ts';

export const AIRSHIP_SHADE = { leaves: 0.05, within: 0.55, softens: 0.00009, fills: 0.93, sinks: 6 } as const;

export const OPEN_TO_THE_SUN_WGSL = `
fn airshipLeaves(p: vec3f, sun: vec3f) -> f32 {
  return 1.0;
}
`;

export function sunPastAirship(ship: Airship, at: Vec3, sun: Vec3): number {
  const { wish: { hull }, up, ahead, aside } = ship;
  const away = sub(at, ashore(ship, [(hull.nose + hull.tail) / 2, -AIRSHIP_SHADE.sinks, 0]));
  const long = ((hull.nose - hull.tail) / 2) * AIRSHIP_SHADE.fills;
  const sized = (way: Vec3): Vec3 => [dot(way, ahead) / long, dot(way, up) / hull.over, dot(way, aside) / hull.aside];
  const [from, toward] = [sized(away), sized(sun)];
  const nearest = Math.max(-dot(from, toward) / dot(toward, toward), 0);
  const soft = 0.01 + AIRSHIP_SHADE.softens * Math.max(-dot(away, sun), 0);
  const past = smoothstep(1 - soft, 1 + soft, length(add(from, scale(toward, nearest))));
  return AIRSHIP_SHADE.leaves + (1 - AIRSHIP_SHADE.leaves) * past;
}

export function airshipShadeWgsl(ship: Airship): string {
  const { wish: { hull, tail: { loop } }, up, ahead, aside } = ship;
  const long = ((hull.nose - hull.tail) / 2) * AIRSHIP_SHADE.fills;
  const foot = ashore(ship, [(hull.nose + hull.tail) / 2, -AIRSHIP_SHADE.sinks, 0]);
  const ring = ashore(ship, [loop.at, axisAt(ship.wish, hull.tail) + loop.over, 0]);
  return `
fn hullLeaves(p: vec3f, sun: vec3f) -> f32 {
  let away = p - ${vec3([...foot])};
  let along = dot(away, sun);
  let beside = dot(away, away) - along * along;
  if (along > ${f(long)} || beside > ${f(long * long)}) {
    return 1.0;
  }
  let size = vec3f(${f(long)}, ${f(hull.over)}, ${f(hull.aside)});
  let o = vec3f(dot(away, ${vec3([...ahead])}), dot(away, ${vec3([...up])}), dot(away, ${vec3([...aside])})) / size;
  let w = vec3f(dot(sun, ${vec3([...ahead])}), dot(sun, ${vec3([...up])}), dot(sun, ${vec3([...aside])})) / size;
  let within = length(o);
  if (within < 1.02) {
    return mix(${f(AIRSHIP_SHADE.within)}, 1.0, smoothstep(0.93, 1.02, within));
  }
  let soft = 0.01 + ${f(AIRSHIP_SHADE.softens)} * max(-along, 0.0);
  let nearest = max(-dot(o, w) / dot(w, w), 0.0);
  return mix(${f(AIRSHIP_SHADE.leaves)}, 1.0, smoothstep(1.0 - soft, 1.0 + soft, length(o + w * nearest)));
}

fn tailLeaves(p: vec3f, sun: vec3f) -> f32 {
  let toRing = p - ${vec3([...ring])};
  let facing = dot(sun, ${vec3([...ahead])});
  let onward = -dot(toRing, ${vec3([...ahead])}) / select(facing, 1e-3, abs(facing) < 1e-3);
  if (onward <= ${f(loop.chord)}) {
    return 1.0;
  }
  let met = toRing + sun * onward;
  let gauge = length(vec2f(dot(met, ${vec3([...up])}) / ${f(loop.tall)}, dot(met, ${vec3([...aside])}) / ${f(loop.aside)}));
  return mix(${f(AIRSHIP_SHADE.leaves)}, 1.0, smoothstep(0.05, 0.07 + 2.0 * ${f(AIRSHIP_SHADE.softens)} * onward, abs(gauge - 1.0)));
}

fn airshipLeaves(p: vec3f, sun: vec3f) -> f32 {
  return hullLeaves(p, sun) * tailLeaves(p, sun);
}
`;
}
