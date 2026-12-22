import { defineStruct } from './struct-layout.ts';

export const FRAME = defineStruct('Frame', [
  { name: 'viewProjection', type: 'mat4x4f' },
  { name: 'inverseViewProjection', type: 'mat4x4f' },
  { name: 'camera', type: 'vec4f' },
  { name: 'sun', type: 'vec4f' },
  { name: 'walker', type: 'vec4f' },
  { name: 'screen', type: 'vec4f' },
  { name: 'clouds', type: 'vec4f' },
  { name: 'moon', type: 'vec4f' },
  { name: 'sand', type: 'vec4f' },
  { name: 'tree', type: 'vec4f' },
  { name: 'windCentre', type: 'vec4f' },
  { name: 'windEast', type: 'vec4f' },
  { name: 'clip', type: 'vec4f' },
]);
