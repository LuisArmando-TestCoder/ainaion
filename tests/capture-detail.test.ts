/** @central A picture taken to judge the world must show it as it was asked for, so one drawn at another detail is refused instead of handed over. */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { type DebugHooks, exposeDebugHandle } from '../src/app/debug-handle.ts';

const PICTURE_TAKEN = /no picture can be read here/;
Object.assign(globalThis, { GPUTextureUsage: { RENDER_ATTACHMENT: 16, COPY_SRC: 1 }, GPUBufferUsage: { COPY_DST: 8, MAP_READ: 1 } });

function captureWith(drawInto: DebugHooks['drawInto'], detail?: number): Promise<string> {
  const device = {
    createTexture: () => ({ width: 4, height: 4, destroy: () => undefined }),
    createBuffer: () => {
      throw new Error('no picture can be read here');
    },
  };
  Object.assign(globalThis, { window: {} });
  exposeDebugHandle({ device, format: 'rgba8unorm', drawInto } as unknown as DebugHooks);
  return window.ainaion!.capture(4, 4, detail);
}

test('a picture is drawn at the detail that was asked for', async () => {
  const asked: number[] = [];
  const obeys: DebugHooks['drawInto'] = (_, detail) => {
    asked.push(detail);
    return detail;
  };
  for (const detail of [0, 0.5, undefined]) await assert.rejects(captureWith(obeys, detail), PICTURE_TAKEN);
  assert.deepEqual(asked, [0, 0.5, 1]);
});

test('a picture drawn at another detail than asked is refused', async () => {
  await assert.rejects(captureWith(() => 1, 0), /Asked for a picture at detail 0, drawn at 1/);
});
