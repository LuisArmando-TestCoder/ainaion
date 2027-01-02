import type { fire } from '../engine/mappings/index.ts';
import type { SlowStep, Vec3 } from '../engine/math/index.ts';
import type { FinalMix } from './audio/final-mix.ts';
import { type Capture, createCaptureTexture, type PartCosts, readTexture } from '../engine/gpu/index.ts';
import type { GiantSight, Standpoint } from './creature-camera.ts';
import type { FrameProfile } from './profiler.ts';
import type { Way } from './ways.ts';
import type { LastCanyon, PortalPair, RestingPlace } from '../engine/world/index.ts';
import type { AtHand, MovedThing } from '../engine/physics/index.ts';
import { SETTINGS } from '../config/settings.ts';

export interface AtDoor {
  readonly across: number;
  readonly ahead: number;
  readonly looks: number;
}

export interface DebugState {
  readonly position: readonly number[];
  readonly footprints: number;
  readonly seconds: number;
  readonly isCameraFollowingThrough: boolean;
  readonly gaze: readonly number[];
  readonly blocked: boolean;
  readonly chunksDrawn: number;
  readonly triangles: number;
  readonly buildMilliseconds: Readonly<Record<string, number>>;
  readonly ruins: readonly number[];
  readonly music: { readonly song: string; readonly piece: string | null };
  readonly portals: { readonly stage: string; readonly isOwned: boolean; readonly help: string; readonly isChoosing: boolean; readonly offered: readonly Way[]; readonly chosen: Way | undefined; readonly ready: readonly string[]; readonly pair: PortalPair | null };
  readonly doors: PortalPair | null;
  readonly company: { readonly others: readonly Vec3[]; readonly ways: readonly PortalPair[] };
  readonly boat: { readonly isAboard: boolean; readonly speed: number; readonly sweeps: readonly number[] };
  readonly seat: { readonly share: number; readonly atHand: AtHand | null; readonly moved: readonly MovedThing[] };
  readonly book: { readonly stage: string; readonly carried: number; readonly sheet: number; readonly isNear: boolean; readonly hasBook: boolean; readonly chapters: readonly string[]; readonly translated: number };
  readonly pages: Readonly<Record<'lying' | 'waiting', readonly { readonly chapter: string; readonly at: readonly number[] }[]>>;
  readonly fall: { readonly isFalling: boolean; readonly isReplaying: boolean; readonly isKept: boolean; readonly above: number; readonly speed: number; readonly move: string | null; readonly clean: number; readonly landsIn: number };
  readonly glider: { readonly stage: string; readonly carried: number; readonly airspeed: number; readonly sink: number; readonly bank: number; readonly prone: number; readonly above: number };
  readonly board: { readonly stage: string; readonly carried: number; readonly speed: number; readonly clearance: number; readonly isAloft: boolean; readonly trick: string | null };
  readonly landing: { readonly kind: string; readonly stage: string; readonly shock: number } | null;
  readonly ships: { readonly formation: string; readonly stunt: string | undefined; readonly pace: number };
  readonly adventure: { readonly toward: readonly number[] | null; readonly lying: readonly (readonly number[])[]; readonly chapter: string; readonly mode: string; readonly metresPerSecond: number; readonly height: number; readonly held: Readonly<Record<string, number>>; readonly broken: number; readonly target: number | null; readonly targetAt: readonly number[] | null; readonly atoms: Readonly<Record<string, number>> };
  readonly monster: { readonly errand: string; readonly metres: number; readonly openness: number };
  readonly meeting: { readonly isInRoom: boolean; readonly holdsCamera: boolean; readonly errand: string; readonly metres: number; readonly openness: number; readonly besideBeing: number; readonly atDoor: AtDoor | null } | null;
  readonly giants: readonly { readonly metres: number; readonly awake: boolean; readonly travelled: number; readonly levels: readonly number[] }[];
  readonly littleGiant: { readonly isFriend: boolean; readonly isHome: boolean; readonly presence: number; readonly at: readonly number[] | null; readonly meeting: number | null };
  readonly nightwings: readonly { readonly isFrightened: boolean; readonly metres: number }[];
  readonly creatures: readonly { readonly mood: string; readonly metres: number }[];
}

export interface DebugHandle {
  readonly advance: (seconds: number) => void;
  readonly skip: (seconds: number) => void;
  readonly openMenu: (seconds: number) => void;
  readonly showFrame: (seconds: number) => void;
  readonly openInHyperdrive: () => void;
  readonly settleGas: () => void;
  readonly standAt: (place: readonly [number, number, number], facing?: readonly [number, number, number]) => void;
  readonly lookTo: (around: number, up: number) => void;
  readonly firesNear: (at: readonly [number, number, number], within: number) => readonly fire.Flame[];
  readonly perchAt: (place: readonly [number, number, number], facing: readonly [number, number, number]) => void;
  readonly fallAgain: () => void;
  readonly liftBy: (metres: number) => void;
  readonly knockOver: (speed?: number) => void;
  readonly plantRevealingTree: (at: readonly [number, number, number]) => void;
  readonly givePortals: () => void;
  readonly waysToNowhere: () => readonly string[];
  readonly makePortal: () => void;
  readonly pickWay: (way: Way) => void;
  readonly watchFrom: (eye: readonly [number, number, number] | null, target?: readonly [number, number, number]) => void;
  readonly caves: () => CaveLandmarks | undefined;
  readonly roots: () => RootLandmarks;
  readonly sounds: () => FinalMix;
  readonly befriendLittleGiant: () => void;
  readonly rememberAll: () => void;
  readonly rests: () => readonly RestingPlace[];
  readonly sit: () => boolean;
  readonly timber: () => { readonly decks: readonly (readonly (readonly [number, number, number])[])[]; readonly lastCanyon: LastCanyon | undefined; readonly awake: number; readonly fallen: number };
  readonly setView: (zoom: number, orbit: number, pitch?: number) => void;
  readonly watchCreature: (index: number | null) => void;
  readonly watchWhale: (index: number | null, standpoint?: Standpoint) => void;
  readonly watchShip: (index: number | null, standpoint: Standpoint) => void;
  readonly watchGreatShip: (from: Standpoint | null, at?: Standpoint) => void;
  readonly raiseGreatShip: (metres: number) => void;
  readonly watchMonster: (standpoint: Standpoint | null) => void;
  readonly watchGiant: (index: number | null, sight?: GiantSight) => void;
  readonly state: () => DebugState;
  readonly settings: typeof SETTINGS;
  readonly capture: (width: number, height: number, detail?: number) => Promise<string>;
  readonly timeParts: (isWatched: boolean) => void;
  readonly partCosts: () => PartCosts;
  readonly slowestStep: () => SlowStep | null;
  readonly profile: (width: number, height: number, frames: number) => Promise<FrameProfile>;
}

export interface CaveLandmarks {
  readonly foot: readonly [number, number, number];
  readonly bats: readonly { readonly at: readonly [number, number, number]; readonly aim: string }[];
  readonly newts: readonly (readonly [number, number, number])[];
  readonly medusas: readonly (readonly [number, number, number])[];
  readonly up: readonly [number, number, number];
  readonly across: readonly [number, number, number];
  readonly inward: readonly [number, number, number];
  readonly radius: number;
  readonly places: readonly { readonly at: readonly [number, number, number]; readonly chamber?: number; readonly nook?: number; readonly radius: number; readonly long: number; readonly along: readonly [number, number]; readonly heart: readonly [number, number, number] }[];
  readonly way: readonly (readonly [number, number, number])[];
  readonly gallery: readonly [number, number, number];
  readonly farHall: { readonly from: number; readonly to: number; readonly width: number; readonly height: number };
  readonly hall: readonly [number, number, number];
}

export interface RootLandmarks extends Pick<CaveLandmarks, 'up' | 'across' | 'inward' | 'radius'> {
  readonly foot: readonly [number, number, number];
  readonly isOpen: boolean;
  readonly open: () => Promise<void>;
}

declare global {
  interface Window {
    ainaion?: DebugHandle;
  }
}

function toPng(capture: Capture): string {
  const canvas = document.createElement('canvas');
  canvas.width = capture.width;
  canvas.height = capture.height;
  canvas.getContext('2d')?.putImageData(new ImageData(capture.rgba, capture.width, capture.height), 0, 0);
  return canvas.toDataURL('image/png');
}

export interface DebugHooks {
  readonly device: GPUDevice;
  readonly format: GPUTextureFormat;
  readonly step: (seconds: number) => void;
  readonly stepSeconds: number;
  readonly skip: (seconds: number) => void;
  readonly openMenu: (seconds: number) => void;
  readonly showFrame: (seconds: number) => void;
  readonly openInHyperdrive: () => void;
  readonly settleGas: () => void;
  readonly standAt: (place: readonly [number, number, number], facing?: readonly [number, number, number]) => void;
  readonly setView: (zoom: number, orbit: number, pitch?: number) => void;
  readonly watchCreature: (index: number | null) => void;
  readonly watchWhale: (index: number | null, standpoint?: Standpoint) => void;
  readonly watchShip: (index: number | null, standpoint: Standpoint) => void;
  readonly watchGreatShip: (from: Standpoint | null, at?: Standpoint) => void;
  readonly raiseGreatShip: (metres: number) => void;
  readonly watchMonster: (standpoint: Standpoint | null) => void;
  readonly watchGiant: (index: number | null, sight?: GiantSight) => void;
  readonly lookTo: (around: number, up: number) => void;
  readonly firesNear: DebugHandle['firesNear'];
  readonly perchAt: DebugHandle['perchAt'];
  readonly fallAgain: DebugHandle['fallAgain'];
  readonly liftBy: DebugHandle['liftBy'];
  readonly knockOver: DebugHandle['knockOver'];
  readonly watchFrom: DebugHandle['watchFrom'];
  readonly caves: DebugHandle['caves'];
  readonly roots: DebugHandle['roots'];
  readonly sounds: DebugHandle['sounds'];
  readonly plantRevealingTree: DebugHandle['plantRevealingTree'];
  readonly givePortals: DebugHandle['givePortals'];
  readonly waysToNowhere: DebugHandle['waysToNowhere'];
  readonly makePortal: DebugHandle['makePortal'];
  readonly pickWay: DebugHandle['pickWay'];
  readonly timber: DebugHandle['timber'];
  readonly rests: DebugHandle['rests'];
  readonly sit: DebugHandle['sit'];
  readonly befriendLittleGiant: DebugHandle['befriendLittleGiant'];
  readonly rememberAll: DebugHandle['rememberAll'];
  readonly drawInto: (output: GPUTexture, detail: number) => number | undefined;
  readonly timeParts: (isWatched: boolean) => void;
  readonly partCosts: () => PartCosts;
  readonly slowestStep: () => SlowStep | null;
  readonly profile: (output: GPUTexture, frames: number) => Promise<FrameProfile>;
  readonly state: () => DebugState;
}

export function exposeDebugHandle(hooks: DebugHooks): void {
  window.ainaion = {
    advance: (seconds) => {
      for (let t = 0; t < seconds; t += hooks.stepSeconds) hooks.step(hooks.stepSeconds);
    },
    skip: hooks.skip,
    openMenu: hooks.openMenu,
    showFrame: hooks.showFrame,
    openInHyperdrive: hooks.openInHyperdrive,
    settleGas: hooks.settleGas,
    setView: hooks.setView,
    standAt: hooks.standAt,
    lookTo: hooks.lookTo,
    firesNear: hooks.firesNear,
    perchAt: hooks.perchAt,
    fallAgain: hooks.fallAgain,
    liftBy: hooks.liftBy,
    knockOver: hooks.knockOver,
    watchFrom: hooks.watchFrom,
    caves: hooks.caves,
    roots: hooks.roots,
    sounds: hooks.sounds,
    plantRevealingTree: hooks.plantRevealingTree,
    givePortals: hooks.givePortals,
    waysToNowhere: hooks.waysToNowhere,
    makePortal: hooks.makePortal,
    pickWay: hooks.pickWay,
    timber: hooks.timber,
    rests: hooks.rests,
    sit: hooks.sit,
    befriendLittleGiant: hooks.befriendLittleGiant,
    rememberAll: hooks.rememberAll,
    watchCreature: hooks.watchCreature,
    watchWhale: hooks.watchWhale,
    watchShip: hooks.watchShip,
    watchGreatShip: hooks.watchGreatShip,
    raiseGreatShip: hooks.raiseGreatShip,
    watchMonster: hooks.watchMonster,
    watchGiant: hooks.watchGiant,
    state: hooks.state,
    settings: SETTINGS,
    timeParts: hooks.timeParts,
    partCosts: hooks.partCosts,
    slowestStep: hooks.slowestStep,
    capture: async (width, height, detail = 1) => {
      const texture = createCaptureTexture(hooks.device, hooks.format, width, height);
      const drawn = hooks.drawInto(texture, detail);
      if (drawn !== undefined && drawn !== detail) throw new Error(`Asked for a picture at detail ${detail}, drawn at ${drawn}`);
      const png = toPng(await readTexture(hooks.device, texture));
      texture.destroy();
      return png;
    },
    profile: async (width, height, frames) => {
      const texture = createCaptureTexture(hooks.device, hooks.format, width, height);
      const result = await hooks.profile(texture, frames);
      texture.destroy();
      return result;
    },
  };
}
