import type { BodyPose, Joint } from './anatomy.ts';

export const FIGURE_BONES: readonly Joint[] = ['belly', 'chest', 'neck', 'head', 'hipL', 'kneeL', 'ankleL', 'toeL', 'hipR', 'kneeR', 'ankleR', 'toeR', 'shoulderL', 'elbowL', 'wristL', 'handL', 'shoulderR', 'elbowR', 'wristR', 'handR'];

export const FIGURE_REST: BodyPose = {
  pelvis: [0.0000, 0.9441, -0.0235],
  belly: [0.0000, 1.0450, -0.0303],
  chest: [0.0000, 1.2602, -0.0370],
  neck: [-0.0000, 1.4216, -0.0370],
  head: [-0.0000, 1.6133, 0.0220],
  hipL: [-0.0807, 0.8768, -0.0168],
  kneeL: [-0.1009, 0.5036, -0.0135],
  ankleL: [-0.1278, 0.1303, -0.0572],
  toeL: [-0.1615, 0.0227, 0.1227],
  shoulderL: [-0.1715, 1.3544, -0.0605],
  elbowL: [-0.4338, 1.3275, -0.0471],
  wristL: [-0.6300, 1.3297, -0.0235],
  handL: [-0.8630, 1.3297, -0.0235],
  hipR: [0.0807, 0.8768, -0.0168],
  kneeR: [0.1009, 0.5036, -0.0135],
  ankleR: [0.1278, 0.1303, -0.0572],
  toeR: [0.1615, 0.0227, 0.1227],
  shoulderR: [0.1715, 1.3544, -0.0605],
  elbowR: [0.4338, 1.3275, -0.0471],
  wristR: [0.6300, 1.3297, -0.0235],
  handR: [0.8630, 1.3297, -0.0235],
};
