/** @central What the parts of an airship are made of. A finish is a name here and a branch of the shader there; its place in the list is the number a corner of the mesh carries. `veiled` finishes let light through and are drawn once everything solid stands. */
export const AIRSHIP_FINISHES = ['marble', 'gilt', 'stucco', 'coffers', 'ribs', 'floor', 'mosaic', 'carpet', 'blossom', 'crystal', 'lamp', 'lattice', 'hull', 'smooth', 'orbits', 'ring', 'strip', 'fluted', 'linen', 'pearl', 'blade', 'dome', 'water', 'glass', 'drape', 'shaft', 'billow', 'enamel'] as const;
export type AirshipFinish = (typeof AIRSHIP_FINISHES)[number];

const VEILED: ReadonlySet<AirshipFinish> = new Set(['water', 'glass', 'drape', 'shaft', 'billow']);
export const isVeiled = (finish: AirshipFinish): boolean => VEILED.has(finish);
