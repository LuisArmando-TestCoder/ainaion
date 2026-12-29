/** @central Between the hands and the telescope: who sees out of which eyes, and when. At the telescope one key puts the view into the lens, wherever it was left, and the same key puts it back behind the being, who stands still meanwhile; the lens stays where it is and flies home only when it is called. Every change goes through the tube: the view moves to the eyepiece, the tube closes, the eyes are swapped where it is narrowest, and it opens on the other side. The being's own look and zoom are laid aside meanwhile and given back untouched. TELESCOPE_PLAY holds the reach, the times and how far the lens magnifies. */
import type { CameraPose } from '../engine/camera/index.ts';
import type { TelescopeShown } from '../engine/gpu/index.ts';
import { add, mix, normalize, scale, smoothstep, type Vec3 } from '../engine/math/index.ts';
import { createFlyingLens, HANDS_OFF, type LensAir, LENS_LEFT_ALONE, type LensHands, type LensRecord } from '../engine/physics/index.ts';
import { flyingLensRow, isAtTelescope, type TelescopeSite } from '../engine/world/index.ts';
import type { Controls, Input } from './input.ts';
import { HANDS_STILL } from './rowing.ts';
import { STILL } from './steering.ts';

export const TELESCOPE_PLAY = {
  reach: 1.5,
  switchSeconds: 2.6,
  tubeClosed: [0.38, 0.6],
  toEyepiece: 0.3,
  flashWithin: 0.13,
  tubeMetres: 9,
  widest: 1.12,
  magnifies: 40,
  magnifyingEases: 8,
  looksAhead: 10,
  flyHelpFor: 9,
} as const;

export type TelescopeHelp = 'none' | 'look' | 'parked' | 'fly';

export interface TelescopeScene {
  readonly being: Vec3;
  readonly mayLook: boolean;
  readonly mustReturn: boolean;
}

type Looks = Pick<Controls, 'orbit' | 'pitch' | 'zoom'>;

export interface TelescopePlay {
  readonly isInLens: () => boolean;
  readonly isBusy: () => boolean;
  readonly hasJumped: () => boolean;
  readonly isAtHand: (being: Vec3) => boolean;
  readonly lensAt: () => Vec3;
  readonly step: (asked: Controls, scene: TelescopeScene, seconds: number) => Controls;
  readonly pose: (beings: CameraPose) => CameraPose;
  readonly shown: () => TelescopeShown | undefined;
  readonly lensShown: () => Float32Array | undefined;
  readonly help: (scene: TelescopeScene) => TelescopeHelp;
  readonly leave: () => void;
  readonly looksOfBeing: () => Looks;
  readonly record: () => LensRecord | undefined;
  readonly resume: (record: LensRecord) => void;
}

const NEUTRAL_ZOOM = TELESCOPE_PLAY.magnifies * 0.5;

export function tubeAt(share: number): number {
  const [closed, opens] = TELESCOPE_PLAY.tubeClosed;
  return share < 0.5 ? smoothstep(0, closed, share) : 1 - smoothstep(opens, 1, share);
}

export const flashAt = (share: number): number => 1 - smoothstep(0, TELESCOPE_PLAY.flashWithin, Math.abs(share - 0.5));

export const fieldOfViewAt = (zoom: number): number => TELESCOPE_PLAY.widest * Math.min(1, Math.max(1 / TELESCOPE_PLAY.magnifies, zoom / NEUTRAL_ZOOM));

const withStillHands = (asked: Controls, looks: Looks): Controls => ({
  ...asked,
  ...looks,
  move: STILL,
  hands: HANDS_STILL,
  helm: HANDS_OFF,
  glance: { dragged: [0, 0], isDragging: false, back: false },
  turned: [0, 0],
  turns: 0,
  boards: false,
  wings: false,
  staff: false,
  reads: false,
  holdsBook: false,
  portal: false,
  again: false,
  calls: false,
  sits: false,
  recalls: false,
  looking: false,
  isUsing: false,
  fires: false,
});

const blended = (from: CameraPose, to: CameraPose, share: number): CameraPose => ({ eye: mix(from.eye, to.eye, share), target: mix(from.target, to.target, share), up: normalize(mix(from.up, to.up, share)), fieldOfView: from.fieldOfView + (to.fieldOfView - from.fieldOfView) * share });

export function createTelescopePlay(site: TelescopeSite, air: LensAir, input: Pick<Input, 'looks' | 'lookTo' | 'setZoom'>): TelescopePlay {
  const lens = createFlyingLens({ at: site.lens, looks: site.looks }, air);
  let isInLens = false;
  let change: { readonly toLens: boolean; readonly share: number } | undefined;
  let looksKept: Looks | undefined;
  let lensZoom = NEUTRAL_ZOOM;
  let fieldOfView: number = TELESCOPE_PLAY.widest;
  let jumped = false;
  let flownFor = 0;

  const keepBeingsLooks = (): void => {
    looksKept ??= input.looks();
  };
  const giveLooksBack = (): void => {
    if (!looksKept) return;
    input.lookTo(looksKept.orbit, -looksKept.pitch);
    input.setZoom(looksKept.zoom);
    looksKept = undefined;
  };
  const swapEyes = (toLens: boolean): void => {
    isInLens = toLens;
    jumped = true;
    if (toLens) {
      input.setZoom(lensZoom);
      flownFor = 0;
    } else giveLooksBack();
  };
  const begin = (toLens: boolean): void => {
    if (toLens) {
      keepBeingsLooks();
      lens.launch();
    }
    change = { toLens, share: 0 };
  };
  const goOnChanging = (seconds: number): void => {
    if (!change) return;
    const share = change.share + seconds / TELESCOPE_PLAY.switchSeconds;
    if (change.share < 0.5 && share >= 0.5) swapEyes(change.toLens);
    change = share < 1 ? { ...change, share } : undefined;
  };
  const handsOf = ({ move, turned }: Controls): LensHands => {
    if (!isInLens || change) return LENS_LEFT_ALONE;
    const calmed = fieldOfView / TELESCOPE_PLAY.widest;
    return { ahead: move.ahead, aside: move.aside, lift: Number(move.jumping) - Number(move.sliding), boosts: move.sprinting, turned: [turned[0] * calmed, turned[1] * calmed] };
  };
  const magnify = (zoom: number, seconds: number): void => {
    if (!isInLens) return;
    lensZoom = Math.min(NEUTRAL_ZOOM, zoom);
    if (zoom > NEUTRAL_ZOOM) input.setZoom(NEUTRAL_ZOOM);
    fieldOfView += (fieldOfViewAt(lensZoom) - fieldOfView) * (1 - Math.exp(-TELESCOPE_PLAY.magnifyingEases * seconds));
  };
  const leave = (): void => {
    if (isInLens) jumped = true;
    isInLens = false;
    change = undefined;
    giveLooksBack();
  };
  const isBusy = (): boolean => isInLens || change?.toLens === true;
  const isAtHand = (being: Vec3): boolean => isAtTelescope(site, being, TELESCOPE_PLAY.reach);

  const lensPose = (): CameraPose => {
    const eye = lens.at();
    return { eye, target: add(eye, scale(lens.look(), TELESCOPE_PLAY.looksAhead)), up: normalize(eye), fieldOfView };
  };
  const atTheEyepiece = (beings: CameraPose): CameraPose => ({ ...beings, eye: site.eyepiece, target: add(site.eyepiece, scale(site.looks, TELESCOPE_PLAY.looksAhead)), up: normalize(site.eyepiece) });
  const beingsPose = (beings: CameraPose): CameraPose => {
    if (!change) return beings;
    const away = change.toLens ? change.share : 1 - change.share;
    return blended(beings, atTheEyepiece(beings), smoothstep(0, TELESCOPE_PLAY.toEyepiece, away));
  };

  return {
    isInLens: () => isInLens,
    isBusy,
    hasJumped: () => jumped,
    isAtHand,
    lensAt: lens.at,
    step: (asked, { being, mayLook, mustReturn }, seconds) => {
      jumped = false;
      if (mustReturn && isBusy()) leave();
      if (asked.sits && !change && (isInLens || (mayLook && isAtHand(being)))) begin(!isInLens);
      if (asked.recalls) lens.recall();
      magnify(asked.zoom, seconds);
      lens.step(handsOf(asked), seconds);
      jumped ||= isInLens && lens.hasCrossed();
      if (isInLens && !change && lens.stage() === 'docked') begin(false);
      goOnChanging(seconds);
      if (isInLens) flownFor += seconds;
      return looksKept ? withStillHands(asked, looksKept) : asked;
    },
    pose: (beings) => (isInLens ? lensPose() : beingsPose(beings)),
    shown: () => {
      if (!change) return isInLens ? { ring: 1, tube: 0, travelled: 0, flash: 0 } : undefined;
      const { share, toLens } = change;
      const ring = toLens ? smoothstep(0, 0.2, share) : 1 - smoothstep(0.8, 1, share);
      return { ring, tube: tubeAt(share), travelled: share * TELESCOPE_PLAY.tubeMetres * (toLens ? 1 : -1), flash: flashAt(share) };
    },
    lensShown: () => (isInLens || lens.stage() === 'docked' ? undefined : flyingLensRow(lens.at(), lens.look(), lens.speed())),
    help: ({ being, mayLook }) => {
      if (change) return 'none';
      if (isInLens) return flownFor < TELESCOPE_PLAY.flyHelpFor ? 'fly' : 'none';
      if (!mayLook || !isAtHand(being)) return 'none';
      return lens.stage() === 'docked' ? 'look' : 'parked';
    },
    leave,
    looksOfBeing: () => looksKept ?? input.looks(),
    record: lens.record,
    resume: lens.resume,
  };
}
