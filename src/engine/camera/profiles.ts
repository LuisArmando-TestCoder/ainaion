export const CAMERA_STATES = ['walk', 'rest', 'dig', 'flight', 'landing', 'glide', 'ride', 'fall', 'climb', 'colossus', 'seat', 'space'] as const;

export type CameraState = (typeof CAMERA_STATES)[number];

export interface CameraProfile {
  readonly fieldOfView: number;
  readonly distance: number;
  readonly targetHeight: number;
  readonly shoulder: number;
  readonly pitch: number;
  readonly lowest: number;
  readonly focusRate: number;
  readonly overview: number;
  readonly blendRate: number;
}

export const STEEP_PITCH = (70 * Math.PI) / 180;

const WALK: CameraProfile = {
  fieldOfView: 0.9,
  distance: 1,
  targetHeight: 1.3,
  shoulder: 0.35,
  pitch: 0.14,
  lowest: -Math.PI / 2,
  focusRate: 6.6,
  overview: 0,
  blendRate: 1.6,
};

export const CAMERA_PROFILES: Readonly<Record<CameraState, CameraProfile>> = {
  walk: WALK,
  rest: { ...WALK, fieldOfView: 0.8, distance: 0.8, shoulder: 0.2, pitch: 0.24, focusRate: 3, blendRate: 0.8 },
  dig: { ...WALK, fieldOfView: 0.85, distance: 0.6, targetHeight: 0.7, shoulder: 0.5, pitch: 0.55, blendRate: 2.5 },
  flight: { ...WALK, fieldOfView: 1.0, distance: 1.25, pitch: 0.3, focusRate: 9, blendRate: 3 },
  landing: { ...WALK, fieldOfView: 0.95, distance: 1.1, pitch: 0.22, focusRate: 8, blendRate: 2 },
  glide: { ...WALK, fieldOfView: 1.05, distance: 1.45, targetHeight: 1.5, shoulder: 0, pitch: 0.24, focusRate: 14, blendRate: 1.4 },
  ride: { ...WALK, fieldOfView: 1.0, distance: 0.72, targetHeight: 1.15, shoulder: 0.1, pitch: 0.17, focusRate: 12, blendRate: 2.2 },
  fall: { ...WALK, fieldOfView: 1.12, distance: 0.52, targetHeight: 1.0, shoulder: 0, pitch: 0.46, focusRate: 7, blendRate: 1.6 },
  climb: { ...WALK, fieldOfView: 1.02, distance: 1.5, targetHeight: 1.1, shoulder: 0.15, pitch: 0.2, focusRate: 12, blendRate: 1.8 },
  colossus: { ...WALK, fieldOfView: 1.16, distance: 2.3, targetHeight: 1.6, shoulder: 0.9, pitch: -0.06, focusRate: 5, blendRate: 0.7 },
  seat: { ...WALK, fieldOfView: 1.02, distance: 0.62, targetHeight: 1.3, shoulder: 0.55, pitch: 0.17, focusRate: 1.6, blendRate: 0.55 },
  space: { ...WALK, shoulder: 0, pitch: 1.39, lowest: 0.2, overview: 1, blendRate: 0.9 },
};

export const FULL_SPEED = { eases: 1.6, profile: { ...WALK, fieldOfView: 1.5, distance: 0.56, targetHeight: 1.0, shoulder: 0, pitch: 0.1, focusRate: 42 } } as const satisfies { readonly eases: number; readonly profile: CameraProfile };

export const PITCH_DISTANCE_CURVE: readonly (readonly [number, number])[] = [
  [-STEEP_PITCH, 0.45],
  [0, 1],
  [STEEP_PITCH, 1.3],
];

export function sampleCurve(curve: readonly (readonly [number, number])[], x: number): number {
  const first = curve[0]!;
  const last = curve[curve.length - 1]!;
  if (x <= first[0]) return first[1];
  if (x >= last[0]) return last[1];
  for (let i = 1; i < curve.length; i++) {
    const [x1, y1] = curve[i]!;
    const [x0, y0] = curve[i - 1]!;
    if (x <= x1) return y0 + ((x - x0) / (x1 - x0)) * (y1 - y0);
  }
  return last[1];
}

export function mixProfiles(a: CameraProfile, b: CameraProfile, t: number): CameraProfile {
  const lerp = (x: number, y: number): number => x + (y - x) * t;
  return {
    fieldOfView: lerp(a.fieldOfView, b.fieldOfView),
    distance: lerp(a.distance, b.distance),
    targetHeight: lerp(a.targetHeight, b.targetHeight),
    shoulder: lerp(a.shoulder, b.shoulder),
    pitch: lerp(a.pitch, b.pitch),
    lowest: lerp(a.lowest, b.lowest),
    focusRate: lerp(a.focusRate, b.focusRate),
    overview: lerp(a.overview, b.overview),
    blendRate: lerp(a.blendRate, b.blendRate),
  };
}
