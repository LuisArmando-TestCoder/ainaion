export interface SkinPoint {
  readonly point: readonly number[];
  readonly uv: readonly number[];
  readonly weights: readonly number[];
}

export interface Skin {
  readonly vertices: readonly SkinPoint[];
  readonly triangles: readonly (readonly number[])[];
}

export interface Fineness {
  readonly within: number;
  readonly splitFrom: number;
}

export declare const FINER_JOINTS: {
  readonly roundness: number;
  readonly around: Readonly<Record<'shoulder' | 'elbow' | 'wrist' | 'chest' | 'belly' | 'hip' | 'knee' | 'ankle', Fineness>>;
};

export declare function withFinerJoints(body: Skin, joints: Readonly<Record<string, readonly number[]>>, mostTriangles: number): Skin;
