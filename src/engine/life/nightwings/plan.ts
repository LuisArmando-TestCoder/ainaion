/** @central Every knob of how the night butterflies fly. The three rules of a flock (keep apart, fly the same way, stay together) follow Craig Reynolds' boids, and looking for a clear way with rays at ever wider angles follows Sebastian Lague's (github.com/SebLague/Boids). Speeds are in metres a second, pushes in metres a second each second. */
export const NIGHTWING_FLIGHT = {
  slowest: 2.4,
  fastest: 9,
  hardestSteer: 13,
  turnsEverySteps: 6,
  climbs: 1.5,
} as const;

export const NIGHTWING_FLOCK = {
  seesWithin: 5.7,
  keepsApart: 2.5,
  minds: 24,
  aligns: 1,
  gathers: 0.6,
  parts: 2,
  followsWhim: 0.85,
} as const;

export const NIGHTWING_DRIFT = {
  fastest: 1.8,
  carried: 4,
  wanders: 0.75,
  wanderSeconds: 11,
  leash: 15,
  draws: 1.7,
  eases: 1.3,
  swerves: 0.35,
  highUp: [1.2, 9],
  spreadsWide: 13,
  spreadsTall: 7,
} as const;

export const NIGHTWING_FRIGHT = {
  scaredWithin: 3.5,
  feelsWithin: 40,
  spreadsAt: 11,
  dawdles: 0.35,
  rises: 5,
  calms: 0.45,
  felt: 0.02,
  shunsWithin: 2.6,
  shuns: 1.6,
  fliesFor: [7, 12],
} as const;

export const NIGHTWING_WHIM = {
  shiftsAfter: [0.7, 1.8],
  farOut: [6, 16],
  highUp: [3, 13],
  eachToItself: 0.3,
} as const;

export const NIGHTWING_JOURNEY = {
  pace: 1.1,
  leads: 5,
  waitsBeyond: 24,
  farOut: [0, 7],
  highUp: [2, 8],
  shiftsAfter: [3, 7],
} as const;

export const NIGHTWING_SIGHT = {
  rays: 90,
  looksAhead: 6,
  looks: 3,
  elbowRoom: 0.55,
  avoids: 3,
} as const;

export const NIGHTWING_SKIN = { room: 0.8, tries: 4 } as const;
