/** @central Draws an airship, and less of it the farther it is. Its bays share their meshes, so a hall of nineteen bays is one bay on the graphics card laid nineteen times; the small things of a bay are drawn only from close by. Inside, a bright mist swallows everything past AIRSHIP_MIST.reach, so nothing beyond it is drawn. The halls are drawn only for an eye that is in the hull, or on the stair that leads up to it, because the shell hides them from everyone else. The gondola with all that stands in it is drawn from close by, and from afar one pane of dark glass takes its place. The outer shapes are laid in several `levels`, each coarser than the one before, and the distance to the ship chooses one. The propellers turn in the vertex shader. AIRSHIP_SEEN holds how far off each part is drawn. */
import type { Patient } from '../math/patience.ts';
import { add, type Vec3 } from '../math/vec3.ts';
import { cabinMesh, ductMesh, finMesh, hullMesh, loopMesh, noseMesh, podMesh, promenadeMesh, propellerMesh, skeletonMesh } from '../mesh/airship/airship-hull-mesh.ts';
import { meshOf, type PieceMeshes } from '../mesh/airship/airship-pieces-mesh.ts';
import { ballOf, slicedAlong } from '../mesh/measured.ts';
import { WORK_VERTEX_FLOATS } from '../mesh/work-shapes.ts';
import { aboard, type Airship, AIRSHIP_MIST, ashore, axisAt, finLowAt, isInGondola, isInHull, metresToAirship, type Place, rampOf, type Stand, standsOf } from '../world/airship/index.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { createWorksPass, drawnTogether, type MountainWorksPass, shelveWorks, shownIn, type StandingWork, type WorksShelf } from './mountain-works-pass.ts';
import { airshipWgsl } from './shaders/airship.wgsl.ts';
import type { WorldResources } from './world-resources.ts';

export const AIRSHIP_SEEN = {
  outside: 60000,
  levels: [{ within: 900, fineness: 1 }, { within: 3600, fineness: 0.5 }, { within: Infinity, fineness: 0.22 }],
  fromInside: 1,
  halls: AIRSHIP_MIST.reach,
  detail: 170,
  fine: 60,
  cabin: 700,
  stair: { between: [80, 480], aside: 50, below: -90 },
  slice: 192,
  standsAtOnce: 6,
} as const;

const OVER_THE_SCENE: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'zero', dstFactor: 'one', operation: 'add' } };

type Mesh = Float32Array<ArrayBuffer>;
interface Turning {
  readonly speed: number;
  readonly leans: number;
}
const STILL: Turning = { speed: 0, leans: 0 };

interface Shelves {
  readonly levels: readonly WorksShelf[];
  readonly glazed: WorksShelf;
  readonly gondola: WorksShelf;
  readonly gondolaVeils: WorksShelf;
  readonly hold: WorksShelf;
  readonly holdVeils: WorksShelf;
}

export interface AirshipShelf extends Shelves {
  readonly ship: Airship;
}

export interface AirshipPass extends MountainWorksPass {
  readonly drawGlass: MountainWorksPass['draw'];
}

function standing(ship: Airship, mesh: Mesh, at: Place, within: number, { speed, leans }: Turning = STILL): StandingWork {
  const { middle, reach } = ballOf(mesh, WORK_VERTEX_FLOATS);
  const isTurning = speed !== 0;
  const centre: Vec3 = isTurning ? at : add(at, middle);
  return { mesh, foot: at, ahead: [speed, leans, 0], own: 0, middle: ashore(ship, centre), within, reach: isTurning ? reach + Math.hypot(...middle) : reach + reach ** 2 / ship.radius };
}

function outsideWorks(ship: Airship, fineness: number): readonly StandingWork[] {
  const { wish } = ship;
  const { ducts, tail: { loop, rotor } } = wish;
  const whole = (mesh: Mesh, at: Place = [0, 0, 0], turning?: Turning): StandingWork => standing(ship, mesh, at, AIRSHIP_SEEN.outside, turning);
  const [duct, blades] = [ductMesh(ducts.radius, fineness), propellerMesh(ducts.radius, ducts.blades, fineness)];
  const mounts = ducts.at.flatMap(([x, z]) => [-1, 1].map((side): Place => [x, finLowAt(wish, x, z) - ducts.radius, side * z]));
  const hub: Place = [loop.at, axisAt(wish, wish.hull.tail) + loop.over, 0];
  const under: Place = [wish.hull.tail + 40, axisAt(wish, wish.hull.tail) - ducts.radius * 2, 0];
  return [
    ...slicedAlong(hullMesh(wish, fineness), WORK_VERTEX_FLOATS, AIRSHIP_SEEN.slice * 2).map((slice) => whole(slice)),
    whole(podMesh(wish, fineness)),
    whole(finMesh(wish, fineness)),
    whole(loopMesh(wish, fineness)),
    whole(propellerMesh(rotor.radius, rotor.blades, fineness), hub, { speed: rotor.turns, leans: loop.leans }),
    ...[...mounts, under].flatMap((at, index) => [whole(duct, at), whole(blades, at, { speed: ducts.turns * (index % 2 === 0 ? 1 : -1), leans: 0 })]),
  ];
}

const isBelow = ({ wish: { halls, storey, slab } }: Airship, { at }: Stand): boolean => at[1] < halls.arcade.floor + storey + slab;

const RING_TURNS = 0.045;
const turningOf = ({ name }: Stand): Turning => (name.startsWith('ring ') ? { speed: RING_TURNS * (Number(name.slice(5)) % 2 === 0 ? 1 : -1.4), leans: 0 } : STILL);

function standWorks(ship: Airship, stand: Stand, { solid, veiled }: PieceMeshes): Readonly<Record<'solids' | 'veils', readonly StandingWork[]>> {
  const turning = turningOf(stand);
  const [whole, veils] = isBelow(ship, stand) ? [Infinity, Infinity] : [AIRSHIP_SEEN.halls, AIRSHIP_SEEN.halls];
  const laid = (mesh: Mesh, within: number): readonly StandingWork[] => (mesh.length > 0 ? [standing(ship, mesh, stand.at, within, turning)] : []);
  return { solids: [...laid(solid.whole, whole), ...laid(solid.detail, AIRSHIP_SEEN.detail), ...laid(solid.fine, AIRSHIP_SEEN.fine)], veils: laid(veiled, veils) };
}

export function* layAirshipPatiently(device: GPUDevice, ship: Airship): Patient<AirshipShelf> {
  const levels: WorksShelf[] = [];
  for (const [index, { fineness }] of AIRSHIP_SEEN.levels.entries()) {
    levels.push(shelveWorks(device, `airship level ${index}`, outsideWorks(ship, fineness)));
    yield;
  }
  const glazed = shelveWorks(device, 'airship from afar', [cabinMesh(ship.wish), meshOf([rampOf(ship.wish)]).solid.whole].map((mesh) => standing(ship, mesh, [0, 0, 0], AIRSHIP_SEEN.outside)));
  const meshes = new Map<string, PieceMeshes>();
  const works: Record<'gondola' | 'gondolaVeils' | 'hold' | 'holdVeils', StandingWork[]> = { gondola: [], gondolaVeils: [], hold: [], holdVeils: [] };
  for (const [index, stand] of standsOf(ship.wish).entries()) {
    const mesh = meshes.get(stand.name) ?? meshOf(stand.pieces);
    meshes.set(stand.name, mesh);
    const { solids, veils } = standWorks(ship, stand, mesh);
    works[isBelow(ship, stand) ? 'gondola' : 'hold'].push(...solids);
    works[isBelow(ship, stand) ? 'gondolaVeils' : 'holdVeils'].push(...veils);
    if (index % AIRSHIP_SEEN.standsAtOnce === 0) yield;
  }
  const bare = (mesh: Mesh, within: number): readonly StandingWork[] => slicedAlong(mesh, WORK_VERTEX_FLOATS, AIRSHIP_SEEN.slice).map((slice) => standing(ship, slice, [0, 0, 0], within));
  works.hold.push(...bare(skeletonMesh(ship.wish), AIRSHIP_SEEN.halls));
  yield;
  works.hold.push(...bare(promenadeMesh(ship.wish), AIRSHIP_SEEN.halls), ...bare(noseMesh(ship.wish), AIRSHIP_SEEN.halls));
  yield;
  const panes = slicedAlong(hullMesh(ship.wish, AIRSHIP_SEEN.levels[AIRSHIP_SEEN.fromInside].fineness), WORK_VERTEX_FLOATS, AIRSHIP_SEEN.slice * 2).map((slice) => standing(ship, slice, [0, 0, 0], AIRSHIP_SEEN.outside));
  return {
    ship,
    levels,
    glazed,
    gondola: shelveWorks(device, 'airship gondola', works.gondola),
    gondolaVeils: shelveWorks(device, 'airship gondola glass', works.gondolaVeils),
    hold: shelveWorks(device, 'airship halls', works.hold),
    holdVeils: shelveWorks(device, 'airship veils', [...panes, ...works.holdVeils]),
  };
}

interface Eye {
  readonly metresAway: number;
  readonly isInside: boolean;
  readonly seesHalls: boolean;
  readonly seesCabin: boolean;
}

function eyeAt(ship: Airship, camera: Vec3): Eye {
  const { wish } = ship;
  const eye = aboard(ship, camera);
  const { between: [from, to], aside, below } = AIRSHIP_SEEN.stair;
  const isAtStair = eye[0] > from && eye[0] < to && Math.abs(eye[2]) < aside && eye[1] < below;
  const isInside = isInHull(wish, eye);
  return {
    metresAway: metresToAirship(wish, eye),
    isInside,
    seesHalls: isInside || (isAtStair && isInGondola(wish, eye)),
    seesCabin: isInside ? isAtStair : isInGondola(wish, eye, AIRSHIP_SEEN.cabin),
  };
}

export function createAirshipPass(device: GPUDevice, world: Pick<WorldResources, 'layout' | 'group'>, plan: PlanetPlan, { ship, levels, glazed, gondola, gondolaVeils, hold, holdVeils }: AirshipShelf): AirshipPass {
  const code = airshipWgsl(plan, ship);
  const solid = (shelf: WorksShelf, label: string): MountainWorksPass => createWorksPass(device, world, shelf, { label, code, vertex: 'shipVertex', fragment: 'shipFragment' });
  const veil = (shelf: WorksShelf, label: string): MountainWorksPass => createWorksPass(device, world, shelf, { label, code, vertex: 'shipVertex', fragment: 'veilFragment', blend: OVER_THE_SCENE });
  const shells = levels.map((shelf, index) => solid(shelf, `airship level ${index}`));
  const [farCabin, cabin, halls] = [solid(glazed, 'airship from afar'), solid(gondola, 'airship gondola'), solid(hold, 'airship halls')];
  const [cabinVeils, hallVeils] = [veil(gondolaVeils, 'airship gondola glass'), veil(holdVeils, 'airship veils')];
  const shellFor = ({ isInside, metresAway }: Eye): MountainWorksPass => shells[isInside ? AIRSHIP_SEEN.fromInside : AIRSHIP_SEEN.levels.findIndex(({ within }) => metresAway < within)]!;
  return {
    draw: (pass, view) => {
      if (!levels.at(-1)!.works.some(shownIn(view))) return 0;
      const eye = eyeAt(ship, view.camera);
      const seen = [...(eye.seesHalls ? [halls] : []), ...(eye.seesCabin ? [cabin] : []), ...(eye.seesCabin || eye.isInside ? [] : [farCabin]), shellFor(eye)];
      return drawnTogether(seen).draw(pass, view);
    },
    drawGlass: (pass, view) => {
      const { seesHalls, seesCabin } = eyeAt(ship, view.camera);
      return drawnTogether([...(seesHalls ? [hallVeils] : []), ...(seesCabin ? [cabinVeils] : [])]).draw(pass, view);
    },
  };
}
