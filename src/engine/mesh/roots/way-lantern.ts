/** @central A lantern beside a way in the rift, carved with the tools of carved-stone.ts: a moulded foot, a turned post that damp has worn, and a cage of ribs under a hood, open to all sides round its flame. */
import type { Vec3 } from '../../math/vec3.ts';
import { scaledForm, STONE_FORMS } from '../../mappings/geometry/index.ts';
import { LIT_WAYS } from '../../world/roots/lit-ways.ts';
import type { Spot } from '../../world/roots/root-plan.ts';
import type { Building } from './buildings.ts';
import { type Carved, closer, hewn, lathe, moved, type ProfilePoint, softened, worn } from './carved-stone.ts';
import type { RootSolid } from './root-mesh.ts';

export const WAY_LANTERN = { sunk: 0.6, sides: 12, ribs: 6, cage: { wide: 0.17, half: 0.2, bar: 0.012 }, wears: { scale: 0.35, apart: 0.09 } } as const;

const FLAME = LIT_WAYS.lamp.up;
const { sunk, sides, ribs, cage, wears } = WAY_LANTERN;

const POST: readonly ProfilePoint[] = [
  [0.24, -sunk], [0.24, 0.16], [0.21, 0.2], [0.14, 0.24], [0.16, 0.3], [0.1, 0.36], [0.075, 0.9], [0.07, FLAME - 0.42], [0.11, FLAME - 0.36], [0.09, FLAME - 0.31], [0.21, FLAME - 0.24], [0.22, FLAME - 0.2], [0, FLAME - 0.2],
];
const HOOD: readonly ProfilePoint[] = [[0, FLAME + 0.2], [0.24, FLAME + 0.19], [0.25, FLAME + 0.22], [0.15, FLAME + 0.31], [0.06, FLAME + 0.38], [0.075, FLAME + 0.43], [0, FLAME + 0.49]];

const POST_WORN = worn(lathe(closer(POST, wears.apart), sides), scaledForm(STONE_FORMS.column, wears.scale), { apart: wears.apart, own: 0 });

const CAGE: readonly Carved[] = Array.from({ length: ribs }, (_, nth) => {
  const turn = (nth / ribs) * 2 * Math.PI;
  return hewn([cage.wide * Math.cos(turn), FLAME, cage.wide * Math.sin(turn)], [cage.bar, cage.half, cage.bar], 0.004);
});

const NOTHING: RootSolid = { corners: new Float32Array(0), normals: new Float32Array(0), triangles: new Uint32Array(0) };

export const wayLantern = ([x, y, z]: Spot): Building => ({
  name: `the lantern at ${[x, y, z].map(Math.round).join()}`,
  at: [x, y, z],
  masonry: NOTHING,
  fittings: softened([POST_WORN, lathe(HOOD, sides), ...CAGE].map((part) => moved(part, (at: Vec3): Vec3 => [at[0] + x, at[1] + y, at[2] + z]))),
  footings: NOTHING,
});
