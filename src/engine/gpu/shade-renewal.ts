/** @central Decides which of the two shade pictures is drawn anew. The wide one costs the most and changes the least to the eye, so it waits longer, and the two are never drawn for the same frame unless the being has jumped to another place. New plants count only where they stood missing when the picture was drawn, so what grows at the horizon renews nothing. */
import { distanceBetween, dot, type Vec3 } from '../math/vec3.ts';
import { TREE_SHADE } from './shaders/tree-shade.wgsl.ts';

export interface ShadeMoment {
  readonly around: Vec3;
  readonly sun: Vec3;
  readonly turnAllowed: (mostDegrees: number) => number;
  readonly standing: (around: Vec3, layer: number) => number;
}

interface Drawn {
  readonly around: Vec3;
  readonly sun: Vec3;
  readonly standing: number;
}

export interface ShadeRenewal {
  readonly due: (moment: ShadeMoment) => readonly number[];
}

const { sunTurnsDegrees, beingMoves, jumps, plotsWait } = TREE_SHADE;
const LAYERS = TREE_SHADE.reaches.map((_, layer) => layer);

export function createShadeRenewal(): ShadeRenewal {
  const drawn: Drawn[] = [];
  let waited = 0;
  let last = -1;
  const isStale = ({ around, sun, turnAllowed, standing }: ShadeMoment, layer: number): boolean => {
    const before = drawn[layer]!;
    if (dot(before.sun, sun) < Math.cos((turnAllowed(sunTurnsDegrees[layer]!) * Math.PI) / 180)) return true;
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
        drawn[layer] = { around, sun, standing: standing(around, layer) };
        last = layer;
      });
      return due;
    },
  };
}
