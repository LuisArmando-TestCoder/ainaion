/** @central Draws the trails of light (shaders/light-trails.wgsl.ts) into the picture that the waters mirror, right after that picture is made, and onto the open sea, which has none. By day it does nothing at all. It works only where water is seen: each of its passes fills no more of the picture than the next one looks at (`lookedAt`), and none runs while no sea stands in the picture. The two small textures it needs are made the first night, in the size of that picture. */
import { dot, length, normalize, type Vec3 } from '../math/vec3.ts';
import type { Mat4 } from '../math/mat4.ts';
import { FINE_TRAIL_WGSL, LAID_TRAIL_WGSL, LIGHT_TRAILS, LONG_TRAIL_WGSL, SHINING_WGSL, TRAIL_LOOKS, type TrailLooks } from './shaders/light-trails.wgsl.ts';
import type { ScreenRegion } from '../world/portal.ts';
import { createFullscreenPass, type FullscreenReads } from './fullscreen.ts';
import { SCENE_FORMAT } from './scene-targets.ts';
import type { FrameView } from './view.ts';

export interface TrailsOn {
  readonly picture: GPUTexture;
  readonly depth: GPUTexture;
  readonly water: ScreenRegion | undefined;
  readonly isMirrored: boolean;
}

export interface LightTrails {
  readonly lay: (encoder: GPUCommandEncoder, on: TrailsOn, view: FrameView, night: number) => void;
}

interface Bound {
  readonly picture: GPUTexture;
  readonly rows: readonly [gathered: GPUTexture, drawnOut: GPUTexture];
  readonly trail: GPUBuffer;
  readonly groups: { readonly shining: GPUBindGroup; readonly fine: GPUBindGroup; readonly long: GPUBindGroup; readonly laid: GPUBindGroup };
}

const READS: FullscreenReads = ['uniform', 'color', 'sampler', 'uniform'];
const TRAIL_BYTES = 16;
const WHOLE: ScreenRegion = { left: 0, top: 0, right: 1, bottom: 1 };
const ADDED: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };

export function towardEye(viewProjection: Mat4, camera: Vec3, aspect: number): readonly [across: number, down: number] {
  const up = normalize(camera);
  const climbs = (row: number): number => dot([viewProjection[row]!, viewProjection[4 + row]!, viewProjection[8 + row]!], up);
  const [aside, above] = [climbs(0) * aspect, climbs(1)];
  const long = Math.max(length([aside, above, 0]), 1e-4);
  return [aside / long / aspect, above / long];
}

type Way = ReturnType<typeof towardEye>;

export function lookedAt({ left, top, right, bottom }: ScreenRegion, [across, down]: Way, { from, to, aside }: TrailLooks): ScreenRegion {
  const over = (least: number, most: number, toEye: number): readonly [number, number] => {
    const ends = [-toEye * from, -toEye * to, 0];
    return [Math.max(0, least + Math.min(...ends) - aside), Math.min(1, most + Math.max(...ends) + aside)];
  };
  const [[west, east], [north, south]] = [over(left, right, across), over(top, bottom, down)];
  return { left: west, top: north, right: east, bottom: south };
}

export function createLightTrails(device: GPUDevice, frame: GPUBuffer): LightTrails {
  const shining = createFullscreenPass(device, 'light trails shining', SHINING_WGSL, SCENE_FORMAT, [...READS, 'depth']);
  const fine = createFullscreenPass(device, 'light trails fine', FINE_TRAIL_WGSL, SCENE_FORMAT, READS);
  const long = createFullscreenPass(device, 'light trails long', LONG_TRAIL_WGSL, SCENE_FORMAT, READS);
  const laid = createFullscreenPass(device, 'light trails', LAID_TRAIL_WGSL, SCENE_FORMAT, [...READS, 'depth'], ADDED);
  const sampler = device.createSampler({ label: 'light trails', magFilter: 'linear', minFilter: 'linear' });
  const bounds = new Map<boolean, Bound>();
  const bind = ({ picture, depth, isMirrored }: TrailsOn): Bound => {
    const kept = bounds.get(isMirrored);
    if (kept?.picture === picture) return kept;
    [...(kept?.rows ?? []), ...(kept ? [kept.trail] : [])].forEach((held) => held.destroy());
    const made = (): GPUTexture => device.createTexture({ label: 'light trails', size: [picture.width, Math.ceil(picture.height / LIGHT_TRAILS.fewerRows)], format: SCENE_FORMAT, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING });
    const rows = [made(), made()] as const;
    const trail = device.createBuffer({ label: 'light trails', size: TRAIL_BYTES, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const read = (texture: GPUTexture): readonly GPUBindingResource[] => [{ buffer: frame }, texture.createView(), sampler, { buffer: trail }];
    const behind = depth.createView();
    const bound = { picture, rows, trail, groups: { shining: shining.bind(...read(picture), behind), fine: fine.bind(...read(rows[0])), long: long.bind(...read(rows[1])), laid: laid.bind(...read(rows[0]), behind) } };
    bounds.set(isMirrored, bound);
    return bound;
  };
  return {
    lay: (encoder, on, view, night) => {
      if (night <= 0) return;
      const { rows: [gathered, drawnOut], trail, groups } = bind(on);
      const { picture, water = WHOLE, isMirrored } = on;
      const [across, down] = towardEye(view.viewProjection, view.camera, picture.width / picture.height);
      const toEye: Way = [isMirrored ? across : -across, down];
      device.queue.writeBuffer(trail, 0, new Float32Array([...toEye, night, isMirrored ? 1 : 0]));
      const strewn = lookedAt(water, toEye, TRAIL_LOOKS.laid);
      const drawn = lookedAt(strewn, toEye, TRAIL_LOOKS.long);
      const shone = lookedAt(drawn, toEye, TRAIL_LOOKS.fine);
      shining.run(encoder, groups.shining, gathered.createView(), 'clear', { target: gathered, region: shone });
      fine.run(encoder, groups.fine, drawnOut.createView(), 'clear', { target: drawnOut, region: drawn });
      long.run(encoder, groups.long, gathered.createView(), 'clear', { target: gathered, region: strewn });
      laid.run(encoder, groups.laid, picture.createView(), 'load', { target: picture, region: water });
    },
  };
}
