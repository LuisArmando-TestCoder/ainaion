/** @central The best place to watch the evening that is falling now, somewhere along the line where the sun is setting: on open ground above a valley whose floor can be seen, facing the setting sun, with trees beyond for it to sink behind. The planet curves away, so what lies ahead counts only if it rises above everything nearer. EVENING_VIEW holds what such a place needs. */
import { add, anyPerpendicular, cross, dot, normalize, scale, type Vec3 } from '../math/vec3.ts';
import { FOREST, groveAt } from './forest.ts';
import { biomeOnGround } from './ground-kind.ts';
import { smoothstep } from './noise.ts';
import { surfaceRadius, type Planet } from './planet.ts';
import { DAY_SECONDS, sunDirection } from './sky.ts';
import { PLANET, TERRAIN } from './terrain-params.ts';

export const EVENING_VIEW = {
  sunHeights: [0.1, 0.13, 0.16],
  places: 260,
  looksAgainSeconds: 12,
  looksMetres: 104,
  stepMetres: 8,
  eyeMetres: 2.4,
  valleyDrops: 4,
  woodFrom: 40,
  canopyMetres: 6,
  openMetres: 24,
  crowded: 0.3,
  leastSnow: 0.05,
  aboveSea: 2,
  woodMatters: 2,
  grassMatters: 5,
} as const;

export interface EveningView {
  readonly at: Vec3;
  readonly toward: Vec3;
}

const STEPS = Array.from({ length: Math.floor(EVENING_VIEW.looksMetres / EVENING_VIEW.stepMetres) }, (_, step) => (step + 1) * EVENING_VIEW.stepMetres);

const ahead = (up: Vec3, toward: Vec3, metres: number): Vec3 => normalize(add(scale(up, Math.cos(metres / PLANET.radius)), scale(toward, Math.sin(metres / PLANET.radius))));

function worthOf(planet: Planet, up: Vec3, sun: Vec3): { readonly worth: number; readonly toward: Vec3 } | undefined {
  const woodAt = (direction: Vec3): number => groveAt(direction, planet.seed) * smoothstep(0, FOREST.greenest, biomeOnGround(planet, direction).meadow);
  const here = surfaceRadius(planet, up);
  if (here < PLANET.radius + TERRAIN.seaLevel + EVENING_VIEW.aboveSea) return undefined;
  if (woodAt(up) > EVENING_VIEW.crowded || biomeOnGround(planet, up).snow > EVENING_VIEW.leastSnow) return undefined;
  const toward = normalize(add(sun, scale(up, -dot(sun, up))));
  const eye = here + EVENING_VIEW.eyeMetres;
  const riseTo = (metres: number, radius: number): number => {
    const turn = metres / PLANET.radius;
    return (radius * Math.cos(turn) - eye) / (radius * Math.sin(turn));
  };
  let highest = Number.NEGATIVE_INFINITY;
  let worth = EVENING_VIEW.grassMatters * biomeOnGround(planet, up).meadow;
  for (const metres of STEPS) {
    const place = ahead(up, toward, metres);
    const radius = Math.max(surfaceRadius(planet, place), PLANET.radius + TERRAIN.seaLevel);
    const wood = woodAt(place);
    if (metres <= EVENING_VIEW.openMetres && wood > EVENING_VIEW.crowded) return undefined;
    if (radius < here - EVENING_VIEW.valleyDrops && riseTo(metres, radius) > highest) worth += 1;
    if (metres >= EVENING_VIEW.woodFrom && riseTo(metres, radius + EVENING_VIEW.canopyMetres) > highest) worth += EVENING_VIEW.woodMatters * wood;
    highest = Math.max(highest, riseTo(metres, radius));
  }
  return { worth, toward };
}

function eveningLine(seconds: number): readonly Vec3[] {
  const sun = sunDirection(seconds);
  const across = normalize(anyPerpendicular(sun));
  const over = cross(sun, across);
  const later = sunDirection(seconds + 1);
  const { places, sunHeights } = EVENING_VIEW;
  return sunHeights
    .flatMap((height) => Array.from({ length: places }, (_, place) => {
      const turn = (2 * Math.PI * place) / places;
      const level = add(scale(across, Math.cos(turn)), scale(over, Math.sin(turn)));
      return add(scale(sun, height), scale(level, Math.sqrt(1 - height * height)));
    }))
    .filter((up) => dot(up, later) < dot(up, sun));
}

export function eveningViewAt(planet: Planet, seconds: number, isFree: (direction: Vec3) => boolean): EveningView | undefined {
  const sun = sunDirection(seconds);
  let best: { readonly view: EveningView; readonly worth: number } | undefined;
  for (const at of eveningLine(seconds)) {
    const found = worthOf(planet, at, sun);
    if (found && found.worth > (best?.worth ?? 0) && isFree(at)) best = { view: { at, toward: found.toward }, worth: found.worth };
  }
  return best?.view;
}

export function nextEveningView(planet: Planet, seconds: number, isFree: (direction: Vec3) => boolean): (EveningView & { readonly seconds: number }) | undefined {
  for (let later = 0; later < DAY_SECONDS; later += EVENING_VIEW.looksAgainSeconds) {
    const view = eveningViewAt(planet, seconds + later, isFree);
    if (view) return { ...view, seconds: seconds + later };
  }
  return undefined;
}
