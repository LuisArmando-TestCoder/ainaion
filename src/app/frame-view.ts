/** @central Builds the plain picture of one frame from the simulation: camera lens, body, sky and wind. Portal rules are added afterwards by portal-views.ts. */
import { type BodyPose, DRAWN_BONES, type HandsPose } from '../engine/body/index.ts';
import { BLOT_FLOATS, CAPSULE_FLOATS, type CastingRod, type DugView, type FrameView, MOST_BLOTS, MOST_CAPSULES, type SanctuaryShown, rodsCasting, packCapsules, packBlots, WENDIGO_BONES, WENDIGO_COPIES } from '../engine/gpu/index.ts';
import { creatureCapsules } from '../engine/life/index.ts';
import { DUAL_QUATERNION_FLOATS, length } from '../engine/math/index.ts';
import { NO_COLOUR } from '../engine/net/index.ts';
import { packThrownWater, type ShownForm, type Simulation, wakesOf, type Wendigo } from '../engine/physics/index.ts';
import { MOON, moonPosition, eyesThrough, OPEN_SPACE, type SandBed, seenThroughThings, TERRAIN, THROWN_FLOATS, type Forest } from '../engine/world/index.ts';
import type { CompanyShown } from './company.ts';
import { rowsTogether } from './shared-boards.ts';
import { createInBetween } from './in-between.ts';
import type { AdventureShown } from './ship-adventure.ts';
import type { ShownGiants } from './giants-shown.ts';
import type { ShownLittleGiant } from './little-giant-shown.ts';
import { lensOf, withPortals, type Gateways, type Shot } from './portal-views.ts';
import type { CameraPose } from './follow-camera.ts';
import { shadowCasters } from './shadow-casters.ts';
import { drapesCasting } from './garments/drape-shade.ts';
import type { HangsGarments } from './garments/hung-garments.ts';
import { dressedBeing, type WornBody } from './worn-body.ts';

const SUN_INTENSITY = 5.5;
const CLOUD_COVERAGE = 0.6;
const CLOUD_DRIFT = 0.0012;
const blots = new Float32Array(MOST_BLOTS * BLOT_FLOATS);
const LIMBS = { wendigo: WENDIGO_BONES, female: DRAWN_BONES.length, male: DRAWN_BONES.length } as const satisfies Record<ShownForm, number>;
const glidesOf = (bones: number) => Array.from({ length: WENDIGO_COPIES }, () => ({ bones: new Float32Array(bones * DUAL_QUATERNION_FLOATS), glide: createInBetween(bones * DUAL_QUATERNION_FLOATS, { stride: DUAL_QUATERNION_FLOATS, turnsAt: 0, farthestMove: 12 }) }));
const formGlides = { wendigo: glidesOf(LIMBS.wendigo), female: glidesOf(LIMBS.female), male: glidesOf(LIMBS.male) } as const;
const thrownNow = new Float32Array(THROWN_FLOATS);
const capsules = new Float32Array(MOST_CAPSULES * CAPSULE_FLOATS);
const creaturesGlide = createInBetween(MOST_CAPSULES * CAPSULE_FLOATS, { stride: CAPSULE_FLOATS, farthestMove: 1 });

export interface SandShown {
  readonly pressing: Float32Array;
  readonly beds: readonly SandBed[];
  readonly pressed: number;
  readonly giantPrints: Float32Array;
}

export type Being = Pick<Simulation, 'walker' | 'headTurn' | 'chestSwell'>;
export type SkyShown = Pick<FrameView, 'flock' | 'medusas' | 'nightwings'>;
export type Mood = Pick<FrameView, 'prism' | 'telescope' | 'lens' | 'flyingLens' | 'treeRage' | 'sweep' | 'whiteness' | 'caves' | 'roots' | 'newts' | 'bats' | 'book' | 'caveMedusas' | 'drops' | 'revealing' | 'isOnPaper' | 'traces' | 'loosePages' | 'laidThings' | 'riding' | 'fires'> & { readonly ownBoard: Float32Array | undefined };

export function buildFrameView(simulation: Simulation, being: Being, worn: Pick<WornBody, 'bones' | 'name' | 'outfit'> & HangsGarments, wendigo: Wendigo, giants: ShownGiants, little: ShownLittleGiant, shot: Shot, sand: SandShown, ripples: Float32Array, gateways: Gateways, dug: DugView, sanctuaries: readonly SanctuaryShown[], mood: Mood, sky: SkyShown, adventure: AdventureShown, trees: ReturnType<Forest['plots']>, afloat: { readonly rows: Float32Array; readonly thrusts: FrameView['thrusts']; readonly casting: FrameView['casting'] }, timber: FrameView['timber'], glider: Float32Array, heldBook: Float32Array, company: CompanyShown): FrameView {
  const { camera, body, aspect } = shot;
  const plain = mainView(simulation, being, worn, wendigo, giants, little, camera, body, shot.hands, shot.rods, aspect, sand, ripples, shot.detail, gateways, shot.blend, shot.span, gateways.room?.seconds);
  const view = shot.onlooker ? { ...plain, centre: shot.onlooker, walker: shot.onlooker, being: plain.walker } : plain;
  const { isAboard, casting, ...wrecks } = adventure;
  const [ownShade, ...others] = view.casting;
  const { ownBoard, ...feelings } = mood;
  const hoverboards = rowsTogether([...(ownBoard ? [ownBoard] : []), ...company.boards]);
  const dressed = worn.hang([...dressedBeing(worn, body, view.figureBones), ...company.dressed], { seconds: view.seconds, camera: view.camera, windAt: simulation.wind.at });
  return withPortals({ ...view, ownBodyShown: shot.ownBodyShown, seenThroughThings: seenThroughThings(camera.eye, body.head), ...sky, ...wrecks, casting: [...(isAboard ? [] : [ownShade!, ...drapesCasting(dressed)]), ...casting, ...others, ...afloat.casting, ...company.casting], visitors: company.visitors, dressed, crowd: company.crowd, dug, sanctuaries, ...feelings, hoverboards, trees, boats: afloat.rows, thrusts: afloat.thrusts, timber, glider, heldBook, isUnderRoof: isAboard }, shot, gateways);
}

function mainView(simulation: Simulation, being: Being, worn: Pick<WornBody, 'bones'>, wendigo: Wendigo, giants: ShownGiants, little: ShownLittleGiant, camera: CameraPose, body: BodyPose, hands: HandsPose | undefined, rods: readonly CastingRod[] = [], aspect: number, sand: SandShown, ripples: Float32Array, detail: number, { arches, pair }: Gateways, blend: number, span: number, monsterSeconds: number = simulation.seconds()): Omit<FrameView, 'visitors' | 'dressed' | 'crowd' | 'hoverboards' | 'caves' | 'dug' | 'sanctuaries' | 'trees' | 'boats' | 'thrusts' | 'timber' | 'glider' | 'heldBook' | 'isUnderRoof' | 'ownBodyShown' | 'seenThroughThings' | keyof Mood | keyof SkyShown | 'pieces' | 'puffs' | 'puffCount' | 'struck' | 'rush' | 'interior'> {
  const stepped = simulation.seconds();
  const seconds = Math.max(0, stepped - (1 - blend) * span);
  const { viewProjection, inverseViewProjection } = lensOf(camera, aspect);
  const animals = simulation.awakeCreatures().map(creatureCapsules);
  const monster = wendigo.shown();
  const form = wendigo.form();
  const copies = monster.map((shown, copy) => {
    const { bones, glide } = formGlides[form][copy]!;
    return { bones: glide.mix(wendigo.bonesOf(shown, bones), LIMBS[form], monsterSeconds, blend), clip: shown.clip, coated: wendigo.coated() };
  });
  const strikes = simulation.strikes().filter(({ since }) => since <= seconds);
  simulation.ripples.trail(wakesOf(strikes, seconds));
  const creatureCapsuleCount = packCapsules(animals.flat(), capsules);
  return {
    viewProjection,
    inverseViewProjection,
    detail,
    casting: [shadowCasters(body), ...rodsCasting(rods), ...little.casting(), ...animals, ...monster.map((body) => body.capsules).filter((body) => body.length > 0), ...giants.casting(eyesThrough(camera.eye, pair))],
    wendigo: form === 'wendigo' ? copies : [],
    humans: form === 'wendigo' ? [] : copies.map((copy) => ({ ...copy, body: form, colour: NO_COLOUR })),
    giants: [...giants.shown(stepped, blend), ...little.shown(pair, stepped, blend)],
    thrownWater: packThrownWater(strikes, seconds, thrownNow),
    shedding: () => giants.shedding((1 - blend) * span),
    blots,
    blotCount: packBlots(wendigo.blots(), blots),
    clip: OPEN_SPACE,
    centre: being.walker().position,
    figure: undefined,
    portals: arches,
    window: undefined,
    white: undefined,
    camera: camera.eye,
    seconds,
    sun: simulation.sun(),
    sunIntensity: SUN_INTENSITY,
    walker: being.walker().position,
    moon: moonPosition(seconds),
    moonRadius: MOON.radius,
    cloudDrift: [TERRAIN.windX * seconds * CLOUD_DRIFT, TERRAIN.windY * seconds * CLOUD_DRIFT, TERRAIN.windZ * seconds * CLOUD_DRIFT],
    cloudCoverage: CLOUD_COVERAGE,
    figureBones: worn.bones(body, being, hands),
    sand: sand.pressing,
    sandBeds: sand.beds,
    sandBedPressed: sand.pressed,
    giantPrints: sand.giantPrints,
    wind: simulation.wind.cells(),
    windAnchor: simulation.wind.anchor(),
    windAloft: length(simulation.wind.aloft()),
    ripples,
    rippleCount: simulation.ripples.pack(stepped, ripples),
    creatureCapsules: creaturesGlide.mix(capsules, creatureCapsuleCount, stepped, blend),
    creatureCapsuleCount,
  };
}
