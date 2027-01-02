/** @central Every plant of the jungle, grown once in every form it takes, with the ball its bodies fit in, and for a giant with what of it can be touched. Growing them takes seconds, so it is done with the rest of the land beside the running world, never while a picture waits. */
import type { Patient } from '../../math/patience.ts';
import { JUNGLE_KINDS, type JungleKind } from '../../world/roots/jungle.ts';
import { isGiant, JUNGLE_TREES } from '../../world/roots/jungle-trees.ts';
import { type UprightBall, uprightBall } from '../measured.ts';
import { type FeltGiant, feltGiant } from './felt-giant.ts';
import { growSmallPlant } from './jungle-plants.ts';
import { growJungleTree } from './jungle-trees.ts';
import { JUNGLE_MATTER, JUNGLE_VERTEX_FLOATS, MATTER_STEP, type PlantBody } from './plant-body.ts';
import type { TreeDetail } from './tree-trunk.ts';

const OUT = 3;
const VERTEX_BYTES = JUNGLE_VERTEX_FLOATS * 4;
const PAINT_AT = 28;

export type InEveryDetail<Shape> = Readonly<Record<TreeDetail, Shape>>;

export interface GrownForm {
  readonly bodies: InEveryDetail<PlantBody>;
  readonly ball: UprightBall;
  readonly felt?: FeltGiant;
}

export type GrownJungle = ReadonlyMap<JungleKind, readonly GrownForm[]>;

export function bodyBall(bodies: readonly PlantBody[]): UprightBall {
  return uprightBall(bodies.flatMap(({ vertices }) => {
    const data = new Float32Array(vertices);
    const paints = new Uint8Array(vertices);
    const isBark = (vertex: number): boolean => Math.floor(paints[vertex * VERTEX_BYTES + PAINT_AT]! / MATTER_STEP) === JUNGLE_MATTER.bark;
    const opened = data.map((value, at) => (at % JUNGLE_VERTEX_FLOATS < OUT && !isBark(Math.floor(at / JUNGLE_VERTEX_FLOATS)) ? value + data[at + OUT]! : value));
    return [{ data, floats: JUNGLE_VERTEX_FLOATS }, { data: opened, floats: JUNGLE_VERTEX_FLOATS }];
  }));
}

export const bodiesOf = ({ bodies }: GrownForm): readonly PlantBody[] => [...new Set(Object.values(bodies))];

function grownAs(kind: JungleKind, form: number): InEveryDetail<PlantBody> {
  if (isGiant(kind)) return { whole: growJungleTree(kind, form, 'whole'), spare: growJungleTree(kind, form, 'spare'), far: growJungleTree(kind, form, 'far'), distant: growJungleTree(kind, form, 'distant'), speck: growJungleTree(kind, form, 'speck') };
  const far = growSmallPlant(kind, false);
  return { whole: growSmallPlant(kind, true), spare: far, far, distant: far, speck: far };
}

export function* growJunglePatiently(): Patient<GrownJungle> {
  const grown = new Map<JungleKind, readonly GrownForm[]>();
  for (const kind of JUNGLE_KINDS) {
    const forms: GrownForm[] = [];
    for (let form = 0; form < (isGiant(kind) ? JUNGLE_TREES[kind].forms : 1); form++) {
      const bodies = grownAs(kind, form);
      forms.push({ bodies, ball: bodyBall([...new Set(Object.values(bodies))]), ...(isGiant(kind) && { felt: feltGiant(bodies.whole) }) });
      yield;
    }
    grown.set(kind, forms);
  }
  return grown;
}
