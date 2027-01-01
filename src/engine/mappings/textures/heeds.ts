/** @central How one layer of a surface listens to the layers above it. Every layer, whatever its shape, gives the same one number to those below: how high the spot stands on it, counted from its own mean, and nought once a pixel is too wide to show it. So a layer may hear any layer above, `of: 1` its parent, `of: 2` the parent of that, and is stronger on their crests (`by` above nought) or in their hollows (`by` below nought); and from afar, where a parent has melted into its mean, its child stands exactly as strong as it would alone. A layer without heeds needs no parent. Colour needs no heed: the tone of every layer is laid over the tone of those above it, so a hair is always a shade of its own strand. `layerLinesWgsl` writes one layer of any shape by these rules, for whoever stacks them. */
import type { Vec3 } from '../../math/vec3.ts';
import { f, vec3 } from '../../math/wgsl-values.ts';

export interface Heed {
  readonly of: number;
  readonly by: number;
}

export const heededWgsl = (heeds: readonly Heed[] = [], above: readonly string[]): string => {
  if (heeds.length === 0) return '1.0';
  const heard = heeds.map(({ of, by }) => {
    const parent = above.at(-of);
    if (of < 1 || parent === undefined) throw new Error(`a layer with ${above.length} layers above it cannot heed number ${of}`);
    return `${f(by)} * ${parent}`;
  });
  return `max(1.0 + ${heard.join(' + ')}, 0.0)`;
};

export interface HeardLayer {
  readonly name: string;
  readonly stands: string;
  readonly tones: Vec3;
  readonly heeds: readonly Heed[] | undefined;
}

export const layerLinesWgsl = ({ name, stands, tones, heeds }: HeardLayer, drawn: string, above: readonly string[]): readonly string[] => [
  `let ${name}Is = ${drawn};`,
  `let ${name}By = ${heededWgsl(heeds, above.map((each) => `${each}Is.x`))};`,
  `grown.tone *= max(1.0 + ${name}By * ${name}Is.x * ${vec3(tones)}, vec3f(0.0));`,
  `grown.climbs += ${name}By * ${stands} * ${name}Is.yz;`,
];
