/** @central The entry of the rigid-body core. The rest of the engine takes what it needs from here and never from the files behind it, so the core can be lifted out as a library: it imports nothing but math. */
export type { BodyId, BodyPlan, Drag, Matter, Motion, RigidMotion, RigidPose } from './body.ts';
export { BOXES } from './boxes.ts';
export type { Impact as RigidImpact } from './contact.ts';
export { coneJoint, type Drive, fixedJoint, hingeJoint, type JointAngles, type JointPlan, type Lean, pointJoint } from './joint.ts';
export { type Land, type Met, NO_LAND } from './land.ts';
export { RIGID, type RigidMeasures } from './measures.ts';
export { SOLIDS_MEET } from './meeting.ts';
export { ball, box, type BoxPart, capsule, FEELERS, type Part, type RoundPart } from './shape.ts';
export { type Carriage, createRigidWorld, type JointId, type RigidSetting, type RigidStep, type RigidWorld } from './world.ts';
