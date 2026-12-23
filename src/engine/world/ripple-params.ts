/** @central The rings that spread on water from whatever breaks it. A ring has a size: every length in it grows with the size and every time with its square root, the way water waves do, so a giant's wave is the same ring, slower and wider. Large rings have room of their own, so they never push out the being's. */
export const RIPPLE = {
  smallCapacity: 16,
  largeCapacity: 32,
  largeFrom: 2,
  lifeSeconds: 4.5,
  floatsEach: 8,
  metresPerSecond: 0.85,
} as const;

export const RIPPLE_SLOTS = RIPPLE.smallCapacity + RIPPLE.largeCapacity;
