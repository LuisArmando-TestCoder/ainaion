/** @central The skeleton the giant should have had, in the model's own space: one unit is its height, +x is ahead, y is up, +z is its right-hand side. Joints are placed by eye on the mesh and leg joints are then centred in the limb by the importer. The original rig is not used at all: its root sat on the ground between the legs, so its first bone ran from the ground to the hips. */
export const SIDES = { left: -1, right: 1 };

const leg = (name, joints, parent) => [
  { name: `${name} upper`, parent, at: joints[0], limb: 'leg', girth: 0.032 },
  { name: `${name} middle`, parent: `${name} upper`, at: joints[1], limb: 'leg', girth: 0.024 },
  { name: `${name} lower`, parent: `${name} middle`, at: joints[2], limb: 'leg', centred: 0.034, girth: 0.02 },
  { name: `${name} foot`, parent: `${name} lower`, at: joints[3], limb: 'leg', centred: 0.034, girth: 0.024 },
  { name: `${name} toe`, parent: `${name} foot`, at: joints[4], limb: 'end' },
];

const wing = (name, joints) => [
  { name: `${name} arm`, parent: 'chest', at: joints[0], limb: 'wing', girth: 0.022 },
  { name: `${name} hand`, parent: `${name} arm`, at: joints[1], limb: 'wing', girth: 0.02 },
  { name: `${name} tip`, parent: `${name} hand`, at: joints[2], limb: 'wing', girth: 0.016 },
  { name: `${name} end`, parent: `${name} tip`, at: joints[3], limb: 'end' },
];

export const CORE = [
  { name: 'hips', parent: null, at: [-0.135, 0.592, 0.0], limb: 'body', girth: 0.055 },
  { name: 'loin', parent: 'hips', at: [-0.06, 0.606, 0.008], limb: 'body', girth: 0.055 },
  { name: 'back', parent: 'loin', at: [0.02, 0.606, 0.018], limb: 'body', girth: 0.06 },
  { name: 'chest', parent: 'back', at: [0.09, 0.61, 0.024], limb: 'body', girth: 0.062 },
  { name: 'neck low', parent: 'chest', at: [0.155, 0.63, 0.036], limb: 'body', girth: 0.05 },
  { name: 'neck middle', parent: 'neck low', at: [0.21, 0.652, 0.055], limb: 'body', girth: 0.042 },
  { name: 'neck high', parent: 'neck middle', at: [0.262, 0.678, 0.068], limb: 'body', girth: 0.036 },
  { name: 'head', parent: 'neck high', at: [0.312, 0.706, 0.08], limb: 'body', girth: 0.03 },
  { name: 'beak', parent: 'head', at: [0.415, 0.712, 0.105], limb: 'end' },
  { name: 'tail 0', parent: 'hips', at: [-0.172, 0.588, 0.008], limb: 'tail', girth: 0.02 },
  { name: 'tail 1', parent: 'tail 0', at: [-0.218, 0.572, 0.008], limb: 'tail', girth: 0.016 },
  { name: 'tail 2', parent: 'tail 1', at: [-0.264, 0.553, 0.01], limb: 'tail', girth: 0.013 },
  { name: 'tail 3', parent: 'tail 2', at: [-0.31, 0.551, 0.012], limb: 'tail', girth: 0.011 },
  { name: 'tail end', parent: 'tail 3', at: [-0.358, 0.566, 0.012], limb: 'end' },
  ...leg('fore right', [[0.125, 0.566, 0.072], [0.108, 0.42, 0.09], [0.127, 0.25, 0.1], [0.124, 0.045, 0.106], [0.175, 0.008, 0.122]], 'chest'),
  ...leg('fore left', [[0.128, 0.566, -0.026], [0.092, 0.42, -0.044], [0.105, 0.255, -0.042], [0.054, 0.045, -0.07], [0.1, 0.008, -0.08]], 'chest'),
  ...leg('hind right', [[-0.14, 0.572, 0.043], [-0.116, 0.44, 0.058], [-0.158, 0.222, 0.07], [-0.145, 0.045, 0.08], [-0.105, 0.008, 0.09]], 'hips'),
  ...leg('hind left', [[-0.147, 0.572, -0.036], [-0.15, 0.44, -0.045], [-0.224, 0.215, -0.053], [-0.236, 0.045, -0.062], [-0.19, 0.008, -0.075]], 'hips'),
  ...wing('wing right', [[0.066, 0.668, 0.066], [0.018, 0.838, 0.156], [-0.07, 0.888, 0.2], [-0.17, 0.92, 0.262]]),
  ...wing('wing left', [[0.12, 0.672, -0.03], [0.168, 0.785, -0.165], [0.115, 0.797, -0.23], [0.05, 0.8, -0.295]]),
];
