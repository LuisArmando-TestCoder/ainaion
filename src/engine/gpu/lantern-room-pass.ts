/** @central Draws the lantern rooms of the caves (world/cave/lantern-room.ts). Of all of them only the one nearest to the eye is lit and smokes, because no two are ever in one picture: its lamps, screens, lasers and smoke are written into one small uniform that the rock, the seats and the things all read, and a lamp wavers there and nowhere else. Each thing is drawn in the finest of its levels that its distance asks for, and nothing of a room is drawn or paid for beyond LANTERN_ROOM.seenFrom. Whoever walks through stirs the air: the last places are kept for as long as the smoke remembers them. */
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import type { LitRoom } from '../mesh/cave/cave-load.ts';
import { ROOM_CORNER_FLOATS, type RoomMesh, roomMesh } from '../mesh/cave/lantern-room-mesh.ts';
import { breathing, LASER_ROW, SMOKE_RIBBON } from '../techniques/index.ts';
import { LANTERN_ROOM, type LaidThing } from '../world/cave/lantern-room.ts';
import { LANTERN_THINGS, THING_FORMS } from '../world/cave/lantern-things.ts';
import type { CaveSeen } from '../world/cave/cave-view.ts';
import { type Late, renderPipeline, shaderOf } from './late-pipeline.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { BEAM_DRAW, LANTERN_AIR, LANTERN_AIR_WGSL, SMOKE_DRAW } from './shaders/lantern-air.wgsl.ts';
import { LAMP_VECTORS, LANTERN_ROOM_FRAME, ROOM_HOLDS } from './shaders/lantern-room-light.wgsl.ts';
import { LANTERN_ROOM_WGSL } from './shaders/lantern-room.wgsl.ts';

export const ROOM_SEEN = { nearUntil: 4.5, middleUntil: 13, glassUntil: 30, smokeNearUntil: 5, wavers: { lava: 0.05, flame: 0.09 }, stirEvery: 0.14, stirFrom: 0.15 } as const;

type IsInView = (centre: Vec3, radius: number, within: number) => boolean;

export interface LanternRoomPass {
  readonly frame: GPUBuffer;
  readonly fill: (rooms: readonly LitRoom[]) => void;
  readonly look: (seen: CaveSeen, seconds: number) => void;
  readonly drawThings: (pass: GPURenderPassEncoder, seen: CaveSeen, isInView: IsInView) => number;
  readonly drawAir: (pass: GPURenderPassEncoder, seen: CaveSeen, isInView: IsInView) => void;
}

interface Stirring {
  readonly at: Vec3;
  readonly goes: readonly [x: number, z: number];
  readonly seconds: number;
}

interface Stood {
  readonly things: readonly (LaidThing & { readonly reach: number; readonly middle: Vec3 })[];
  readonly firstRow: number;
}

const ROW_FLOATS = 20;
const RUG = LANTERN_THINGS.indexOf('rug');
const OIL = LANTERN_THINGS.indexOf('oil lamp');
const ADDED: GPUBlendState = { color: { srcFactor: 'one', dstFactor: 'one', operation: 'add' }, alpha: { srcFactor: 'zero', dstFactor: 'one', operation: 'add' } };
const TURN = 2 * Math.PI;

const rowOf = ({ at, ahead, up, tint, own }: Omit<LaidThing, 'kind'>, lit: readonly number[]): readonly number[] => [...at, own, ...ahead, 0, ...up, 0, ...tint, 0, ...lit, 0];
const levelAt = (metres: number): number => (metres < ROOM_SEEN.nearUntil ? 0 : metres < ROOM_SEEN.middleUntil ? 1 : 2);

export function createLanternRoomPass(device: GPUDevice, caveLayout: GPUBindGroupLayout, screenLayout: GPUBindGroupLayout): LanternRoomPass {
  const label = 'lantern room';
  const frame = device.createBuffer({ label, size: LANTERN_ROOM_FRAME.floats * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const data = new Float32Array(LANTERN_ROOM_FRAME.floats);
  const put = (name: string, values: readonly number[], past = 0): void => data.set(values, LANTERN_ROOM_FRAME.offsets[name]! + past * 4);
  const [things, air] = [shaderOf(device, { label, code: LANTERN_ROOM_WGSL }), shaderOf(device, { label: 'lantern air', code: LANTERN_AIR_WGSL })];
  const buffers: GPUVertexBufferLayout[] = [
    { arrayStride: ROOM_CORNER_FLOATS * 4, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x3' }, { shaderLocation: 2, offset: 24, format: 'float32x2' }, { shaderLocation: 3, offset: 32, format: 'float32x2' }, { shaderLocation: 4, offset: 40, format: 'snorm8x4' }, { shaderLocation: 5, offset: 44, format: 'snorm8x4' }] },
    { arrayStride: ROW_FLOATS * 4, stepMode: 'instance', attributes: [0, 1, 2, 3, 4].map((nth) => ({ shaderLocation: 6 + nth, offset: nth * 16, format: 'float32x4' as const })) },
  ];
  const layout = device.createPipelineLayout({ label, bindGroupLayouts: [caveLayout] });
  const airLayout = device.createPipelineLayout({ label: 'lantern air', bindGroupLayouts: [caveLayout, screenLayout] });
  const solids = renderPipeline(device, {
    label, layout,
    vertex: { module: things, entryPoint: 'thingVertex', buffers },
    fragment: { module: things, entryPoint: 'thingFragment', targets: [{ format: SCENE_FORMAT }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
    depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
  });
  const added = (name: string, entries: readonly [string, string], own: GPUVertexBufferLayout[] = []): Late<GPURenderPipeline> => renderPipeline(device, {
    label: name, layout: airLayout,
    vertex: { module: air, entryPoint: entries[0], buffers: own },
    fragment: { module: air, entryPoint: entries[1], targets: [{ format: SCENE_FORMAT, blend: ADDED }] },
    primitive: { topology: 'triangle-list', cullMode: 'none' },
  });
  const glass = added('lantern glass', ['glassVertex', 'glassFragment'], buffers);
  const beams = added('laser beams', ['beamVertex', 'beamFragment']);
  const smoke = added('ember smoke', ['smokeVertex', 'smokeFragment']);

  let rooms: readonly LitRoom[] = [];
  let stood: readonly Stood[] = [];
  let mesh: RoomMesh | undefined;
  let corners: GPUBuffer | undefined;
  let rows: GPUBuffer | undefined;
  let here: number | undefined;
  let written: number | undefined;
  let stirs: readonly Stirring[] = [];
  let was: { readonly at: Vec3; readonly seconds: number } | undefined;

  const filled = (name: string, floats: Float32Array<ArrayBuffer>): GPUBuffer => {
    const buffer = device.createBuffer({ label: name, size: floats.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(buffer, 0, floats);
    return buffer;
  };
  const metresToRoom = ({ eye }: CaveSeen, { heart }: LitRoom): number => Math.max(0, distanceBetween(eye, heart) - LANTERN_ROOM.reach / 2);

  const describe = ({ heart, depth, lamps, screens, lasers, smokes, rug }: LitRoom): void => {
    data.fill(0);
    put('heart', [...heart, LANTERN_ROOM.reach]);
    put('counts', [lamps.length, screens.length, lasers.length, depth]);
    lamps.forEach(({ tint, flame, dish, aims, cage }, nth) => {
      put('lamps', [...tint, flame], nth * LAMP_VECTORS + 1);
      put('lamps', [...(cage ? [0, -1] : dish), ...(cage ?? aims ?? [0, 0])], nth * LAMP_VECTORS + 2);
    });
    screens.forEach(({ middle, out }, nth) => {
      put('screens', [...middle, 0], nth * 2);
      put('screens', [...out, 0, 0], nth * 2 + 1);
    });
    lasers.forEach(({ from, tint, size }, nth) => {
      put('lasers', [...from, 1], nth * LASER_ROW.vectors);
      put('lasers', [...tint, size], nth * LASER_ROW.vectors + 1);
    });
    smokes.forEach(({ at, amount }, nth) => put('smokes', [...at, amount], nth));
    put('rug', [rug.radius, rug.points, 0, 0]);
    rug.rings.forEach((ring, nth) => put('rings', [...ring, 0], nth));
  };

  const stirredBy = ({ being }: CaveSeen, room: LitRoom, seconds: number): void => {
    stirs = stirs.filter((stir) => seconds - stir.seconds < SMOKE_RIBBON.stir.lasts * 4 && seconds >= stir.seconds);
    if (!was || seconds < was.seconds) was = { at: being, seconds };
    const passed = seconds - was.seconds;
    if (passed < ROOM_SEEN.stirEvery) return;
    const goes = [(being[0] - was.at[0]) / passed, (being[2] - was.at[2]) / passed] as const;
    const isPassing = Math.hypot(...goes) > ROOM_SEEN.stirFrom && Math.hypot(...goes) < 12 && distanceBetween(being, room.heart) < LANTERN_ROOM.reach;
    if (isPassing) stirs = [{ at: being, goes, seconds }, ...stirs].slice(0, ROOM_HOLDS.stirs);
    was = { at: being, seconds };
  };

  return {
    frame,
    fill: (laid) => {
      rooms = laid;
      if (rooms.length === 0) return;
      mesh = roomMesh(rooms);
      corners = filled(label, mesh.corners);
      let firstRow = 0;
      const all = rooms.flatMap(({ heart, rug, things: standing, lit }) => [rowOf({ at: [heart[0], 0, heart[2]], ahead: [1, 0, 0], up: [0, 1, 0], tint: rug.rings[0]!, own: 0 }, lit[0]!), ...standing.map((thing, nth) => rowOf(thing, lit[nth + 1]!))]);
      stood = rooms.map(({ things: standing }) => {
        const own = { firstRow, things: standing.map((thing) => {
          const { tall, wide } = THING_FORMS[LANTERN_THINGS[thing.kind] as keyof typeof THING_FORMS];
          const middle: Vec3 = [thing.at[0] + (thing.up[0] * tall) / 2, thing.at[1] + (thing.up[1] * tall) / 2, thing.at[2] + (thing.up[2] * tall) / 2];
          return { ...thing, middle, reach: Math.hypot(wide * 1.5, tall / 2) };
        }) };
        firstRow += standing.length + 1;
        return own;
      });
      rows = filled('lantern room things', new Float32Array(all.flat()));
    },
    look: (seen, seconds) => {
      const nearest = rooms.reduce<number | undefined>((best, room, nth) => (best === undefined || metresToRoom(seen, room) < metresToRoom(seen, rooms[best]!) ? nth : best), undefined);
      here = nearest !== undefined && metresToRoom(seen, rooms[nearest]!) < LANTERN_ROOM.seenFrom && seen.square < 1 ? nearest : undefined;
      if (here === undefined) {
        if (written !== undefined) {
          data.fill(0);
          device.queue.writeBuffer(frame, 0, data);
        }
        written = undefined;
        return;
      }
      const room = rooms[here]!;
      if (written !== here) describe(room);
      written = here;
      room.lamps.forEach(({ at, power, aims, cage }, nth) => {
        const by = aims || cage ? ROOM_SEEN.wavers.flame : ROOM_SEEN.wavers.lava;
        const pace = aims || cage ? 1 : 0.07;
        put('lamps', [...at, power * (1 + by * Math.sin(seconds * 9.1 * pace + nth * 2.1) * Math.sin(seconds * 3.7 * pace + nth))], nth * LAMP_VECTORS);
      });
      room.lasers.forEach(({ points, inner, turnsIn }, nth) => put('lasers', [points, breathing(inner, seconds * 0.43 + nth * 2), ((seconds / turnsIn) * TURN) % TURN, 0], nth * LASER_ROW.vectors + 2));
      stirredBy(seen, room, seconds);
      for (let nth = 0; nth < ROOM_HOLDS.stirs; nth++) {
        const stir = stirs[nth];
        put('stirs', stir ? [...stir.at, seconds - stir.seconds] : [0, 0, 0, -1], nth * 2);
        put('stirs', stir ? [stir.goes[0], 0, stir.goes[1], Math.hypot(...stir.goes)] : [0, 0, 0, 0], nth * 2 + 1);
      }
      device.queue.writeBuffer(frame, 0, data);
    },
    drawThings: (pass, { eye }, isInView) => {
      if (here === undefined || !mesh || !corners || !rows) return 0;
      const { heart, rug } = rooms[here]!;
      const { things: standing, firstRow } = stood[here]!;
      let triangles = 0;
      pass.setPipeline(solids.now);
      pass.setVertexBuffer(0, corners);
      pass.setVertexBuffer(1, rows);
      standing.forEach(({ kind, middle, reach }, nth) => {
        if (!isInView(middle, reach, LANTERN_ROOM.seenFrom)) return;
        const { first, count } = mesh!.runOf(kind, levelAt(distanceBetween(eye, middle) - reach));
        pass.draw(count, 1, first, firstRow + nth + 1);
        triangles += count / 3;
      });
      if (!isInView(heart, rug.radius, LANTERN_ROOM.seenFrom)) return triangles;
      const { first, count } = mesh.rugOf(here, levelAt(distanceBetween(eye, heart) - rug.radius));
      pass.draw(count, 1, first, firstRow + RUG);
      return triangles + count / 3;
    },
    drawAir: (pass, { eye }, isInView) => {
      if (here === undefined || !mesh || !corners || !rows) return;
      const { heart, smokes, lasers } = rooms[here]!;
      const { things: standing, firstRow } = stood[here]!;
      pass.setPipeline(glass.now);
      pass.setVertexBuffer(0, corners);
      pass.setVertexBuffer(1, rows);
      standing.forEach(({ kind, middle, reach }, nth) => {
        if (kind !== OIL || !isInView(middle, reach, ROOM_SEEN.glassUntil)) return;
        const { first, count } = mesh!.runOf(kind, levelAt(distanceBetween(eye, middle) - reach));
        pass.draw(count, 1, first, firstRow + nth + 1);
      });
      if (isInView(heart, LANTERN_ROOM.reach / 2, LANTERN_AIR.beam.fades[1])) {
        pass.setPipeline(beams.now);
        pass.draw(BEAM_DRAW.corners, BEAM_DRAW.strands * lasers.length);
      }
      pass.setPipeline(smoke.now);
      smokes.forEach(({ at, amount }, nth) => {
        const half = (SMOKE_RIBBON.tall * amount) / 2;
        const middle: Vec3 = [at[0], at[1] + half, at[2]];
        if (!isInView(middle, half + SMOKE_RIBBON.stir.reach, LANTERN_AIR.smoke.fades[1])) return;
        const isNear = distanceBetween(eye, middle) < ROOM_SEEN.smokeNearUntil;
        pass.draw(SMOKE_DRAW[isNear ? 0 : 1]!.corners, 1, 0, nth + (isNear ? 0 : ROOM_HOLDS.smokes));
      });
    },
  };
}
