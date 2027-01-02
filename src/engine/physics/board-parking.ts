/** @central Where a hoverboard without a rider may stand, and how it gets there. `parkingSpot` looks at rings of places round somebody, and takes the free one that is nearest, most level and easiest to reach, first of all beside the right foot, which the chest turns to on the deck, at the height a board hovers at, on land or water. `wayToPark` is the way there round trunks, walls, steep ground and the rider, found by physics/way-round.ts on a coarse grid as far as the board sees. */
import { type Pose } from '../math/pose.ts';
import { quaternionFromMatrix } from '../math/dual-quaternion.ts';
import { add, cross, distanceBetween, dot, length, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { hurried, type Patient } from '../math/patience.ts';
import { HOVERBOARD } from '../world/hoverboard.ts';
import { HOVER, type RideLand } from './hover-ride.ts';
import { type Flat, waysFrom, type WayBuild } from './way-round.ts';

const WAYS: WayBuild = { cell: 0.7, clear: 0.5, sides: 6, stride: 0.35, loosens: 0.75, farthest: 15 };

export const BOARD_PARKING = {
  rings: { upright: [0.62, 0.9, 1.25, 1.7, 2.3], lying: [2.2, 2.8] },
  sides: 12,
  costs: { metre: 1, turn: 0.22, tilt: 5, reach: 0.06 },
  steepest: 0.34,
  sameHeight: 0.55,
  keepsOff: 0.5,
  room: [0.45, 1.1],
  ways: WAYS,
  sees: 12,
  cliff: { within: 0.3, rises: 0.4 },
} as const;

export interface Rider {
  readonly at: Vec3;
  readonly forward: Vec3;
  readonly isDown: boolean;
}

interface ParkingAsk {
  readonly rings?: readonly number[];
  readonly reach?: number;
}

const surfaceAt = ({ heightAt }: RideLand, at: Vec3): Vec3 => scale(normalize(at), heightAt(normalize(at)));
const hasRoom = ({ isSolid, isTrunk }: RideLand, floor: Vec3): boolean => BOARD_PARKING.room.every((over) => {
  const point = add(floor, scale(normalize(floor), over));
  return isSolid ? !isSolid(point) : isTrunk?.(point) !== true;
});

function standsAt(at: Vec3, forward: Vec3, land: RideLand): { readonly pose: Pose; readonly tilt: number } | null {
  const up = normalize(at);
  const ahead = scale(normalize(tangentPart(forward, up)), HOVERBOARD.long / 2);
  const right = scale(normalize(cross(up, ahead)), HOVERBOARD.wide / 2);
  const middle = surfaceAt(land, at);
  const [front, back, one, other] = [add(at, ahead), sub(at, ahead), add(at, right), sub(at, right)].map((point) => surfaceAt(land, point)) as [Vec3, Vec3, Vec3, Vec3];
  const nose = normalize(sub(front, back));
  const over = normalize(cross(nose, sub(one, other)));
  const tilt = Math.acos(Math.min(1, dot(over, up)));
  if (tilt > BOARD_PARKING.steepest || ![front, middle, back].every((floor) => hasRoom(land, floor))) return null;
  const hangs = HOVER.hangs.still * (land.isWater ? HOVER.water.hangs : 1);
  return { pose: { at: add(middle, scale(up, hangs)), turn: quaternionFromMatrix([...cross(over, nose), ...over, ...nose]), size: 1 }, tilt };
}

export const parkingSpot = (from: Vec3, rider: Rider, land: RideLand, ask?: ParkingAsk): Pose | null => hurried(parkingSpotPatiently(from, rider, land, ask));

export function* parkingSpotPatiently(from: Vec3, { at, forward, isDown }: Rider, land: RideLand, { rings = BOARD_PARKING.rings[isDown ? 'lying' : 'upright'], reach = BOARD_PARKING.costs.reach }: ParkingAsk = {}): Patient<Pose | null> {
  const { sides, costs, sameHeight } = BOARD_PARKING;
  const up = normalize(at);
  const ahead = normalize(tangentPart(forward, up));
  const right = cross(up, ahead);
  const level = land.heightAt(up);
  const places = rings.flatMap((ring) => Array.from({ length: sides }, (_, nth) => {
    const turn = (Math.PI * 2 * nth) / sides;
    const place = add(at, add(scale(right, ring * Math.cos(turn)), scale(ahead, ring * Math.sin(turn))));
    return { place, costs: ring * costs.metre + (1 - Math.cos(turn)) * costs.turn + distanceBetween(from, place) * reach };
  })).toSorted((a, b) => a.costs - b.costs);
  let best: { readonly pose: Pose; readonly costs: number } | null = null;
  for (const { place, costs: cheapest } of places) {
    if (best && cheapest >= best.costs) break;
    yield;
    const stands = Math.abs(land.heightAt(normalize(place)) - level) < sameHeight ? standsAt(place, ahead, land) : null;
    const whole = cheapest + (stands?.tilt ?? 0) * costs.tilt;
    if (stands && (!best || whole < best.costs)) best = { pose: stands.pose, costs: whole };
  }
  return best?.pose ?? null;
}

export function* wayToParkPatiently(from: Vec3, spot: Vec3, rider: Rider, land: RideLand): Patient<readonly Vec3[] | null> {
  const { ways, sees, cliff, keepsOff } = BOARD_PARKING;
  const metres = distanceBetween(from, spot);
  const goal = metres > sees ? mix(from, spot, sees / metres) : spot;
  const up = normalize(goal);
  const ahead = normalize(tangentPart(rider.forward, up));
  const aside = cross(up, ahead);
  const over = ([x, z]: Flat): Vec3 => add(goal, add(scale(ahead, x), scale(aside, z)));
  const flatOf = (point: Vec3): Flat => [dot(sub(point, goal), ahead), dot(sub(point, goal), aside)];
  const [stands, start] = [flatOf(rider.at), flatOf(from)];
  const isFree = (at: Flat): boolean => {
    if (Math.hypot(at[0] - stands[0], at[1] - stands[1]) < keepsOff) return false;
    const floor = surfaceAt(land, over(at));
    const rises = Math.hypot(...([[cliff.within, 0], [0, cliff.within]] as const).map(([x, z]) => land.heightAt(normalize(over([at[0] + x, at[1] + z]))) - length(floor)));
    return rises < cliff.rises && hasRoom(land, floor);
  };
  const found = [goal, ...Array.from({ length: 6 }, (_, nth) => add(goal, scale(aside, (nth % 2 ? 1 : -1) * 1.5 * (1 + (nth >> 1)))))].slice(0, goal === spot ? 1 : undefined);
  const wayTo = waysFrom(start, isFree, ways);
  for (const end of found) {
    const way = yield* wayTo(flatOf(end));
    if (way) return way.map((at) => add(surfaceAt(land, over(at)), scale(up, HOVER.hangs.still)));
  }
  return null;
}
