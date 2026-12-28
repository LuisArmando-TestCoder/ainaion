/** @central Walls of stone and pebbles that stand out of the ground without a single triangle more: `tilted` turns the normal by a height that is known only at the pixels, from how it changes to the next pixel (Mikkelsen 2010). `reliefWgsl` measures those heights for a planet that has cliffs or shores, before any pixel is thrown away, and a planet with neither gets nothing at all. `bare` says how much of a spot is stone: salt and cracked mud beside a salt flat lie over the pebbles, so none shows through them. */
import type { PlanetRecipe } from '../../world/planet-recipe.ts';
import { SHORE_WGSL } from '../../world/rivers/shore-look.ts';
import { f } from './wgsl-values.ts';

type Relief = Pick<PlanetRecipe, 'cliffs' | 'cover'>;

const hasRelief = ({ cliffs, cover: { shore, mossed = [] } }: Relief): boolean => cliffs !== undefined || shore !== undefined || mossed.length > 0;

export const reliefKitWgsl = (recipe: Relief): string => `${hasRelief(recipe) ? `
fn tilted(n: vec3f, acrossX: vec3f, acrossY: vec3f, rises: vec2f) -> vec3f {
  let one = cross(acrossY, n);
  let other = cross(n, acrossX);
  let area = dot(acrossX, one);
  return normalize(abs(area) * n - sign(area) * (rises.x * one + rises.y * other));
}
` : ''}${recipe.cover.shore ? SHORE_WGSL : ''}`;

export const reliefWgsl = (recipe: Relief): string => {
  const { cliffs, cover: { shore } } = recipe;
  return hasRelief(recipe) ? `
  var stoneStands = 0.5;
  var standsOut = 0.0;
${shore ? '  var bank = Shore(vec3f(0.0), 0.0, 0.0);\n' : ''}  let isStone = in.weights.x > 0.01;
  let wall = ${cliffs ? `1.0 - smoothstep(${cliffs.endsAt.map(f).join(', ')}, dot(normalize(in.normal), normalize(p)))` : '0.0'};
  if (isStone) {
    let nearness = 1.0 - smoothstep(${cliffs ? cliffs.beds.seenWithin.map(f).join(', ') : '0.0, 1.0'}, distance(frame.camera.xyz, p));
${cliffs ? `    if (wall * nearness > 0.0) {
      stoneStands = mix(0.5, cliffStands(p, normalize(p)), nearness);
      standsOut += stoneStands * ${f(cliffs.beds.stand)} * wall;
    }
` : ''}${shore ? `    if (wall < 1.0) {
      bank = shoreAt(p, ${shore.called}(normalize(p)), in.climate.w, metresPerPixel);
      standsOut += bank.stands * (1.0 - wall);
    }
` : ''}  }
  let acrossX = dpdx(p);
  let acrossY = dpdy(p);
  let stoneRises = vec2f(dpdx(standsOut), dpdy(standsOut));
` : '';
};

export const reliefTiltsWgsl = (recipe: Relief, bare = 'rock'): string => (hasRelief(recipe) ? `  n = tilted(n, acrossX, acrossY, stoneRises * ${bare});\n` : '');
