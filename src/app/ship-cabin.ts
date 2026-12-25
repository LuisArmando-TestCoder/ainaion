/** @central The inside of the great ship as the picture needs it. It knows whether the eye is outside, on its way through the skin, in the seat or walking the deck, says so to the one who builds and frees the rooms, and hands the picture the rooms with the lever, the wheel, the ramp and the instruments as the flight has them. Every camera in here is kept in the ship's own metres, so that nothing shakes at any speed. */
import type { CameraPose } from '../engine/camera/index.ts';
import type { InteriorShown } from '../engine/gpu/index.ts';
import { add, foundIn, joined, lookAt, type Mat4, mix, multiply, normalize, perspectiveReversedInfinite, placedBy, type Pose, rotateByQuaternion, scale, smoothstep, sub, turnAbout, undone, type Vec3 } from '../engine/math/index.ts';
import type { Craft, Helm } from '../engine/physics/index.ts';
import { DECK, hatchAngle, INTERIOR_MOVERS, type InteriorMover, isInsideHull, THROTTLE_AT, YOKE_AT } from '../engine/world/index.ts';
import { createInteriorKeeper, type InteriorState } from './interior-keeper.ts';
import { INTO_THE_SHIP, passageFrame, passageSeen, type PassageSeen } from './ship-passage.ts';
import { createShipWalk, type ShipWalk } from './ship-walk.ts';

export const CABIN = { near: 0.03, yokeTurns: 0.75, yokePulls: 0.16, yokeEases: 9, throttleSwings: 0.75, looksBack: 2.35, backEases: 5, slidesFrom: 0.45 } as const;

export interface CabinSituation {
  readonly ship: Pose;
  readonly outside: CameraPose;
  readonly isSeated: boolean;
  readonly isLed: boolean;
  readonly isInFirstPerson: boolean;
  readonly mayLook: boolean;
  readonly looksBack: boolean;
  readonly turned: readonly [around: number, up: number];
  readonly isLooking: boolean;
  readonly fieldOfView: number;
  readonly hatch: number;
}

export interface Dials {
  readonly craft: Craft;
  readonly height: number;
  readonly air: number;
  readonly sun: Vec3;
}

export interface ShipCabin {
  readonly walk: ShipWalk;
  readonly helm: (helm: Helm, seconds: number) => void;
  readonly look: (now: CabinSituation, seconds: number) => CameraPose;
  readonly shown: (ship: Pose, camera: CameraPose, aspect: number, blend: number, hatch: number, dials: Dials) => InteriorShown | undefined;
  readonly share: () => number;
  readonly state: () => InteriorState;
}

const STILL: Mat4 = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

export function matrixOf({ at, turn, size }: Pose): Mat4 {
  const [x, y, z] = ([[1, 0, 0], [0, 1, 0], [0, 0, 1]] as const).map((way) => scale(rotateByQuaternion(turn, way), size)) as [Vec3, Vec3, Vec3];
  return new Float32Array([...x, 0, ...y, 0, ...z, 0, ...at, 1]);
}

function turnedAbout(pivot: Vec3, turn: Pose['turn'], slid: Vec3 = [0, 0, 0]): Mat4 {
  return matrixOf({ at: add(sub(pivot, rotateByQuaternion(turn, pivot)), rotateByQuaternion(turn, slid)), turn, size: 1 });
}

const intoShip = (ship: Pose, { eye, target, up, fieldOfView }: CameraPose): CameraPose => ({ eye: foundIn(ship, eye), target: foundIn(ship, target), up: rotateByQuaternion(undone(ship.turn), up), fieldOfView });
const outOfShip = (ship: Pose, { eye, target, up, fieldOfView }: CameraPose): CameraPose => ({ eye: placedBy(ship, eye), target: placedBy(ship, target), up: rotateByQuaternion(ship.turn, up), fieldOfView });
const blended = (before: CameraPose, now: CameraPose, share: number): CameraPose => ({ eye: mix(before.eye, now.eye, share), target: mix(before.target, now.target, share), up: normalize(mix(before.up, now.up, share)), fieldOfView: before.fieldOfView + (now.fieldOfView - before.fieldOfView) * share });

interface Inner {
  readonly view: CameraPose;
  readonly passes: Pick<PassageSeen, 'travelled' | 'shown'> | null;
}

export function createShipCabin(): ShipCabin {
  const walk = createShipWalk();
  const keeper = createInteriorKeeper();
  let share = 0;
  let isTaken = false;
  let back = 0;
  let hands: readonly [turned: number, pulled: number] = [0, 0];
  let [before, now]: [Inner | null, Inner | null] = [null, null];

  const movers = (hatch: number, throttle: number, passage: Mat4): readonly Mat4[] => {
    const { hinge, reaches, long } = DECK.hatch;
    const drop = turnAbout([1, 0, 0], -hatchAngle(hatch));
    const each: Readonly<Record<InteriorMover, Mat4>> = {
      fixed: STILL,
      ramp: turnedAbout([0, DECK.floor, hinge], drop),
      slide: turnedAbout([0, DECK.floor, hinge], drop, [0, 0, (long - reaches) * smoothstep(CABIN.slidesFrom, 1, hatch)]),
      yoke: turnedAbout(YOKE_AT, joined(turnAbout([1, 0, 0], hands[1]), turnAbout([0, 0, 1], hands[0]))),
      throttle: turnedAbout(THROTTLE_AT, turnAbout([1, 0, 0], (throttle - 0.5) * CABIN.throttleSwings)),
      passage,
    };
    return INTERIOR_MOVERS.map((mover) => each[mover]);
  };

  return {
    walk,
    helm: ({ pitch, yaw, roll }, seconds) => {
      const ease = 1 - Math.exp(-CABIN.yokeEases * seconds);
      const [turned, pulled] = [Math.max(-1, Math.min(1, yaw * 0.8 + roll)) * CABIN.yokeTurns, -pitch * CABIN.yokePulls];
      hands = [hands[0] + (turned - hands[0]) * ease, hands[1] + (pulled - hands[1]) * ease];
    },
    look: ({ ship, outside, isSeated, isLed, isInFirstPerson, mayLook, looksBack, turned, isLooking, fieldOfView, hatch }, seconds) => {
      before = now;
      if (!isSeated) {
        walk.settle();
        [share, back, isTaken, now] = [0, 0, false, null];
        const seen = intoShip(ship, outside);
        keeper.step({ wanted: isLed && isInFirstPerson ? 'whole' : hatch > 0 ? 'shell' : 'nothing', passes: false, eye: seen.eye, looking: normalize(sub(seen.target, seen.eye)) });
        return outside;
      }
      if (!isTaken) [share, isTaken] = [isInFirstPerson ? 1 : 0, true];
      if (!isInFirstPerson && walk.isUp()) walk.sit();
      const goesIn = isInFirstPerson || walk.risen() > 0;
      share = Math.max(0, Math.min(1, share + (goesIn ? seconds / INTO_THE_SHIP.inSeconds : -seconds / INTO_THE_SHIP.outSeconds)));
      walk.look(mayLook || walk.isUp() ? turned : [0, 0], isLooking, !mayLook && !walk.isUp(), seconds);
      back += ((looksBack ? CABIN.looksBack : 0) - back) * (1 - Math.exp(-CABIN.backEases * seconds));
      const inside = { ...walk.view(back), fieldOfView };
      const passes = share > 0 && share < 1;
      keeper.step({ wanted: goesIn || share > 0 ? 'whole' : hatch > 0 ? 'shell' : 'nothing', passes: passes || (goesIn && share < 1), eye: inside.eye, looking: normalize(sub(inside.target, inside.eye)) });
      if (share <= 0) {
        now = null;
        return outside;
      }
      const passing = passes ? passageSeen(intoShip(ship, outside), inside, share) : null;
      now = { view: passing?.view ?? inside, passes: passing && { travelled: passing.travelled, shown: passing.shown } };
      return outOfShip(ship, now.view);
    },
    shown: (ship, camera, aspect, blend, hatch, { craft, height, air, sun }) => {
      const sections = keeper.sections();
      if (sections.length === 0) return undefined;
      const view = now && before ? blended(before.view, now.view, blend) : (now?.view ?? intoShip(ship, camera));
      const passes = now?.passes ?? null;
      const travelled = passes ? (before?.passes ? before.passes.travelled + (passes.travelled - before.passes.travelled) * blend : passes.travelled) : 0;
      const isInside = passes ? passes.shown > 0 : now !== null || isInsideHull(view.eye);
      const into = undone(ship.turn);
      return {
        isInside,
        clipFromShip: multiply(perspectiveReversedInfinite(view.fieldOfView, aspect, CABIN.near), lookAt(view.eye, view.target, view.up)),
        worldFromShip: matrixOf(ship),
        eye: view.eye,
        sun: rotateByQuaternion(into, sun),
        top: rotateByQuaternion(into, normalize(ship.at)),
        air,
        dials: [craft.throttle, craft.spool, craft.boost, craft.leap],
        flight: [Math.hypot(...craft.velocity), height, 0, Math.min(1, hatch)],
        passage: [travelled, passes?.shown ?? 0],
        movers: movers(hatch, craft.throttle, passes ? passageFrame(view, travelled) : STILL),
        sections: isInside || hatch > 0 ? sections : [],
      };
    },
    share: () => share,
    state: keeper.state,
  };
}
