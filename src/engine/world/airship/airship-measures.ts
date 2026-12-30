/** @central Every length of an airship, in metres of its own space: x runs ahead to the nose, y up from the axis of the hull, z aside. A ship is a wish made of these numbers, and the hull, the halls, the windows, the ground under the feet and the shade over the planet all follow from the same wish, so a longer or a smaller ship is one other wish. The halls are rows of equal bays, counted from the middle: bay 0 begins at x = 0. */
export interface HallWish {
  readonly floor: number;
  readonly bays: readonly [first: number, last: number];
  readonly nave: number;
  readonly arch: { readonly opens: number; readonly spring: number; readonly crown: number; readonly every: number };
}

export const AIRSHIP = {
  hull: { nose: 1050, widest: 120, tail: -1150, aside: 330, over: 220, stalk: 0.06, rounds: 40, blunt: [2.4, 0.55], tapers: [1.7, 1.2], shell: 3, lifts: { from: 560, by: 1e-4 } },
  bay: 48,
  storey: 44,
  slab: 4,
  deck: 70,
  halls: {
    arcade: { floor: -290, bays: [-4, 10], nave: 30, arch: { opens: 8.5, spring: 20, crown: 8.5, every: 24 } },
    throne: { floor: -144, bays: [-7, 11], nave: 40, arch: { opens: 17.5, spring: 21, crown: 17.5, every: 48 } },
    gallery: { floor: -96, bays: [-7, 11], nave: 32, arch: { opens: 17, spring: 19, crown: 20, every: 48 } },
    terrace: { floor: -48, bays: [-7, 11], nave: 58, arch: { opens: 20, spring: 170, crown: 4, every: 48 } },
  },
  gondola: { sides: [73, 86], door: [5, 14], water: 0.45 },
  pods: {
    middle: 100,
    corners: { ahead: 2.5, behind: 6 },
    shapes: {
      brow: { rim: -236, below: [5.9, 8], above: [58, 2.4], wide: 118, ahead: 168, behind: 20 },
      keel: { rim: -298, below: [24, 2.4], above: [3.9, 8], wide: 104, ahead: 140, behind: 14 },
    },
  },
  ramp: { long: 230, wide: [9, 44], falls: 0.12, thick: 3 },
  windows: {
    great: { every: 96, half: 40, tall: 46, middle: -6, between: [-430, 880] },
    low: { every: 48, half: 17, tall: 25, middle: -122, between: [-330, 640] },
    crown: { every: 96, half: 24, between: [-430, 880] },
    nose: 1000,
    rim: 0.09,
  },
  flights: {
    grand: { foot: 132, half: 8, steep: 0.5, well: 10, neck: [188, 306] },
    twins: { aside: 78, half: 7, steep: 0.5, toGallery: 0, toTerrace: 240 },
  },
  lift: { bay: 0, ahead: 40.5, aside: 51.5, half: 4, wall: 0.4, dry: 0.6, head: 6.5, landing: 2.2, door: { half: 2.2, tall: 3.6, seconds: 0.9 }, cab: { thick: 0.5, tall: 4.2, roof: 0.25 }, rides: { fastest: 18, eases: 5, settles: 0.004 }, calls: { within: 9, level: 2, shoulder: 0.6 }, signs: { every: 3, aside: -20, clear: 8 } },
  promenade: { wide: 34, off: 3, parapet: [3, 1.5], roof: 88, slab: 5, between: [-500, 840], bridges: [-216, 72, 504], bridgeHalf: 10 },
  observatory: { until: 960, half: 60, portals: [{ at: 584, outer: 150 }, { at: 700, outer: 128 }, { at: 816, outer: 108 }], opens: 58, over: 38, thick: 7 },
  rotunda: { at: -264, rings: [50, 44, 38, 31], over: 72, pool: 38, sphere: 3.4 },
  pavilion: { at: 168, radius: 30, columns: 12, spring: 26, rise: 26 },
  tail: { loop: { at: -1215, over: 150, tall: 190, aside: 250, leans: 0.35, chord: 46, thick: 11, segments: 72 }, rotor: { radius: 118, blades: 8, turns: 0.55 } },
  fins: { root: [-60, -420], tip: [-760, 590], from: 190, sits: 60, drops: 130, thick: 15, half: 180, flares: { at: 0.24, over: 0.08, by: 0.9, wider: 0.35 } },
  ducts: { radius: 27, blades: 6, turns: 2.4, at: [[-300, 330], [-520, 455]] },
  skeleton: { every: 48, deep: 9, inset: 4, spars: 28, wires: 0.22, between: [-912, 960] },
} as const;

export type AirshipWish = typeof AIRSHIP;
export type HallName = keyof AirshipWish['halls'];
