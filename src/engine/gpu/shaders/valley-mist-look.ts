/** @central Where evening mist lies. The land is averaged over a wide circle, and mist fills whatever lies lower than that average, so valleys and lakes hold it, level ground wears a thin sheet of it and hills stand clear. Close to the lens it draws back, so whoever walks in it still sees the ground. */
export const VALLEY_MIST = {
  acrossFace: 65,
  widthMetres: 80,
  rings: 6,
  spokes: 14,
  lidRises: 2.4,
  thickensOver: 5,
  density: 0.12,
  evenShare: 0.45,
  glow: 0.8,
  drawsBack: [8, 75],
  leastNear: 0.12,
  thinsFrom: 90,
  goneBy: 150,
} as const;
