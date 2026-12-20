import { defineStruct } from './struct-layout.ts';

export const FRAME = defineStruct('Frame', [
  { name: 'viewProjection', type: 'mat4x4f' },
  { name: 'camera', type: 'vec4f' },
  { name: 'sun', type: 'vec4f' },
  { name: 'grid', type: 'vec4f' },
  { name: 'walker', type: 'vec4f' },
  { name: 'walkerShadow', type: 'vec4f' },
  { name: 'screen', type: 'vec4f' },
]);
