/** @central Looking round from the ship without turning it: a drag in hyperdrive or a held key swings the camera about the ship, and letting go brings it back behind the tail. */
import type { CameraPose } from '../engine/camera/index.ts';
import { add, cross, normalize, rotateByQuaternion, sub, turnAbout, type Vec3 } from '../engine/math/index.ts';

export interface GlanceHands {
  readonly dragged: readonly [around: number, up: number];
  readonly isDragging: boolean;
  readonly back: boolean;
}

export interface Glance {
  readonly around: number;
  readonly up: number;
}

export const AHEAD: Glance = { around: 0, up: 0 };
export const GLANCE = { eases: 5, highest: 1.2, unnoticed: 1e-4 } as const;

const wrapped = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

export function glanced(glance: Glance, hands: GlanceHands, mayDrag: boolean, mayLook: boolean, seconds: number): Glance {
  if (mayDrag && hands.isDragging && !hands.back) return { around: wrapped(glance.around - hands.dragged[0]), up: Math.max(-GLANCE.highest, Math.min(GLANCE.highest, glance.up + hands.dragged[1])) };
  const wanted = mayLook && hands.back ? Math.PI : 0;
  const ease = 1 - Math.exp(-GLANCE.eases * seconds);
  const around = glance.around + wrapped(wanted - glance.around) * ease;
  const up = glance.up * (1 - ease);
  return wanted === 0 && Math.abs(around) + Math.abs(up) < GLANCE.unnoticed ? AHEAD : { around, up };
}

export function turnedView(view: CameraPose, pivot: Vec3, top: Vec3, { around, up }: Glance): CameraPose {
  if (around === 0 && up === 0) return view;
  const swing = turnAbout(top, around);
  const side = normalize(cross(rotateByQuaternion(swing, sub(view.target, view.eye)), top));
  const tilt = turnAbout(side, -up);
  const turned = (way: Vec3): Vec3 => rotateByQuaternion(tilt, rotateByQuaternion(swing, way));
  return { ...view, eye: add(pivot, turned(sub(view.eye, pivot))), target: add(pivot, turned(sub(view.target, pivot))), up: turned(view.up) };
}
