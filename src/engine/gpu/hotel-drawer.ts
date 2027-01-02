/** @central Draws the hotels in the walls of the rift, each by itself and all of them as one. The front of a hotel is there from as far as its windows are. A room is made on the graphics card the first time a look can reach it, is drawn only while one does, and is given back once nobody is near any more; what lies behind a shut door or round a bend of the hallway is neither made nor drawn. A small thing is drawn by itself, wherever a hand has put it, in the light of the room it is in now. `pierced` names the windows close by, in whose openings the skin of the rock is left out. `showsRift` tells whether anything of the world outside can be seen, so that nobody draws the rift for an eye that looks at a wall. */
import { goneFrom } from '../mappings/geometry/index.ts';
import { type Plane, sphereTouches } from '../math/frustum.ts';
import { dot, length, sub, type Vec3 } from '../math/vec3.ts';
import { type DoorLeaf, type Fineness, cellOf, CORNER_FLOATS, leavesOf, meshOfCell, OPEN_AIR, meshOfThing } from '../mesh/hotel/hotel-mesh.ts';
import { type CellMesh, HOTEL_REACH, seenOf } from '../mesh/hotel/hotel-reach.ts';
import { type BurrowSeen, type Doorway, inBlock, OUTSIDE } from '../world/burrow/index.ts';
import { type Hotel, HOTEL, hotelPlace, HOTELS, type Lamp, MOST_LAMPS, openness, SILKS, smallThingsOf, spotInHotel, worldOfHotel } from '../world/hotel/index.ts';
import { THING_ROW_FLOATS } from '../world/laid-things.ts';
import type { Spot } from '../world/roots/root-plan.ts';
import { ROOM_BEHIND, WINDOW_SHAPE } from '../world/roots/window-shape.ts';
import type { RootSpace } from '../world/roots/root-space.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { HOTEL_LIGHT_FLOATS, HOTEL_LIGHT_OFFSETS, HOTEL_LOOK, HOTEL_SITE_FLOATS, HOTEL_WGSL } from './shaders/hotel.wgsl.ts';

export const HOTEL_DRAWN = { front: 230, given: 24, made: 1 } as const;

export interface HotelDrawer {
  readonly layThings: (rows: Float32Array) => void;
  readonly look: (camera: Vec3, planes: readonly Plane[], being: Vec3) => ReadonlySet<string>;
  readonly draw: (pass: GPURenderPassEncoder) => number;
  readonly showsRift: () => boolean;
  readonly isInside: () => boolean;
  readonly held: () => readonly string[];
  readonly pierced: () => readonly number[];
}

interface Made {
  readonly buffer: GPUBuffer;
  readonly cell: Omit<CellMesh, 'floats'>;
}

const TURNED_FLOATS = 8;
const SHOWS_ITS_ROOM = 1;
const PIECE = ', piece ';
const PLAIN_FRONT = 'plain front';
const FRONTS: ReadonlySet<string> = new Set([OUTSIDE, PLAIN_FRONT]);
const PIERCED_FLOATS = 4;

const namesOf = ({ cells }: Hotel): readonly string[] => [OUTSIDE, ...cells.map(({ name }) => name)];

const whole = (floats: Float32Array<ArrayBuffer>): CellMesh => ({ air: OPEN_AIR, floats, shell: { from: 0, count: floats.length / CORNER_FLOATS }, pieces: [] });

const windowPlaces = ({ windows, frameIn }: Hotel, space: RootSpace): readonly Spot[] => {
  const frame = frameIn(space);
  return windows.map(({ at }) => space.localOf(worldOfHotel(frame, at)));
};

export function hotelWindowRows(hotel: Hotel, space: RootSpace): Float32Array<ArrayBuffer> {
  const { aside: [least, most] } = ROOM_BEHIND;
  const reach = (metres: number): number => Math.max(least, Math.min(most, metres));
  const places = windowPlaces(hotel, space);
  return Float32Array.from(hotel.windows.flatMap(({ cell, at, fallsBack }, nth) => {
    const { low, high } = hotel.cellNamed(cell);
    return [...places[nth]!, (nth * 0.618034 + 0.21) % 1, -hotel.site.side, 0, HOTEL.windowSize, 0, -fallsBack - WINDOW_SHAPE.rooted, reach(at[2] - low[2]), reach(high[2] - at[2]), SHOWS_ITS_ROOM];
  }));
}

function lightRows(hotel: Hotel): Float32Array<ArrayBuffer> {
  const { cells, windows, front, furniture, shadesOf, wearOf } = hotel;
  const rows = new Float32Array((cells.length + 1) * HOTEL_LIGHT_FLOATS);
  const { dyes, lamps: lampsAt, shades: shadesAt, cages: cagesAt } = HOTEL_LIGHT_OFFSETS;
  const lay = (row: number, lamps: readonly Lamp[]): void => lamps.slice(0, MOST_LAMPS).forEach(({ at, power, isCaged = false }, nth) => {
    rows.set([...at, power], row + lampsAt + nth * 4);
    rows[row + cagesAt + nth] = Number(isCaged);
  });
  rows.set([-99, -99, -99, 0.5, 99, 99, 99, 0], 0);
  rows.set([1, 1, 1, 0, 1, 1, 1, 0, 1, 1, 1, 0, 0.4, 0.35, 0.29, 0, ...HOTEL_LOOK.lamp.colour, 0], dyes);
  lay(0, front.furnished.lamps);
  cells.forEach((cell, nth) => {
    const row = (nth + 1) * HOTEL_LIGHT_FLOATS;
    const shades = shadesOf(cell);
    const { silk, pattern, cloth, wood, stone, lamp } = wearOf(cell);
    rows.set([...cell.low, cell.dice, ...cell.high, shades.length], row);
    rows.set([...silk, SILKS.indexOf(pattern), ...cloth, 0, ...wood, 0, ...stone, 0, ...lamp, windows.some((each) => each.cell === cell.name) ? 1 : 0], row + dyes);
    lay(row, furniture.get(cell.name)!.lamps);
    shades.forEach(({ low, high }, which) => rows.set([...low, 0, ...high, 0], row + shadesAt + which * 8));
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
      { arrayStride: CORNER_FLOATS * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x2' }, { shaderLocation: 4, offset: 32, format: 'snorm8x4' }, { shaderLocation: 5, offset: 36, format: 'snorm8x4' }, { shaderLocation: 6, offset: 40, format: 'snorm16x2' }] },
      { arrayStride: TURNED_FLOATS * 4, stepMode: 'instance', attributes: [{ shaderLocation: 3, offset: 0, format: 'float32x4' }, { shaderLocation: 7, offset: 16, format: 'float32x3' }] },
    ] },
    fragment: { module, entryPoint: 'hotelFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  return { layout, pipeline };
}

function createOneHotelDrawer(hotel: Hotel, device: GPUDevice, { layout, pipeline }: ReturnType<typeof createHotelPipeline>, space: RootSpace, madeAtOnce: number): HotelDrawer {
  const { cells, doorways, windows, ball, seenFrom, frameIn } = hotel;
  const names = namesOf(hotel);
  const behindGlass: ReadonlySet<string> = new Set(windows.map(({ cell }) => cell));
  const place = frameIn(space);
  const filled = (data: Float32Array<ArrayBuffer>, usage: number): GPUBuffer => {
    const buffer = device.createBuffer({ label: 'hotel', size: data.byteLength, usage: usage | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, data);
    return buffer;
  };
  const site = new Float32Array(HOTEL_SITE_FLOATS);
  const { damp, aged, rich } = hotelPlace(hotel.site);
  ([[place.foot, damp], [place.ahead, aged], [place.up, rich], [place.aside, 0]] as const).forEach(([way, said], nth) => site.set([...way, said], nth * 4));
  const group = device.createBindGroup({ label: 'hotel', layout, entries: [filled(site, GPUBufferUsage.UNIFORM), filled(lightRows(hotel), GPUBufferUsage.STORAGE)].map((buffer, binding) => ({ binding, resource: { buffer } })) });
  const doors: readonly { readonly doorway: Doorway; readonly leaf: DoorLeaf }[] = doorways.flatMap((doorway) => leavesOf(hotel, doorway).map((leaf) => ({ doorway, leaf })));
  const things = smallThingsOf(hotel.furniture).map((thing) => ({ thing, radius: Math.hypot(...thing.footing.out, thing.tall), at: thing.at as Vec3, cell: thing.cell }));
  const thingsFrom = names.length + doors.length;
  const turned = new Float32Array((thingsFrom + things.length) * TURNED_FLOATS);
  names.forEach((_, nth) => turned.set([0, 0, 0, nth], nth * TURNED_FLOATS));
  things.forEach(({ thing: { at: [ahead, , aside], cell } }, nth) => turned.set([ahead, aside, 0, names.indexOf(cell)], (thingsFrom + nth) * TURNED_FLOATS));
  const turns = filled(turned, GPUBufferUsage.VERTEX);
  const held = new Map<string, Made>();
  const madeOf = (name: string, make: () => CellMesh): Made => {
    const known = held.get(name);
    if (known) return known;
    const { floats, ...cell } = make();
    const made = { buffer: filled(floats, GPUBufferUsage.VERTEX), cell };
    held.set(name, made);
    return made;
  };
  const giveBack = (isKept: (name: string) => boolean): void => {
    for (const [name, { buffer }] of held) if (!FRONTS.has(name) && !isKept(name.split(PIECE)[0]!)) {
      buffer.destroy();
      held.delete(name);
    }
  };
  const middle = worldOfHotel(place, ball.centre);
  const NOTHING: BurrowSeen = { cells: new Set([OUTSIDE]), doorways: new Set() };
  let seen = NOTHING;
  let eye: Vec3 = [0, 0, 0];
  let planesHere: readonly Plane[] = [];
  let isSeen = false;
  let isInside = false;
  let pierced: readonly number[] = [];
  const places = windowPlaces(hotel, space);
  const roomOf = (name: string): Made => madeOf(name, () => (name === OUTSIDE ? whole(meshOfCell(hotel, name)) : cellOf(hotel, name)));
  const fronts: Readonly<Record<Fineness, () => Made>> = {
    near: () => roomOf(OUTSIDE),
    plain: () => madeOf(PLAIN_FRONT, () => whole(meshOfCell(hotel, OUTSIDE, 'plain'))),
  };
  const standsUntil = goneFrom(Math.max(...hotel.front.furnished.raised.map(({ rise }) => rise)));
  let front: Fineness = 'plain';
  const makeSeen = (): void => {
    const missing = [...seen.cells].filter((name) => name !== OUTSIDE && !held.has(name));
    missing.filter((name) => isInside || !behindGlass.has(name)).forEach(roomOf);
    missing.filter((name) => !held.has(name)).slice(0, madeAtOnce).forEach(roomOf);
  };
  const pierce = (): void => {
    pierced = windows.flatMap(({ cell }, nth) => (seen.cells.has(cell) && held.has(cell) ? [...places[nth]!, HOTEL.windowSize] : []));
  };

  const roomAround = (spot: Vec3, before: string): string => cells.find((cell) => inBlock(cell, spot))?.name ?? (hotel.holds(spot) ? before : OUTSIDE);
  const isThingSeen = ({ at, cell, radius }: (typeof things)[number]): boolean => seen.cells.has(cell) && sphereTouches(planesHere, at, radius);

  return {
    layThings: (rows) => things.forEach((each, nth) => {
      const [homeAhead, homeUp, homeAside, turn, ahead, up, aside] = rows.subarray(nth * THING_ROW_FLOATS) as unknown as readonly [number, number, number, number, number, number, number];
      if (each.at[0] !== ahead || each.at[1] !== up || each.at[2] !== aside) {
        each.at = [ahead, up, aside];
        each.cell = roomAround(each.at, each.cell);
      }
      turned.set([homeAhead, homeAside, turn, names.indexOf(each.cell), ahead - homeAhead, up - homeUp, aside - homeAside], (thingsFrom + nth) * TURNED_FLOATS);
    }),
    look: (camera, planes, being) => {
      eye = spotInHotel(place, camera);
      const away = length(sub(eye, ball.centre)) - ball.radius;
      isSeen = away < HOTEL_DRAWN.front && sphereTouches(planes, middle, ball.radius);
      isInside = cells.some((cell) => inBlock(cell, eye));
      if (away > HOTEL_DRAWN.given) giveBack((name) => away < HOTEL_DRAWN.front && behindGlass.has(name));
      if (!isSeen) {
        seen = NOTHING;
        pierce();
        return seen.cells;
      }
      planesHere = planes.map(([x, y, z, w]): Plane => [dot([x, y, z], place.ahead), dot([x, y, z], place.up), dot([x, y, z], place.aside), w + dot([x, y, z], place.foot)]);
      const visitors = [eye, spotInHotel(place, being)];
      seen = seenFrom(eye, planesHere, (doorway) => openness(doorway, visitors) > 0);
      const isBeforeGate = !isInside || [...seen.doorways].some(({ from, closes }) => from === OUTSIDE && closes === 'door');
      front = isBeforeGate && length(eye) < standsUntil ? 'near' : 'plain';
      makeSeen();
      pierce();
      doors.forEach(({ doorway, leaf }, nth) => {
        if (!seen.doorways.has(doorway)) return;
        const isFromHere = seen.cells.has(doorway.to) && !seen.cells.has(doorway.from);
        const lit = doorway.from === OUTSIDE || isFromHere ? doorway.to : doorway.from;
        turned.set([...leaf.hinge, leaf.turns * openness(doorway, visitors), names.indexOf(lit)], (names.length + nth) * TURNED_FLOATS);
      });
      device.queue.writeBuffer(turns, 0, turned);
      return seen.cells;
    },
    draw: (pass) => {
      if (!isSeen) return 0;
      pass.setPipeline(pipeline.now);
      pass.setBindGroup(1, group);
      pass.setVertexBuffer(1, turns);
      let corners = 0;
      const drawn = ({ buffer, cell }: Made, instance: number): void => {
        pass.setVertexBuffer(0, buffer);
        const { plain, near } = seenOf(cell, eye, planesHere);
        for (const { from, count } of plain) {
          pass.draw(count, 1, from, instance);
          corners += count;
        }
        for (const nth of near) drawn(madeOf(`${names[instance]}${PIECE}${nth}`, () => whole(cell.pieces[nth]!.near())), instance);
      };
      if (seen.cells.has(OUTSIDE)) drawn(fronts[front](), names.indexOf(OUTSIDE));
      for (const name of seen.cells) if (name !== OUTSIDE && held.has(name)) drawn(held.get(name)!, names.indexOf(name));
      doors.forEach(({ doorway, leaf }, nth) => {
        if (seen.doorways.has(doorway)) drawn(madeOf(`door ${nth}`, () => whole(leaf.floats)), names.length + nth);
      });
      things.forEach((each, nth) => {
        if (!isThingSeen(each)) return;
        const fineness = length(sub(each.at, eye)) - each.radius < HOTEL_REACH.piece ? 'near' : 'plain';
        drawn(madeOf(`thing ${nth}${PIECE}${fineness}`, () => whole(meshOfThing(hotel, each.thing, fineness))), thingsFrom + nth);
      });
      return corners / 3;
    },
    isInside: () => isInside,
    showsRift: () => seen.cells.has(OUTSIDE),
    held: () => [...held.keys()].filter((name) => name !== PLAIN_FRONT && !name.includes(PIECE)),
    pierced: () => pierced,
  };
}

const WINDOWS_IN_ALL = HOTELS.reduce((sum, { windows }) => sum + windows.length, 0);

export function createHotelDrawer(device: GPUDevice, pipeline: ReturnType<typeof createHotelPipeline>, space: RootSpace, madeAtOnce: number = HOTEL_DRAWN.made): HotelDrawer {
  const drawers = HOTELS.map((hotel) => createOneHotelDrawer(hotel, device, pipeline, space, madeAtOnce));
  const inSight = (): readonly HotelDrawer[] => {
    const inside = drawers.find((drawer) => drawer.isInside());
    return !inside || inside.showsRift() ? drawers : [inside];
  };
  const counts = HOTELS.map(({ furniture }) => smallThingsOf(furniture).length);
  const startOf = (hotel: number): number => counts.slice(0, hotel).reduce((sum, count) => sum + count, 0) * THING_ROW_FLOATS;
  return {
    layThings: (rows) => drawers.forEach((drawer, nth) => drawer.layThings(rows.subarray(startOf(nth), startOf(nth + 1)))),
    look: (camera, planes, being) => new Set(drawers.flatMap((drawer) => [...drawer.look(camera, planes, being)])),
    draw: (pass) => inSight().reduce((sum, drawer) => sum + drawer.draw(pass), 0),
    showsRift: () => drawers.every((drawer) => drawer.showsRift()),
    isInside: () => drawers.some((drawer) => drawer.isInside()),
    held: () => drawers.flatMap((drawer) => drawer.held()),
    pierced: () => {
      const open = drawers.flatMap((drawer) => drawer.pierced());
      return [...open, ...Array.from({ length: WINDOWS_IN_ALL * PIERCED_FLOATS - open.length }, () => 0)];
    },
  };
}
