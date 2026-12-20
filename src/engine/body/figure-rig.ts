import type { BodyPose, Joint } from './anatomy.ts';

export const FIGURE_BONES: readonly Joint[] = ['belly', 'chest', 'neck', 'head', 'hipL', 'kneeL', 'ankleL', 'toeL', 'hipR', 'kneeR', 'ankleR', 'toeR', 'shoulderL', 'elbowL', 'wristL', 'handL', 'shoulderR', 'elbowR', 'wristR', 'handR'];

export const FIGURE_REST: BodyPose = {
  pelvis: [0.0000, 0.9030, -0.0206],
  belly: [0.0000, 1.0406, -0.0138],
  chest: [0.0000, 1.2126, -0.0206],
  neck: [0.0000, 1.4190, -0.0310],
  head: [0.0000, 1.5738, 0.0138],
  hipL: [-0.0860, 0.8600, -0.0138],
  kneeL: [-0.0980, 0.4988, -0.0069],
  ankleL: [-0.1342, 0.0946, -0.0550],
  toeL: [-0.1600, 0.0344, 0.0998],
  shoulderL: [-0.1582, 1.3158, -0.0344],
  elbowL: [-0.2012, 1.0664, -0.0378],
  wristL: [-0.2184, 0.8084, 0.0378],
  handL: [-0.2133, 0.6880, 0.0688],
  hipR: [0.0860, 0.8600, -0.0138],
  kneeR: [0.0980, 0.4988, -0.0069],
  ankleR: [0.1342, 0.0946, -0.0550],
  toeR: [0.1600, 0.0344, 0.0998],
  shoulderR: [0.1582, 1.3158, -0.0344],
  elbowR: [0.2012, 1.0664, -0.0378],
  wristR: [0.2184, 0.8084, 0.0378],
  handR: [0.2133, 0.6880, 0.0688],
};
