/** @central The little white giant in the world. It waits at its place until its friend comes close enough to touch it, and from then on it goes where he goes: beside him, along the way he walked, and through every portal he takes. Where it cannot follow, because he flew off or climbed too far, it is lost, and it finds him again: it comes up from behind, out of his sight, as soon as he is on foot. While it sings with a great giant it stands still, whatever its friend does. After the song `goHome` gives it to the great one, its parent, and from then on it follows that one round the world in the same way. Halfway through a portal it is drawn twice, each half cut at its own side. */
import type { GiantCapsule } from '../life/giant/shape.ts';
import { carriedGiant, packGiantBones } from '../life/giant/bones.ts';
import type { PlacedGiant } from '../life/giant/body.ts';
import { createGiantShape } from '../life/giant/shape.ts';
import type { GiantAsset } from '../life/giant/rig.ts';
import { createLittleBody } from '../life/little-giant/body.ts';
import { type Course, createLittleFeet, runningShare } from '../life/little-giant/gait.ts';
import { type CanWalk, type Heel, heelAt, type HeelWalk, type Leader, stepHeel, throughGate, trailMetres, withCrumb, withGate } from '../life/little-giant/heel.ts';
import { HEEL, HOMECOMING, LITTLE_GIANT, TOGETHER } from '../life/little-giant/plan.ts';
import type { Restore } from '../math/restore.ts';
import { add, cross, distanceBetween, dot, length, mix, normalize, rotateAround, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import { crossingOf, inHole, isPassable } from '../world/portal-crossing.ts';
import { clipPlaneOf, type Crossing, doorwaysOf, footOf, inPortal, OPEN_SPACE, type Passage, passageThrough, type Plane, PORTAL, type PortalPair, steppedThrough } from '../world/portal.ts';
import { noiseAt, type Noise } from './noises.ts';
import type { Ground } from './walker.ts';

export interface LittleFriend extends Leader {
  readonly head: Vec3;
  readonly isOnFoot: boolean;
}

export interface LittleParent extends Leader {
  readonly head: Vec3;
}

export interface LittleWorld {
  readonly friend: LittleFriend;
  readonly crossed: Crossing | null;
  readonly doors: PortalPair | null;
  readonly isSeen: (at: Vec3) => boolean;
  readonly wind: Vec3;
  readonly song: { readonly to: Vec3; readonly share: number } | null;
  readonly parent: LittleParent | null;
  readonly metresAway: (at: Vec3) => number;
}

export interface LittleCopy {
  readonly passage: Passage | null;
  readonly clip: Plane;
}

export interface LittleGiant {
  readonly waitAt: (place: Vec3, facing: Vec3) => void;
  readonly befriend: () => void;
  readonly call: () => void;
  readonly goHome: () => void;
  readonly isFriend: () => boolean;
  readonly isHome: () => boolean;
  readonly at: () => Vec3 | null;
  readonly beak: () => Vec3;
  readonly presence: () => number;
  readonly step: (world: LittleWorld, seconds: number) => void;
  readonly placed: () => PlacedGiant;
  readonly copies: (doors: PortalPair | null) => readonly LittleCopy[];
  readonly bonesOn: (copy: LittleCopy, out: Float32Array) => Float32Array;
  readonly capsules: () => readonly GiantCapsule[];
  readonly noises: () => readonly Noise[];
  readonly keep: () => Restore;
}

type Bond = 'absent' | 'waiting' | 'following' | 'lost';

const WAIST = PORTAL.walkerMiddle;
const HIDES_AFTER = 2.5;
const clamped = (value: number, low: number, high: number): number => Math.max(low, Math.min(high, value));
const waistOf = (at: Vec3): Vec3 => add(at, scale(normalize(at), WAIST));
const nearing = (value: number, goal: number, perSecond: number, seconds: number): number => goal + (value - goal) * Math.exp(-perSecond * seconds);

export function createLittleGiant(asset: GiantAsset, groundUnder: (standing: () => Vec3) => Ground, start: Vec3): LittleGiant {
  let standing = start;
  const ground = groundUnder(() => standing);
  const surface = { under: (direction: Vec3) => ({ radius: Math.max(ground.under(direction).radius, (ground.sea ?? -Infinity) - LITTLE_GIANT.wadesTo) }) };
  const onFloor = (point: Vec3): Vec3 => {
    const up = normalize(point);
    return scale(up, surface.under(up).radius);
  };
  let bond: Bond = 'absent';
  let at = onFloor(start);
  let ahead = normalize(tangentPart([0.3, 1, 0.2], normalize(start)));
  let speed = 0;
  let turning = 0;
  let presence = 0;
  let heel: Heel = heelAt(at);
  let gates: readonly Crossing[] = [];
  let wake: readonly Vec3[] = [];
  let friendWas: Vec3 | null = null;
  let stuckFor = 0;
  let gateFor = 0;
  let lostFor = 0;
  let isHome = false;
  let noises: readonly Noise[] = [];
  const course = (): Course => {
    const up = normalize(at);
    return { at, up, ahead, right: cross(ahead, up), speed, turning };
  };
  const feet = createLittleFeet(surface, course());
  const body = createLittleBody(asset, surface, course(), feet);
  const shape = createGiantShape(asset, LITTLE_GIANT.height, false);

  const walksBetween = (doors: PortalPair | null): CanWalk => (from, to) => {
    const was = standing;
    const steps = Math.max(1, Math.ceil(distanceBetween(from, to) / TOGETHER.probe));
    let isClear = !doors || crossingOf(doors, from, scale(normalize(to), length(from))) === null;
    standing = from;
    for (let step = 1; step <= steps && isClear; step++) {
      const next = onFloor(mix(from, to, step / steps));
      isClear = Math.abs(length(next) - length(standing)) <= LITTLE_GIANT.stepsUp;
      standing = next;
    }
    standing = was;
    return isClear;
  };
  const place = (spot: Vec3, facing: Vec3): void => {
    standing = spot;
    at = onFloor(spot);
    standing = at;
    ahead = normalize(tangentPart(facing, normalize(at)));
    [speed, turning, stuckFor, gateFor, lostFor] = [0, 0, 0, 0, 0];
    [heel, gates] = [heelAt(at), []];
    feet.settle(course());
    body.settle(course(), feet);
  };
  const carry = (crossing: Crossing): void => {
    const passage = passageThrough(crossing.entry, crossing.exit);
    at = passage.point(at);
    ahead = passage.direction(ahead);
    standing = at;
    feet.carry(passage);
    body.carry(passage);
    heel = throughGate(heel);
    gates = gates.slice(1);
    gateFor = 0;
  };

  const leaderOf = (world: LittleWorld): LittleWorld => {
    if (!isHome || !world.parent) return world;
    return { ...world, friend: { ...world.parent, at: onFloor(world.parent.at), isOnFoot: true }, crossed: null };
  };
  const notice = ({ friend, crossed, song }: LittleWorld): void => {
    const hasJumped = friendWas !== null && !crossed && distanceBetween(friendWas, friend.at) > TOGETHER.jump;
    const isFollowed = bond === 'following' && !song;
    if (crossed && friendWas && isFollowed) {
      const { entry } = crossed;
      const across = clamped(inPortal(entry, friendWas)[0], 0.5 - entry.width / 2, entry.width / 2 - 0.5);
      const sill = (metres: number): Vec3 => add(footOf(entry), add(scale(entry.right, across), scale(entry.normal, metres + (entry.mouth ?? 0))));
      heel = withGate(heel, sill(HEEL.gateBefore), sill(-HEEL.gateBeyond));
      gates = [...gates, crossed];
    }
    if (crossed || hasJumped) wake = [];
    if (friend.isOnFoot) {
      if (isFollowed) heel = withCrumb(heel, friend.at);
      const last = wake.at(-1);
      if (!last || distanceBetween(last, friend.at) > TOGETHER.wake.every) wake = [...wake, friend.at].slice(-TOGETHER.wake.kept);
    }
    friendWas = friend.at;
    if (hasJumped && isFollowed) [bond, lostFor] = ['lost', 0];
  };

  const turnTo = (goal: Vec3 | null, quickest: number, seconds: number): number => {
    const up = normalize(at);
    const angle = goal ? Math.atan2(dot(goal, cross(ahead, up)), dot(goal, ahead)) : 0;
    turning = nearing(turning, clamped(angle * 6, -quickest, quickest), 14, seconds);
    ahead = normalize(tangentPart(rotateAround(ahead, up, -turning * seconds), up));
    return angle;
  };
  const tread = (metres: number, climbs: boolean): boolean => {
    const up = normalize(at);
    const most = climbs ? TOGETHER.climbs : LITTLE_GIANT.stepsUp;
    for (const dodge of climbs ? [0] : TOGETHER.dodges) {
      const way = rotateAround(ahead, up, dodge);
      const next = onFloor(add(at, scale(way, metres)));
      const nose = onFloor(add(at, scale(way, metres + TOGETHER.probe)));
      const isOpen = Math.abs(length(next) - length(at)) <= most && length(nose) - length(at) <= most;
      if (!isOpen) continue;
      at = standing = next;
      return true;
    }
    return false;
  };
  const keepOff = (friend: LittleFriend, doors: PortalPair | null, seconds: number): void => {
    const up = normalize(at);
    const away = tangentPart(sub(at, friend.at), up);
    const metres = length(away);
    if (metres >= TOGETHER.keepsOff || distanceBetween(at, friend.at) > 2 * TOGETHER.keepsOff) return;
    const straight = metres > 0.01 ? normalize(away) : cross(ahead, up);
    const push = Math.min(TOGETHER.keepsOff - metres, (TOGETHER.givesWay + friend.speed) * seconds);
    const free = [0, Math.PI / 2, -Math.PI / 2]
      .map((turn) => onFloor(add(at, scale(rotateAround(straight, up, turn), push))))
      .find((next) => Math.abs(length(next) - length(at)) <= LITTLE_GIANT.stepsUp && !(doors && crossingOf(doors, at, next)));
    if (free) at = standing = free;
  };

  const roundTo = (): Vec3 | null => {
    const asked = body.roundTurn();
    return asked === 0 ? null : rotateAround(ahead, normalize(at), -clamped(asked, -TOGETHER.turnsAtMost, TOGETHER.turnsAtMost));
  };

  const follow = (walk: HeelWalk | null, { friend, doors, song }: LittleWorld, seconds: number): void => {
    const before = at;
    const goal = walk && tangentPart(sub(walk.to, at), normalize(at));
    const singsTo = song && normalize(tangentPart(sub(song.to, at), normalize(at)));
    const turnsToSong = singsTo && dot(ahead, singsTo) < Math.cos(TOGETHER.turnsToFriendBeyond) ? singsTo : null;
    const faces = walk ? null : (turnsToSong ?? roundTo());
    const angle = turnTo(goal && length(goal) > 0.05 ? normalize(goal) : faces, LITTLE_GIANT.turnRate * (1 + runningShare(speed)), seconds);
    const isDeep = ground.under(normalize(at)).radius < length(at) - 0.05;
    const pace = walk ? Math.min(walk.metresPerSecond, isDeep ? LITTLE_GIANT.wadingPace : Infinity) * Math.max(0, Math.cos(Math.min(Math.PI, Math.abs(angle) * 1.15))) : 0;
    speed += clamped(pace - speed, -LITTLE_GIANT.braking * seconds, LITTLE_GIANT.acceleration * (1 + friend.speed / 3) * seconds);
    const isFree = speed <= 0.02 || tread(speed * seconds, walk?.climbs ?? false);
    if (!isFree) speed = nearing(speed, 0, 12, seconds);
    keepOff(friend, doors, seconds);
    const [gate] = gates;
    const isAtGate = heel.crumbs[0]?.beyond !== undefined;
    if (gate && isAtGate && steppedThrough(gate.entry, waistOf(before), waistOf(at))) carry(gate);
    const isGettingOn = !walk || distanceBetween(before, at) > 0.3 * TOGETHER.probe * seconds;
    stuckFor = isGettingOn && isFree ? Math.max(0, stuckFor - seconds) : stuckFor + seconds;
    gateFor = gates.length > 0 ? gateFor + seconds : 0;
  };
  const isLost = (friend: LittleFriend): boolean => {
    if (gates.length > 0) return gateFor > TOGETHER.gateSeconds;
    const metres = distanceBetween(at, friend.at);
    const most = isHome ? HOMECOMING.lostBeyond : TOGETHER.lostBeyond;
    return metres > most || trailMetres(at, heel) > 2 * most || (stuckFor > TOGETHER.stuckSeconds && metres > TOGETHER.stuckBeyond);
  };
  const find = ({ friend, isSeen, doors }: LittleWorld): void => {
    if (!friend.isOnFoot) return;
    const canWalk = walksBetween(doors);
    const right = cross(friend.heading, normalize(friend.at));
    const isNew = wake.length < TOGETHER.wake.nearest;
    const behind = wake.filter((spot) => distanceBetween(spot, friend.at) > TOGETHER.wake.nearest);
    const beside = [right, scale(right, -1), scale(friend.heading, -1), friend.heading].map((way) => add(friend.at, scale(way, 1.6))).filter((spot) => canWalk(friend.at, spot));
    const unseen = [...behind].reverse().find((spot) => !isSeen(waistOf(spot)));
    const spot = isNew ? beside[0] : (unseen ?? (lostFor > HIDES_AFTER ? (beside.find((each) => !isSeen(waistOf(each))) ?? beside[0]) : undefined));
    if (!spot) return;
    presence = isNew || spot === unseen ? 1 : 0;
    place(spot, friend.heading);
    bond = 'following';
  };
  const wait = (friend: LittleFriend, seconds: number): void => {
    turnTo(roundTo(), LITTLE_GIANT.turnRate / 2, seconds);
    if (friend.isOnFoot && distanceBetween(friend.at, at) < TOGETHER.touches) bond = 'following';
  };

  const isFriend = (): boolean => !isHome && (bond === 'following' || bond === 'lost');
  const lookedAt = (friend: LittleFriend): Vec3 | null => {
    if (bond === 'waiting') return distanceBetween(friend.at, at) < TOGETHER.greetsWithin ? friend.head : null;
    return heel.isResting ? friend.head : null;
  };
  return {
    waitAt: (spot, facing) => {
      place(spot, facing);
      [bond, presence, isHome] = ['waiting', 1, false];
    },
    befriend: () => {
      if (bond === 'waiting') bond = 'following';
    },
    call: () => {
      if (isFriend()) [bond, wake] = ['lost', []];
    },
    goHome: () => {
      if (!isFriend()) return;
      isHome = true;
      [heel, gates, wake, friendWas, stuckFor, gateFor] = [heelAt(at), [], [], null, 0, 0];
    },
    isFriend,
    isHome: () => isHome,
    at: () => (bond === 'absent' ? null : at),
    beak: body.beak,
    presence: () => (bond === 'absent' || bond === 'lost' ? 0 : presence),
    step: (seen, seconds) => {
      const world = leaderOf(seen);
      const { friend } = world;
      noises = [];
      notice(world);
      if (bond === 'absent') return;
      if (bond === 'lost') {
        lostFor += seconds;
        find(world);
        return;
      }
      if (bond === 'waiting') {
        if (distanceBetween(at, friend.at) > TOGETHER.steppedWithin) return;
        wait(friend, seconds);
      } else if (world.song) {
        follow(null, world, seconds);
      } else {
        const { heel: now, walk } = stepHeel(heel, at, friend, walksBetween(world.doors), seconds);
        heel = now;
        if (heel.crumbs.length === 0) gates = [];
        follow(walk, world, seconds);
        if (isLost(friend)) {
          [bond, lostFor] = ['lost', 0];
          return;
        }
      }
      presence = Math.min(1, presence + seconds / TOGETHER.fadeSeconds);
      feet.step(course(), seconds, body.catches());
      body.step(course(), feet, { to: world.song?.to ?? lookedAt(friend), sings: world.song?.share ?? 0 }, { wind: world.wind, metresAway: world.metresAway(at) }, seconds);
      const waters = { ground, waterRadius: ground.sea ?? 0 };
      noises = feet.treads().map((each) => noiseAt('patter', each.at, TOGETHER.treadStrength * (0.6 + 0.4 * runningShare(speed)), false, waters));
    },
    placed: body.placed,
    copies: (doors) => {
      const waist = waistOf(at);
      const doorway = doors && isPassable(doors) ? doorwaysOf(doors, waist).find(({ entry }) => {
        const before = inPortal(entry, waist)[2];
        return before >= 0 && before < TOGETHER.straddles && inHole(entry, waist);
      }) : undefined;
      if (!doorway) return [{ passage: null, clip: OPEN_SPACE }];
      return [{ passage: null, clip: clipPlaneOf(doorway.entry) }, { passage: passageThrough(doorway.entry, doorway.exit), clip: clipPlaneOf(doorway.exit) }];
    },
    bonesOn: ({ passage }, out) => {
      const placed: PlacedGiant = passage ? carriedGiant(body.placed(), passage) : body.placed();
      return packGiantBones(asset, placed, LITTLE_GIANT.height, out);
    },
    capsules: () => shape(body.placed()),
    noises: () => noises,
    keep: () => {
      const kept = { bond, at, ahead, speed, turning, presence, heel, gates, wake, friendWas, stuckFor, gateFor, lostFor, isHome, standing };
      const restores = bond === 'absent' ? [] : [feet.keep(), body.keep()];
      return () => {
        ({ bond, at, ahead, speed, turning, presence, heel, gates, wake, friendWas, stuckFor, gateFor, lostFor, isHome, standing } = kept);
        noises = [];
        restores.forEach((restore) => restore());
      };
    },
  };
}
