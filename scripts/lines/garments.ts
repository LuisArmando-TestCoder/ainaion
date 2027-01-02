/** @central What people wear, as the menu draws it: the poncho as it is cut (world/garments/poncho.ts), with its hems, the edges of its broad stripes and its fringe, let down over shoulders that slope. */
import type { Vec3 } from '../../src/engine/math/index.ts';
import { PIECES, PONCHO, ponchoCut } from '../../src/engine/world/garments/poncho.ts';
import { type Form, joined, listed, moved, strand } from './form.ts';

const DRAWN = { points: 12, stripes: [0, 0.075, 0.2, 0.37, 0.47, PONCHO.reach], slopes: 0.95, tassels: 9 } as const;

const overShoulders = ([x, y, z]: Vec3): Vec3 => {
  const falls = DRAWN.slopes * Math.abs(x);
  return [x * Math.cos(falls), y - Math.abs(x) * Math.sin(falls), z * (1 + 0.3 * Math.abs(x))];
};

export function ponchoForm(): Form {
  const { panels } = ponchoCut(1);
  const [top, bottom] = [PONCHO.fringe, PIECES.tall - PONCHO.fringe];
  const sides = panels.flatMap(({ laid }, panel) => {
    const at = (out: number, down: number): Vec3 => laid(panel === 0 ? out : PIECES.wide - out, down);
    const stripes = DRAWN.stripes.map((out) => strand(listed(DRAWN.points, (share) => at(out, top + (bottom - top) * share))));
    const hems = [top, bottom].map((down) => strand(listed(DRAWN.points, (share) => at(PONCHO.reach * share, down))));
    const fringe = [[top, 0], [bottom, PIECES.tall]].flatMap(([from, to]) => listed(DRAWN.tassels, (share) => strand([at(PONCHO.reach * share, from!), at(PONCHO.reach * share, to!)])));
    return [...stripes, ...hems, ...fringe];
  });
  return moved(joined(...sides), overShoulders);
}
