/** @central Everything a falling body can perform. AIR_MOVES says of each move which way the body leans into it, which shape it is drawn into, how often it turns about which of its own axes, and how much must have been flown cleanly before it opens. A move is a road of turns, `alongMove`, and how fast the body travels it is never written down: it is what its limbs, its weight and the passing air allow. AIR_FLOW says how the art grows: every clean move opens more, and moves flown into one another gain a turn. */
import type { FallShapeName } from '../anim/falling-shapes.ts';
import type { Quaternion } from '../math/dual-quaternion.ts';
import { joined, NO_TURN, turnAbout } from '../math/quaternion.ts';
import type { Vec3 } from '../math/vec3.ts';

export interface AirMove {
  readonly shape: FallShapeName;
  readonly pitch: number;
  readonly turns: readonly { readonly about: Vec3; readonly times: number }[];
  readonly most: number;
  readonly opensAt: number;
  readonly fastest: number;
}

const DEGREE = Math.PI / 180;
const FLAT = 90 * DEGREE;
const UPRIGHT = 6 * DEGREE;
const HEAD_FIRST = 176 * DEGREE;
const OVER: Vec3 = [1, 0, 0];
const ALONG: Vec3 = [0, 1, 0];
const once = (about: Vec3, times = 1): AirMove['turns'] => [{ about, times }];

export const AIR_MOVES = {
  'front-flip': { shape: 'tuck', pitch: FLAT, turns: once(OVER), most: 3, opensAt: 0, fastest: 9.5 },
  'back-flip': { shape: 'pike', pitch: FLAT, turns: once(OVER, -1), most: 3, opensAt: 0, fastest: 9.5 },
  'roll-right': { shape: 'track', pitch: FLAT, turns: once(ALONG), most: 3, opensAt: 0, fastest: 9 },
  'roll-left': { shape: 'track', pitch: FLAT, turns: once(ALONG, -1), most: 3, opensAt: 0, fastest: 9 },
  swan: { shape: 'swan', pitch: FLAT, turns: once(OVER, -1), most: 1, opensAt: 2, fastest: 4.2 },
  pirouette: { shape: 'pencil', pitch: UPRIGHT, turns: once(ALONG, 2), most: 2, opensAt: 3, fastest: 12 },
  'cork-right': { shape: 'layout', pitch: FLAT, turns: [{ about: OVER, times: 1 }, { about: ALONG, times: 1 }], most: 2, opensAt: 5, fastest: 7 },
  'cork-left': { shape: 'layout', pitch: FLAT, turns: [{ about: OVER, times: 1 }, { about: ALONG, times: -1 }], most: 2, opensAt: 5, fastest: 7 },
  comet: { shape: 'helix', pitch: HEAD_FIRST, turns: once(ALONG, 3), most: 2, opensAt: 7, fastest: 13 },
} as const satisfies Record<string, AirMove>;

export type AirMoveName = keyof typeof AIR_MOVES;
export const AIR_MOVE_NAMES = Object.keys(AIR_MOVES) as readonly AirMoveName[];

export const AIR_FLOW = { joinsWithin: 1.4, turnEvery: 2, starAt: 4 } as const;

export interface MoveAsk {
  readonly ahead: number;
  readonly aside: number;
  readonly twists: boolean;
}

export interface Flow {
  readonly clean: number;
  readonly chain: number;
  readonly since: number;
  readonly last: AirMoveName | null;
}

export const NO_FLOW: Flow = { clean: 0, chain: 0, since: Infinity, last: null };

export const isOpen = (name: AirMoveName, clean: number): boolean => clean >= AIR_MOVES[name].opensAt;
export const openMoves = (clean: number): readonly AirMoveName[] => AIR_MOVE_NAMES.filter((name) => isOpen(name, clean));
export const nextToOpen = (clean: number): number | null => {
  const ahead = AIR_MOVE_NAMES.map((name) => AIR_MOVES[name].opensAt).filter((at) => at > clean);
  return ahead.length > 0 ? Math.min(...ahead) : null;
};

const plainMove = ({ ahead, aside }: MoveAsk): AirMoveName => {
  if (Math.abs(aside) > Math.abs(ahead)) return aside > 0 ? 'roll-right' : 'roll-left';
  return ahead < 0 ? 'back-flip' : 'front-flip';
};

const twistedMove = ({ ahead, aside }: MoveAsk): AirMoveName => {
  if (Math.abs(aside) > Math.abs(ahead)) return aside > 0 ? 'cork-right' : 'cork-left';
  if (ahead > 0) return 'comet';
  return ahead < 0 ? 'swan' : 'pirouette';
};

export function moveFor(ask: MoveAsk, clean: number): AirMoveName {
  const wanted = ask.twists ? twistedMove(ask) : plainMove(ask);
  return isOpen(wanted, clean) ? wanted : plainMove(ask);
}

export const isJoined = ({ since, last }: Flow, next: AirMoveName): boolean => since < AIR_FLOW.joinsWithin && last !== next;

export const roundsFor = (name: AirMoveName, flow: Flow): number => Math.min(AIR_MOVES[name].most, 1 + (isJoined(flow, name) ? Math.floor((flow.chain + 1) / AIR_FLOW.turnEvery) : 0));

export const flownClean = (flow: Flow, name: AirMoveName): Flow => ({ clean: flow.clean + 1, chain: isJoined(flow, name) ? flow.chain + 1 : 1, since: 0, last: name });

export const waited = (flow: Flow, seconds: number): Flow => {
  const since = flow.since + seconds;
  return { ...flow, since, chain: since < AIR_FLOW.joinsWithin ? flow.chain : 0 };
};

export const alongMove = (name: AirMoveName, turned: number): Quaternion => AIR_MOVES[name].turns.reduce<Quaternion>((turn, { about, times }) => joined(turn, turnAbout(about, 2 * Math.PI * times * turned)), NO_TURN);
