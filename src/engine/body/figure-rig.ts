import type { BodyPose, Joint } from './anatomy.ts';

export const FIGURE_BONES: readonly Joint[] = ['belly', 'chest', 'neck', 'head', 'hipL', 'kneeL', 'ankleL', 'toeL', 'hipR', 'kneeR', 'ankleR', 'toeR', 'shoulderL', 'elbowL', 'wristL', 'handL', 'shoulderR', 'elbowR', 'wristR', 'handR'];

export const FIGURE_REST: BodyPose = {
  pelvis: [0.0000, 0.9946, -0.2210],
  belly: [0.0000, 1.1604, -0.2210],
  chest: [0.0000, 1.3077, -0.1105],
  neck: [-0.0092, 1.4735, 0.0184],
  head: [-0.0092, 1.6853, 0.1934],
  hipL: [-0.1105, 0.9209, -0.2063],
  kneeL: [-0.1400, 0.5526, -0.1031],
  ankleL: [-0.1787, 0.0958, -0.1510],
  toeL: [-0.1897, 0.0424, 0.0516],
  hipR: [0.1105, 0.9209, -0.2284],
  kneeR: [0.1455, 0.5526, -0.1602],
  ankleR: [0.1805, 0.0958, -0.2634],
  toeR: [0.1934, 0.0442, -0.0626],
  shoulderL: [-0.1842, 1.3630, 0.0000],
  elbowL: [-0.2284, 1.0591, 0.0405],
  wristL: [-0.2266, 0.8104, 0.1289],
  handL: [-0.2118, 0.6078, 0.1621],
  shoulderR: [0.1842, 1.3630, 0.0276],
  elbowR: [0.2100, 1.0591, 0.0700],
  wristR: [0.2100, 0.8104, 0.1602],
  handR: [0.1989, 0.6078, 0.1934],
};
