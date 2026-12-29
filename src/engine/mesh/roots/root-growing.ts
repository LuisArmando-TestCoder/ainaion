/** @central How the land of stone roots comes together from its chores. `growRoots` says early which chores it will want and later waits for each answer, and does itself only what has to be done in one piece. `loadRootsPatiently` does every chore on the spot, in small slices. `loadRootsTogether` hands them to several workers, each with a few chores ahead, so none stands idle while the pieces are being joined. Both give the very same land, down to the last byte. Whoever already stands there passes a `RootWatch`: then the ground round them is grown first and shown at once over a rough cast of the rest, a wider piece follows round wherever they have got to, and the whole land comes last. */
import type { Patient } from '../../math/patience.ts';
import { clueOnRoot, ROOT_CLUE, writeOnRoot } from '../../world/clues/clue-walls.ts';
import { templePosts } from '../../world/roots/far-temple.ts';
import { lanternPosts, lanternsOn } from '../../world/roots/lit-ways.ts';
import { crystalClusters, lightTreePosts } from '../../world/roots/light-tree.ts';
import { groundCellsOf } from '../../world/roots/root-ground.ts';
import { type RootShape, shapeRoots } from '../../world/roots/root-shape.ts';
import { layWriting } from '../cave/writing-mesh.ts';
import { crystalField } from '../crystal/crystal-field.ts';
import { joinedWriting } from '../script/flat-ink.ts';
import { withCavePlants } from './cave-plants.ts';
import { caveBoulders, strewCavesPatiently } from './cave-strewn.ts';
import { growFarGarden } from './far-garden.ts';
import { farTemple } from './far-temple-stones.ts';
import type { Spot } from '../../world/roots/root-plan.ts';
import { createLandRound, lawnOn, skinOf } from './land-round.ts';
import { type Announce, answerTo, type Asked, askedBy, createSewing, type Growing } from './root-asking.ts';
import { type AnswerTo, type ChoreName, type ChoreOf, type RootChore, rootWorker } from './root-chores.ts';
import { createRootField } from './root-field.ts';
import { lawnUnder } from './root-lawn.ts';
import { type RootLand, type RootLoad, settledUnderLawns, tiled, wallsNear } from './root-load.ts';
import { ROOT_MESH, skinRootsPatiently } from './root-mesh.ts';
import { metresToPlot } from './root-plots.ts';
import { caveWaters } from './stream-mesh.ts';
import { cutWindows } from './wall-windows.ts';
import { wayLantern } from './way-lantern.ts';
import { withStones } from './with-stones.ts';

const GROWING = { ahead: 3, underfoot: 45, around: 80 } as const;

export interface RootWatch {
  readonly eye: () => Spot;
  readonly show: (land: RootLand) => void;
}

function* growRoots(shape: RootShape, announce: Announce, watch?: RootWatch): Growing<RootLoad> {
  const early = askedBy(announce);
  const sewing = createSewing(early);
  const field = createRootField(shape, early);
  const { at: clue } = clueOnRoot(shape.plan);
  const lanterns = lanternsOn(shape.plan, shape.stone);
  const footings = [farTemple(), ...lanterns.map(wayLantern)].map((building) => building.footings);
  const landRound = watch && createLandRound({ shape, field, early, footings, clue });
  if (landRound) watch.show(yield* landRound(watch.eye(), GROWING.underfoot));
  const distant = early<'afar'>({ does: 'afar' });
  field.sow();
  const grown = early<'grown'>({ does: 'grown' });
  const lights = early<'lights'>({ does: 'lights' });
  const built = early<'built'>({ does: 'built' });
  const lightTree = early<'lightTree'>({ does: 'lightTree' });
  const signs = early<'signs'>({ does: 'signs' });

  if (landRound) watch.show(yield* landRound(watch.eye(), GROWING.around));
  yield* field.grow();
  const bare = yield* skinRootsPatiently(shape, ROOT_MESH.voxel, field.cubesIn);
  field.clear();
  const hewn = withStones(bare, footings);
  const jungle = early<'jungle'>({ does: 'jungle', hewn });
  const strands = early<'strands'>({ does: 'strands', hewn });
  const [grownUntil, grassUntil] = [bare, hewn].map((stones) => stones.corners.length / 3) as [number, number];
  const windows = cutWindows(hewn);
  yield;
  const strewn = yield* strewCavesPatiently(shape.plan, bare);
  const solid = withStones(hewn, [caveBoulders(strewn)]);
  const clothes = sewing.begin(solid, { wrought: [grownUntil, grassUntil], windows });
  yield;
  const { corners: farCorners, normals: farNormals, ...far } = yield* answerTo(distant);
  const farClothes = sewing.begin({ corners: farCorners, normals: farNormals }, { wrought: [Infinity, Infinity], windows });
  const green = lawnOn(solid, { clue, grassUntil });
  const { sorted, tiles: cut } = tiled(solid, (triangle) => lawnUnder(green, triangle), (corner) => corner < grownUntil || corner >= grassUntil);
  yield;
  const writing = joinedWriting([layWriting(writeOnRoot(shape.plan), wallsNear(clue, ROOT_CLUE.reach, solid))]);
  const waters = caveWaters();
  yield;
  const garden = growFarGarden();
  const crystals = crystalField(crystalClusters());
  const skin = skinOf(solid, sorted, grassUntil);
  const cells = groundCellsOf(skin);
  yield;
  const vertices = yield* sewing.finish(clothes);
  const tiles = settledUnderLawns(vertices, { ...green, triangles: sorted }, cut);
  const afar = { vertices: yield* sewing.finish(farClothes), ...far };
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
    ...(yield* answerTo(lights)),
  };
}

export function* loadRootsPatiently(watch?: RootWatch): Patient<RootLoad> {
  const work = rootWorker();
  const growth = growRoots(shapeRoots(), () => undefined, watch);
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

function urgencyFrom(eye: Spot): (waiting: Waiting) => number {
  return ({ asked: { chore } }) => {
    if (chore.does === 'cubes') return metresToPlot((chore as ChoreOf<'cubes'>).box, eye);
    if (chore.does === 'dress' || chore.does === 'rough') return -1;
    return chore.does === 'afar' ? GROWING.around : Infinity;
  };
}

function mostUrgent(waiting: readonly Waiting[], watch: RootWatch | undefined): number {
  if (!watch) return 0;
  const metres = waiting.map(urgencyFrom(watch.eye()));
  return metres.indexOf(Math.min(...metres));
}

export async function loadRootsTogether(hands: readonly RootHand[], watch?: RootWatch): Promise<RootLoad> {
  const busy = hands.map(() => 0);
  const waiting: Waiting[] = [];
  const answered = new Map<Asked, Promise<void>>();
  let isUnderfoot = watch === undefined;
  const share = (): void => {
    while (waiting.length > 0) {
      const free = busy.indexOf(Math.min(...busy));
      if (busy[free]! >= (isUnderfoot ? GROWING.ahead : 1)) return;
      const [{ asked, settle, fail }] = waiting.splice(mostUrgent(waiting, watch), 1) as [Waiting];
      busy[free]! += 1;
      hands[free]!(asked.chore as RootChore).then((answer) => {
        asked.answer = answer as AnswerTo<ChoreName>;
        busy[free]! -= 1;
        settle();
        share();
      }).catch(fail);
    }
  };
  const shown = watch && {
    ...watch,
    show: (land: RootLand): void => {
      isUnderfoot = true;
      watch.show(land);
    },
  };
  const growth = growRoots(shapeRoots(), (asked) => {
    const answer = new Promise<void>((settle, fail) => waiting.push({ asked, settle, fail }));
    answer.catch(() => undefined);
    answered.set(asked, answer);
    share();
  }, shown);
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
