/** @central Fur of any being as a stack of layers that stand up from the skin: locks, the tufts in a lock, the strands in a tuft, its hairs, their fibres. Each layer splits the one above it and hears it three ways. Where: hairs lean together toward the middle of their lock as they rise (`draws`), so the next layer is asked about the root a spot has grown from, and a lock ends in a point with a dark parting beside it. How high: every layer shares out the height its parents left. Colour: its tone lies over theirs. `heeds` adds whatever else a layer wants to hear (heeds.ts). The places of a layer are two nested lattices shifted against each other and shaken, so nothing lies in rows, and a place costs two dice. `combed` is the way the fur is stroked, and `longer` how many times a layer is longer that way than wide; the finer a layer, the longer, or hairs look like wool. Each layer shows only while a pixel is narrower than it, and melts into its own mean. `peltWgsl` writes a pelt as one function of the place at rest, how high above the skin one looks (0 to 1), how tall a hair must be to be met there and the width of a pixel; a spot that even the tallest hair of its lock cannot reach is given up before the finer layers are asked; it needs `hash3` and `stillSeen`. A new fur is a new list and no new code. */
import { normalize, type Vec3 } from '../../math/vec3.ts';
import { f, vec3 } from '../../math/wgsl-values.ts';
import { type Heed, heededWgsl } from './heeds.ts';

export interface PeltLayer {
  readonly name: string;
  readonly like: string;
  readonly metres: number;
  readonly longer: number;
  readonly shortest: number;
  readonly narrows: number;
  readonly rounds: number;
  readonly draws: number;
  readonly parts: number;
  readonly ragged: number;
  readonly shades: number;
  readonly tints: Vec3;
  readonly heeds?: readonly Heed[];
  readonly alone?: number;
}

export interface Pelt {
  readonly stands: number;
  readonly seed: number;
  readonly combed: Vec3;
  readonly hears?: readonly string[];
  readonly layers: readonly PeltLayer[];
}

export const PELT_CELL = { shaken: 0.4, meanOffSquared: 0.16, parting: 0.34, meanParted: 0.28, ragged: [[3.1, 1.7, -2.3], [-2.9, 4.3, 5.1]] } as const;

export const PELT_WGSL = `
struct Tuft {
  tall: f32,
  tone: vec3f,
  climbs: vec3f,
  chance: f32,
}

struct PeltPlace {
  middle: vec3f,
  chance: f32,
  parted: f32,
}

fn shakenBy(dice: u32) -> vec3f {
  return (vec3f(vec3u(dice, dice >> 7u, dice >> 14u) & vec3u(127u)) / 127.0 - 0.5) * ${f(PELT_CELL.shaken)};
}

fn raggedBy(root: vec3f, metres: f32) -> f32 {
  return 0.5 * metres * (${PELT_CELL.ragged.map((way) => `sin(dot(root, ${vec3(way)}) * ${f(2)} / metres)`).join(' + ')});
}

fn peltPlace(root: vec3f, metres: f32, seed: u32) -> PeltPlace {
  let place = root / metres;
  let one = floor(place);
  let other = floor(place + 0.5);
  let dice = vec2u(hash3(vec3i(one) * 2 + 1, seed), hash3(vec3i(other) * 2, seed));
  let first = one + 0.5 + shakenBy(dice.x);
  let second = other + shakenBy(dice.y);
  let toFirst = place - first;
  let toSecond = place - second;
  let farther = dot(toFirst, toFirst) - dot(toSecond, toSecond);
  let isFirst = farther < 0.0;
  return PeltPlace(select(second, first, isFirst) * metres, f32(select(dice.y, dice.x, isFirst) >> 22u) / 1023.0, 1.0 - min(abs(farther) / ${f(PELT_CELL.parting)}, 1.0));
}
`;

const meanOf = ({ shortest, narrows, parts }: PeltLayer): number => ((1 + shortest) / 2) * (1 - narrows * PELT_CELL.meanOffSquared) * (1 - parts * PELT_CELL.meanParted);

const highest = (layers: readonly PeltLayer[], index: number): number => {
  const { heeds = [], alone = 1 } = layers[index]!;
  const peak = (layer: PeltLayer): number => 1 / meanOf(layer) - 1;
  const heard = heeds.reduce((sum, { of, by }) => sum + Math.max(by * (typeof of === 'number' ? peak(layers[index - of]!) : 1), typeof of === 'number' ? -by : 0), alone);
  return 1 + Math.max(heard, 0) * peak(layers[index]!);
};

const mostBelow = (layers: readonly PeltLayer[], index: number): number => layers.slice(index + 1).reduce((most, _, below) => most * highest(layers, index + 1 + below), 1);

const layerWgsl = (layer: PeltLayer, index: number, { layers, seed, hears }: Pelt): string => {
  const { name, metres, longer, shortest, narrows, rounds, draws, parts, ragged, shades, tints, heeds, alone } = layer;
  const shortened = f(1 - 1 / longer);
  const above = layers.slice(0, index).map((each) => `${each.name}High`);
  return `
  var ${name}High = 0.0;
  let ${name}Shown = stillSeen(${metres.toFixed(6)}, pixel);
  if (${name}Shown > 0.0) {
    let squeezed = root - way * dot(root, way) * ${shortened};
    let sought = squeezed + way * ${f(ragged)} * raggedBy(squeezed, ${metres.toFixed(6)});
    let place = peltPlace(sought, ${metres.toFixed(6)}, ${seed + index}u);
    let aside = sought - place.middle;
    let drawn = aside / (1.0 - ${f(draws)} * ${name}Shown * high * high);
    root += (drawn - aside) + way * dot(drawn - aside, way) * ${f(longer - 1)};
    let off = drawn / ${metres.toFixed(6)};
    let grows = mix(${f(shortest)}, 1.0, place.chance) * max(1.0 - ${f(narrows)} * dot(off, off), 0.0) * (1.0 - ${f(parts)} * place.parted * place.parted);
    ${name}High = (grows / ${f(meanOf(layer))} - 1.0) * ${name}Shown;
    let heeds = ${heededWgsl(heeds, above, hears, alone)};
    tuft.tall *= max(1.0 + heeds * ${name}High, 0.0);
    tuft.tone *= max(1.0 + heeds * (${f(shades)} * ${name}High + ${vec3(tints)} * (2.0 * place.chance - 1.0) * ${name}Shown), vec3f(0.0));
    tuft.climbs -= 2.0 * ${f(rounds)} * ${name}Shown * heeds * (off - way * dot(off, way) * ${shortened});
    tuft.chance = mix(tuft.chance, place.chance, ${name}Shown);
    if (tuft.tall * ${f(mostBelow(layers, index))} < reach) {
      return tuft;
    }
  }`;
};

export const peltWgsl = (name: string, pelt: Pelt): string => `
fn ${name}(rest: vec3f, high: f32, reach: f32, pixel: f32${(pelt.hears ?? []).map((each) => `, ${each}: f32`).join('')}) -> Tuft {
  var tuft = Tuft(${f(pelt.stands)}, vec3f(1.0), vec3f(0.0), 0.5);
  let way = ${vec3(normalize(pelt.combed))};
  var root = rest;${pelt.layers.map((layer, index) => layerWgsl(layer, index, pelt)).join('')}
  return tuft;
}
`;
