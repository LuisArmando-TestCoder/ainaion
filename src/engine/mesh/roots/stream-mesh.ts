/** @central The running waters under the plateau, each as the one body that every river has. `caveWaters` lays them all, with the net each came from, so that the thread which has already found a river spares every other the search. */
import type { RiverNet, WaterCourse } from '../../world/rivers/index.ts';
import { CAVE_RIVER, FAR_LAKE, RIFT_POOL, RIFT_RIVER } from '../../world/roots/cave-rivers.ts';
import { LEVEL_STAGE, RIVER_MESH, type RiverBody, type StillShown, waterBody } from '../river-mesh.ts';

export interface CaveWater {
  readonly net: RiverNet;
  readonly body: RiverBody;
}

export interface CaveWaters {
  readonly caves: CaveWater;
  readonly rift: CaveWater;
}

type Box = StillShown['box'];

const roundBox = ([x, z]: readonly [number, number], [wide, long]: readonly [number, number]): Box => ({ min: [x - wide, z - long], max: [x + wide, z + long] });

const waterOf = (course: WaterCourse, box: Box): CaveWater => {
  const net = course.net();
  return { net, body: waterBody({ hops: course.plan.manner.falls.hops, lines: net.lines, trickles: course.trickles(), stills: [{ ...course.plan.still, box }] }, LEVEL_STAGE) };
};

export function caveWaters(): CaveWaters {
  const { over } = RIVER_MESH.still;
  const lake = FAR_LAKE.reach + FAR_LAKE.frays + over;
  const [wide, long] = RIFT_POOL.reach;
  return { caves: waterOf(CAVE_RIVER, roundBox(FAR_LAKE.at, [lake, lake])), rift: waterOf(RIFT_RIVER, roundBox(RIFT_POOL.at, [wide + over, long + over * 2])) };
}

export const caveWaterBuffers = ({ caves, rift }: CaveWaters): ArrayBuffer[] => [caves, rift].flatMap(({ body: { corners, triangles } }) => [corners.buffer, triangles.buffer]);
