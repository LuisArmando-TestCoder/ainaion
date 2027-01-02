/** @central Every picture is described by one FrameView. The main view and each view seen through a portal share this shape, and a view may hold the next one in `window`, so views nest as deep as VIEW_PIPELINE.deepestWindow allows. */
import type { LensShown } from '../mappings/lens/index.ts';
import type { Place } from '../mappings/places/index.ts';
import type { PeopleMotion } from '../anim/people-motion.ts';
import type { BodyPose } from '../body/anatomy.ts';
import type { BodyName } from '../body/bodies.ts';
import type { Garment, Outfit } from '../body/garments.ts';
import type { HungPoncho } from '../world/garments/poncho-net.ts';
import type { ShownBook } from '../world/cave/shown-book.ts';
import type { CaveView } from '../world/cave/cave-view.ts';
import type { RootsView } from '../world/roots/root-view.ts';
import type { InteriorShown } from './ship-interior-pass.ts';
import type { StruckRocks } from './meteorite-pass.ts';
import type { Mat4, Vec3 } from '../math/mat4.ts';
import type { Colour } from '../world/colour.ts';
import type { Rush } from '../world/hyperdrive.ts';
import type { Adrift } from '../world/space/adrift.ts';
import type { Plot } from '../world/forest.ts';
import type { MedusaPose } from '../world/medusa.ts';
import type { LevelShown } from '../life/giant/levels.ts';
import type { Plane, Portal, ScreenRegion } from '../world/portal.ts';
import type { GlobeSide } from '../world/wormhole.ts';
import type { SandBed } from '../world/sand-bed.ts';
import type { HullThrust } from '../world/hull-thrust.ts';
import type { WindAnchor } from '../world/wind-params.ts';
import type { FiresShown } from './fire-pass.ts';
import type { NightwingsShown } from './nightwing-pass.ts';
import type { CastingBody } from './casters.ts';
import type { PitVertices } from './pit-pass.ts';
import type { RevealingTreeShown, SanctuaryShown } from './sanctuary-pass.ts';
import type { TimberShown } from './timber-shelf.ts';
import type { TracesShown } from './trace-pass.ts';

export interface ShipsShown {
  readonly ships: Float32Array;
  readonly shipTrails: Float32Array;
  readonly shipCount: number;
}

export interface FrameView {
  readonly viewProjection: Mat4;
  readonly inverseViewProjection: Mat4;
  readonly camera: Vec3;
  readonly seconds: number;
  readonly sun: Vec3;
  readonly sunIntensity: number;
  readonly walker: Vec3;
  readonly being?: Vec3 | undefined;
  readonly moon: Vec3;
  readonly moonRadius: number;
  readonly cloudDrift: Vec3;
  readonly cloudCoverage: number;
  readonly figureBones: Float32Array;
  readonly sand: Float32Array;
  readonly sandBeds: readonly SandBed[];
  readonly sandBedPressed: number;
  readonly wind: Float32Array;
  readonly windAnchor: WindAnchor;
  readonly windAloft: number;
  readonly ripples: Float32Array;
  readonly rippleCount: number;
  readonly giantPrints: Float32Array;
  readonly detail: number;
  readonly creatureCapsules: Float32Array;
  readonly creatureCapsuleCount: number;
  readonly boats: Float32Array;
  readonly thrusts: readonly HullThrust[];
  readonly timber: TimberShown;
  readonly glider: Float32Array | undefined;
  readonly hoverboards: Float32Array;
  readonly heldBook: Float32Array | undefined;
  readonly loosePages: readonly ShownBook[];
  readonly laidThings: { readonly house: Float32Array; readonly hotels: Float32Array };
  readonly wendigo: readonly WendigoCopy[];
  readonly humans: readonly HumanCopy[];
  readonly visitors: readonly HumanCopy[];
  readonly dressed: readonly DressedCopy[];
  readonly crowd: CrowdShown | undefined;
  readonly flock: () => ShipsShown;
  readonly pieces: Float32Array;
  readonly puffs: Float32Array;
  readonly puffCount: number;
  readonly fires: FiresShown;
  readonly traces: TracesShown | undefined;
  readonly struck: StruckRocks;
  readonly medusas: readonly MedusaPose[];
  readonly nightwings: readonly NightwingsShown[];
  readonly giants: readonly GiantShown[];
  readonly shedding: () => Float32Array;
  readonly thrownWater: Float32Array;
  readonly blots: Float32Array;
  readonly blotCount: number;
  readonly casting: readonly CastingBody[];
  readonly clip: Plane;
  readonly centre: Vec3;
  readonly figure: FigureShot | undefined;
  readonly ownBodyShown: number;
  readonly seenThroughThings: number;
  readonly isOnPaper: boolean;
  readonly portals: readonly Portal[];
  readonly window: PortalWindow | undefined;
  readonly dug: DugView;
  readonly sanctuaries: readonly SanctuaryShown[];
  readonly revealing: RevealingTreeShown | undefined;
  readonly trees: readonly Plot[];
  readonly prism: PrismShown | undefined;
  readonly telescope: TelescopeShown | undefined;
  readonly lens: LensShown | undefined;
  readonly flyingLens: Float32Array | undefined;
  readonly treeRage: number;
  readonly sweep: number;
  readonly riding: number | undefined;
  readonly whiteness: number;
  readonly rush: Rush;
  readonly adrift?: Adrift | undefined;
  readonly caves: CaveView | undefined;
  readonly roots: RootsView | undefined;
  readonly newts: Float32Array | undefined;
  readonly bats: Float32Array | undefined;
  readonly book: Float32Array | undefined;
  readonly caveMedusas: Float32Array | undefined;
  readonly drops: { readonly rows: Float32Array; readonly count: number } | undefined;
  readonly isUnderRoof: boolean;
  readonly interior: InteriorShown | undefined;
  readonly white: WhiteSide | undefined;
  readonly mirror?: MirrorSeen;
}

export interface MirrorSeen {
  readonly isMirrored: boolean;
  readonly share: number;
  readonly radius?: number | undefined;
  readonly water?: ScreenRegion | undefined;
  readonly shows?: ScreenRegion | undefined;
  readonly over?: Vec3 | undefined;
}

export interface WhiteSide {
  readonly floor: Plane;
  readonly seconds: number;
  readonly isBeyond: boolean;
}

export const worldSideOf = (view: FrameView): FrameView => (view.white && view.window ? view.window.beyond : view);

export interface PrismShown {
  readonly openness: number;
  readonly seconds: number;
}

export interface TelescopeShown {
  readonly ring: number;
  readonly tube: number;
  readonly travelled: number;
  readonly flash: number;
}

export interface WendigoCopy {
  readonly bones: Float32Array;
  readonly clip: Plane;
  readonly coated: number;
}

export interface HumanCopy extends WendigoCopy {
  readonly body: BodyName;
  readonly colour: number;
  readonly outfit?: Outfit;
}

export interface DressedCopy extends Pick<HumanCopy, 'bones' | 'clip' | 'body'> {
  readonly outfit: Outfit;
  readonly pose: BodyPose;
  readonly who: number;
  readonly isOwn: boolean;
  readonly hangs?: Readonly<Partial<Record<Garment, HungPoncho>>>;
}

export interface FarPerson extends Omit<HumanCopy, 'bones'> {
  readonly turn: number;
  readonly mood: number;
  readonly at: Vec3;
  readonly ahead: Vec3;
}

export interface CrowdShown {
  readonly steps: PeopleMotion;
  readonly people: readonly FarPerson[];
}

export interface GiantShown {
  readonly bones: Float32Array;
  readonly levels: readonly LevelShown[];
  readonly clip: Plane;
  readonly height: number;
  readonly hall: Colour | null;
  readonly place: Place;
}

export interface DugView {
  readonly origin: Vec3;
  readonly windowCells: number;
  readonly revision: number;
  readonly cells: () => Uint8Array;
  readonly pit: () => PitVertices;
}

export interface FigureShot {
  readonly viewProjection: Mat4;
  readonly inverseViewProjection: Mat4;
  readonly camera: Vec3;
  readonly clip: Plane;
  readonly ball?: Ball | undefined;
}

export type Ball = readonly [x: number, y: number, z: number, radius: number];

export interface PortalWindow {
  readonly portal: number;
  readonly region: ScreenRegion;
  readonly beyond: FrameView;
  readonly mouth?: MouthShown;
}

export interface MouthShown {
  readonly entry: Portal;
  readonly exit: Portal;
  readonly radius: number;
  readonly reach: number;
  readonly bending: Float32Array<ArrayBuffer>;
  readonly front: Mat4;
  readonly fineness: number;
  readonly spans: number;
  readonly turns: number;
  readonly straight: { readonly share: number; readonly ring: number; readonly opening: number; readonly through: Mat4 };
  readonly isUrgent: boolean;
  readonly face: (side: GlobeSide, index: number) => FrameView;
}

export interface RenderStats {
  readonly detail: number;
  readonly chunksDrawn: number;
  readonly triangles: number;
}

export const PASSES = ['sand', 'white side', 'grass scatter', 'terrain', 'sanctuaries', 'pits', 'figure', 'creatures', 'wendigo', 'giants', 'brea', 'embers', 'whales', 'grass blades', 'storm debris', 'occlusion', 'sky', 'glow tree', 'composite', 'portal', 'finish', 'ships', 'nightwings', 'fireflies', 'great ship', 'ship interior', 'plumes', 'tree shade', 'trees', 'woods', 'rocks', 'butterflies', 'cloud shade', 'meadow shade', 'fog', 'lamp light', 'medusas', 'boats', 'timber', 'chalet', 'airship', 'glider', 'flying lens', 'held book', 'hoverboard', 'hyperdrive', 'mountain works', 'rivers', 'temples', 'caves', 'cave mouth', 'stone roots', 'snowfall', 'traces', 'temple meadow', 'human', 'garments', 'fires'] as const;
export type PassName = (typeof PASSES)[number];
export type PartName = PassName | 'giant weather' | 'sun rays' | 'light trails' | 'root air' | 'mirrored in water' | 'through a portal' | 'fog and choosing' | 'land, plants and beasts';

export const ARRIVE_LATER: ReadonlySet<PassName> = new Set(['grass scatter', 'grass blades', 'meadow shade', 'lamp light', 'trees', 'woods', 'tree shade', 'rocks', 'butterflies', 'creatures', 'wendigo', 'giants', 'ships', 'storm debris', 'brea', 'embers', 'sanctuaries', 'pits', 'portal', 'medusas', 'great ship', 'ship interior', 'plumes', 'boats', 'timber', 'chalet', 'airship', 'glider', 'flying lens', 'held book', 'hoverboard', 'nightwings', 'fireflies', 'hyperdrive', 'mountain works', 'temples', 'caves', 'cave mouth', 'stone roots', 'snowfall', 'traces', 'temple meadow', 'human', 'garments', 'fires']);
export const ARRIVE_LAST: ReadonlySet<PassName> = new Set(['human', 'garments']);
export const ON_THE_WHITE_SIDE: ReadonlySet<PassName> = new Set(['white side', 'wendigo', 'human', 'figure', 'garments', 'brea', 'portal', 'finish']);
export const OUT_OF_DOORS: ReadonlySet<PassName> = new Set(['grass scatter', 'grass blades', 'meadow shade', 'lamp light', 'trees', 'woods', 'rocks', 'terrain', 'sanctuaries', 'pits', 'boats', 'mountain works', 'cave mouth', 'timber', 'chalet', 'airship', 'great ship', 'butterflies', 'fireflies', 'storm debris', 'whales', 'ships', 'plumes']);
export const FOUNDATION: readonly PassName[] = PASSES.filter((name) => !ARRIVE_LATER.has(name));
