/** @central Walls of stone and pebbles that stand out of the ground without a single triangle more: `tilted` turns the normal by a height that is known only at the pixels, from how it changes to the next pixel (Mikkelsen 2010). That is only for what lies flat and is small: the ledges of a wall know their own slope (world/cliff-rock.ts), since between two pixels of a steep wall a whole ledge can go missing, and then the wall shows a flicker of dots. `reliefWgsl` measures those heights for a planet that has cliffs or shores, before any pixel is thrown away, and a planet with neither gets nothing at all. `bare` says how much of a spot is stone: salt and cracked mud beside a salt flat lie over the pebbles, so none shows through them. */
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
  var ledges = vec3f(0.0);
${shore ? '  var bank = Shore(vec3f(0.0), 0.0, 0.0);\n' : ''}  if (in.weights.x > 0.01) {
    let wall = ${cliffs ? `1.0 - smoothstep(${cliffs.endsAt.map(f).join(', ')}, dot(normalize(in.normal), normalize(p)))` : '0.0'};
${cliffs ? `    let across = max(length(lying.across), length(lying.down));
    let nearness = wall * stillSeen(${f(cliffs.beds.seenAs)}, across);
    if (nearness > 0.0) {
      let stands = cliffStands(p, normalize(p), across);
      stoneStands = mix(0.5, stands.x, nearness);
      ledges = stands.yzw * ${f(cliffs.beds.stand)} * nearness;
    }
` : ''}${shore ? `    if (wall < 1.0) {
      bank = shoreAt(p, ${shore.called}(normalize(p)), in.climate.w, metresPerPixel);
      standsOut = bank.stands * (1.0 - wall);
    }
` : ''}  }
  let stoneRises = vec2f(dpdx(standsOut), dpdy(standsOut));
` : '';
};

export const reliefTiltsWgsl = (recipe: Relief, bare = 'rock'): string => (hasRelief(recipe) ? `  n = tilted(n, lying.across, lying.down, stoneRises * ${bare});
  n = normalize(n - (ledges - n * dot(ledges, n)) * ${bare});
` : '');
