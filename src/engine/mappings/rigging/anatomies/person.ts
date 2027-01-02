/** @central How a person hangs, whichever of the two bodies it is. `follows` are the parts that come after the weight, shoulders first, then hips, then head. For every metre that the weight moves aside the hips go `under` it, sink by `sags`, the shoulders `roll` and the chest `opens` to the free side, in degrees. A free arm is a pendulum of `arm` metres that is `nudged` as it lets go and stays `clears` off the surface. */
export const PERSON = {
  hangs: {
    follows: { shoulders: { rate: 7, damping: 0.8 }, hips: { rate: 6, damping: 0.55 }, head: { rate: 5, damping: 0.6 } },
    under: 0.62,
    sags: 0.12,
    rolls: 55,
    opens: 75,
    headRolls: 40,
    arm: { metres: 0.45, damping: 0.16 },
    nudged: { out: 1.7, aside: 0.8 },
    clears: 0.14,
    letsGoAt: 0.55,
    letsGoPerSecond: 1,
  },
} as const;
