/** @central Draws an airship. Its bays share their meshes, so a hall of nineteen bays is one bay on the graphics card laid nineteen times; the small things of a bay are drawn only from close by. The halls are drawn only for an eye that is in the hull or the gondola, because the shell hides them from everyone else, and the shell itself is one light mesh that shows across half the planet. The propellers turn in the vertex shader. AIRSHIP_SEEN holds how far off each part is drawn. */
import type { Patient } from '../math/patience.ts';
import { add, type Vec3 } from '../math/vec3.ts';
import { ductMesh, finMesh, hullMesh, loopMesh, noseMesh, promenadeMesh, propellerMesh, skeletonMesh } from '../mesh/airship/airship-hull-mesh.ts';
import { meshOf, type PieceMeshes } from '../mesh/airship/airship-pieces-mesh.ts';
import { ballOf, slicedAlong } from '../mesh/measured.ts';
import { WORK_VERTEX_FLOATS } from '../mesh/work-shapes.ts';
import { aboard, type Airship, ashore, axisAt, isInGondola, isInHull, type Place, type Stand, standsOf } from '../world/airship/index.ts';
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { createWorksPass, type MountainWorksPass, shelveWorks, shownIn, type StandingWork, type WorksShelf } from './mountain-works-pass.ts';
import { airshipWgsl } from './shaders/airship.wgsl.ts';
import type { FrameView } from './view.ts';
import type { WorldResources } from './world-resources.ts';

export const AIRSHIP_SEEN = { outside: 14000, whole: 2600, detail: 260, fine: 60, veiled: 900, skeleton: 1500, gondola: 6000, slice: 192, standsAtOnce: 6 } as const;

const OVER_THE_SCENE: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha', operation: 'add' }, alpha: { srcFactor: 'zero', dstFactor: 'one', operation: 'add' } };

type Mesh = Float32Array<ArrayBuffer>;
interface Turning {
  readonly speed: number;
  readonly leans: number;
}
const STILL: Turning = { speed: 0, leans: 0 };

interface Shelves {
  readonly outside: WorksShelf;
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

function outsideWorks(ship: Airship): readonly StandingWork[] {
  const { wish } = ship;
  const { ducts, tail: { loop, rotor } } = wish;
  const whole = (mesh: Mesh, at: Place = [0, 0, 0], turning?: Turning): StandingWork => standing(ship, mesh, at, AIRSHIP_SEEN.outside, turning);
  const [duct, blades] = [ductMesh(ducts.radius), propellerMesh(ducts.radius, ducts.blades)];
  const mounts = ducts.at.flatMap(([x, z]) => [-1, 1].map((side): Place => [x, -60 - wish.fins.drops * ((z - wish.fins.from) / (wish.fins.tip[1] - wish.fins.from)) ** 1.4 - ducts.radius * 1.3, side * z]));
  const hub: Place = [loop.at, axisAt(wish, wish.hull.tail) + loop.over, 0];
  const under: Place = [wish.hull.tail + 40, axisAt(wish, wish.hull.tail) - ducts.radius * 2, 0];
  return [
    ...slicedAlong(hullMesh(wish), WORK_VERTEX_FLOATS, AIRSHIP_SEEN.slice * 2).map((slice) => whole(slice)),
    whole(finMesh(wish)),
    whole(loopMesh(wish)),
    whole(propellerMesh(rotor.radius, rotor.blades), hub, { speed: rotor.turns, leans: loop.leans }),
    ...[...mounts, under].flatMap((at, index) => [whole(duct, at), whole(blades, at, { speed: ducts.turns * (index % 2 === 0 ? 1 : -1), leans: 0 })]),
  ];
}

const isBelow = ({ wish: { halls, storey, slab } }: Airship, { at }: Stand): boolean => at[1] < halls.arcade.floor + storey + slab;

const RING_TURNS = 0.045;
const turningOf = ({ name }: Stand): Turning => (name.startsWith('ring ') ? { speed: RING_TURNS * (Number(name.slice(5)) % 2 === 0 ? 1 : -1.4), leans: 0 } : STILL);

function standWorks(ship: Airship, stand: Stand, { solid, veiled }: PieceMeshes): Readonly<Record<'solids' | 'veils', readonly StandingWork[]>> {
  const turning = turningOf(stand);
  const [whole, veils] = isBelow(ship, stand) ? [AIRSHIP_SEEN.gondola, AIRSHIP_SEEN.gondola] : [AIRSHIP_SEEN.whole, AIRSHIP_SEEN.veiled];
  const laid = (mesh: Mesh, within: number): readonly StandingWork[] => (mesh.length > 0 ? [standing(ship, mesh, stand.at, within, turning)] : []);
  return { solids: [...laid(solid.whole, whole), ...laid(solid.detail, AIRSHIP_SEEN.detail), ...laid(solid.fine, AIRSHIP_SEEN.fine)], veils: laid(veiled, veils) };
}

export function* layAirshipPatiently(device: GPUDevice, ship: Airship): Patient<AirshipShelf> {
  const outside = shelveWorks(device, 'airship', outsideWorks(ship));
  yield;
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
  works.hold.push(...bare(skeletonMesh(ship.wish), AIRSHIP_SEEN.skeleton));
  yield;
  works.hold.push(...bare(promenadeMesh(ship.wish), AIRSHIP_SEEN.whole), ...bare(noseMesh(ship.wish), AIRSHIP_SEEN.whole));
  yield;
  return {
    ship,
    outside,
    gondola: shelveWorks(device, 'airship gondola', works.gondola),
    gondolaVeils: shelveWorks(device, 'airship gondola glass', works.gondolaVeils),
    hold: shelveWorks(device, 'airship halls', works.hold),
    holdVeils: shelveWorks(device, 'airship veils', works.holdVeils),
  };
}

export function createAirshipPass(device: GPUDevice, world: Pick<WorldResources, 'layout' | 'group'>, plan: PlanetPlan, { ship, outside, gondola, gondolaVeils, hold, holdVeils }: AirshipShelf): AirshipPass {
  const code = airshipWgsl(plan, ship);
  const solid = (shelf: WorksShelf, label: string): MountainWorksPass => createWorksPass(device, world, shelf, { label, code, vertex: 'shipVertex', fragment: 'shipFragment' });
  const veil = (shelf: WorksShelf, label: string): MountainWorksPass => createWorksPass(device, world, shelf, { label, code, vertex: 'shipVertex', fragment: 'veilFragment', blend: OVER_THE_SCENE });
  const [shell, cabin, halls] = [solid(outside, 'airship'), solid(gondola, 'airship gondola'), solid(hold, 'airship halls')];
  const [cabinVeils, hallVeils] = [veil(gondolaVeils, 'airship gondola glass'), veil(holdVeils, 'airship veils')];
  const eyeOf = ({ camera }: Pick<FrameView, 'camera'>): { readonly seesHalls: boolean; readonly seesCabin: boolean } => {
    const eye = aboard(ship, camera);
    const seesHalls = isInHull(ship.wish, eye) || isInGondola(ship.wish, eye);
    return { seesHalls, seesCabin: isInGondola(ship.wish, eye, AIRSHIP_SEEN.gondola) };
  };
  const drawn = (pass: GPURenderPassEncoder, view: Parameters<MountainWorksPass['draw']>[1], cabinPart: MountainWorksPass, hallPart: MountainWorksPass): number => {
    const { seesHalls, seesCabin } = eyeOf(view);
    return (seesHalls ? hallPart.draw(pass, view) : 0) + (seesCabin ? cabinPart.draw(pass, view) : 0);
  };
  return {
    draw: (pass, view) => (outside.works.some(shownIn(view)) ? drawn(pass, view, cabin, halls) + shell.draw(pass, view) : 0),
    drawGlass: (pass, view) => drawn(pass, view, cabinVeils, hallVeils),
  };
}
