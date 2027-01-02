/** @central How far wood gives way, worked out from its own shape. A limb yields by how many times longer it is than it is thick: below `holds` it does not move at all, and above it the tip gives ever more, up to `steepest` metres for every metre of its length. What `stands` carries its weight straight down into the ground, so a grown trunk holds still however hard it blows while a sapling bends; what `reaches` carries its weight out to one side and yields sooner; what `lies` on the ground never does. Along a limb it gives as a beam held at one end does: nothing at the foot and most at the tip. A limb also goes wherever its parent goes, so what it gives begins with what the parent gives where it leaves it. */
export const YIELDS = {
  holds: { lies: Infinity, stands: 62, reaches: 13 },
  softens: 85,
  steepest: 0.34,
  twig: 0.011,
} as const;

export type Stance = keyof typeof YIELDS.holds;

export interface YieldingLimb {
  readonly metres: number;
  readonly girth: number;
  readonly stance: Stance;
  readonly from?: number;
}

export type GivesAlong = (share: number) => number;

export function tipGives({ metres, girth, stance }: Omit<YieldingLimb, 'from'>): number {
  const slender = Math.max(0, metres / Math.max(girth, 1e-4) - YIELDS.holds[stance]) / YIELDS.softens;
  return (metres * YIELDS.steepest * slender * slender) / (1 + slender * slender);
}

export const beamShape = (share: number): number => (share * share * (3 - share)) / 2;

export function givesAlong({ from = 0, ...limb }: YieldingLimb): GivesAlong {
  const tip = tipGives(limb);
  return (share) => from + tip * beamShape(Math.min(1, Math.max(0, share)));
}

export const twigGives = (metres: number): number => tipGives({ metres, girth: YIELDS.twig, stance: 'reaches' });
