/** @central The solid part of a giant at one moment: hips, spine, neck, head, legs. The feet decide everything, and a being that climbs is answered by it: the head turns to look and a leg that is climbed is lifted. The ground under the four feet, smoothed over the step ahead and behind, sets how high and how tilted the body rides, the hips and the chest rise over whichever leg is carrying them, the body sinks far enough, and ahead of time, for the leg that will stretch most in the next moments, and then each leg folds to meet its foot. */
import { rotateByQuaternion, type Quaternion } from '../../math/dual-quaternion.ts';
import { keepTuples } from '../../math/packed.ts';
import { blendedTurn, joined, NO_TURN, turnAbout } from '../../math/quaternion.ts';
import { add, dot, mix, normalize, scale, sub, type Vec3 } from '../../math/vec3.ts';
import { createSteps, cycleOf, type Foot, frameTurn, type GiantTerrain, heading, type Steps, wave } from './gait.ts';
import { createLeg, foldLeg, type Leg } from './leg.ts';
import { GIANT, GIANT_ANSWERS, GIANT_REST, LEG_NAMES, type LegName, strideMetres } from './plan.ts';
import { type GiantAsset, giantBone } from './rig.ts';
import type { Route, RouteFrame } from './route.ts';

export interface PlacedGiant {
  readonly turns: Quaternion[];
  readonly places: Vec3[];
}

export function keepPlaced({ turns, places }: PlacedGiant): () => PlacedGiant {
  const [turnsKept, placesKept] = [keepTuples(turns), keepTuples(places)];
  return () => ({ turns: turnsKept(), places: placesKept() });
}

export interface Bearing {
  readonly stands: number;
  readonly attends: Vec3 | null;
  readonly rolls: number;
  readonly headRolls: number;
  readonly watches: { readonly at: Vec3; readonly share: number } | null;
  readonly lifts: { readonly leg: LegName; readonly share: number; readonly kick: number } | null;
}

export const WALKING: Bearing = { stands: 0, attends: null, rolls: 0, headRolls: 0, watches: null, lifts: null };

export interface GiantBody {
  readonly steps: Steps;
  readonly route: Route;
  readonly solidBones: readonly number[];
  readonly pose: (travelled: number, seconds: number, bearing?: Bearing) => PlacedGiant;
}

type PerLeg<Value> = Readonly<Record<LegName, Value>>;

const AHEAD: Vec3 = [1, 0, 0];
const UP: Vec3 = [0, 1, 0];
const ACROSS: Vec3 = [0, 0, 1];
const BENDS = { hind: [-1, 1.25], fore: [0.55, -1.2] } as const;
const H = GIANT.height;
const SINKS_FROM = 0.03;
export const GLIDE = { nodes: 7, looks: 4, kept: 64 } as const;

const perLeg = <Value>(make: (leg: LegName) => Value): PerLeg<Value> => Object.fromEntries(LEG_NAMES.map((leg) => [leg, make(leg)])) as PerLeg<Value>;
const emptyGiant = (bones: number): PlacedGiant => ({ turns: new Array<Quaternion>(bones), places: new Array<Vec3>(bones) });
const splineShares = (t: number): readonly number[] => [(1 - t) ** 3 / 6, (3 * t ** 3 - 6 * t ** 2 + 4) / 6, (-3 * t ** 3 + 3 * t ** 2 + 3 * t + 1) / 6, t ** 3 / 6];
function keptNodes(perStride: number, make: (travelled: number) => readonly number[]): (node: number) => readonly number[] {
  const kept = new Map<number, readonly number[]>();
  return (node) => {
    const known = kept.get(node);
    if (known) return known;
    const made = make((node * strideMetres) / perStride);
    if (kept.size >= GLIDE.kept) kept.delete(kept.keys().next().value!);
    kept.set(node, made);
    return made;
  };
}

const averageOf = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
const twisted = (yaw: number, pitch: number, roll: number): Quaternion => joined(turnAbout(UP, -yaw), joined(turnAbout(ACROSS, pitch), turnAbout(AHEAD, roll)));

function carried(left: LegName, right: LegName, travelled: number): { readonly rise: number; readonly lean: number; readonly swingShare: number } {
  const middle = cycleOf(left, travelled).share - GIANT.onGround / 2;
  const middleRight = cycleOf(right, travelled).share - GIANT.onGround / 2;
  return { rise: (wave(middle, 2) + wave(middleRight, 2)) / 2, lean: wave(middleRight) - wave(middle), swingShare: Math.sin(2 * Math.PI * middle) };
}

export function createGiantBody(asset: GiantAsset, route: Route, terrain: GiantTerrain): GiantBody {
  const { bones, offsets } = asset;
  const bone = (name: string): number => giantBone(asset, name);
  const at = (name: string): Vec3 => bones[bone(name)]!.at;
  const [hips, loin, back, chest] = ['hips', 'loin', 'back', 'chest'].map(bone) as [number, number, number, number];
  const neck = ['neck low', 'neck middle', 'neck high', 'head', 'beak'].map(bone);
  const legBones = perLeg((leg) => ['upper', 'middle', 'lower', 'foot', 'toe'].map((part) => bone(`${leg} ${part}`)));
  const legs = perLeg((leg): Leg => createLeg({
    upper: scale(sub(at(`${leg} middle`), at(`${leg} upper`)), H),
    middle: scale(sub(at(`${leg} lower`), at(`${leg} middle`)), H),
    lower: scale(sub(at(`${leg} foot`), at(`${leg} lower`)), H),
    bend: leg.startsWith('hind') ? BENDS.hind : BENDS.fore,
  }));
  const steps = createSteps(route, terrain, perLeg((leg) => ({ toe: at(`${leg} toe`), ankle: at(`${leg} foot`) })));
  const solidBones = bones.flatMap(({ limb, name }, index) => (limb === 'body' || limb === 'leg' || name === 'beak' || name.endsWith(' toe') ? [index] : []));
  const wheelbase = (at('fore left toe')[0] + at('fore right toe')[0] - at('hind left toe')[0] - at('hind right toe')[0]) / 2;
  const track = (at('fore right toe')[2] + at('hind right toe')[2] - at('fore left toe')[2] - at('hind left toe')[2]) / 2;

  const feetAt = (travelled: number): PerLeg<Foot> => perLeg((leg) => steps.foot(leg, travelled));
  const groundAt = keptNodes(GLIDE.nodes, (travelled) => {
    const feet = feetAt(travelled);
    const ground = (...names: readonly LegName[]): number => averageOf(names.map((leg) => feet[leg].groundRadius));
    return [
      ground(...LEG_NAMES),
      Math.atan((ground('fore left', 'fore right') - ground('hind left', 'hind right')) / (wheelbase * H)) * GIANT.slopeFollow,
      Math.atan((ground('hind left', 'fore left') - ground('hind right', 'fore right')) / (track * H)) * GIANT.slopeFollow * 0.5,
    ];
  });
  const glidedOver = (nodes: (node: number) => readonly number[], travelled: number): readonly number[] => {
    const place = (travelled / strideMetres) * GLIDE.nodes;
    const first = Math.floor(place) - 1;
    const shares = splineShares(place - Math.floor(place));
    return nodes(first).map((_, slot) => shares.reduce((sum, share, index) => sum + share * nodes(first + index)[slot]!, 0));
  };

  const placeChild = (placed: PlacedGiant, child: number, turn: Quaternion): void => {
    const parent = bones[child]!.parent;
    placed.places[child] = add(placed.places[parent]!, scale(rotateByQuaternion(placed.turns[parent]!, offsets[child]!), H));
    placed.turns[child] = turn;
  };

  const lookingAt = (frame: RouteFrame, bearing: Bearing, walking: number, seconds: number): { readonly aside: number; readonly up: number } => {
    const onward = lookingAbout(frame, bearing, walking, seconds);
    if (!bearing.watches) return onward;
    const { at: seen, share } = bearing.watches;
    const away = sub(seen, scale(frame.up, terrain.waterRadius));
    const aside = Math.max(-GIANT_REST.looksAside, Math.min(GIANT_REST.looksAside, Math.atan2(dot(away, frame.right), dot(away, frame.ahead))));
    const { most, perRise } = GIANT_ANSWERS.watches;
    const up = Math.max(-most, Math.min(most, (dot(away, frame.up) / H - at('hips')[1]) * perRise));
    return { aside: onward.aside + (aside - onward.aside) * share, up: onward.up + (up - onward.up) * share };
  };

  const lookingAbout = (frame: RouteFrame, { attends, stands }: Bearing, walking: number, seconds: number): { readonly aside: number; readonly up: number } => {
    if (!attends || stands === 0) return { aside: walking, up: 0 };
    const away = sub(attends, scale(frame.up, terrain.waterRadius));
    const aside = Math.max(-GIANT_REST.looksAside, Math.min(GIANT_REST.looksAside, Math.atan2(dot(away, frame.right), dot(away, frame.ahead))));
    const breath = GIANT_REST.breathes * Math.sin((2 * Math.PI * seconds) / GIANT_REST.breathSeconds);
    return { aside: walking + (aside - walking) * stands, up: (GIANT_REST.singsUp + breath) * stands };
  };

  const layTrunk = (placed: PlacedGiant, frame: RouteFrame, travelled: number, seconds: number, bearing: Bearing): void => {
    const [ground, pitch, roll] = glidedOver(groundAt, travelled) as [number, number, number];
    const base = joined(frameTurn(frame), twisted(0, pitch, roll));
    const behind = carried('hind left', 'hind right', travelled);
    const front = carried('fore left', 'fore right', travelled);
    const spineLength = (at('chest')[0] - at('hips')[0]) * H;
    const trunkPitch = Math.asin(((front.rise - behind.rise) * GIANT.bob * H) / spineLength);
    const hipTurn = joined(base, twisted(GIANT.hipYaw * behind.swingShare, trunkPitch, -GIANT.hipRoll * behind.lean * 0.5 + bearing.rolls));
    const chestTurn = joined(base, twisted(-GIANT.chestYaw * front.swingShare, trunkPitch, -GIANT.hipRoll * front.lean * 0.4 + bearing.rolls));
    const aside = GIANT.sway * H * behind.lean * 0.5;
    const rise = (GIANT.bob * behind.rise - GIANT.crouch) * H;
    const middle = add(scale(frame.up, ground + rise), scale(frame.right, aside));
    placed.places[hips] = add(middle, scale(rotateByQuaternion(base, at('hips')), H));
    placed.turns[hips] = hipTurn;
    placeChild(placed, loin, blendedTurn([hipTurn, chestTurn], [0.67, 0.33]));
    placeChild(placed, back, blendedTurn([hipTurn, chestTurn], [0.33, 0.67]));
    placeChild(placed, chest, chestTurn);
    const turning = Math.max(-GIANT.mostLook, Math.min(GIANT.mostLook, heading(frame, route.at(travelled + GIANT.looksAheadMetres)) * 0.8));
    const gaze = GIANT.gazeRadians * Math.sin((2 * Math.PI * seconds) / GIANT.gazeSeconds) * Math.sin((2 * Math.PI * seconds) / (GIANT.gazeSeconds * 0.37));
    const nod = GIANT.nod * wave(travelled / strideMetres + 0.1, 2);
    const looks = lookingAt(frame, bearing, turning + gaze, seconds);
    const headTurn = joined(joined(frameTurn(frame), twisted(0, pitch * 0.4, 0)), twisted(looks.aside, nod + looks.up, bearing.headRolls));
    neck.forEach((each, index) => {
      const share = Math.min(1, (index + 1) / 4);
      placeChild(placed, each, blendedTurn([chestTurn, headTurn], [1 - share, share]));
    });
    LEG_NAMES.forEach((leg) => placeChild(placed, legBones[leg][0]!, NO_TURN));
  };

  const strainOn = (placed: PlacedGiant, leg: LegName, foot: Foot, up: Vec3): number => {
    const offset = sub(placed.places[legBones[leg][0]!]!, foot.ankle);
    const height = dot(offset, up);
    const reach = legs[leg].reach * GIANT.fullStretch;
    return height - Math.sqrt(Math.max(0, reach * reach - Math.max(0, dot(offset, offset) - height * height)));
  };

  const sinkNeededAt = keptNodes(GLIDE.nodes * GLIDE.looks, (travelled) => {
    const frame = route.at(travelled);
    const feet = feetAt(travelled);
    const placed = emptyGiant(bones.length);
    layTrunk(placed, frame, travelled, 0, WALKING);
    return [Math.max(0, ...LEG_NAMES.map((leg) => strainOn(placed, leg, feet[leg], frame.up)))];
  });
  const sinkHeldAt = (node: number): readonly number[] => [Math.max(...Array.from({ length: 2 * GLIDE.looks + 1 }, (_, index) => sinkNeededAt((node - 1) * GLIDE.looks + index)[0]!))];

  const putDown = (foot: Foot, leg: LegName, stands: number): Foot => {
    if (foot.isDown || stands === 0) return foot;
    const under = normalize(foot.toe);
    const down = scale(under, terrain.under(under).radius + GIANT.standsBelowToe[leg] * H);
    const lowered = sub(mix(foot.toe, down, stands), foot.toe);
    return { ...foot, toe: add(foot.toe, lowered), ankle: add(foot.ankle, lowered) };
  };

  const lifted = (foot: Foot, leg: LegName, { lifts }: Bearing, frame: RouteFrame): Foot => {
    if (lifts?.leg !== leg) return foot;
    const raised = scale(add(scale(frame.up, GIANT_ANSWERS.lifts.metres), scale(frame.ahead, GIANT_ANSWERS.lifts.ahead + GIANT_ANSWERS.lifts.kicks.metres * lifts.kick)), lifts.share);
    return { ...foot, toe: add(foot.toe, raised), ankle: add(foot.ankle, raised) };
  };

  const pose = (travelled: number, seconds: number, bearing: Bearing = WALKING): PlacedGiant => {
    const frame = route.at(travelled);
    const feet = perLeg((leg) => lifted(putDown(steps.foot(leg, travelled), leg, bearing.stands), leg, bearing, frame));
    const placed = emptyGiant(bones.length);
    layTrunk(placed, frame, travelled, seconds, bearing);
    const held = glidedOver(sinkHeldAt, travelled)[0]!;
    const settles = Math.max(bearing.stands, Math.min(1, Math.abs(bearing.rolls) / SINKS_FROM));
    const needed = settles > 0 ? Math.max(held, ...LEG_NAMES.map((leg) => strainOn(placed, leg, feet[leg], frame.up))) : held;
    const sunk = scale(frame.up, -(held + (needed - held) * settles));
    solidBones.forEach((each) => {
      if (placed.places[each]) placed.places[each] = add(placed.places[each], sunk);
    });
    LEG_NAMES.forEach((leg) => {
      const [upper, middle, lower, foot, toe] = legBones[leg] as [number, number, number, number, number];
      const folded = foldLeg(legs[leg], placed.turns[leg.startsWith('hind') ? hips : chest]!, placed.places[upper]!, feet[leg].ankle);
      placed.turns[upper] = folded.turns[0];
      placeChild(placed, middle, folded.turns[1]);
      placeChild(placed, lower, folded.turns[2]);
      placed.places[foot] = feet[leg].ankle;
      placed.turns[foot] = feet[leg].turn;
      placed.places[toe] = feet[leg].toe;
      placed.turns[toe] = feet[leg].turn;
    });
    return placed;
  };
  return { steps, route, solidBones, pose };
}
