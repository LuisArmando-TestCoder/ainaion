/** @central The long pieces of building work, each named and complete in itself, so a thread beside the running world can take them and no picture waits for a mason. The work of the temple comes back packed for the card, with the ball that holds each part. Whoever wants a building asks for it by name through `Raise` and draws without it until it is there. */
import type { Patient } from '../math/patience.ts';
import type { Drape } from '../world/hangings.ts';
import type { FloraBiome } from '../world/palettes.ts';
import type { Sanctuary } from '../world/sanctuary-site.ts';
import type { Temple } from '../world/temple.ts';
import { buffersOf } from '../mappings/collision/index.ts';
import { GIANT_STATUE, gardenGiant, type GiantSkin } from './giant-statue.ts';
import { type MeshBall, slicedAlong, type Standing, standingBall } from './measured.ts';
import { packedWork, type PackedWork } from './packed-work.ts';
import { loneTreeWork, type SanctuaryModel, type SanctuaryWork, sanctuaryWork } from './sanctuary/model.ts';
import { feltTemplePatiently, type FeltTemple } from './temple-felt.ts';
import { courtTrim } from './temple-courts.ts';
import { hallWork } from './temple-hall.ts';
import { mossCushions } from './temple-moss.ts';
import { shellTrim } from './temple-shell.ts';
import { finished, WORK_VERTEX_FLOATS, type Works } from './work-shapes.ts';

export interface RaisedPart extends MeshBall, PackedWork {}

export const RAISED = { slice: 48 } as const;

type OfTemple = Pick<Temple, 'foot' | 'up' | 'ahead' | 'aside' | 'treads' | 'landings' | 'shrine'>;

interface Work {
  readonly shellTrim: { readonly asks: { readonly temple: OfTemple }; readonly gives: readonly RaisedPart[] };
  readonly courtTrim: { readonly asks: { readonly temple: OfTemple }; readonly gives: readonly RaisedPart[] };
  readonly mossCushions: { readonly asks: { readonly temple: OfTemple }; readonly gives: readonly RaisedPart[] };
  readonly gardenGiant: { readonly asks: { readonly temple: OfTemple; readonly skin: GiantSkin }; readonly gives: readonly RaisedPart[] };
  readonly hall: { readonly asks: { readonly temple: OfTemple; readonly skin: GiantSkin; readonly cloths: readonly Drape[] }; readonly gives: readonly RaisedPart[] };
  readonly feltTemple: { readonly asks: { readonly temple: Pick<Temple, 'treads' | 'landings'>; readonly skin?: GiantSkin; readonly cloths?: readonly Drape[] }; readonly gives: FeltTemple };
  readonly sanctuary: { readonly asks: Pick<Sanctuary, 'plan' | 'biome'>; readonly gives: SanctuaryModel };
  readonly loneTree: { readonly asks: { readonly seed: number; readonly biome: FloraBiome }; readonly gives: SanctuaryModel };
}

export type RaisedName = keyof Work;
export type RaisedFrom<Name extends RaisedName> = Work[Name]['gives'];
export type RaiseAsk<Name extends RaisedName = RaisedName> = { readonly [Each in Name]: { readonly raises: Each } & Work[Each]['asks'] }[Name];
export type Raise = <Name extends RaisedName>(ask: RaiseAsk<Name>) => Promise<RaisedFrom<Name>>;

const inHallOf = ({ shrine }: OfTemple): Standing => ({ foot: shrine.floor, ahead: shrine.front });

const raisedPart = (mesh: Float32Array<ArrayBuffer>, stands: Standing): RaisedPart => ({ ...standingBall(mesh, WORK_VERTEX_FLOATS, stands), ...packedWork(mesh) });

function* raisedAlong(mesh: Float32Array<ArrayBuffer>, stands: Standing): Patient<readonly RaisedPart[]> {
  const parts: RaisedPart[] = [];
  for (const slice of slicedAlong(mesh, WORK_VERTEX_FLOATS, RAISED.slice)) {
    parts.push(raisedPart(slice, stands));
    yield;
  }
  return parts;
}

function* chored<Made>({ chores, finished: whole }: { readonly chores: readonly (() => void)[]; readonly finished: () => Made }): Patient<Made> {
  for (const chore of chores) {
    chore();
    yield;
  }
  return whole();
}

const modelOf = (work: SanctuaryWork): Patient<SanctuaryModel> => chored(work);

const RAISERS: { readonly [Name in RaisedName]: (ask: Work[Name]['asks']) => Patient<RaisedFrom<Name>> } = {
  *shellTrim({ temple }) {
    const trim = shellTrim();
    yield;
    return [raisedPart(trim, inHallOf(temple))];
  },
  *courtTrim({ temple }) {
    const trim = courtTrim(temple);
    yield;
    return yield* raisedAlong(trim, temple);
  },
  *mossCushions({ temple }) {
    const works: Works = { data: [] };
    mossCushions(works, temple);
    yield;
    return yield* raisedAlong(finished(works), temple);
  },
  *gardenGiant({ temple, skin }) {
    const statue = gardenGiant(skin, GIANT_STATUE.near);
    yield;
    return [raisedPart(statue, temple)];
  },
  *hall({ temple, skin, cloths }) {
    return [raisedPart(yield* chored(hallWork(skin, cloths)), inHallOf(temple))];
  },
  feltTemple: ({ temple, skin, cloths }) => feltTemplePatiently(temple, skin, cloths),
  sanctuary: (ask) => modelOf(sanctuaryWork(ask)),
  loneTree: ({ seed, biome }) => modelOf(loneTreeWork(seed, biome)),
};

export const raisedPatiently = <Name extends RaisedName>(ask: RaiseAsk<Name>): Patient<RaisedFrom<Name>> => (RAISERS[ask.raises] as (ask: RaiseAsk<Name>) => Patient<RaisedFrom<Name>>)(ask);

export function raisedBuffersOf(raised: RaisedFrom<RaisedName>): readonly ArrayBufferLike[] {
  if ('mesh' in raised) return [raised.mesh.vertices, raised.mesh.indices.buffer, raised.mesh.wall.mesh.buffer, raised.lawn.rows, raised.shade.buffer, ...buffersOf(raised.bark)];
  if ('courts' in raised) return [raised.hall, raised.courts].flatMap(({ places, triangles, boxes }) => [places.buffer, triangles.buffer, boxes.buffer]);
  return raised.flatMap(({ vertices, indices }) => [vertices, indices.buffer]);
}
