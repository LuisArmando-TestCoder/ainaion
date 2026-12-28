/** @central The salt itself: a white floor that dried into many-sided plates, each edged by a low ridge of fresh crystals, as on the Salar de Uyuni. Under the film it shows faintly where one looks straight down, and on the dry shore it is bare. */
import type { PlanetRecipe } from '../../world/planet-recipe.ts';
import { hasSaltLand } from '../../world/salt-land.ts';
import { f, vec3 } from './wgsl-values.ts';

export const SALT_CRUST = {
  plateMetres: 1.7,
  jitter: 0.78,
  ridgeMetres: 0.07,
  plate: [0.74, 0.755, 0.77],
  ridge: [0.95, 0.955, 0.96],
  differs: 0.1,
  shade: 0.95,
} as const;

const C = SALT_CRUST;

const PLACE_ON_FACE_WGSL = `
fn saltPlace(direction: vec3f) -> vec2f {
  let face = dominantFace(direction);
  return vec2f(dot(direction, FACE_RIGHTS[face]), dot(direction, FACE_DOWNS[face])) / dot(direction, FACE_NORMALS[face]) * PLANET_RADIUS;
}
`;

export const SALT_SHADE_WGSL = `const SALT_SHADE = ${f(C.shade)};
`;

export const saltCrustWgsl = (recipe: Pick<PlanetRecipe, 'cover'>): string => `
${hasSaltLand(recipe) ? '' : PLACE_ON_FACE_WGSL}
${SALT_SHADE_WGSL}
fn plateMiddle(cell: vec2f) -> vec2f {
  let h = hash3(vec3i(vec2i(cell), 0), SEED + 340u);
  return cell + 0.5 + (vec2f(f32(h & 0xffffu), f32(h >> 16u)) / 65535.0 - 0.5) * ${f(C.jitter)};
}

fn saltCrust(up: vec3f, salt: f32, metresPerPixel: f32, tone: f32) -> vec3f {
  let plain = ${vec3(C.plate)};
  if (salt <= 0.0) {
    return plain;
  }
  let q = saltPlace(up) / ${f(C.plateMetres)};
  let home = floor(q);
  var nearest = vec2f(0.0);
  var closest = 9.0;
  for (var k = 0; k < 9; k++) {
    let middle = plateMiddle(home + vec2f(f32(k % 3 - 1), f32(k / 3 - 1)));
    let away = distance(middle, q);
    if (away < closest) {
      closest = away;
      nearest = middle;
    }
  }
  var edge = 9.0;
  for (var k = 0; k < 25; k++) {
    let middle = plateMiddle(floor(nearest) + vec2f(f32(k % 5 - 2), f32(k / 5 - 2)));
    let across = middle - nearest;
    if (dot(across, across) > 1e-4) {
      edge = min(edge, dot(0.5 * (middle + nearest) - q, normalize(across)));
    }
  }
  let wide = max(${f(C.ridgeMetres)}, metresPerPixel);
  let ridge = (1.0 - smoothstep(0.0, wide, edge * ${f(C.plateMetres)})) * ${f(C.ridgeMetres)} / wide;
  let own = f32(hash3(vec3i(vec2i(floor(nearest)), 1), SEED + 341u) & 0xffu) / 255.0 - 0.5;
  return mix(plain * (1.0 + ${f(C.differs)} * (own + tone - 0.5)), ${vec3(C.ridge)}, ridge);
}
`;
