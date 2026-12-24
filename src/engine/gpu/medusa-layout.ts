/** @central What the graphics card is told about one medusa. Everything that is not in here is worked out from it in the shaders. */
import { defineStruct } from './struct-layout.ts';

const COLOURS = ['crown', 'veil', 'rim', 'heart', 'armRoot', 'armMiddle', 'armTip', 'thread'] as const;

export const MEDUSA_BODY = defineStruct('Medusa', [
  { name: 'place', type: 'vec4f' },
  { name: 'axis', type: 'vec4f' },
  { name: 'side', type: 'vec4f' },
  { name: 'wasPlace', type: 'vec4f' },
  { name: 'wasAxis', type: 'vec4f' },
  { name: 'wasSide', type: 'vec4f' },
  { name: 'bend', type: 'vec4f' },
  { name: 'shape', type: 'vec4f' },
  { name: 'limbs', type: 'vec4f' },
  { name: 'look', type: 'vec4f' },
  ...COLOURS.map((name) => ({ name, type: 'vec4f' as const })),
]);
