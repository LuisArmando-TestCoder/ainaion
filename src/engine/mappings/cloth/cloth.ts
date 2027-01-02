/** @central What a cloth says of itself and of what surrounds it. A cloth is cut on the loom: flat panels in metres, `across` along the weft and `down` along the warp, sewn to one another along stretches of their edges, `start` metres from the left or from the top. From that one description it is laid out as a net at every level of detail, so a garment stores no shape. `laid` is where a place of a panel starts, in the frame of whoever wears it; everything in ClothSurroundings is in the world, in metres, and `limbs` and `pins` keep their order from step to step. `pixel` is how many metres one pixel covers at the cloth. ClothMatter is in the units cloth is measured in and holds at every level: `weighs` in kilograms a square metre; `thick` in metres, the least gap between two layers or a layer and a limb; `stretch` and `compression` in newtons a metre for each share by which the threads grow longer or are pushed together; `shear` in newtons a metre for each radian a square is pushed aslant; `droops` in metres, the bending length of textiles, which is how far it stands out before its own weight bends it; `damping` in seconds, how long a fold and a slant take to lose their swing; `calms`, the share of its movement against the wearer that is lost in a second; `friction` from 0, slippery, to 1, rough. How the air holds it back follows from its weight. */
import type { Pose } from '../../math/pose.ts';
import type { Vec3 } from '../../math/vec3.ts';
import type { LayeredBody } from '../collision/index.ts';
import type { Rides } from './riding.ts';

export type Edge = 'left' | 'right' | 'top' | 'bottom';

export interface Panel {
  readonly wide: number;
  readonly tall: number;
  readonly laid: (across: number, down: number) => Vec3;
}

export interface AlongEdge {
  readonly panel: number;
  readonly edge: Edge;
  readonly start: number;
}

export interface Seam {
  readonly from: AlongEdge;
  readonly to: AlongEdge;
  readonly long: number;
}

export interface PatternPlace {
  readonly panel: number;
  readonly across: number;
  readonly down: number;
}

export interface ClothCut {
  readonly cell: number;
  readonly panels: readonly Panel[];
  readonly seams: readonly Seam[];
  readonly pins: readonly PatternPlace[];
}

export interface ClothMatter {
  readonly weighs: number;
  readonly thick: number;
  readonly stretch: number;
  readonly compression: number;
  readonly shear: number;
  readonly droops: number;
  readonly damping: number;
  readonly calms: number;
  readonly friction: number;
}

export interface Limb {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly radiusFrom: number;
  readonly radiusTo: number;
}

export interface ClothSurroundings {
  readonly gravity: Vec3;
  readonly wind: Vec3;
  readonly limbs: readonly Limb[];
  readonly bodies: readonly LayeredBody[];
  readonly wearer: Pose;
  readonly pins: readonly Vec3[];
  readonly pixel: number;
}

export interface ClothState {
  readonly level: number;
  readonly at: Float64Array;
  readonly pace: Float64Array;
  readonly limbs: readonly Limb[];
  readonly pins: readonly Vec3[];
  readonly wearer: Pose;
  readonly outer: 1 | -1;
  readonly hung: Float64Array;
  readonly rides: Rides | undefined;
  readonly strays: Float64Array | undefined;
  readonly tangled: number;
  readonly unrest: number;
  readonly eases: Float64Array | undefined;
}

export interface ClothMesh {
  readonly corners: number;
  readonly triangles: Uint32Array;
  readonly places: readonly PatternPlace[];
}

export interface Cloth {
  readonly mesh: ClothMesh;
  readonly work: readonly number[];
  readonly settled: (around: ClothSurroundings, seconds: number) => ClothState;
  readonly step: (state: ClothState, around: ClothSurroundings, seconds: number) => ClothState;
  readonly drawn: (state: ClothState, at: Float32Array, normals: Float32Array) => void;
}
