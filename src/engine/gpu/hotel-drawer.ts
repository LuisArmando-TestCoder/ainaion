/** @central Draws the hotel in the wall of the rift. Its front is there from as far as its windows are. A room is made on the graphics card the first time a look can reach it, is drawn only while one does, and is given back once nobody is near any more; what lies behind a shut door is neither made nor drawn. `showsRift` tells whether anything of the world outside can be seen, so that nobody draws the rift for an eye that looks at a wall. */
import { type Plane, sphereTouches } from '../math/frustum.ts';
import { dot, length, type Vec3 } from '../math/vec3.ts';
import { type DoorLeaf, HOTEL_MESH, leavesOf, meshOfCell } from '../mesh/hotel/hotel-mesh.ts';
import { ATTIC_WINDOWS, type Doorway, FRONT_FURNISHED, furnished, HOTEL, HOTEL_BALL, HOTEL_CELLS, HOTEL_DOORWAYS, HOTEL_WINDOWS, hotelFrame, type HotelSeen, type HotelSpot, worldOfHotel, inBlock, MOST_LAMPS, openness, OUTSIDE, seenInHotel, shadesOf, spotInHotel, TURRET_WINDOWS } from '../world/hotel/index.ts';
import type { RootSpace } from '../world/roots/root-space.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { HOTEL_LIGHT_FLOATS, HOTEL_SITE_FLOATS, HOTEL_WGSL } from './shaders/hotel.wgsl.ts';

export const HOTEL_DRAWN = { front: 230, given: 60 } as const;

export interface HotelDrawer {
  readonly look: (camera: Vec3, planes: readonly Plane[], being: Vec3) => HotelSeen;
  readonly draw: (pass: GPURenderPassEncoder) => number;
  readonly showsRift: () => boolean;
  readonly isInside: () => boolean;
  readonly held: () => readonly string[];
}

interface Made {
  readonly buffer: GPUBuffer;
  readonly corners: number;
}

interface LitWindow {
  readonly at: HotelSpot;
  readonly size: number;
  readonly aside: readonly [left: number, right: number];
}

const TURNED_FLOATS = 4;
const NAMES = [OUTSIDE, ...HOTEL_CELLS.map(({ name }) => name)];

export function hotelWindowRows({ worldOf, localOf, across, inward }: RootSpace): Float32Array<ArrayBuffer> {
  const { foot, up, ahead, aside } = hotelFrame({ worldOf, across, inward });
  const placed = ([x, y, z]: HotelSpot): Vec3 => [0, 1, 2].map((axis) => foot[axis]! + ahead[axis]! * x + up[axis]! * y + aside[axis]! * z) as unknown as Vec3;
  const reach = (metres: number): number => Math.max(0.75, Math.min(2.1, metres));
  const ofRooms = HOTEL_WINDOWS.map(({ to, low, high }): LitWindow => {
    const cell = HOTEL_CELLS.find(({ name }) => name === to)!;
    const middle = (low[2] + high[2]) / 2;
    return { at: [0, low[1], middle], size: HOTEL.window.size, aside: [reach(middle - cell.low[2]), reach(cell.high[2] - middle)] };
  });
  const onlySeen = [...ATTIC_WINDOWS, ...TURRET_WINDOWS].map((each): LitWindow => ({ ...each, aside: [0.9, 0.9] }));
  return Float32Array.from([...ofRooms, ...onlySeen].flatMap(({ at, size, aside: rooms }, nth) => [...localOf(placed(at)), (nth * 0.618034 + 0.21) % 1, 1, 0, size, 0.1, -0.02, ...rooms, 0]));
}

function lightRows(): Float32Array<ArrayBuffer> {
  const rows = new Float32Array(NAMES.length * HOTEL_LIGHT_FLOATS);
  const lampsAt = (at: number, lamps: readonly (readonly number[])[]): void => lamps.slice(0, MOST_LAMPS).forEach((lamp, nth) => rows.set(lamp, at + 8 + nth * 4));
  rows.set([-99, -99, -99, 0.5, 99, 99, 99, 0], 0);
  lampsAt(0, FRONT_FURNISHED.lamps.map(({ at, power }) => [...at, power]));
  HOTEL_CELLS.forEach((cell, nth) => {
    const at = (nth + 1) * HOTEL_LIGHT_FLOATS;
    const shades = shadesOf(cell);
    rows.set([...cell.low, cell.dice, ...cell.high, shades.length], at);
    lampsAt(at, furnished(cell).lamps.map(({ at: spot, power }) => [...spot, power]));
    shades.forEach(({ low, high }, which) => rows.set([...low, 0, ...high, 0], at + 8 + MOST_LAMPS * 4 + which * 8));
  });
  return rows;
}

export function createHotelPipeline(device: GPUDevice, roots: GPUBindGroupLayout) {
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const layout = device.createBindGroupLayout({ label: 'hotel', entries: [{ binding: 0, visibility: VERTEX | FRAGMENT, buffer: { type: 'uniform' } }, { binding: 1, visibility: FRAGMENT, buffer: { type: 'read-only-storage' } }] });
  const module = shaderOf(device, { label: 'hotel', code: HOTEL_WGSL });
  const pipeline = renderPipeline(device, {
    label: 'hotel',
    layout: device.createPipelineLayout({ bindGroupLayouts: [roots, layout] }),
    vertex: { module, entryPoint: 'hotelVertex', buffers: [
      { arrayStride: HOTEL_MESH.floats * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x2' }] },
      { arrayStride: TURNED_FLOATS * 4, stepMode: 'instance', attributes: [{ shaderLocation: 3, offset: 0, format: 'float32x4' }] },
    ] },
    fragment: { module, entryPoint: 'hotelFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  return { layout, pipeline };
}

export function createHotelDrawer(device: GPUDevice, { layout, pipeline }: ReturnType<typeof createHotelPipeline>, space: RootSpace): HotelDrawer {
  const place = hotelFrame(space);
  const filled = (data: Float32Array<ArrayBuffer>, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ label: 'hotel', size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const site = new Float32Array(HOTEL_SITE_FLOATS);
  [place.foot, place.ahead, place.up, place.aside].forEach((way, nth) => site.set(way, nth * 4));
  const group = device.createBindGroup({ label: 'hotel', layout, entries: [filled(site, GPUBufferUsage.UNIFORM), filled(lightRows(), GPUBufferUsage.STORAGE)].map((buffer, binding) => ({ binding, resource: { buffer } })) });
  const doors: readonly { readonly doorway: Doorway; readonly leaf: DoorLeaf }[] = HOTEL_DOORWAYS.flatMap((doorway) => leavesOf(doorway).map((leaf) => ({ doorway, leaf })));
  const turned = new Float32Array((NAMES.length + doors.length) * TURNED_FLOATS);
  NAMES.forEach((_, nth) => turned.set([0, 0, 0, nth], nth * TURNED_FLOATS));
  const turns = filled(turned, GPUBufferUsage.VERTEX);
  const held = new Map<string, Made>();
  const madeOf = (name: string, make: () => Float32Array<ArrayBuffer>): Made => {
    const known = held.get(name);
    if (known) return known;
    const floats = make();
    const made = { buffer: filled(floats, GPUBufferUsage.VERTEX), corners: floats.length / HOTEL_MESH.floats };
    held.set(name, made);
    return made;
  };
  const giveBack = (): void => {
    for (const [name, { buffer }] of held) if (name !== OUTSIDE) {
      buffer.destroy();
      held.delete(name);
    }
  };
  const middle = worldOfHotel(place, HOTEL_BALL.centre);
  const NOTHING: HotelSeen = { cells: new Set([OUTSIDE]), doorways: new Set() };
  let seen = NOTHING;
  let isSeen = false;
  let isInside = false;

  return {
    look: (camera, planes, being) => {
      const eye = spotInHotel(place, camera);
      const away = length(eye);
      isSeen = away < HOTEL_DRAWN.front && sphereTouches(planes, middle, HOTEL_BALL.radius);
      isInside = HOTEL_CELLS.some((cell) => inBlock(cell, eye));
      if (away > HOTEL_DRAWN.given) {
        if (held.size > 1) giveBack();
        seen = NOTHING;
        return seen;
      }
      const inHotel = planes.map(([x, y, z, w]): Plane => [dot([x, y, z], place.ahead), dot([x, y, z], place.up), dot([x, y, z], place.aside), w + dot([x, y, z], place.foot)]);
      const visitors = [eye, spotInHotel(place, being)];
      seen = seenInHotel(eye, inHotel, (doorway) => openness(doorway, visitors) > 0);
      doors.forEach(({ doorway, leaf }, nth) => {
        if (!seen.doorways.has(doorway)) return;
        const isFromHere = seen.cells.has(doorway.to) && !seen.cells.has(doorway.from);
        const lit = doorway.from === OUTSIDE || isFromHere ? doorway.to : doorway.from;
        turned.set([...leaf.hinge, leaf.turns * openness(doorway, visitors), NAMES.indexOf(lit)], (NAMES.length + nth) * TURNED_FLOATS);
      });
      device.queue.writeBuffer(turns, 0, turned);
      return seen;
    },
    draw: (pass) => {
      if (!isSeen) return 0;
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(1, group);
      pass.setVertexBuffer(1, turns);
      let corners = 0;
      const drawn = ({ buffer, corners: count }: Made, instance: number): void => {
        pass.setVertexBuffer(0, buffer);
        pass.draw(count, 1, 0, instance);
        corners += count;
      };
      for (const name of seen.cells) drawn(madeOf(name, () => meshOfCell(name)), NAMES.indexOf(name));
      doors.forEach(({ doorway, leaf }, nth) => {
        if (seen.doorways.has(doorway)) drawn(madeOf(`door ${nth}`, () => leaf.floats), NAMES.length + nth);
      });
      return corners / 3;
    },
    isInside: () => isInside,
    showsRift: () => seen.cells.has(OUTSIDE),
    held: () => [...held.keys()],
  };
}
