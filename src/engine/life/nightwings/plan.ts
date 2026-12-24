/** @central Every knob of how the night butterflies fly. The three rules of a flock (keep apart, fly the same way, stay together) follow Craig Reynolds' boids, and looking for a clear way with rays at ever wider angles follows Sebastian Lague's (github.com/SebLague/Boids). Speeds are in metres a second, pushes in metres a second each second. */
export const NIGHTWING_FLIGHT = {
  slowest: 2.4,
  cruise: 5.5,
  fastest: 9,
  hardestSteer: 13,
  turnsEverySteps: 6,
  climbs: 1.5,
  easesDown: 1.4,
} as const;

export const NIGHTWING_FLOCK = {
  seesWithin: 3,
  keepsApart: 1.3,
  minds: 24,
  aligns: 1,
  gathers: 0.6,
  parts: 2,
  followsWhim: 0.85,
} as const;

export const NIGHTWING_FRIGHT = {
  scaredWithin: 4,
  spreadsAt: 11,
  dawdles: 0.35,
  leapsUp: 3.6,
  leapsAway: 2.6,
  shunsWithin: 3.2,
  shuns: 1.6,
  fliesFor: [18, 28],
  asksAgainAfter: 5,
  gardenReach: 22,
} as const;

export const NIGHTWING_WHIM = {
  shiftsAfter: [0.9, 2.8],
  farOut: [5, 17],
  highUp: [2.5, 11],
  followsWithin: 34,
  eachToItself: 0.3,
} as const;

export const NIGHTWING_ORBIT = {
  lostBeyond: 1.9,
  clearance: [1.2, 6.5],
  circles: 6,
  closesIn: 1.3,
  rushes: 15,
  strays: 7,
  returns: 0.9,
  streamsAlong: 0.02,
  holds: 2.4,
  wishesEverySteps: 3,
  minds: 9,
} as const;

export const NIGHTWING_SIGHT = {
  rays: 90,
  looksAhead: 4.5,
  looks: 3,
  elbowRoom: 0.55,
  avoids: 3,
} as const;

export const NIGHTWING_SKIN = { room: 0.8, tries: 4, seatingTries: 40, slack: 2 } as const;

export const NIGHTWING_DANCE = { begins: 0.5, ends: 0.9, over: 0.999 } as const;

export const NIGHTWING_LANDING = { slowsWithin: 3, lands: 0.05, slowest: 0.25, eases: 5 } as const;
