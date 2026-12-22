import { mix, type Vec3 } from '../math/vec3.ts';
import type { BodyPose, Joint } from './anatomy.ts';

export interface Capsule {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly radiusFrom: number;
  readonly radiusTo: number;
}

interface Shape {
  readonly from: Joint;
  readonly to: Joint;
  readonly radii: readonly [number, number];
  readonly span?: readonly [number, number];
}

const limbs = (side: 'L' | 'R'): Shape[] => [
  { from: `hip${side}`, to: `knee${side}`, radii: [0.078, 0.052] },
  { from: `knee${side}`, to: `ankle${side}`, radii: [0.05, 0.036] },
  { from: `ankle${side}`, to: `toe${side}`, radii: [0.042, 0.03], span: [-0.22, 1] },
  { from: `shoulder${side}`, to: `elbow${side}`, radii: [0.046, 0.035] },
  { from: `elbow${side}`, to: `wrist${side}`, radii: [0.035, 0.026] },
  { from: `wrist${side}`, to: `hand${side}`, radii: [0.027, 0.022], span: [0, 1.15] },
  { from: 'neck', to: `shoulder${side}`, radii: [0.05, 0.05], span: [0.15, 0.9] },
];

export const BODY_SHAPES: readonly Shape[] = [
  ...limbs('L'),
  ...limbs('R'),
  { from: 'hipL', to: 'hipR', radii: [0.082, 0.082], span: [0.2, 0.8] },
  { from: 'pelvis', to: 'belly', radii: [0.112, 0.1], span: [-0.25, 1] },
  { from: 'belly', to: 'chest', radii: [0.1, 0.122] },
  { from: 'shoulderL', to: 'shoulderR', radii: [0.064, 0.064], span: [0.08, 0.92] },
  { from: 'neck', to: 'head', radii: [0.045, 0.045], span: [-0.2, 0.5] },
  { from: 'neck', to: 'head', radii: [0.088, 0.096], span: [0.75, 1.08] },
];

export function capsulesOf(pose: BodyPose): Capsule[] {
  return BODY_SHAPES.map((shape) => {
    const [start, end] = shape.span ?? [0, 1];
    return {
      from: mix(pose[shape.from], pose[shape.to], start),
      to: mix(pose[shape.from], pose[shape.to], end),
      radiusFrom: shape.radii[0],
      radiusTo: shape.radii[1],
    };
  });
}
