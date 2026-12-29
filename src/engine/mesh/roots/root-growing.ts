/** @central How the land of stone roots comes together from its chores. `growRoots` says early which chores it will want and later waits for each answer, and does itself only what has to be done in one piece. `loadRootsPatiently` does every chore on the spot, in small slices. `loadRootsTogether` hands them to several workers, each with a few chores ahead, so none stands idle while the pieces are being joined. Both give the very same land, down to the last byte. */
import type { Patient } from '../../math/patience.ts';
import { clueOnRoot, ROOT_CLUE, writeOnRoot } from '../../world/clues/clue-walls.ts';
import { templePosts } from '../../world/roots/far-temple.ts';
import { lanternPosts, lanternsOn } from '../../world/roots/lit-ways.ts';
import { crystalClusters, lightTreePosts } from '../../world/roots/light-tree.ts';
import { groundCellsOf } from '../../world/roots/root-ground.ts';
import { type RootShape, shapeRoots } from '../../world/roots/root-shape.ts';
import type { Box } from '../../world/density/density.ts';
import { layWriting } from '../cave/writing-mesh.ts';
import { crystalField } from '../crystal/crystal-field.ts';
import { joinedWriting } from '../script/flat-ink.ts';
import { withCavePlants } from './cave-plants.ts';
import { caveBoulders, strewCavesPatiently } from './cave-strewn.ts';
import { growFarGarden } from './far-garden.ts';
import { farTemple } from './far-temple-stones.ts';
import { type AnswerTo, type ChoreName, type ChoreOf, type RootChore, rootWorker } from './root-chores.ts';
import { type LawnGround, lawnUnder } from './root-lawn.ts';
import { ROOT_VERTEX_BYTES, type RootLoad, settledUnderLawns, tiled, wallsNear } from './root-load.ts';
import { nearBoxes, ROOT_MESH, type RootSolid, skinRootsPatiently } from './root-mesh.ts';
import { slabsIn, type StoneCube } from './stone-lattice.ts';
import { caveWaters } from './stream-mesh.ts';
import { cutWindows } from './wall-windows.ts';
import { wayLantern } from './way-lantern.ts';
import { withStones } from './with-stones.ts';

const GROWING = { slabs: 3, corners: 120_000, ahead: 3 } as const;

interface Asked<Name extends ChoreName = ChoreName> {
  readonly chore: ChoreOf<Name>;
  answer?: AnswerTo<Name>;
}

type Growing<Result> = Generator<Asked | undefined, Result, undefined>;
type Announce = (asked: Asked) => void;
type Range = readonly [from: number, until: number];

function* answerTo<Name extends ChoreName>(asked: Asked<Name>): Growing<AnswerTo<Name>> {
  yield asked as Asked;
  const { answer } = asked;
  delete asked.answer;
  return answer as AnswerTo<Name>;
}

const inRanges = (whole: number, most: number): readonly Range[] => Array.from({ length: Math.ceil(whole / most) }, (_, index) => [index * most, Math.min(whole, (index + 1) * most)]);

const inBox = ({ min }: Box, voxel: number): string => [voxel, ...min].join();

function* growRoots(shape: RootShape, announce: Announce): Growing<RootLoad> {
  const early = <Name extends ChoreName>(chore: ChoreOf<Name>): Asked<Name> => {
    const asked: Asked<Name> = { chore };
    announce(asked as Asked);
    return asked;
  };
  const distant = early<'afar'>({ does: 'afar' });
  const slabs = [...nearBoxes().map((box) => ({ box, voxel: ROOT_MESH.voxel as number })), { box: shape.bounds, voxel: ROOT_MESH.farVoxel }].map(({ box, voxel }) => ({
    called: inBox(box, voxel),
    asked: inRanges(slabsIn(box, voxel), GROWING.slabs).map((range) => early<'cubes'>({ does: 'cubes', box, voxel, slabs: range })),
  }));
  const grown = early<'grown'>({ does: 'grown' });
  const sparks = early<'sparks'>({ does: 'sparks' });
  const built = early<'built'>({ does: 'built' });
  const lightTree = early<'lightTree'>({ does: 'lightTree' });
  const signs = early<'signs'>({ does: 'signs' });

  const cubes = new Map<string, readonly (StoneCube | undefined)[]>();
  for (const { called, asked } of slabs) {
    const found: (StoneCube | undefined)[] = [];
    for (const one of asked) found.push(...(yield* answerTo(one)), undefined);
    cubes.set(called, found);
  }
  const bare = yield* skinRootsPatiently(shape, ROOT_MESH.voxel, (box, voxel) => cubes.get(inBox(box, voxel))!);
  cubes.clear();
  const lanterns = lanternsOn(shape.plan, shape.stone);
  const hewn = withStones(bare, [farTemple(), ...lanterns.map(wayLantern)].map(({ footings }) => footings));
  const jungle = early<'jungle'>({ does: 'jungle', hewn });
  const strands = early<'strands'>({ does: 'strands', hewn });
  const [grownUntil, grassUntil] = [bare, hewn].map((stones) => stones.corners.length / 3) as [number, number];
  const windows = cutWindows(hewn);
  yield;
  const dressed = ({ corners, normals }: Pick<RootSolid, 'corners' | 'normals'>, wrought: Range): readonly Asked<'dress'>[] =>
    inRanges(corners.length / 3, GROWING.corners).map(([from, until]) => early<'dress'>({ does: 'dress', corners: corners.slice(from * 3, until * 3), normals: normals.slice(from * 3, until * 3), windows, wrought: [wrought[0] - from, wrought[1] - from] }));
  function* joinedDress(parts: readonly Asked<'dress'>[], count: number): Growing<ArrayBuffer> {
    const whole = new Uint8Array(count * ROOT_VERTEX_BYTES);
    for (const [index, part] of parts.entries()) whole.set(new Uint8Array(yield* answerTo(part)), index * GROWING.corners * ROOT_VERTEX_BYTES);
    return whole.buffer;
  }

  const strewn = yield* strewCavesPatiently(shape.plan, bare);
  const solid = withStones(hewn, [caveBoulders(strewn)]);
  const { corners, normals, triangles } = solid;
  const clothes = dressed(solid, [grownUntil, grassUntil]);
  yield;
  const { corners: farCorners, normals: farNormals, ...far } = yield* answerTo(distant);
  const farClothes = dressed({ corners: farCorners, normals: farNormals }, [Infinity, Infinity]);
  const { at } = clueOnRoot(shape.plan);
  const green: LawnGround = { corners, triangles, levelAt: (corner) => normals[corner * 3 + 1]!, clue: at, grassUntil };
  const { sorted, tiles: cut } = tiled(solid, (triangle) => lawnUnder(green, triangle), (corner) => corner < grownUntil || corner >= grassUntil);
  yield;
  const writing = joinedWriting([layWriting(writeOnRoot(shape.plan), wallsNear(at, ROOT_CLUE.reach, solid))]);
  const waters = caveWaters();
  yield;
  const garden = growFarGarden();
  const crystals = crystalField(crystalClusters());
  const skin = { corners: corners as Float32Array<ArrayBuffer>, triangles: sorted, grassUntil, ...(solid.parts && { parts: solid.parts }) };
  const cells = groundCellsOf(skin);
  yield;
  const vertices = yield* joinedDress(clothes, corners.length / 3);
  const tiles = settledUnderLawns(vertices, { ...green, triangles: sorted }, cut);
  const afar = { vertices: yield* joinedDress(farClothes, farCorners.length / 3), ...far };
  const sown = yield* answerTo(jungle);
  const trunks = Float32Array.from([...sown.trunks, ...lightTreePosts().flatMap(({ x, y, z, girth }) => [x, y, z, girth]), ...templePosts().flat(), ...lanternPosts(lanterns).flat()]);
  return {
    skin,
    vertices,
    tiles,
    signs: yield* answerTo(signs),
    writing,
    strands: yield* answerTo(strands),
    afar,
    built: yield* answerTo(built),
    jungle: { ...withCavePlants(sown, strewn), trunks },
    grown: yield* answerTo(grown),
    cells,
    windows,
    waters,
    garden,
    crystals,
    lightTree: yield* answerTo(lightTree),
    sparks: yield* answerTo(sparks),
  };
}

export function* loadRootsPatiently(): Patient<RootLoad> {
  const work = rootWorker();
  const growth = growRoots(shapeRoots(), () => undefined);
  let step = growth.next();
  while (!step.done) {
    if (step.value) step.value.answer = (yield* work(step.value.chore as RootChore)) as AnswerTo<ChoreName>;
    else yield;
    step = growth.next();
  }
  return step.value;
}

export type RootHand = (chore: RootChore) => Promise<unknown>;

interface Waiting {
  readonly asked: Asked;
  readonly settle: () => void;
  readonly fail: (reason: unknown) => void;
}

export async function loadRootsTogether(hands: readonly RootHand[]): Promise<RootLoad> {
  const seats = Array.from({ length: GROWING.ahead }, () => hands).flat();
  const waiting: Waiting[] = [];
  const answered = new Map<Asked, Promise<void>>();
  const share = (): void => {
    while (seats.length > 0 && waiting.length > 0) {
      const [hand, { asked, settle, fail }] = [seats.shift()!, waiting.shift()!];
      hand(asked.chore as RootChore).then((answer) => {
        asked.answer = answer as AnswerTo<ChoreName>;
        seats.push(hand);
        settle();
        share();
      }).catch(fail);
    }
  };
  const growth = growRoots(shapeRoots(), (asked) => {
    const answer = new Promise<void>((settle, fail) => waiting.push({ asked, settle, fail }));
    answer.catch(() => undefined);
    answered.set(asked, answer);
    share();
  });
  let step = growth.next();
  while (!step.done) {
    if (step.value) {
      await answered.get(step.value);
      answered.delete(step.value);
    }
    step = growth.next();
  }
  return step.value;
}
