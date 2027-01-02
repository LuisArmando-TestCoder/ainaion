/** @central The rings that spread on water from whatever breaks it. A ring has a size: every length in it grows with the size and every time with its square root, the way water waves do, so a giant's wave is the same ring, slower and wider. Large rings have room of their own, so they never push out the being's.

How every one of them thickens and sinks with its distance from the middle is the law in techniques/ring-waves.wgsl.ts; here stands only how large each middle is.

A hull makes two more kinds. A push is one moment of a hull shoving the water aside: long waves run out from it ahead of short ones, as they do on deep water, and pushes laid close together along a boat's way add up to the V and the cross waves of a true wake. A swell is a single round crest thrown off by the hull rocking; each one spreads from where the hull was at that moment, so they crowd together ahead of a moving boat and lie far apart behind it.

A fall is a source that never stops: `FALL_WAVES` says how long its waves are where it lands, how steep and how far the current may carry them. */
export const RIPPLE = {
  smallCapacity: 16,
  largeCapacity: 32,
  largeFrom: 2,
  floatsEach: 8,
  metresPerSecond: 0.85,
  middle: 0.35,
  wide: 0.42,
  height: 0.006,
  crests: 1.6,
  ahead: 0.3,
  risesSeconds: 0.1,
  level: 3,
} as const;

export const HULL_WAVES = {
  push: { capacity: 26, middle: 0.55, height: 0.085, busiest: 2.9, metresPerSecond: 0.92 },
  swell: { capacity: 11, middle: 1.5, height: 0.06, metresPerSecond: 3.3, wide: 0.09 },
} as const;

export const FALL_WAVES = { capacity: 6, within: 160, beside: 12, long: 1.1, steep: 0.6, shorter: 0.61, fainter: 0.55, wanders: 0.8, level: 0.9, carried: 0.7 } as const;

export const RIPPLE_SLOTS = FALL_WAVES.capacity + RIPPLE.smallCapacity + RIPPLE.largeCapacity + HULL_WAVES.push.capacity + HULL_WAVES.swell.capacity;
