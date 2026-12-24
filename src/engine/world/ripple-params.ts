/** @central The rings that spread on water from whatever breaks it. A ring has a size: every length in it grows with the size and every time with its square root, the way water waves do, so a giant's wave is the same ring, slower and wider. Large rings have room of their own, so they never push out the being's.

A hull makes two more kinds. A push is one moment of a hull shoving the water aside: long waves run out from it ahead of short ones, as they do on deep water, and pushes laid close together along a boat's way add up to the V and the cross waves of a true wake. A swell is a single round crest thrown off by the hull rocking; each one spreads from where the hull was at that moment, so they crowd together ahead of a moving boat and lie far apart behind it. */
export const RIPPLE = {
  smallCapacity: 16,
  largeCapacity: 32,
  largeFrom: 2,
  lifeSeconds: 4.5,
  floatsEach: 8,
  metresPerSecond: 0.85,
} as const;

export const HULL_WAVES = {
  push: { capacity: 26, lifeSeconds: 6.5, height: 0.085, busiest: 2.9, fades: 0.36 },
  swell: { capacity: 11, lifeSeconds: 5, height: 0.08, metresPerSecond: 3.3, wide: 0.2, widens: 0.05, fades: 0.5 },
} as const;

export const RIPPLE_SLOTS = RIPPLE.smallCapacity + RIPPLE.largeCapacity + HULL_WAVES.push.capacity + HULL_WAVES.swell.capacity;
