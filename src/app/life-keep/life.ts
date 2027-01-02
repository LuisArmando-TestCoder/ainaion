/** @central What is kept of a life in the world between visits, and how each part of it is checked when it is read back. The being is the one part that must be there. Any other part that is missing, damaged or written by another version is left out, and the world begins that part afresh. */
import { BODY_NAMES, type BodyName, type Garment, GARMENTS } from '../../engine/body/index.ts';
import { type Form, FORMS } from '../../engine/life/index.ts';
import type { Company, Story } from '../../game/ship-story.ts';
import type { Pose, Vec3 } from '../../engine/math/index.ts';
import type { BoatsRecord, Craft, FallenBoard, Knot, LensRecord, Waking } from '../../engine/physics/index.ts';
import type { DugBrick, Landing } from '../../engine/world/index.ts';
import { PLANET_NAMES } from '../../game/space.ts';
import type { CockpitRecord } from '../cockpit.ts';
import type { Switch } from '../menu-panel.ts';
import { FOUND_WAYS, type Visit } from '../ways.ts';
import type { AdventureRecord } from '../ship-adventure.ts';
import type { JourneyRecord, PieceRecord } from '../ship-journey.ts';
import { either, type Guard, isBoolean, isDirection, isNull, isNumber, isPlace, isQuaternion, isText, isVec3, listOf, oneOf, orAbsent, orNull, shapeOf } from './guards.ts';

export interface BeingRecord {
  readonly at: Vec3;
  readonly forward: Vec3;
  readonly heading: Vec3;
  readonly orbit: number;
  readonly pitch: number;
  readonly zoom: number;
  readonly seconds: number;
  readonly sunSeconds: number;
}

export interface BelongingsRecord {
  readonly hasGlider: boolean;
  readonly bookSheet: number | null;
}

export interface GiantsRecord {
  readonly travelled: number;
  readonly little: 'elsewhere' | 'friend' | 'home';
  readonly parent: number | null;
}

export interface Life {
  readonly being: BeingRecord;
  readonly belongings?: BelongingsRecord;
  readonly pages?: readonly string[];
  readonly giants?: GiantsRecord;
  readonly sanctuaries?: readonly Waking[];
  readonly boats?: BoatsRecord;
  readonly boards?: readonly FallenBoard[];
  readonly dug?: readonly DugBrick[];
  readonly ship?: AdventureRecord;
  readonly body?: BodyName;
  readonly garments?: readonly Garment[];
  readonly wendigo?: Form;
  readonly switches?: Readonly<Partial<Record<Switch, boolean>>>;
  readonly visits?: readonly Visit[];
  readonly lens?: LensRecord;
}

const isSwitched = orAbsent(isBoolean);
const isPose = shapeOf<Pose>({ at: isVec3, turn: isQuaternion, size: isNumber });
const isLanding = shapeOf<Landing>({ direction: isDirection, radius: isNumber, isWater: isBoolean, room: isNumber });
const isTally = shapeOf<Story['held']>({ part: isNumber, sand: isNumber, iron: isNumber, hydrogen: isNumber });
const isStory = shapeOf<Story>({ chapter: oneOf('falling', 'searching', 'gathering', 'forging', 'whole'), since: isNumber, held: isTally, wanted: isTally });
type PieceOf<Kind extends PieceRecord['kind']> = Extract<PieceRecord, { readonly kind: Kind }>;
const isPiece: Guard<PieceRecord> = either(
  either(shapeOf<PieceOf<'gone'>>({ kind: oneOf('gone') }), shapeOf<PieceOf<'mounted'>>({ kind: oneOf('mounted'), since: isNumber })),
  either(
    shapeOf<PieceOf<'fallen'>>({ kind: oneOf('fallen'), landing: isLanding, fall: shapeOf<PieceOf<'fallen'>['fall']>({ from: isPose, rest: isPose, starts: isNumber, seconds: isNumber, axis: isVec3, turns: isNumber }) }),
    shapeOf<PieceOf<'carried'>>({ kind: oneOf('carried'), from: isPose, starts: isNumber, seconds: isNumber, lift: isNumber, burnt: isNull }),
  ),
);
const isJourney = shapeOf<JourneyRecord>({ story: isStory, landings: listOf(isLanding), pieces: listOf(isPiece), site: isPose });
const isDescent = shapeOf<NonNullable<Craft['descent']>>({ from: isVec3, leaving: isVec3, to: isDirection, fromTurn: isQuaternion, toTurn: isQuaternion, seconds: isNumber });
const isCraft = shapeOf<Craft>({ mode: oneOf('standing', 'lifting', 'flying', 'landing'), at: isDirection, turn: isQuaternion, velocity: isVec3, rates: isVec3, bank: isNumber, throttle: isNumber, pace: isNumber, boost: isNumber, leap: isNumber, spool: isNumber, floor: isNumber, since: isNumber, descent: orNull(isDescent) });
const isCockpit = shapeOf<CockpitRecord>({ craft: isCraft, parked: isCraft, isSeated: isBoolean, hasFlown: isBoolean });
const isCompany: Guard<Company> = oneOf('ground', 'rising', 'above', 'coming');

const isBeing = shapeOf<BeingRecord>({ at: isDirection, forward: isDirection, heading: isDirection, orbit: isNumber, pitch: isNumber, zoom: isNumber, seconds: isNumber, sunSeconds: isNumber });

const PARTS: { readonly [Name in keyof Required<Omit<Life, 'being'>>]: Guard<Required<Life>[Name]> } = {
  belongings: shapeOf<BelongingsRecord>({ hasGlider: isBoolean, bookSheet: orNull(isPlace) }),
  pages: listOf(isText),
  giants: shapeOf<GiantsRecord>({ travelled: isNumber, little: oneOf('elsewhere', 'friend', 'home'), parent: orNull(isPlace) }),
  sanctuaries: listOf(shapeOf<Waking>({ risen: isNumber, pour: isNumber, wet: isNumber, isAwake: isBoolean, age: isNumber, isArmed: isBoolean })),
  boats: shapeOf<BoatsRecord>({ moved: listOf(shapeOf<BoatsRecord['moved'][number]>({ index: isPlace, up: isDirection, bow: isDirection, radius: orAbsent(isNumber), isAloft: orAbsent(isBoolean) })), aboard: orNull(isPlace) }),
  boards: listOf(shapeOf<FallenBoard>({ index: isPlace, at: isDirection, turn: isQuaternion })),
  dug: listOf(shapeOf<DugBrick>({ at: isVec3, cells: isText })),
  ship: shapeOf<AdventureRecord>({ now: isNumber, journey: isJourney, ship: orNull(isCockpit), company: isCompany, planet: orAbsent(oneOf(...PLANET_NAMES)) }),
  body: oneOf(...BODY_NAMES),
  garments: listOf(oneOf(...GARMENTS)),
  wendigo: oneOf(...FORMS),
  switches: shapeOf<Readonly<Partial<Record<Switch, boolean>>>>({ sprint: isSwitched, wind: isSwitched, rays: isSwitched, eyes: isSwitched, sound: isSwitched, speed: isSwitched, streaks: isSwitched, company: isSwitched }),
  lens: shapeOf<LensRecord>({ at: isDirection, heading: isDirection, tilt: isNumber, thread: listOf(shapeOf<Knot>({ at: isDirection, heading: isDirection, isBehindDoor: isBoolean })) }),
  visits: listOf(shapeOf<Visit>({ way: oneOf(...FOUND_WAYS), from: isDirection })),
};

export function lifeFrom(read: unknown): Life | undefined {
  if (!shapeOf<Pick<Life, 'being'>>({ being: isBeing })(read)) return undefined;
  const parts = read as Readonly<Record<string, unknown>>;
  const sound = Object.entries<Guard<unknown>>(PARTS).filter(([name, guard]) => guard(parts[name]));
  return { being: read.being, ...Object.fromEntries(sound.map(([name]) => [name, parts[name]])) };
}
