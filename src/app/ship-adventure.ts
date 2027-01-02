/** @central Everything about the great ship in one place for the composition root: it waits for a stunt overhead and lets it go wrong, runs the journey and the cockpit on a clock of its own, so choosing another hour never burns a fire out, and gives the picture, the sound and the words on the screen what they need. */
import { type ShipVoyage } from './listening.ts';
import { type CameraPose } from '../engine/camera/index.ts';
import { STEP_SECONDS } from '../engine/clock/index.ts';
import { type CastingBody, GREAT_PIECE_FLOATS, GREAT_SHIPS_MOST, type InteriorShown, packGreatShips, packPuffs, plumeFloats } from '../engine/gpu/index.ts';
import { COLLISION, type Puff, type ShownShip, STUNTS } from '../engine/life/index.ts';
import { type Told, toldBy } from '../game/ship-story.ts';
import { add, anyPerpendicular, distanceBetween, dot, foundIn, length, normalize, placedBy, type Pose, rotateByQuaternion, scale, smoothstep, sub, type Vec3 } from '../engine/math/index.ts';
import type { fire } from '../engine/mappings/index.ts';
import { asRoomFor, type Company, type Craft, createStarHunt, type FlightSpace, HANDS_OFF, type Helm, type HuntShown, isLeaping, ledCompany, noseOf, SPACEFLIGHT, STAR_HUNT, topOf, type WalkerIntent, type WalkerState } from '../engine/physics/index.ts';
import { aimedContact, type Adrift, bodyContacts, closingOn, contactAt, dialAxes, spacePlace, headroom, isInsideHull, SHIP_OPENED, DECK, type DeckSpot, type Rush, GREAT_MUZZLES, GREAT_SHIP, groundNormal, type Landing, landingAt, landingPoint, type LandingWorld, nearestLanding, PLANET, ringAround } from '../engine/world/index.ts';
import { frameNumber, type PlanetName, type StarMap } from '../game/space.ts';
import { type Hold, rockKilograms } from '../engine/matter/index.ts';
import type { OwnedVessel, Vessel } from '../engine/net/index.ts';
import { mostOf, ROCK_NAMES, written } from './haul.ts';
import type { ShipHeard } from './audio/ship-voice.ts';
import { type CockpitRecord, createCockpit } from './cockpit.ts';
import type { Controls } from './input.ts';
import { createBoarding, SHIP_BOARDING } from './ship-boarding.ts';
import { createShipCabin } from './ship-cabin.ts';
import { type CompanyStage, createShipCompany } from './ship-company.ts';
import { type CrossingNow, createShipCrossing, otherPlanets, wayBetween } from './ship-crossing.ts';
import { createFleet } from './fleet.ts';
import type { Marked } from './flight-marks.ts';
import type { Scan } from './radar.ts';
import { createShipJourney, type JourneyRecord, standingPose, type JourneyWorld, type ShipEvent } from './ship-journey.ts';
import type { SkyFlock } from './sky-flock.ts';

export const ADVENTURE = {
  landingRings: [0, 14, 28, 42, 56, 72, 90, 110],
  landingBearings: 9,
  quakes: { blast: 0.16, lands: 0.34, fullWithin: 14 },
  asksAgainSeconds: 3,
  scansFrom: 120,
  rocksScanned: 14,
  calledWithin: 340,
  callsAgainSeconds: 12,
  greatShipFrom: 16,
  inSpaceFrom: 260,
  aimMetres: 900,
  homeFrom: 2500,
  courseMetres: 100000,
  spaceToldSeconds: 14,
  haulToldSeconds: 7,
  namesTold: 4,
  hatchView: { from: [1.25, -2.7, -11.6], at: [0, -1, -3], clear: 0.75, fieldOfView: 0.95 },
  tellsWayIn: 5,
  airEnds: [100, 400],
} as const;

export interface AdventureShown {
  readonly pieces: Float32Array;
  readonly puffs: Float32Array;
  readonly puffCount: number;
  readonly casting: readonly CastingBody[];
  readonly isAboard: boolean;
  readonly struck: HuntShown;
  readonly rush: Rush;
  readonly interior: InteriorShown | undefined;
  readonly adrift: Adrift | undefined;
}

export type CabinHands = Pick<Controls, 'zoom' | 'glance' | 'turned' | 'looking'>;

export interface PilotHands {
  readonly isUsing: boolean;
  readonly rises: boolean;
  readonly calls: boolean;
  readonly mayCall: boolean;
  readonly overLand: Vec3;
  readonly isInFirstPerson: boolean;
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

export interface AdventureRecord {
  readonly now: number;
  readonly journey: JourneyRecord;
  readonly ship: CockpitRecord | null;
  readonly company: CompanyStage;
  readonly planet?: PlanetName | undefined;
}

export interface ShipAdventure {
  readonly planet: () => PlanetName;
  readonly crossing: () => CrossingNow | null;
  readonly flash: () => number;
  readonly scan: () => Scan | null;
  readonly vessel: () => Vessel | undefined;
  readonly record: () => AdventureRecord | null;
  readonly resume: (record: AdventureRecord) => void;
  readonly isSeated: () => boolean;
  readonly hasAtHand: () => boolean;
  readonly strays: () => readonly ShownShip[];
  readonly isLed: () => boolean;
  readonly intent: (walker: WalkerState, wanted: WalkerIntent) => WalkerIntent;
  readonly fly: (controls: Pick<Controls, 'move' | 'helm' | 'isUsing'>, seconds: number) => { readonly at: Vec3; readonly forward: Vec3 };
  readonly step: (hands: PilotHands, seconds: number) => void;
  readonly look: (walking: CameraPose, hands: CabinHands, isInFirstPerson: boolean, seconds: number) => CameraPose;
  readonly shown: (blend: number, camera: CameraPose, aspect: number, air: readonly Puff[]) => AdventureShown;
  readonly topAt: (direction: Vec3, planet: PlanetName) => number;
  readonly solids: Company;
  readonly heard: () => ShipHeard;
  readonly voyage: () => ShipVoyage;
  readonly quake: () => number;
  readonly words: () => Told;
  readonly marks: () => Marked | null;
  readonly forceCollision: () => void;
  readonly wreckAt: () => Vec3 | null;
  readonly flames: () => readonly fire.Flame[];
  readonly greatShipNear: (being: Vec3) => Vec3 | null;
  readonly greatShipPose: () => Pose | null;
  readonly raiseGreatShip: (metres: number) => void;
  readonly abandonSeat: () => void;
  readonly launch: () => void;
  readonly rush: () => Rush;
  readonly state: () => { readonly company: CompanyStage; readonly at: Vec3 | null; readonly inside: { readonly led: string; readonly hatch: number; readonly share: number; readonly isUp: boolean; readonly spot: DeckSpot; readonly rooms: string }; readonly toward: Vec3 | null; readonly lying: readonly Vec3[]; readonly chapter: string; readonly mode: string; readonly metresPerSecond: number; readonly height: number; readonly held: Readonly<Record<string, number>>; readonly broken: number; readonly target: number | null; readonly targetAt: Vec3 | null; readonly atoms: Readonly<Record<string, number>> };
}

export interface AdventureParts {
  readonly hold: Hold;
  readonly flock: SkyFlock;
  readonly world: JourneyWorld;
  readonly map: StarMap;
  readonly spaces: Readonly<Record<PlanetName, FlightSpace>>;
  readonly landings: Readonly<Record<Exclude<PlanetName, 'terra'>, LandingWorld>>;
  readonly awaits: (planet: PlanetName) => boolean;
  readonly worldSeconds: () => number;
  readonly otherShips: () => readonly OwnedVessel[];
  readonly standsOn: () => PlanetName;
  readonly standOnDeck: (place: Vec3, facing: Vec3) => void;
  readonly steppedOut: (toward: Vec3) => void;
  readonly sunAt: () => Vec3;
  readonly boarded: () => void;
  readonly meeting: (at: Vec3) => void;
}

export function createShipAdventure({ hold, flock, world, map, spaces, landings, awaits, worldSeconds, otherShips, standsOn, standOnDeck, steppedOut, sunAt, boarded, meeting }: AdventureParts): ShipAdventure {
  const journey = createShipJourney(world);
  let planet: PlanetName = 'terra';
  let parkedOn: PlanetName = 'terra';
  const crossing = createShipCrossing({ map, seconds: worldSeconds, awaits });
  const landing = (): LandingWorld => (planet === 'terra' ? world.landing : landings[planet]);
  const space: FlightSpace = {
    surfaceRadius: (direction) => spaces[planet].surfaceRadius(direction),
    get seaRadius() {
      return spaces[planet].seaRadius;
    },
    get rooms() {
      return isHunting ? hunt.near().filter(({ rock, at }) => distanceBetween(at, being) < STAR_HUNT.roomsWithin + rock.radius).map(asRoomFor(being)) : spaces[planet].rooms;
    },
    pullAt: (at) => spaces[planet].pullAt?.(at) ?? [0, 0, 0],
    goals: (at) => otherPlanets(planet).map((name) => wayBetween(map, planet, at, name).toward),
  };
  const landingUnder = (from: Vec3): { readonly landing: Landing; readonly normal: Vec3 } | null => {
    const land = landing();
    for (const metres of ADVENTURE.landingRings) {
      for (const direction of metres === 0 ? [normalize(from)] : ringAround(normalize(from), metres, ADVENTURE.landingBearings, land.ballRadius)) {
        const found = landingAt(land, direction, GREAT_SHIP.room, false);
        if (found && fleet.leavesRoomAt(planet, landingPoint(found))) return { landing: found, normal: groundNormal(land.groundRadius, direction, GREAT_SHIP.room / 2, land.ballRadius) };
      }
    }
    return null;
  };
  const hunt = createStarHunt();
  const cockpit = createCockpit(space, landingUnder, (craft, seconds) => {
    const flown = crossing.step({ craft, planet }, seconds);
    if (flown) planet = flown.planet;
    return flown?.craft ?? null;
  });
  const fleet = createFleet(map, otherShips, () => (cockpit.isSeated() ? { planet, at: cockpit.craft()!.at, inTheDeep: crossing.place() } : { planet: standsOn(), at: being, inTheDeep: null }));
  const isShipInFrame = (): boolean => cockpit.isSeated() || !cockpit.isOwned() || planet === standsOn();
  const company = createShipCompany(world.landing, space);
  const groundUnder = (direction: Vec3): number => space.surfaceRadius(direction);
  const boarding = createBoarding(groundUnder);
  const cabin = createShipCabin();
  const pieces = new Float32Array(GREAT_PIECE_FLOATS * GREAT_SHIPS_MOST);
  let lastSeen: CameraPose | null = null;
  let isInFirstPerson = false;
  let wasOutside = false;
  let hasBeenInside = false;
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
    isHunting = planet === 'terra' && craft !== null && cockpit.mode() === 'flying' && heightOf(craft.at) > ADVENTURE.inSpaceFrom && !isLeaping(craft);
    if (!craft || !isHunting) {
      hunt.rest(now);
    } else {
      spaceSeconds += seconds;
      const pose = cockpit.pose(1);
      hunt.step({ at: craft.at, nose: noseOf(craft), velocity: craft.velocity, muzzles: GREAT_MUZZLES.map((at) => placedBy(pose, at)), fires: hands.fires && !cabin.walk.isUp() }, hands.worldSeconds, now, seconds);
    }
    for (const { rock, atoms } of hunt.gathered()) {
      hold.take(atoms);
      hauled = { line: `${ROCK_NAMES[rock.kind]}, ${written(rockKilograms(rock.kind, rock.radius) / 1000)} tonnas`, since: now };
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

  const parkedShip = (): Pose | null => (cockpit.isOwned() && cockpit.craft()!.mode === 'standing' ? cockpit.pose(1) : null);
  const beingsSpot = (): DeckSpot => {
    const [x, , z] = foundIn(cockpit.pose(1), being);
    return [x, z];
  };
  const isLed = (): boolean => boarding.led() !== 'free';
  const isOnRamp = (): boolean => boarding.led() === 'climbs' || boarding.led() === 'leaves' || boarding.led() === 'turns';
  const sits = (camera: CameraPose): void => {
    boarding.abandon();
    cockpit.enter(camera);
    boarded();
  };
  const goesOut = (camera: CameraPose, ship: Pose): void => {
    const from: DeckSpot = isInFirstPerson ? cabin.walk.spot() : DECK.spots.inside;
    if (!cockpit.leave(camera)) return;
    if (isInFirstPerson) cockpit.ease(null);
    boarding.go(ship, from);
    standOnDeck(placedBy(ship, [from[0], DECK.floor, from[1]]), rotateByQuaternion(ship.turn, [0, 0, -1]));
  };
  const uses = (camera: CameraPose): void => {
    const ship = parkedShip();
    if (boarding.led() === 'round' || boarding.led() === 'climbs') sits(camera);
    else if (isLed()) return;
    else if (cockpit.isBeside(being) && ship) boarding.come(ship);
    else if (cockpit.isSeated() && cabin.walk.isUp()) {
      if (cabin.walk.atHand() === 'seat') cabin.walk.sit();
      else if (cabin.walk.atHand() === 'hatch' && ship) goesOut(camera, ship);
    } else if (cockpit.isSeated() && ship) goesOut(camera, ship);
  };
  const hatchView = (ship: Pose): CameraPose => {
    const { from, at, clear, fieldOfView } = ADVENTURE.hatchView;
    const wished = placedBy(ship, from);
    const up = normalize(wished);
    return { eye: scale(up, Math.max(length(wished), groundUnder(up) + clear)), target: placedBy(ship, at), up, fieldOfView };
  };
  const underTheRoof = (ship: Pose, view: CameraPose): CameraPose => {
    const [x, y, z] = foundIn(ship, view.eye);
    const lowers = y - headroom(z);
    if (lowers <= 0 || !isInsideHull([x, headroom(z), z])) return view;
    const down = rotateByQuaternion(ship.turn, [0, -lowers, 0]);
    return { ...view, eye: add(view.eye, down), target: add(view.target, down) };
  };
  const cabinWords = (): string | null => {
    const mode = cockpit.mode();
    if (boarding.led() === 'round') return 'Le porta descende. Preme E ancora pro seder te immediatemente.';
    if (isLed()) return '';
    if (!cockpit.isSeated()) return null;
    if (cabin.walk.isUp()) {
      const near = cabin.walk.atHand();
      return near === 'seat' ? 'Preme E pro prender le sede. Ambula con W A S D e trahe pro reguardar circum te.' : near === 'hatch' ? (mode === 'standing' ? 'Preme E pro aperir le porta e exir.' : 'Le porta resta claudite durante le volo.') : '';
    }
    if (mode !== 'standing') return null;
    if (isInFirstPerson) return 'Tene Spatio pro decollar. Preme B pro levar te, E pro exir.';
    return !hasBeenInside && cockpit.seatedFor() > ADVENTURE.tellsWayIn ? 'Preme V pro entrar in le cabina.' : null;
  };

  const courseFrom = (at: Vec3): Marked['course'] => {
    const underway = crossing.now();
    if (underway) return { at: add(at, scale(noseOf(cockpit.craft()!), ADVENTURE.courseMetres)), planet: underway.to, metres: underway.metresLeft, seconds: underway.secondsLeft };
    const to = otherPlanets(planet)[0]!;
    const { toward, metres } = wayBetween(map, planet, at, to);
    return { at: add(at, scale(toward, ADVENTURE.courseMetres)), planet: to, metres, seconds: null };
  };
  const broughtHome = (craft: Craft, hands: PilotHands): Craft => {
    if (planet === 'terra' || !hands.calls || !hands.mayCall || !hands.mayAct) return craft;
    planet = 'terra';
    return { ...craft, mode: 'flying', at: scale(normalize(hands.overLand), -length(hands.overLand)), descent: null };
  };

  const wreckAt = (): Vec3 | null => (journey.story().chapter === 'calm' || journey.story().chapter === 'meeting' ? null : (company.stage() === 'ground' ? cockpit.craft()?.at : null) ?? journey.wreckAt());
  return {
    record: () => {
      const told = journey.record();
      return told && { now, journey: told, ship: cockpit.record(), company: company.stage(), planet };
    },
    resume: (record) => {
      now = record.now;
      journey.resume(record.journey);
      crossing.abandon();
      planet = record.planet ?? 'terra';
      parkedOn = planet;
      if (record.ship) {
        cockpit.resume(record.ship);
        company.resume(record.company);
      }
      modeBefore = cockpit.mode();
      flock.letGo(COLLISION.ships);
    },
    planet: () => planet,
    crossing: crossing.now,
    flash: crossing.flash,
    scan: () => {
      const craft = cockpit.craft();
      if (!craft || cockpit.mode() !== 'flying' || heightOf(craft.at) < ADVENTURE.scansFrom) return null;
      const underway = crossing.now();
      const place = crossing.place() ?? map.seenIn(spacePlace(planet, craft.at), 'terra').at;
      const nose = noseOf(craft);
      const bodies = bodyContacts(map.bodiesAt(worldSeconds()), place);
      const ships = fleet.contacts();
      const aimed = underway ? bodies.find(({ kind }) => kind === underway.to) : aimedContact([...bodies, ...ships], nose);
      const rocks = isHunting ? hunt.near().slice(0, ADVENTURE.rocksScanned).map(({ rock, at }) => contactAt('rock', sub(at, craft.at), rock.radius)) : [];
      return { contacts: [...bodies, ...ships, ...rocks], axes: dialAxes(nose, topOf(craft)), aimed, closing: underway?.metresPerSecond ?? (aimed ? closingOn(aimed, craft.velocity) : 0), secondsLeft: underway?.secondsLeft ?? null };
    },
    vessel: () => {
      const craft = cockpit.craft();
      if (!craft) return undefined;
      const { turn } = cockpit.pose(1);
      const { velocity, spool, throttle, boost, leap } = craft;
      return { frame: frameNumber(planet), at: crossing.place() ?? craft.at, turn, velocity, spool, throttle, boost, leap, legs: cockpit.legs(), isFlown: craft.mode !== 'standing' };
    },
    isLed,
    intent: (walker, wanted) => {
      const ship = parkedShip();
      return ship ? { ...wanted, ...(isLed() && { slide: false, jump: false }), ...boarding.intent(walker, ship, wanted) } : wanted;
    },
    marks: () => {
      const craft = cockpit.craft();
      if (cabin.walk.isUp()) return null;
      if (!craft || cockpit.mode() !== 'flying') return null;
      const target = isHunting ? hunt.target() : null;
      const metres = heightOf(craft.at);
      const next = isHunting && !target ? hunt.nearest() : null;
      return {
        aim: add(craft.at, scale(noseOf(craft), ADVENTURE.aimMetres)),
        rock: target && { at: target.at, radius: target.rock.radius, metres: distanceBetween(target.at, craft.at) },
        toward: next && { at: next.at, metres: distanceBetween(next.at, craft.at) },
        home: metres > ADVENTURE.homeFrom && !crossing.now() ? { at: [0, 0, 0], metres, planet } : null,
        course: metres > ADVENTURE.inSpaceFrom ? courseFrom(craft.at) : null,
      };
    },
    isSeated: cockpit.isSeated,
    hasAtHand: () => isLed() || atHand() !== undefined,
    strays: () => journey.strays(now),
    fly: ({ move, helm, isUsing }, seconds) => {
      const isUp = cabin.walk.isUp();
      cabin.walk.step({ ahead: move.ahead, aside: move.aside, hurries: move.sprinting }, seconds);
      const steers = isUp ? HANDS_OFF : helm;
      cabin.helm(cockpit.isGlancing() ? HANDS_OFF : steers, seconds);
      cockpit.step(steers, isUsing && !isUp, seconds);
      const { at, turn } = cockpit.pose(1);
      return { at, forward: rotateByQuaternion(turn, [0, 0, 1]) };
    },
    step: (hands, seconds) => {
      now += seconds;
      being = hands.being;
      isInFirstPerson = hands.isInFirstPerson;
      hasBeenInside ||= cockpit.isSeated() && isInFirstPerson;
      awaitCollision();
      journey.step({ at: hands.being, forward: hands.forward, isUsing: hands.isUsing, scooped: hands.scooped, mayAct: hands.mayAct && !cockpit.isSeated() && !isLed(), wind: hands.wind }, now, seconds);
      if (journey.story().chapter === 'whole' && !cockpit.isOwned()) cockpit.own(journey.site());
      let hasLanded = false;
      cockpit.flyEmpty((left) => {
        const craft = broughtHome(left, hands);
        const calls = hands.calls && hands.mayAct && !isLed();
        const flown = company.step(craft, { calls, mayCall: hands.mayCall, being: hands.overLand, forward: hands.forward, hatch: boarding.hatch() }, seconds);
        hasLanded = craft.mode === 'landing' && flown.mode === 'standing';
        return flown;
      });
      wantsLeap = hands.helm.leaps;
      if (cockpit.craft()?.mode === 'standing') parkedOn = planet;
      hunting(hands, seconds);
      const mode = cockpit.mode();
      events = [...journey.events(), ...huntEvents(), ...(modeBefore === 'landing' && mode === 'standing' ? [{ kind: 'mounts' as const, at: hands.being }] : []), ...(hasLanded ? [{ kind: 'mounts' as const, at: cockpit.craft()!.at }] : [])];
      modeBefore = mode;
      const presses = hands.isUsing && !wasUsing;
      wasUsing = hands.isUsing;
      if (!hands.mayAct && isLed()) boarding.abandon();
      const led = boarding.step(hands.being, parkedShip(), isInFirstPerson, seconds);
      if (led === 'out') steppedOut(sub(cockpit.pose(1).at, being));
      if (led === 'seated') {
        sits(hands.camera);
        if (isInFirstPerson) {
          cockpit.ease(null);
          cabin.walk.arrive();
        }
      }
      if (hands.rises && cockpit.isSeated() && isInFirstPerson && cabin.share() >= 1) {
        if (!cabin.walk.isUp()) cabin.walk.rise();
        else if (cabin.walk.atHand() === 'seat') cabin.walk.sit();
      }
      if (presses && hands.mayAct) uses(hands.camera);
    },
    look: (walking, { zoom, glance, turned, looking }, inside, seconds) => {
      const ship = parkedShip();
      const isOutside = ship !== null && isOnRamp() && !inside;
      if (isOutside !== wasOutside && !cockpit.isSeated()) cockpit.ease(inside || !lastSeen || distanceBetween(lastSeen.eye, walking.eye) > SHIP_BOARDING.lostBeyond ? null : lastSeen);
      wasOutside = isOutside;
      const outside = cockpit.look(isOutside ? hatchView(ship) : ship && isOnRamp() ? underTheRoof(ship, walking) : walking, zoom, glance, seconds);
      const craft = cockpit.craft();
      if (!craft) return outside;
      lastSeen = cabin.look({ ship: cockpit.pose(1), outside, isSeated: cockpit.isSeated(), isLed: isLed(), isInFirstPerson: inside, mayLook: craft.mode === 'standing' || cockpit.isGlancing(), looksBack: glance.back && craft.mode === 'flying' && !cabin.walk.isUp(), turned, isLooking: looking, fieldOfView: cockpit.fieldOfViewInside(), hatch: boarding.hatch() }, seconds);
      return lastSeen;
    },
    shown: (blend, camera, aspect, air) => {
      const eye = camera.eye;
      const craft = cockpit.craft();
      const seen = now - (1 - blend) * STEP_SECONDS;
      const ship = shipPose(blend);
      const interior = craft ? cabin.shown(ship, camera, aspect, blend, boarding.hatch(), { craft, height: heightOf(craft.at), air: 1 - smoothstep(...ADVENTURE.airEnds, heightOf(craft.at)), sun: sunAt() }) : undefined;
      const isHere = isShipInFrame();
      const opened = interior?.isInside ? SHIP_OPENED.inside : boarding.hatch() > 0 ? SHIP_OPENED.hatch + Math.min(1, boarding.hatch()) : SHIP_OPENED.shut;
      const own = isHere ? journey.pieces(seen, ship, cockpit.power(), cockpit.isOwned() ? cockpit.legs() : 1, opened) : [];
      const shipCount = packGreatShips([own, ...fleet.pieces(eye)], pieces);
      const puffCount = packPuffs([...air, ...(isHere ? [...journey.puffs(seen, ship), ...cockpit.puffs(blend, eye)] : []), ...fleet.puffs(eye), ...hunt.puffs(seen, blend, STEP_SECONDS, ship.at)], eye, puffs);
      return { pieces: pieces.subarray(0, shipCount * GREAT_PIECE_FLOATS), puffs, puffCount, casting: [...(isHere ? journey.casting(seen, ship, eye) : []), ...fleet.casting(eye)], isAboard: cockpit.isSeated(), struck: hunt.shown(seen), rush: cockpit.rush(blend), interior, adrift: crossing.adrift(eye) };
    },
    solids: ledCompany(({ at }) => [...(isShipInFrame() ? journey.solids(now, at, shipPose(1)) : []), ...fleet.solids(at)]),
    topAt: (direction, on) => Math.max(on === 'terra' ? journey.topAt(direction) : -Infinity, on === planet ? boarding.topAt(direction, isLed() ? parkedShip() : null) : -Infinity),
    heard: () => {
      const craft = cockpit.craft();
      return {
        events,
        fires: journey.fires(),
        engine: craft && craft.spool * company.loudness() > 0.01 ? { at: craft.at, spool: craft.spool * company.loudness(), throttle: craft.throttle, boost: craft.boost * company.loudness(), speed: cockpit.isSeated() ? length(craft.velocity) : 0, air: 1 - Math.min(1, Math.max(0, (length(craft.at) - space.seaRadius - 100) / 300)) } : null,
      };
    },
    voyage: () => {
      const craft = cockpit.craft();
      return { mode: cockpit.mode(), height: craft ? heightOf(craft.at) : 0, speed: craft ? length(craft.velocity) : 0, isLeaping: craft !== null && isLeaping(craft) };
    },
    quake: () => events.reduce((sum, { kind, at }) => sum + (kind === 'blast' ? ADVENTURE.quakes.blast : kind === 'lands' ? ADVENTURE.quakes.lands * nearness(at) : 0), 0),
    words: () => {
      const said = cabinWords();
      if (said !== null) return { line: said, tally: '' };
      const told = toldBy(journey.story(), { atHand: atHand(), seat: cockpit.mode(), now, seatedFor: cockpit.seatedFor(), hasFlown: cockpit.hasFlown() || (!cockpit.isSeated() && company.wasSent()), foundNoGround: cockpit.foundNoGround() || company.foundNoGround(), company: company.stage(), companyFor: company.stageFor(), isShipNear: company.isNear(cockpit.craft(), being), isOnSand: world.isOnSand });
      const craft = cockpit.craft();
      if (craft && cockpit.mode() === 'flying' && wantsLeap && heightOf(craft.at) < SPACEFLIGHT.leap.from) return { line: 'Ascende foras del aere ante le hypersalto.', tally: '' };
      const underway = crossing.now();
      if (underway) return { line: underway.to === 'terra' ? 'Le nave torna al planeta de Saturno.' : 'Le nave cruza le spatio verso Voluna.', tally: '' };
      if (craft && cockpit.mode() === 'flying' && isLeaping(craft) && dot(noseOf(craft), normalize(craft.at)) > 0) return { line: `Puncta al marca ${planet === 'terra' ? 'de Voluna' : 'de Terra'} e tene H pro cruzar le spatio.`, tally: '' };
      if (craft && cockpit.mode() === 'flying' && wantsLeap && craft.leap > 0) return { line: isLeaping(craft) ? 'Relaxa H pro exir. Trahe pro reguardar circum te, tene C pro reguardar a retro.' : 'Le hypersalto se prepara.', tally: '' };
      if (hauled && now - hauled.since < ADVENTURE.haulToldSeconds) return { line: hauled.line, tally: haul };
      if (hauled && hauls === 1 && now - hauled.since < 2 * ADVENTURE.haulToldSeconds) return { line: 'Preme L pro aperir le laboratorio e unir iste atomos.', tally: '' };
      if (isHunting && spaceSeconds < ADVENTURE.spaceToldSeconds) return { line: 'Tene le button del mus o F pro tirar. Tene H pro le hypersalto.', tally: '' };
      return told;
    },
    forceCollision: () => {
      [isForced, askedAt, calledAt] = [true, now, now];
    },
    wreckAt,
    flames: () => (isShipInFrame() ? journey.flames(now) : []),
    greatShipNear: (from) => {
      crossing.abandon();
      planet = 'terra';
      if (!cockpit.isOwned()) {
        const landing = nearestLanding(world.landing, from, GREAT_SHIP.room, ADVENTURE.greatShipFrom);
        if (!landing) return null;
        journey.completeAt(landing, scale(normalize(from), length(landingPoint(landing))), now);
        cockpit.own(journey.site());
      }
      if (company.stage() !== 'ground') {
        const found = company.landingNear(from, anyPerpendicular(normalize(from)));
        if (!found) return null;
        cockpit.own(standingPose(found.landing, found.normal, sub(found.landing.direction, normalize(from))));
        company.rest();
      }
      return cockpit.craft()!.at;
    },
    greatShipPose: () => (cockpit.isOwned() ? cockpit.pose(1) : null),
    raiseGreatShip: (metres) => {
      if (!cockpit.isOwned()) return;
      const pose = cockpit.pose(1);
      company.rest();
      cockpit.own({ ...pose, at: scale(normalize(pose.at), space.seaRadius + metres) });
    },
    abandonSeat: () => {
      boarding.abandon();
      cockpit.abandon();
      crossing.abandon();
      planet = parkedOn;
    },
    launch: () => {
      company.rest();
      cockpit.launch();
      boarded();
    },
    rush: () => cockpit.rush(1),
    state: () => {
      const craft = cockpit.craft();
      const story = journey.story();
      return { company: company.stage(), at: craft?.at ?? null, inside: { led: boarding.led(), hatch: boarding.hatch(), share: cabin.share(), isUp: cabin.walk.isUp(), spot: cockpit.isSeated() || !craft ? cabin.walk.spot() : beingsSpot(), rooms: cabin.state() }, toward: journey.toward(), lying: journey.lying(), chapter: story.chapter, mode: cockpit.mode(), metresPerSecond: craft ? length(craft.velocity) : 0, height: craft ? length(craft.at) - space.seaRadius : 0, held: { ...story.held, wanted: story.wanted.part }, broken: hunt.breaking(), target: hunt.target()?.rock.number ?? null, targetAt: hunt.target()?.at ?? null, atoms: Object.fromEntries(Object.entries(hold.contents()).map(([kind, count]) => [kind, Number(count)])) };
    },
  };
}
