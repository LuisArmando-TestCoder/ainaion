/** @central Decides which of the two shade pictures is drawn anew. Each waits until the sun has turned as far as `turnAllowed` lets it, and rests some pictures in between however fast the shadows run, so a low sun cannot make them cost more than that. The two are never drawn for the same frame unless the being has jumped to another place. What they are drawn from is gathered anew more seldom: see `createGathering`. New plants count only where they stood missing when the picture was drawn, so what grows at the horizon renews nothing. */
import { distanceBetween, dot, type Vec3 } from '../math/vec3.ts';
import { TREE_SHADE } from './shaders/tree-shade.wgsl.ts';

export interface ShadeMoment {
  readonly around: Vec3;
  readonly sun: Vec3;
  readonly turnAllowed: (layer: number) => number;
  readonly standing: (around: Vec3, layer: number) => number;
}

interface Drawn {
  readonly around: Vec3;
  readonly sun: Vec3;
  readonly standing: number;
  readonly at: number;
}

export interface ShadeRenewal {
  readonly due: (moment: ShadeMoment) => readonly number[];
}

const { beingMoves, jumps, plotsWait, rests, gathersAgain } = TREE_SHADE;
const LAYERS = TREE_SHADE.reaches.map((_, layer) => layer);

export function createShadeRenewal(): ShadeRenewal {
  const drawn: Drawn[] = [];
  let waited = 0;
  let last = -1;
  const isStale = ({ around, sun, turnAllowed, standing }: ShadeMoment, layer: number): boolean => {
    const before = drawn[layer]!;
    if (waited - before.at >= rests[layer]! && dot(before.sun, sun) < Math.cos((turnAllowed(layer) * Math.PI) / 180)) return true;
    return distanceBetween(before.around, around) > beingMoves[layer]! || (waited % plotsWait === layer && before.standing !== standing(before.around, layer));
  };
  return {
    due: (moment) => {
      waited += 1;
      const { around, sun, standing } = moment;
      const hasJumped = LAYERS.some((layer) => !drawn[layer] || distanceBetween(drawn[layer].around, around) > jumps);
      const stale = hasJumped ? LAYERS : LAYERS.filter((layer) => isStale(moment, layer));
      const due = hasJumped ? LAYERS : [stale.find((layer) => layer !== last) ?? stale[0]].filter((layer) => layer !== undefined);
      due.forEach((layer) => {
        drawn[layer] = { around, sun, standing: standing(around, layer), at: waited };
        last = layer;
      });
      return due;
    },
  };
}

export interface Gathering {
  readonly isDue: (around: Vec3, standing: number) => boolean;
}

export function createGathering(): Gathering {
  let last: { readonly around: Vec3; readonly standing: number } | undefined;
  let reused = 0;
  return {
    isDue: (around, standing) => {
      reused += 1;
      if (last && last.standing === standing && reused < gathersAgain.redraws && distanceBetween(last.around, around) <= gathersAgain.metres) return false;
      last = { around, standing };
      reused = 0;
      return true;
    },
  };
}
