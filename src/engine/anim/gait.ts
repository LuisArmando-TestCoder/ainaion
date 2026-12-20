export type Point = readonly [number, number, number];

export interface Segment {
  readonly from: Point;
  readonly to: Point;
  readonly radius: number;
}

export const STANCE_FRACTION = 0.6;
const THIGH = 0.46;
const SHIN = 0.45;
const HIP_HEIGHT = 0.9;
const HIP_HALF_WIDTH = 0.11;
const SHOULDER_HALF_WIDTH = 0.19;
const SPINE = 0.5;
const UPPER_ARM = 0.3;
const FOREARM = 0.28;
const FOOT_LIFT = 0.13;
const LEAN = 0.5;

export function strideLength(speed: number): number {
  return 0.45 + 0.3 * Math.min(Math.abs(speed), 1.5);
}

export function phaseRate(speed: number): number {
  return (STANCE_FRACTION * Math.abs(speed)) / strideLength(speed);
}

export function footOffset(legPhase: number, stride: number): { readonly forward: number; readonly lift: number } {
  const s = legPhase - Math.floor(legPhase);
  if (s < STANCE_FRACTION) {
    return { forward: stride * (0.5 - s / STANCE_FRACTION), lift: 0 };
  }
  const swing = (s - STANCE_FRACTION) / (1 - STANCE_FRACTION);
  return { forward: stride * (swing - 0.5), lift: FOOT_LIFT * Math.sin(Math.PI * swing) };
}

function knee(hip: Point, ankle: Point): Point {
  const dy = ankle[1] - hip[1];
  const dz = ankle[2] - hip[2];
  const reach = Math.min(Math.hypot(dy, dz), THIGH + SHIN - 1e-4);
  const uy = dy / (Math.hypot(dy, dz) || 1);
  const uz = dz / (Math.hypot(dy, dz) || 1);
  const along = (THIGH * THIGH - SHIN * SHIN + reach * reach) / (2 * reach);
  const out = Math.sqrt(Math.max(THIGH * THIGH - along * along, 0));
  return [hip[0], hip[1] + uy * along + uz * out, hip[2] + uz * along - uy * out];
}

function leanForward(point: Point, pivot: Point, angle: number): Point {
  const y = point[1] - pivot[1];
  const z = point[2] - pivot[2];
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  return [point[0], pivot[1] + y * c - z * s, pivot[2] + y * s + z * c];
}

function leg(side: number, legPhase: number, stride: number, weight: number, hipY: number): Segment[] {
  const foot = footOffset(legPhase, stride);
  const hip: Point = [side * HIP_HALF_WIDTH, hipY, 0];
  const ankle: Point = [side * HIP_HALF_WIDTH, 0.07 + foot.lift * weight, foot.forward * weight];
  const kneePoint = knee(hip, ankle);
  const toe: Point = [ankle[0], 0.03, ankle[2] + 0.17];
  return [
    { from: hip, to: kneePoint, radius: 0.062 },
    { from: kneePoint, to: ankle, radius: 0.045 },
    { from: ankle, to: toe, radius: 0.036 },
  ];
}

function arm(side: number, shoulder: Point, swing: number): Segment[] {
  const elbow: Point = [shoulder[0] + side * 0.03, shoulder[1] - UPPER_ARM * Math.cos(swing), shoulder[2] + UPPER_ARM * Math.sin(swing)];
  const bend = swing + 0.35 + Math.max(swing, 0) * 0.6;
  const hand: Point = [elbow[0], elbow[1] - FOREARM * Math.cos(bend), elbow[2] + FOREARM * Math.sin(bend)];
  return [
    { from: shoulder, to: elbow, radius: 0.036 },
    { from: elbow, to: hand, radius: 0.03 },
  ];
}

export function pose(phase: number, speed: number): Segment[] {
  const stride = strideLength(speed);
  const weight = Math.min(Math.abs(speed) / 0.4, 1);
  const hipY = HIP_HEIGHT - 0.035 * weight * (1 - Math.cos(4 * Math.PI * phase)) * 0.5;
  const pelvis: Point = [0, hipY + 0.05, 0];
  const lean = LEAN * (0.6 + 0.4 * weight);
  const chest = leanForward([0, pelvis[1] + SPINE, 0], pelvis, lean);
  const neck = leanForward([0, pelvis[1] + SPINE + 0.1, 0.03], pelvis, lean + 0.15);
  const head = leanForward([0, pelvis[1] + SPINE + 0.24, 0.07], pelvis, lean + 0.1);
  const shoulderY = chest[1] - 0.04;
  const armSwing = 0.35 * weight * Math.sin(2 * Math.PI * phase);
  return [
    ...leg(-1, phase, stride, weight, hipY),
    ...leg(1, phase + 0.5, stride, weight, hipY),
    { from: [-HIP_HALF_WIDTH, hipY, 0], to: [HIP_HALF_WIDTH, hipY, 0], radius: 0.075 },
    { from: pelvis, to: chest, radius: 0.1 },
    { from: [-SHOULDER_HALF_WIDTH, shoulderY, chest[2]], to: [SHOULDER_HALF_WIDTH, shoulderY, chest[2]], radius: 0.05 },
    { from: chest, to: neck, radius: 0.05 },
    { from: head, to: [head[0], head[1] + 0.05, head[2] + 0.02], radius: 0.095 },
    ...arm(-1, [-SHOULDER_HALF_WIDTH, shoulderY, chest[2]], armSwing),
    ...arm(1, [SHOULDER_HALF_WIDTH, shoulderY, chest[2]], -armSwing),
  ];
}
