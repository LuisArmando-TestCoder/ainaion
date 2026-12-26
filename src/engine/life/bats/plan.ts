/** @central Every knob of the red bats. BAT is a bat and how it flies, BAT_FIGURES the figures they come in, each a list of bats with the moment it follows the one before and the part of the being it flies at, and BAT_TIMES how long the cave stays empty in between. An aim is metres to the right of the being's middle and metres above his feet, so an aim beside him is dodged by leaning away and one at his face by ducking; the more a bat comes across him from the side, the nearer it flies to BAT.crossesAt, since nobody can lean out of a line that runs through both his sides. */
export const BAT = {
  span: 0.52,
  reach: 0.13,
  speed: 8,
  paceVaries: 0.12,
  opensIn: 0.45,
  closesIn: 0.5,
  commitsBefore: 0.75,
  crossesAt: 1.62,
  steersPerSecond: 2.6,
  weaves: { metres: 0.3, perSecond: 1.5, calmsFrom: 1.6 },
  beatsPerSecond: 8.5,
  tucksWithin: 1.1,
  fliesOnFor: 2.4,
  climbs: 0.3,
  feels: 1.6,
  livesFor: 14,
  most: 12,
} as const;

export const BAT_LANE = { least: 11, most: 34, ways: 17, widest: 1.15, rises: [0, 0.07, 0.14], fromWall: 0.5, prefersAhead: 0.55, doorsAhead: 0.5 } as const;

export type BatAim = 'face' | 'brow' | 'left' | 'right' | 'leftRibs' | 'rightRibs' | 'over';

export const BAT_AIMS: Readonly<Record<BatAim, readonly [right: number, above: number]>> = {
  face: [0, 1.52],
  brow: [0.05, 1.66],
  left: [-0.17, 1.42],
  right: [0.17, 1.42],
  leftRibs: [-0.24, 1.16],
  rightRibs: [0.24, 1.16],
  over: [0, 2.15],
};

export interface BatTurn {
  readonly after: number;
  readonly aim: BatAim;
}

export const BAT_FIGURES: Readonly<Record<string, readonly BatTurn[]>> = {
  scout: [{ after: 0, aim: 'face' }],
  weave: [{ after: 0, aim: 'left' }, { after: 0.85, aim: 'right' }, { after: 0.85, aim: 'left' }, { after: 0.95, aim: 'brow' }],
  afterthought: [{ after: 0, aim: 'rightRibs' }, { after: 0.8, aim: 'leftRibs' }, { after: 2.6, aim: 'face' }],
  ribbon: [{ after: 0, aim: 'over' }, { after: 0.28, aim: 'over' }, { after: 0.28, aim: 'over' }, { after: 0.4, aim: 'face' }, { after: 0.55, aim: 'over' }, { after: 0.28, aim: 'over' }],
  twins: [{ after: 0, aim: 'over' }, { after: 0.12, aim: 'left' }, { after: 1.5, aim: 'over' }, { after: 0.12, aim: 'right' }],
  hush: [{ after: 0, aim: 'brow' }, { after: 1.7, aim: 'rightRibs' }],
};

export const BAT_TIMES = { firstAfter: [2.2, 4.5], between: [3, 8], looksAgainIn: 0.5, seed: 9041 } as const;

export const BAT_SQUEAKS = { every: [0.45, 1.3], nearEvery: [0.13, 0.26], nearWithin: 7, pitch: [0.88, 1.2], loud: [0.55, 1] } as const;
