/** @central Draws the straight tunnel through the planetoid. Where the hall is too far off to be drawn, the end toward it is shut. Before every picture its rings are laid anew round the eye: close together where the wall is near, and ever twice as far apart where the picture could not tell them from one another. A ring always stands on a whole step of its own spacing, so nothing swims as the eye moves. */
import type { Vec3 } from '../math/vec3.ts';
import { distanceBetween, length } from '../math/vec3.ts';
import { inPicture, type SeesBall } from '../world/in-view.ts';
import { CHORD, type Chord } from '../world/roots/chord.ts';
import { FAR_SIGHT } from '../world/roots/far-sight.ts';
import type { RootSpace } from '../world/roots/root-space.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { CHORD_CORNERS, chordWgsl } from './shaders/chord.wgsl.ts';

export const CHORD_SEEN = { finest: 1.25, stepShare: 1 / 40, from: { hall: 330, wood: 2600 }, most: 1024 } as const;

const SHUT_AT_THE_HALL: readonly number[] = [CHORD.begins, 0];

export interface ChordDrawer {
  readonly look: (viewProjection: ArrayLike<number>) => void;
  readonly draw: (pass: GPURenderPassEncoder, eye: Vec3) => number;
}

const stepAt = (away: number): number => CHORD_SEEN.finest * 2 ** Math.max(0, Math.floor(Math.log2(Math.max(1, (away * CHORD_SEEN.stepShare) / CHORD_SEEN.finest))));

export function ringsFrom(eyeAlong: number, metres: number): readonly number[] {
  const last = metres + CHORD.opensOver;
  const rings: number[] = [CHORD.begins];
  while (rings.at(-1)! < last && rings.length < CHORD_SEEN.most) {
    const here = rings.at(-1)!;
    const step = stepAt(Math.abs(here - eyeAlong));
    rings.push(Math.min(last, (Math.floor(here / step + 1e-6) + 1) * step));
  }
  return rings;
}

export function spansSeen(rings: readonly number[], chord: Pick<Chord, 'worldOf'>, sees: SeesBall): readonly number[] {
  return rings.slice(1).flatMap((ring, index) => {
    const from = rings[index]!;
    const middle = chord.worldOf({ aside: 0, over: 0, along: (from + ring) / 2 });
    return sees(middle, Math.hypot(CHORD.radius, (ring - from) / 2)) ? [from, ring] : [];
  });
}

export function createChordDrawer(device: GPUDevice, own: GPUBindGroupLayout, space: RootSpace): ChordDrawer {
  const label = 'straight tunnel';
  const module = shaderOf(device, { label, code: chordWgsl(space) });
  const wall = renderPipeline(device, {
    label,
    layout: device.createPipelineLayout({ bindGroupLayouts: [own] }),
    vertex: { module, entryPoint: 'wallVertex', buffers: [{ arrayStride: 8, stepMode: 'instance', attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x2' }] }] },
    fragment: { module, entryPoint: 'wallFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const rows = device.createBuffer({ label, size: (CHORD_SEEN.most + 1) * 8, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
  const { chord } = space;
  let sees: SeesBall = () => true;
  const isNear = (eye: Vec3): boolean => chord.holds(eye) || distanceBetween(eye, chord.start) < CHORD_SEEN.from.hall || (distanceBetween(eye, chord.end) < CHORD_SEEN.from.wood && length(eye) > length(chord.end) - CHORD.radius);
  return {
    look: (viewProjection) => {
      sees = inPicture(viewProjection);
    },
    draw: (pass, eye) => {
      if (!isNear(eye)) return 0;
      const { along } = chord.spotOf(eye);
      const rings = ringsFrom(along, chord.metres);
      const shut = along > FAR_SIGHT.chordSeesHall ? SHUT_AT_THE_HALL : [];
      const spans = Float32Array.from([...shut, ...spansSeen(rings, chord, sees)]);
      if (spans.length === 0) return 0;
      device.queue.writeBuffer(rows, 0, spans);
      pass.setPipeline(wall.now);
      pass.setVertexBuffer(0, rows);
      pass.draw(CHORD_CORNERS, spans.length / 2);
      return (CHORD_CORNERS * spans.length) / 6;
    },
  };
}
