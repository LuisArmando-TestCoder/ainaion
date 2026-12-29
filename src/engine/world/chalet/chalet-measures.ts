/** @central The measures of a chalet, in metres from the middle of its floor: x toward the water, y up, z aside. Whoever builds one says only what they wish of it (`CHALET`): how long and how wide the room is, how steep the roof, how deep the loft, how long the jetty. `chaletPlan` works everything else out from that, so the ridge rises with the width, the stairs grow with the storey and the bars of the glass share out the front. `houseOf` adds what a slope needs to be asked. Every part of the house reads the same plan, so the walls that are seen, the walls that stop the feet and the walls that hold the light back are the same, for a chalet of any size. */
export type Spot = readonly [x: number, y: number, z: number];
export type Flat = readonly [x: number, z: number];
export type Range = readonly [number, number];

export interface Box {
  readonly low: Spot;
  readonly high: Spot;
}

export const CHALET = {
  long: 12.2, half: 4.7, steep: 1.72, knee: 1.9, thick: 0.62,
  overhang: { front: 2.3, back: 1, eaves: 1.6 },
  loft: { share: 0.426, floor: 2.9, thick: 0.22, headroom: 0.97 },
  stairs: { rise: 0.182, going: 0.25, wide: 1, off: 1.55 },
  hearth: { wide: 2.2, deep: 1, off: -0.5, opens: 1.1, over: 1.8 },
  deck: { deep: 4.2, past: 0.7, steps: 2.6 },
  jetty: { long: 13.5, wide: 2, off: 3.1 },
  sill: 0.42, sinks: 3.2,
} as const;

type Loosened<Knob> = Knob extends number ? number : { readonly [Name in keyof Knob]: Loosened<Knob[Name]> };
export type ChaletWish = Loosened<typeof CHALET>;

export interface ChaletPlan {
  readonly roof: { readonly ridge: number; readonly steep: number; readonly thick: number; readonly eaves: number; readonly back: number; readonly front: number; readonly ribs: number; readonly rib: Range };
  readonly room: { readonly back: number; readonly front: number; readonly half: number; readonly wall: number };
  readonly glazing: { readonly post: number; readonly bars: readonly [number, number, number]; readonly beam: Range; readonly rails: readonly number[]; readonly frame: number; readonly deep: number; readonly open: Range };
  readonly loft: { readonly floor: number; readonly thick: number; readonly front: number; readonly half: number };
  readonly stairs: { readonly steps: number; readonly going: number; readonly foot: number; readonly sides: Range; readonly tread: number };
  readonly hearth: { readonly back: number; readonly front: number; readonly sides: Range; readonly opens: Range; readonly open: Range; readonly breast: number; readonly stack: readonly [number, number, number, number]; readonly top: number };
  readonly plinth: { readonly over: number; readonly sinks: number; readonly half: number };
  readonly deck: { readonly front: number; readonly half: number; readonly top: number; readonly thick: number; readonly steps: Range; readonly going: number; readonly rise: number };
  readonly jetty: { readonly sides: Range; readonly long: number; readonly posts: number };
  readonly skylight: { readonly x: Range; readonly down: Range; readonly side: 1 | -1 };
  readonly gableWindow: { readonly low: number; readonly top: number; readonly half: number };
  readonly backDoor: { readonly sides: Range; readonly tall: number };
  readonly sill: number;
}

export function chaletPlan(wish: ChaletWish = CHALET): ChaletPlan {
  const { long, half, steep, knee, thick, overhang, loft, stairs, hearth, deck, jetty, sill, sinks } = wish;
  const front = Math.round((long * 60) / 12.2) / 10;
  const back = front - long;
  const ridge = knee + thick + steep * half;
  const loftFront = back + long * loft.share;
  const steps = Math.round(loft.floor / stairs.rise);
  const landing = loftFront - Math.min(1.5, (loftFront - back) * 0.3);
  const headAt = (y: number): number => (ridge - thick - y) / steep;
  const middle = hearth.off - hearth.wide / 2;
  const [stackFront, stackBack] = [loftFront - 0.1, loftFront - hearth.deep + 0.1];
  const share = (half - 0.4 - 0.17) / 3;
  const bars = [0.17 + share, 0.17 + 2 * share, half - 0.4] as const;
  const upper = loft.floor + 1.1;
  const windowTop = Math.min(upper + 1.5, ridge - thick - 1.4);
  const deckTop = -0.04;
  const downFrom = ((loft.floor * 1.1 + 0.6) / steep) * Math.hypot(1, steep) * 0.5 + 1.9;
  return {
    roof: { ridge, steep, thick, eaves: half + overhang.eaves + 0.05, back: back - overhang.back, front: front + overhang.front, ribs: 0.52, rib: [0.022, 0.06] },
    room: { back, front, half, wall: 0.2 },
    glazing: { post: 0.17, bars, beam: [2.5, 2.8], rails: [0.36, 0.7].map((up) => 2.8 + up * (ridge - thick - 2.8)), frame: 0.055, deep: 0.09, open: [0.17, bars[0]] },
    loft: { floor: loft.floor, thick: loft.thick, front: loftFront, half: headAt(loft.floor + loft.headroom) },
    stairs: { steps, going: stairs.going, foot: landing + (steps - 1) * stairs.going, sides: [stairs.off, stairs.off + stairs.wide], tread: 0.045 },
    hearth: { back: loftFront - hearth.deep, front: loftFront, sides: [hearth.off - hearth.wide, hearth.off], opens: [middle - hearth.opens / 2, middle + hearth.opens / 2], open: [0.32, 1.22], breast: 2.35, stack: [stackBack, stackFront, middle - 0.6, middle + 0.6], top: ridge + hearth.over },
    plinth: { over: -0.3, sinks, half: half + 0.25 },
    deck: { front: front + deck.deep, half: half + deck.past, top: deckTop, thick: 0.05, steps: [-deck.steps / 2, deck.steps / 2], going: 0.34, rise: 0.17 },
    jetty: { sides: [jetty.off, jetty.off + jetty.wide], long: jetty.long, posts: 2.6 },
    skylight: { x: [front - 4.4, front - 3], down: [downFrom, downFrom + 1.7], side: 1 },
    gableWindow: { low: upper, top: windowTop, half: Math.min(0.85, headAt(windowTop) - 0.35) },
    backDoor: { sides: [0.35, 1.35], tall: 2.08 },
    sill,
  };
}

export interface House {
  readonly plan: ChaletPlan;
  readonly slopeLong: number;
  readonly eavesDown: number;
  readonly deepRoof: number;
  readonly topAt: (z: number) => number;
  readonly underAt: (z: number) => number;
  readonly halfAt: (y: number) => number;
  readonly groundAt: GroundAt;
}

export type GroundAt = (x: number, z: number) => number;

export function houseOf(plan: ChaletPlan, groundAt: GroundAt = () => -plan.sill): House {
  const { ridge, steep, thick, eaves } = plan.roof;
  const slopeLong = Math.hypot(1, steep);
  const topAt = (z: number): number => ridge - steep * Math.abs(z);
  return { plan, slopeLong, eavesDown: eaves * slopeLong, deepRoof: thick / slopeLong, topAt, underAt: (z) => topAt(z) - thick, halfAt: (y) => (ridge - thick - y) / steep, groundAt };
}

export const boxOf = (x: Range, y: Range, z: Range): Box => ({ low: [Math.min(...x), Math.min(...y), Math.min(...z)], high: [Math.max(...x), Math.max(...y), Math.max(...z)] });
