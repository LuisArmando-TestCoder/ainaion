/** @central The layout of the per-view frame uniform, shared by every shader. Fields are declared once here and both the WGSL struct and the CPU offsets are derived from the same list. */
import { defineStruct } from './struct-layout.ts';

export const FRAME = defineStruct('Frame', [
  { name: 'viewProjection', type: 'mat4x4f' },
  { name: 'inverseViewProjection', type: 'mat4x4f' },
  { name: 'camera', type: 'vec4f' },
  { name: 'sun', type: 'vec4f' },
  { name: 'walker', type: 'vec4f' },
  { name: 'centre', type: 'vec4f' },
  { name: 'screen', type: 'vec4f' },
  { name: 'clouds', type: 'vec4f' },
  { name: 'moon', type: 'vec4f' },
  { name: 'sand', type: 'vec4f' },
  { name: 'tree', type: 'vec4f' },
  { name: 'windCentre', type: 'vec4f' },
  { name: 'windEast', type: 'vec4f' },
  { name: 'clip', type: 'vec4f' },
  { name: 'dug', type: 'vec4f' },
  { name: 'auroraLow', type: 'vec4f' },
  { name: 'auroraHigh', type: 'vec4f' },
  { name: 'auroraStorm', type: 'vec4f' },
  { name: 'lightTint', type: 'vec4f' },
  { name: 'shadeTint', type: 'vec4f' },
  { name: 'midnightDark', type: 'vec4f' },
  { name: 'midnightMiddle', type: 'vec4f' },
  { name: 'midnightPale', type: 'vec4f' },
  { name: 'midnightToward', type: 'vec4f' },
]);
