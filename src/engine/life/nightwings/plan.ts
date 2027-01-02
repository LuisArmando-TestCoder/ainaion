/** @central Every knob of how the night butterflies fly. The three rules of a flock (keep apart, fly the same way, stay together) follow Craig Reynolds' boids, and looking for a clear way with rays at ever wider angles follows Sebastian Lague's (github.com/SebLague/Boids). Speeds are in metres a second, pushes in metres a second each second. */
export const NIGHTWING_FLIGHT = {
  slowest: 5.5,
  fastest: 9,
  hardestSteer: 13,
  turnsEverySteps: 6,
  climbs: 1.5,
} as const;

export const NIGHTWING_FLOCK = {
  seesWithin: 5.7,
  keepsApart: 3,
  minds: 7,
  aligns: 1,
  gathers: 0.35,
  parts: 1.4,
  followsWhim: 0.85,
} as const;

export const NIGHTWING_CRUISE = {
  slowest: 2.4,
  fastest: 4.6,
  hardestSteer: 7,
  flutters: 2.2,
  flutterSeconds: 1.9,
  startsHigh: [3, 10],
  startsWide: 6,
} as const;

export const NIGHTWING_FRIGHT = {
  scaredWithin: 3.5,
  feelsWithin: 40,
  spreadsAt: 11,
  dawdles: 0.35,
  rises: 5,
  calms: 0.45,
  shunsWithin: 2.6,
  shuns: 1.6,
  fliesFor: [7, 12],
} as const;

export const NIGHTWING_WHIM = {
  shiftsAfter: [0.7, 1.8],
  farOut: [6, 16],
  highUp: [3, 13],
  eachToItself: 0.1,
  runsAt: 4,
} as const;

export const NIGHTWING_JOURNEY = {
  pace: 1.6,
  leads: 7,
  waitsBeyond: 24,
  farOut: [3, 13],
  highUp: [2.5, 17],
  shiftsAfter: [1.6, 3.6],
} as const;

export const NIGHTWING_SIGHT = {
  rays: 90,
  raysATurn: 12,
  looksAhead: 6,
  looks: 3,
  elbowRoom: 0.55,
  avoids: 3,
} as const;

export const NIGHTWING_SKIN = { room: 0.8, tries: 4 } as const;
