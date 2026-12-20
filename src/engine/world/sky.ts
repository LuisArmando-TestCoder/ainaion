export type Vec3 = readonly [number, number, number];

const AZIMUTH_START = 0.35;
const AZIMUTH_RATE = 0.0035;
const ELEVATION_MEAN = 0.27;
const ELEVATION_SWING = 0.08;
const ELEVATION_RATE = 0.0021;

export function sunDirection(seconds: number): Vec3 {
  const azimuth = AZIMUTH_START + seconds * AZIMUTH_RATE;
  const elevation = ELEVATION_MEAN + ELEVATION_SWING * Math.sin(seconds * ELEVATION_RATE);
  const flat = Math.cos(elevation);
  return [flat * Math.sin(azimuth), Math.sin(elevation), flat * Math.cos(azimuth)];
}

export function sunAzimuth(direction: Vec3): number {
  return Math.atan2(direction[0], direction[2]);
}
