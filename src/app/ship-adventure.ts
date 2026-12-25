/** @central Everything about the great ship in one place for the composition root: it waits for a stunt overhead and lets it go wrong, runs the journey and the cockpit on a clock of its own, so choosing another hour never burns a fire out, and gives the picture, the sound and the words on the screen what they need. */
import { type ShipVoyage } from './listening.ts';
import { type CameraPose } from '../engine/camera/index.ts';
import { STEP_SECONDS } from '../engine/clock/index.ts';
import { type CastingBody, GREAT_PIECE_FLOATS, packPieces, packPuffs, plumeFloats } from '../engine/gpu/index.ts';
import { COLLISION, type ShownShip, STUNTS, type Told, toldBy } from '../engine/life/index.ts';
import { add, distanceBetween, length, normalize, placedBy, type Pose, rotateByQuaternion, scale, type Vec3 } from '../engine/math/index.ts';
import { asRoom, createStarHunt, type FlightSpace, type Helm, type HuntShown, isLeaping, noseOf, SPACEFLIGHT, STAR_HUNT } from '../engine/physics/index.ts';
import { type Rush, GREAT_MUZZLES, GREAT_SHIP, groundNormal, type Landing, landingAt, landingPoint, nearestLanding, PLANET, ringAround } from '../engine/world/index.ts';
import { type Hold, rockKilograms } from '../engine/matter/index.ts';
import { mostOf, ROCK_NAMES, written } from './haul.ts';
import type { ShipHeard } from './audio/ship-voice.ts';
import { createCockpit } from './cockpit.ts';
import type { GlanceHands } from './glance.ts';
import type { Marked } from './flight-marks.ts';
import { createShipJourney, type JourneyWorld, type ShipEvent } from './ship-journey.ts';
import type { SkyFlock } from './sky-flock.ts';

export const ADVENTURE = {
  landingRings: [0, 14, 28, 42, 56, 72, 90, 110],
  landingBearings: 9,
  quakes: { blast: 0.16, lands: 0.34, fullWithin: 14 },
  asksAgainSeconds: 3,
  calledWithin: 340,
  callsAgainSeconds: 12,
  greatShipFrom: 16,
  inSpaceFrom: 260,
  aimMetres: 900,
  homeFrom: 2500,
  spaceToldSeconds: 14,
  haulToldSeconds: 7,
  namesTold: 4,
} as const;

export interface AdventureShown {
  readonly pieces: Float32Array;
  readonly puffs: Float32Array;
  readonly puffCount: number;
  readonly casting: readonly CastingBody[];
  readonly isAboard: boolean;
  readonly struck: HuntShown;
  readonly rush: Rush;
}

export interface PilotHands {
  readonly isUsing: boolean;
  readonly helm: Helm;
  readonly fires: boolean;
  readonly worldSeconds: number;
  readonly scooped: boolean;
  readonly mayAct: boolean;
  readonly being: Vec3;
  readonly forward: Vec3;
  readonly wind: Vec3;
  readonly camera: CameraPose;
}

export interface Words extends Told {
  readonly held: number;
}

export interface ShipAdventure {
  readonly isSeated: () => boolean;
  readonly hasAtHand: () => boolean;
  readonly strays: () => readonly ShownShip[];
  readonly fly: (helm: Helm, isUsing: boolean, seconds: number) => { readonly at: Vec3; readonly forward: Vec3 };
  readonly step: (hands: PilotHands, seconds: number) => void;
  readonly look: (walking: CameraPose, zoom: number, inside: boolean, hands: GlanceHands, seconds: number) => CameraPose;
  readonly shown: (blend: number, eye: Vec3) => AdventureShown;
  readonly topAt: (direction: Vec3) => number;
  readonly heard: () => ShipHeard;
  readonly voyage: () => ShipVoyage;
  readonly quake: () => number;
  readonly words: () => Words;
  readonly marks: () => Marked | null;
  readonly forceCollision: () => void;
  readonly wreckAt: () => Vec3 | null;
  readonly greatShipNear: (being: Vec3) => Vec3 | null;
  readonly greatShipPose: () => Pose | null;
  readonly raiseGreatShip: (metres: number) => void;
  readonly abandonSeat: () => void;
  readonly launch: () => void;
  readonly rush: () => Rush;
  readonly state: () => { readonly toward: Vec3 | null; readonly lying: readonly Vec3[]; readonly chapter: string; readonly mode: string; readonly metresPerSecond: number; readonly height: number; readonly held: Readonly<Record<string, number>>; readonly broken: number; readonly target: number | null; readonly targetAt: Vec3 | null; readonly atoms: Readonly<Record<string, number>> };
}

export interface AdventureParts {
  readonly hold: Hold;
  readonly flock: SkyFlock;
  readonly world: JourneyWorld;
  readonly space: FlightSpace;
  readonly stepOutAt: (direction: Vec3, facing: Vec3) => void;
  readonly boarded: () => void;
  readonly meeting: (at: Vec3) => void;
}

export function createShipAdventure({ hold, flock, world, space, stepOutAt, boarded, meeting }: AdventureParts): ShipAdventure {
  const journey = createShipJourney(world);
  const landingUnder = (from: Vec3): { readonly landing: Landing; readonly normal: Vec3 } | null => {
    for (const metres of ADVENTURE.landingRings) {
      for (const direction of metres === 0 ? [normalize(from)] : ringAround(normalize(from), metres, ADVENTURE.landingBearings)) {
        const landing = landingAt(world.landing, direction, GREAT_SHIP.room, false);
        if (landing) return { landing, normal: groundNormal(world.landing.groundRadius, direction, GREAT_SHIP.room / 2) };
      }
    }
    return null;
  };
  const hunt = createStarHunt();
  const roomsInSpace = { ...space, get rooms() {
    return isHunting ? hunt.near().filter(({ rock, at }) => distanceBetween(at, being) < STAR_HUNT.roomsWithin + rock.radius).map(asRoom) : space.rooms;
  } };
  const cockpit = createCockpit(roomsInSpace, landingUnder);
  const pieces = new Float32Array(GREAT_PIECE_FLOATS);
  const puffs = plumeFloats();
  let isHunting = false;
  let hauled: { readonly line: string; readonly since: number } | null = null;
  let spaceSeconds = 0;
  let now = 0;
  let askedAt = COLLISION.unasked as number;
  let isForced = false;
  let calledAt = 0;
  let wasUsing = true;
  let being: Vec3 = [0, PLANET.radius, 0];
  let events: readonly ShipEvent[] = [];
  let modeBefore = cockpit.mode();

  const strayShips = (): readonly ShownShip[] => flock.flock().ships.slice(-COLLISION.ships);
  const areNear = (): boolean => strayShips().every(({ at }) => distanceBetween(at, being) < (isForced ? ADVENTURE.calledWithin : COLLISION.within));
  const awaitCollision = (): void => {
    if (journey.story().chapter !== 'calm' || now < askedAt) return;
    const { stunt } = flock.flock();
    const isMidStunt = stunt !== null && stunt.flown / STUNTS[stunt.name].seconds >= COLLISION.stuntShare;
    if (stunt === null && now < askedAt + COLLISION.patience && !isForced) {
      flock.flyStunt();
      return;
    }
    if (isForced && !areNear() && now > calledAt + ADVENTURE.callsAgainSeconds) {
      flock.summon(being, now);
      calledAt = now;
    }
    if (!areNear() || !(isMidStunt || isForced || now > askedAt + COLLISION.patience)) return;
    if (!journey.collide(strayShips(), being, now)) {
      askedAt = now + ADVENTURE.asksAgainSeconds;
      return;
    }
    flock.letGo(COLLISION.ships);
    if (isForced) meeting(journey.meetingAt()!);
    isForced = false;
  };

  const nearness = (at: Vec3): number => Math.min(1, ADVENTURE.quakes.fullWithin / Math.max(1, distanceBetween(at, being)));
  const shipPose = (blend: number): ReturnType<typeof cockpit.pose> => (cockpit.isOwned() ? cockpit.pose(blend) : journey.site());
  const atHand = (): ReturnType<typeof journey.atHand> => (cockpit.isBeside(being) ? 'ship' : journey.atHand());

  const heightOf = (at: Vec3): number => length(at) - space.seaRadius;
  const hunting = (hands: PilotHands, seconds: number): void => {
    const craft = cockpit.craft();
    isHunting = craft !== null && cockpit.mode() === 'flying' && heightOf(craft.at) > ADVENTURE.inSpaceFrom && !isLeaping(craft);
    if (!craft || !isHunting) {
      hunt.rest(now);
    } else {
      spaceSeconds += seconds;
      const pose = cockpit.pose(1);
      hunt.step({ at: craft.at, nose: noseOf(craft), velocity: craft.velocity, muzzles: GREAT_MUZZLES.map((at) => placedBy(pose, at)), fires: hands.fires }, hands.worldSeconds, now, seconds);
    }
    for (const { rock, atoms } of hunt.gathered()) {
      hold.take(atoms);
      hauled = { line: `${ROCK_NAMES[rock.kind]}, ${written(rockKilograms(rock.kind, rock.radius) / 1000)} tonnes`, since: now };
      haul = mostOf(atoms, ADVENTURE.namesTold);
      hauls++;
    }
  };
  let haul = '';
  let hauls = 0;
  let wasLeaping = false;
  let wantsLeap = false;
  const huntEvents = (): readonly ShipEvent[] => {
    const craft = cockpit.craft();
    const leaps = craft !== null && isLeaping(craft);
    const began = leaps && !wasLeaping;
    wasLeaping = leaps;
    const at = craft?.at ?? being;
    return [
      ...(began ? [{ kind: 'leaps' as const, at }] : []),
      ...(hunt.shots() > 0 ? [{ kind: 'fires' as const, at }] : []),
      ...hunt.struck().slice(0, 1).map((place) => ({ kind: 'strikes' as const, at: place })),
      ...hunt.broken().map((piece) => ({ kind: 'breaks' as const, at: piece.at })),
      ...(hunt.gathered().length > 0 ? [{ kind: 'gathers' as const, at }] : []),
    ];
  };

  return {
    marks: () => {
      const craft = cockpit.craft();
      if (!craft || cockpit.mode() !== 'flying') return null;
      const target = isHunting ? hunt.target() : null;
      const metres = heightOf(craft.at);
      const next = isHunting && !target ? hunt.nearest() : null;
      return {
        aim: add(craft.at, scale(noseOf(craft), ADVENTURE.aimMetres)),
        rock: target && { at: target.at, radius: target.rock.radius, metres: distanceBetween(target.at, craft.at) },
        toward: next && { at: next.at, metres: distanceBetween(next.at, craft.at) },
        home: metres > ADVENTURE.homeFrom ? { at: [0, 0, 0], metres } : null,
      };
    },
    isSeated: cockpit.isSeated,
    hasAtHand: () => atHand() !== undefined,
    strays: () => journey.strays(now),
    fly: (helm, isUsing, seconds) => {
      cockpit.step(helm, isUsing, seconds);
      const { at, turn } = cockpit.pose(1);
      return { at, forward: rotateByQuaternion(turn, [0, 0, 1]) };
    },
    step: (hands, seconds) => {
      now += seconds;
      being = hands.being;
      awaitCollision();
      journey.step({ at: hands.being, forward: hands.forward, isUsing: hands.isUsing, scooped: hands.scooped, mayAct: hands.mayAct && !cockpit.isSeated(), wind: hands.wind }, now, seconds);
      if (journey.story().chapter === 'whole' && !cockpit.isOwned()) cockpit.own(journey.site());
      if (!cockpit.isSeated()) cockpit.step(hands.helm, false, seconds);
      wantsLeap = hands.helm.leaps;
      hunting(hands, seconds);
      const mode = cockpit.mode();
      events = [...journey.events(), ...huntEvents(), ...(modeBefore === 'landing' && mode === 'standing' ? [{ kind: 'mounts' as const, at: hands.being }] : [])];
      modeBefore = mode;
      const presses = hands.isUsing && !wasUsing;
      wasUsing = hands.isUsing;
      if (!presses || !hands.mayAct) return;
      if (cockpit.isBeside(hands.being)) {
        cockpit.enter(hands.camera);
        boarded();
      } else if (cockpit.isSeated()) {
        const out = cockpit.leave(hands.camera);
        if (out) stepOutAt(out.at, out.facing);
      }
    },
    look: cockpit.look,
    shown: (blend, eye) => {
      const seen = now - (1 - blend) * STEP_SECONDS;
      const ship = shipPose(blend);
      packPieces(journey.pieces(seen, ship, cockpit.power(), cockpit.isOwned() ? cockpit.legs() : 1), pieces);
      const puffCount = packPuffs([...journey.puffs(seen, ship), ...cockpit.puffs(blend, eye), ...hunt.puffs(seen, blend, STEP_SECONDS, ship.at)], eye, puffs);
      return { pieces, puffs, puffCount, casting: journey.casting(seen, ship, eye), isAboard: cockpit.isSeated(), struck: hunt.shown(seen), rush: cockpit.rush(blend) };
    },
    topAt: journey.topAt,
    heard: () => {
      const craft = cockpit.craft();
      return {
        events,
        fires: journey.fires(),
        engine: craft && craft.spool > 0.01 ? { at: craft.at, spool: craft.spool, throttle: craft.throttle, boost: craft.boost, speed: length(craft.velocity), air: 1 - Math.min(1, Math.max(0, (length(craft.at) - space.seaRadius - 100) / 300)) } : null,
      };
    },
    voyage: () => {
      const craft = cockpit.craft();
      return { mode: cockpit.mode(), height: craft ? heightOf(craft.at) : 0, speed: craft ? length(craft.velocity) : 0, isLeaping: craft !== null && isLeaping(craft) };
    },
    quake: () => events.reduce((sum, { kind, at }) => sum + (kind === 'blast' ? ADVENTURE.quakes.blast : kind === 'lands' ? ADVENTURE.quakes.lands * nearness(at) : 0), 0),
    words: () => {
      const told = toldBy(journey.story(), { atHand: atHand(), seat: cockpit.mode(), now, seatedFor: cockpit.seatedFor(), hasFlown: cockpit.hasFlown(), foundNoGround: cockpit.foundNoGround(), isOnSand: world.isOnSand });
      const craft = cockpit.craft();
      if (craft && cockpit.mode() === 'flying' && wantsLeap && heightOf(craft.at) < SPACEFLIGHT.leap.from) return { line: 'Climb out of the air before the hyperdrive.', tally: '', held: 0 };
      if (craft && cockpit.mode() === 'flying' && wantsLeap && craft.leap > 0) return { line: isLeaping(craft) ? 'Release H to drop out. Drag to look around, hold C to look back.' : 'Charging the hyperdrive.', tally: '', held: isLeaping(craft) ? 0 : craft.leap };
      if (hauled && now - hauled.since < ADVENTURE.haulToldSeconds) return { line: hauled.line, tally: haul, held: 0 };
      if (hauled && hauls === 1 && now - hauled.since < 2 * ADVENTURE.haulToldSeconds) return { line: 'Press L to open the laboratory and join these atoms.', tally: '', held: 0 };
      if (isHunting && spaceSeconds < ADVENTURE.spaceToldSeconds) return { line: 'Hold the mouse button or F to fire. Hold H for the hyperdrive.', tally: '', held: 0 };
      return { ...told, held: journey.heldShare() };
    },
    forceCollision: () => {
      [isForced, askedAt, calledAt] = [true, now, now];
    },
    wreckAt: () => (journey.story().chapter === 'calm' || journey.story().chapter === 'meeting' ? null : cockpit.craft()?.at ?? journey.wreckAt()),
    greatShipNear: (from) => {
      if (!cockpit.isOwned()) {
        const landing = nearestLanding(world.landing, from, GREAT_SHIP.room, ADVENTURE.greatShipFrom);
        if (!landing) return null;
        journey.completeAt(landing, scale(normalize(from), length(landingPoint(landing))), now);
        cockpit.own(journey.site());
      }
      return cockpit.craft()!.at;
    },
    greatShipPose: () => (cockpit.isOwned() ? cockpit.pose(1) : null),
    raiseGreatShip: (metres) => {
      if (!cockpit.isOwned()) return;
      const pose = cockpit.pose(1);
      cockpit.own({ ...pose, at: scale(normalize(pose.at), space.seaRadius + metres) });
    },
    abandonSeat: cockpit.abandon,
    launch: () => {
      cockpit.launch();
      boarded();
    },
    rush: () => cockpit.rush(1),
    state: () => {
      const craft = cockpit.craft();
      const story = journey.story();
      return { toward: journey.toward(), lying: journey.lying(), chapter: story.chapter, mode: cockpit.mode(), metresPerSecond: craft ? length(craft.velocity) : 0, height: craft ? length(craft.at) - space.seaRadius : 0, held: { ...story.held, wanted: story.wanted.part }, broken: hunt.breaking(), target: hunt.target()?.rock.number ?? null, targetAt: hunt.target()?.at ?? null, atoms: Object.fromEntries(Object.entries(hold.contents()).map(([kind, count]) => [kind, Number(count)])) };
    },
  };
}
