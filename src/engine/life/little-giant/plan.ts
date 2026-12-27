/** @central Every knob of the little white giant, the companion that waits in the last cave before the gallery. It wears the skin of the great ones at the size of a big dog, a head shorter than the being. Its legs work like theirs, but it is quick and light: it walks when its friend walks, trots and runs when he runs. LITTLE_GAIT says how its feet go, HEEL and TOGETHER how it follows its friend, GIANT_MEETING when it and a great one meet, HOMECOMING how it goes with the great one afterwards, as a child behind its parent. */

export const LITTLE_GIANT = {
  height: 1.8,
  quickness: 2.6,
  acceleration: 3.4,
  braking: 5,
  turnRate: 3,
  turnsWholeAt: 0.75,
  standsUntil: 0.75,
  wadesTo: 0.75,
  wadingPace: 3.2,
  stepsUp: 0.5,
  settlesPerSecond: 9,
  sinksPerSecond: 26,
  crouch: 0.03,
  crouchRunning: 0.05,
  bob: 0.012,
  slopeFollow: 0.8,
  leansInto: 0.05,
  bendsInto: 0.12,
  breath: { rises: 0.0035, seconds: 3.1 },
  looks: { aside: 1.15, up: 0.75, down: 0.6, perSecond: 5, tilts: 0.3, tiltEvery: 11, tiltFor: 2.4 },
  sings: { up: 0.5, sways: 0.09, seconds: 4.3 },
  fullStretch: 0.985,
} as const;

export const LITTLE_GAIT = {
  phases: { walk: { 'hind left': 0, 'fore left': 0.25, 'hind right': 0.5, 'fore right': 0.75 }, trot: { 'hind left': 0, 'fore left': 0.5, 'hind right': 0.5, 'fore right': 1 } },
  trotsBetween: [1.2, 2.4],
  stride: { least: 0.46, perSpeed: 0.27, most: 1.62 },
  standing: { cadence: 1.5, onGround: 0.8 },
  onGround: { walking: 0.66, running: 0.42, runsAt: 4.6 },
  lift: { walking: 0.055, running: 0.12 },
  toes: { trail: 0.75, reach: 0.18 },
  outOfPlace: 0.055,
  strained: 0.52,
  hurried: 0.16,
  track: { hind: 0.105, fore: 0.082 },
  reach: { hind: -0.15, fore: 0.14 },
} as const;

export const HEEL = {
  crumbMetres: 0.8,
  beside: 1.6,
  ahead: 0.35,
  behind: 1.9,
  near: 3.2,
  looksAhead: 13,
  looksAtCrumbs: 6,
  looksEvery: 0.15,
  atCrumb: 0.5,
  atGate: 0.35,
  gatePace: 1.8,
  gateBefore: 0.5,
  gateBeyond: 1.2,
  gateAside: 0.45,
  restsWithin: 0.45,
  stillBelow: 0.15,
  closing: 1.3,
  slowest: 0.6,
  fastest: 8,
} as const;

export const TOGETHER = {
  touches: 1.7,
  greetsWithin: 34,
  keepsOff: 0.9,
  givesWay: 2,
  climbs: 2.7,
  probe: 0.3,
  dodges: [0, 0.6, -0.6, 1.2, -1.2],
  lostBeyond: 42,
  stuckSeconds: 3.5,
  stuckBeyond: 4,
  gateSeconds: 7,
  jump: 4,
  wake: { every: 0.8, kept: 18, nearest: 5 },
  steppedWithin: 70,
  straddles: 1.2,
  fadeSeconds: 0.7,
  turnsToFriendBeyond: 0.8,
  treadStrength: 0.22,
} as const;

export const HOMECOMING = { behindMetres: 28, lostBeyond: 180 } as const;

export const GIANT_MEETING = { within: 105, partsBeyond: 200, realm: 140, singsAfter: 2.5, singsUntil: 2 } as const;
