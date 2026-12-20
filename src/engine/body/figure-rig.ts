import type { BodyPose, Joint } from './anatomy.ts';

export const FIGURE_BONES: readonly Joint[] = ['belly', 'chest', 'neck', 'head', 'hipL', 'kneeL', 'ankleL', 'toeL', 'hipR', 'kneeR', 'ankleR', 'toeR', 'shoulderL', 'elbowL', 'wristL', 'handL', 'shoulderR', 'elbowR', 'wristR', 'handR'];

export const FIGURE_REST: BodyPose = {
  pelvis: [0.0000, 0.9903, -0.0226],
  belly: [0.0000, 1.1412, -0.0151],
  chest: [0.0000, 1.3299, -0.0226],
  neck: [0.0000, 1.5562, -0.0340],
  head: [0.0000, 1.7260, 0.0151],
  hipL: [-0.0943, 0.9432, -0.0151],
  kneeL: [-0.1075, 0.5470, -0.0075],
  ankleL: [-0.1471, 0.1037, -0.0604],
  toeL: [-0.1754, 0.0377, 0.1094],
  shoulderL: [-0.1735, 1.4430, -0.0377],
  elbowL: [-0.2207, 1.1695, -0.0415],
  wristL: [-0.2396, 0.8866, 0.0415],
  handL: [-0.2339, 0.7545, 0.0755],
  hipR: [0.0943, 0.9432, -0.0151],
  kneeR: [0.1075, 0.5470, -0.0075],
  ankleR: [0.1471, 0.1037, -0.0604],
  toeR: [0.1754, 0.0377, 0.1094],
  shoulderR: [0.1735, 1.4430, -0.0377],
  elbowR: [0.2207, 1.1695, -0.0415],
  wristR: [0.2396, 0.8866, 0.0415],
  handR: [0.2339, 0.7545, 0.0755],
};
