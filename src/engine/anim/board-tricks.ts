/** @central The tricks a hoverboard does by itself, one row each. A new trick is one more row. `turns` is what the rider and the board do together: `spins` about the rider's own length, for a rider whose chest faces the toes, where a plus is frontside and a minus backside; `flips` whole turns head over heels, where a plus dives forward; `dips` how far the axis tips over on the way and comes back; and `across` how far that axis is turned away from straight ahead. `deck` is what the board does beneath the feet, each turn within its own part of the trick. `seconds` is the least time it needs in the air and `room` the free metres to every side. `trickAt` reads a row at any share of the way: the whole turn, the board beneath the feet, and what the limbs do to make it (anim/trick-gestures.ts), how far the body folds and holds on. The points are O's own; nothing shows them. */
import { joined, NO_TURN, turnAbout } from '../math/quaternion.ts';
import type { Quaternion } from '../math/dual-quaternion.ts';
import { smoothstep } from '../math/smoothstep.ts';
import type { Vec3 } from '../math/vec3.ts';
import { type Gesture, gestureAt } from './trick-gestures.ts';
import type { GrabName } from './riding-poses.ts';

type Part = readonly [from: number, to: number];

interface DeckTurn {
  readonly rolls: number;
  readonly spins: number;
  readonly during: Part;
}

export interface BoardTrick {
  readonly kind: 'grab' | 'flip' | 'grab-flip';
  readonly points: number | 'high';
  readonly seconds: number;
  readonly room: number;
  readonly turns: { readonly spins: number; readonly flips: number; readonly dips: number; readonly across: number; readonly during: Part };
  readonly deck: readonly DeckTurn[];
  readonly grabs: readonly GrabName[];
  readonly holds: Part;
  readonly folds: number;
}

const STILL = { spins: 0, flips: 0, dips: 0, across: 0, during: [0, 1] } as const;

export const BOARD_TRICKS = {
  'The 900': { kind: 'grab', points: 9000, seconds: 1.75, room: 1.2, turns: { spins: -900, flips: 0, dips: 48, across: 20, during: [0.03, 0.95] }, deck: [], grabs: ['weddle'], holds: [0.1, 0.78], folds: 1 },
  'Misty Flip': { kind: 'grab', points: 5000, seconds: 1.4, room: 1.3, turns: { spins: -180, flips: 360, dips: 0, across: 38, during: [0.05, 0.92] }, deck: [], grabs: ['toeward'], holds: [0.16, 0.72], folds: 0.8 },
  '360 Varial McTwist': { kind: 'grab', points: 4500, seconds: 1.5, room: 1.3, turns: { spins: -540, flips: 0, dips: 118, across: 0, during: [0.03, 0.94] }, deck: [{ rolls: 0, spins: -360, during: [0.3, 0.72] }], grabs: ['weddle'], holds: [0.08, 0.34], folds: 0.55 },
  'FS 540': { kind: 'grab', points: 4500, seconds: 1.15, room: 1.1, turns: { spins: 540, flips: 0, dips: 42, across: 90, during: [0.03, 0.94] }, deck: [], grabs: ['toeward'], holds: [0.12, 0.76], folds: 0.5 },
  'Ghetto Bird': { kind: 'grab-flip', points: 3500, seconds: 0.85, room: 0.6, turns: { spins: -180, flips: 0, dips: 0, across: 0, during: [0.52, 0.96] }, deck: [{ rolls: -360, spins: 180, during: [0.17, 0.57] }], grabs: [], holds: [0, 0], folds: 0.15 },
  'Casper Flip 360 Flip': { kind: 'flip', points: 'high', seconds: 1.05, room: 0.5, turns: STILL, deck: [{ rolls: -180, spins: 0, during: [0.12, 0.32] }, { rolls: -180, spins: -360, during: [0.5, 0.86] }], grabs: [], holds: [0, 0], folds: 0.15 },
  'Weddle Backflip': { kind: 'grab', points: 'high', seconds: 1, room: 1.2, turns: { spins: 0, flips: -360, dips: 0, across: 0, during: [0.05, 0.93] }, deck: [], grabs: ['weddle', 'toeward'], holds: [0.14, 0.76], folds: 0.9 },
  Indy: { kind: 'grab', points: 0, seconds: 0.6, room: 0.4, turns: STILL, deck: [], grabs: ['toeward'], holds: [0.12, 0.72], folds: 0.3 },
  Melon: { kind: 'grab', points: 0, seconds: 0.6, room: 0.4, turns: STILL, deck: [], grabs: ['heelward'], holds: [0.12, 0.72], folds: 0.3 },
  Nosegrab: { kind: 'grab', points: 0, seconds: 0.7, room: 0.4, turns: STILL, deck: [], grabs: ['prow'], holds: [0.12, 0.72], folds: 0.2 },
} as const satisfies Record<string, BoardTrick>;

export type BoardTrickName = keyof typeof BOARD_TRICKS;
export const BOARD_TRICK_NAMES = Object.keys(BOARD_TRICKS) as readonly BoardTrickName[];

export const TRICK_MOTION = { grabsIn: 0.1, foldsIn: [0.06, 0.24], opensIn: [0.68, 0.94], gap: 0.16, parts: 0.07 } as const;

export interface TrickMoment {
  readonly turn: Quaternion;
  readonly deck: Quaternion;
  readonly gap: number;
  readonly folds: number;
  readonly holds: number;
  readonly gesture: Gesture;
  readonly way: 1 | -1;
  readonly grabs: readonly GrabName[];
}

const DEGREE = Math.PI / 180;
const UP: Vec3 = [0, 1, 0];
const ALONG: Vec3 = [0, 0, 1];
const plateau = ([from, to]: Part, edge: number, share: number): number => (to <= from ? 0 : smoothstep(from, from + edge, share) * (1 - smoothstep(to, to + edge, share)));
const within = ([from, to]: Part, share: number): number => smoothstep(from, to, share);

export const bulgeOf = (share: number): number => smoothstep(0, 0.42, share) * (1 - smoothstep(0.52, 1, share));

export function trickAt(name: BoardTrickName, share: number, lead: 1 | -1): TrickMoment {
  const { turns, deck, grabs, holds, folds }: BoardTrick = BOARD_TRICKS[name];
  const { grabsIn, foldsIn, opensIn, gap, parts } = TRICK_MOTION;
  const done = within(turns.during, share);
  const hand = -lead;
  const gesture = gestureAt(name, share);
  const axis: Vec3 = [Math.cos(turns.across * DEGREE), 0, -hand * Math.sin(turns.across * DEGREE)];
  const tips = turnAbout(axis, (turns.flips * done + turns.dips * bulgeOf(share)) * DEGREE);
  const spun = turnAbout(UP, turns.spins * hand * done * DEGREE);
  const under = deck.reduce<Quaternion>((turn, { rolls, spins, during }) => {
    const part = within(during, share);
    return joined(turnAbout(UP, spins * hand * part * DEGREE), joined(turn, turnAbout(ALONG, rolls * hand * part * DEGREE)));
  }, NO_TURN);
  return {
    turn: joined(tips, spun),
    deck: joined(turnAbout([1, 0, 0], -gesture.pitches * DEGREE), under),
    gap: gap * Math.max(0, ...deck.map(({ during: [from, to] }) => plateau([from, to - parts], parts, share))),
    folds: folds * smoothstep(...foldsIn, share) * (1 - smoothstep(...opensIn, share)),
    holds: plateau(holds, grabsIn, share),
    gesture,
    way: turns.spins * hand < 0 ? -1 : 1,
    grabs,
  };
}

export const turnsTheDeck = (name: BoardTrickName): boolean => Math.abs(BOARD_TRICKS[name].deck.reduce((sum, { spins }) => sum + spins, 0) / 180) % 2 === 1;
