/** @central Lays the things of the lantern rooms from their parts (world/cave/lantern-things.ts), once for every level of nearness: turned parts on the lathe, sawn ones with a broken edge, laths one over the other, rods and raised faces. A nearer level has more sides and curves, and the last one shows a lattice as one sheet whose holes the shader works out. The rug is laid from the heights it took over the rock. Every corner carries its paint, a chance of its own, where it lies on its surface in metres, and where it settles when its relief is lost in a pixel. */
import { bitsOf, curvedProfile, easedFaces, latheFaces, latticeFaces, raisedFaces, type SettlingCorner, sinkBits, sweptFaces, thinned } from '../../mappings/geometry/index.ts';
import { normalize, type Vec3 } from '../../math/vec3.ts';
import { LANTERN_ROOM, type LaidRoom, rugSlot } from '../../world/cave/lantern-room.ts';
import { laidAhead, laidOnFace, LANTERN_PAINTS, LANTERN_THINGS, type LanternPaint, type LanternThing, type SawnPart, THING_FORMS, type ThingPart, type WovenPart } from '../../world/cave/lantern-things.ts';

export const ROOM_CORNER_FLOATS = 12;
export const ROOM_LEVELS = ['near', 'middle', 'far'] as const;
export type RoomLevel = (typeof ROOM_LEVELS)[number];

export const ROOM_MESH = {
  sides: { near: 24, middle: 14, far: 7 },
  curves: { near: 3, middle: 2, far: 1 },
  thins: { near: 0.0006, middle: 0.002, far: 0.009 },
  rods: { near: 8, middle: 5, far: 3 },
  rugEvery: { near: 1, middle: 2, far: 4 },
} as const;

export interface CornerRun {
  readonly first: number;
  readonly count: number;
}

export interface RoomMesh {
  readonly corners: Float32Array<ArrayBuffer>;
  readonly runOf: (kind: number, level: number) => CornerRun;
  readonly rugOf: (room: number, level: number) => CornerRun;
}

interface RoomCorner {
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly within: readonly [round: number, along: number];
  readonly settles?: Pick<SettlingCorner, 'sinks' | 'rests' | 'height'>;
}

type Lay = (corners: readonly RoomCorner[], paint: LanternPaint, own: number) => void;

const flatOn = (at: Vec3, normal: Vec3): readonly [number, number] => {
  const size = normal.map(Math.abs);
  const out = size.indexOf(Math.max(...size));
  return out === 0 ? [at[2], at[1]] : out === 1 ? [at[0], at[2]] : [at[0], at[1]];
};
const settling = ({ at, normal, ...settles }: SettlingCorner): RoomCorner => ({ at, normal, within: flatOn(at, settles.rests), settles });
const alongGrain = ({ low, high }: SawnPart) => {
  const spans = [high[0] - low[0], high[1] - low[1], high[2] - low[2]] as const;
  const long = spans.indexOf(Math.max(...spans));
  return (corner: RoomCorner): RoomCorner => {
    const faces = corner.settles?.rests ?? corner.normal;
    const size = faces.map(Math.abs);
    const out = size.indexOf(Math.max(...size));
    const along = out === long ? (long + 1) % 3 : long;
    return { ...corner, within: [corner.at[3 - out - along]!, corner.at[along]!] };
  };
};

function sheetFaces({ middle, half, faces }: WovenPart, lay: (corners: readonly RoomCorner[]) => void): void {
  const normal = laidOnFace(faces, [0, 0, 1]);
  lay(([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([across, up]) => {
    const place = laidOnFace(faces, [across * half[0], up * half[1], 0]);
    return { at: [place[0] + middle[0], place[1] + middle[1], place[2] + middle[2]], normal, within: [across * half[0], up * half[1]] };
  }));
}

const isFlat = (corners: readonly SettlingCorner[]): boolean => corners.every(({ normal, rests }) => normal === rests);
const sharpFaces = (box: SawnPart, lay: (corners: readonly RoomCorner[]) => void): void => easedFaces(box, 0, (corners) => isFlat(corners) && lay(corners.map(({ at, normal }) => ({ at, normal, within: flatOn(at, normal) }))));

function partFaces(part: ThingPart, level: RoomLevel, own: number, lay: Lay): void {
  if (part.made === 'turned') {
    const { outline, curves = false, lies, paint } = part;
    const curved = curves && ROOM_MESH.curves[level] > 1 ? curvedProfile(outline, ROOM_MESH.curves[level]) : outline;
    const profile = thinned(curved, ROOM_MESH.thins[level]);
    latheFaces(profile, ROOM_MESH.sides[level], (corners) => lay(corners.map(({ at, normal, round, along }) => {
      if (!lies) return { at, normal, within: [round, along] };
      const [x, y, z] = laidAhead(at);
      return { at: [x + lies.at[0], y + lies.at[1], z + lies.at[2]], normal: laidAhead(normal), within: [round, along] };
    }), paint, own));
    return;
  }
  if (part.made === 'sawn') return level === 'far' ? sharpFaces(part, (corners) => lay(corners.map(alongGrain(part)), part.paint, own)) : easedFaces(part, part.round, (corners) => lay(corners.map(settling).map(alongGrain(part)), part.paint, own));
  if (part.made === 'raised') return raisedFaces(part, (corners) => lay(corners.map(settling), part.paint, own));
  if (part.made === 'bent') return sweptFaces({ points: part.points, girths: part.points.map(() => part.girth) }, ROOM_MESH.rods[level], (corners) => lay(corners.map(({ at, normal }) => ({ at, normal, within: flatOn(at, normal) })), part.paint, own));
  if (level === 'far') return sheetFaces(part, (corners) => lay(corners, 'lattice', own));
  latticeFaces(part.form, part.half, (corners, lath, family) => lay(corners.map(({ at, normal, sinks, rests, height }): RoomCorner => {
    const place = laidOnFace(part.faces, at);
    const turn = part.form.turned + (family * Math.PI) / 2;
    const [along, aside] = [at[0] * Math.cos(turn) + at[1] * Math.sin(turn), at[1] * Math.cos(turn) - at[0] * Math.sin(turn)];
    return { at: [place[0] + part.middle[0], place[1] + part.middle[1], place[2] + part.middle[2]], normal: laidOnFace(part.faces, normal), within: [aside, along], settles: { sinks: laidOnFace(part.faces, sinks), rests: laidOnFace(part.faces, rests), height } };
  }), part.paint, (own + lath * 0.381966) % 1));
}

function rugFaces({ rug }: LaidRoom, level: RoomLevel, lay: Lay): void {
  const { rings, sectors, thick, hem } = LANTERN_ROOM.rug;
  const every = ROOM_MESH.rugEvery[level];
  const spot = (ring: number, sector: number): Vec3 => {
    const [out, turn] = [(ring / rings) * rug.radius, (sector / sectors) * 2 * Math.PI];
    return [out * Math.cos(turn), rug.heights[rugSlot(ring, (sector + sectors) % sectors)]!, out * Math.sin(turn)];
  };
  const cornerAt = (ring: number, sector: number): RoomCorner => {
    const at = spot(ring, sector);
    const [inner, outer] = [spot(Math.max(0, ring - 1), sector), spot(Math.min(rings, ring + 1), sector)];
    const [before, after] = [spot(Math.max(1, ring), sector - 1), spot(Math.max(1, ring), sector + 1)];
    const [climbs, long] = [outer[1] - inner[1], Math.hypot(outer[0] - inner[0], outer[2] - inner[2])];
    const [tips, broad] = [after[1] - before[1], Math.hypot(after[0] - before[0], after[2] - before[2])];
    const turn = (sector / sectors) * 2 * Math.PI;
    const [x, z] = [Math.cos(turn), Math.sin(turn)];
    return { at, normal: normalize([(-climbs / long) * x + (tips / broad) * z, 1, (-climbs / long) * z - (tips / broad) * x]), within: [at[0], at[2]] };
  };
  for (let sector = 0; sector < sectors; sector += every) {
    for (let ring = 0; ring < rings; ring += every) lay([cornerAt(ring, sector), cornerAt(ring, sector + every), cornerAt(ring + every, sector + every), cornerAt(ring + every, sector)], 'pile', 0);
    const [one, other] = [cornerAt(rings, sector), cornerAt(rings, sector + every)];
    const fallen = ({ at, normal }: RoomCorner): RoomCorner => {
      const grows = 1 + hem / rug.radius;
      return { at: [at[0] * grows, at[1] - thick * 0.8, at[2] * grows], normal, within: [at[0] * grows, at[2] * grows] };
    };
    lay([one, other, fallen(other), fallen(one)], 'pile', 0);
  }
}

export function roomMesh(rooms: readonly LaidRoom[]): RoomMesh {
  const floats: number[] = [];
  const bits: number[] = [];
  const lay: Lay = (corners, paint, own) => {
    for (let nth = 1; nth < corners.length - 1; nth++) for (const { at, normal, within, settles } of [corners[0]!, corners[nth]!, corners[nth + 1]!]) {
      floats.push(...at, ...normal, LANTERN_PAINTS.indexOf(paint), own, ...within);
      bits.push(settles ? sinkBits(settles.sinks, settles.height) : 0, settles ? bitsOf(settles.rests, 0) : 0);
    }
  };
  const plain = ROOM_CORNER_FLOATS - 2;
  const runWhile = (laying: () => void): CornerRun => {
    const first = floats.length / plain;
    laying();
    return { first, count: floats.length / plain - first };
  };
  const furnishings = LANTERN_THINGS.filter((thing): thing is Exclude<LanternThing, 'rug'> => thing !== 'rug');
  const runs = new Map(furnishings.map((thing) => [LANTERN_THINGS.indexOf(thing), ROOM_LEVELS.map((level) => runWhile(() => THING_FORMS[thing].parts.forEach((part, nth) => partFaces(part, level, (nth * 0.618034) % 1, lay))))]));
  const rugs = rooms.map((room) => ROOM_LEVELS.map((level) => runWhile(() => rugFaces(room, level, lay))));
  const corners = new Float32Array((floats.length / plain) * ROOM_CORNER_FLOATS);
  const words = new Uint32Array(corners.buffer);
  for (let corner = 0; corner < floats.length / plain; corner++) {
    for (let nth = 0; nth < plain; nth++) corners[corner * ROOM_CORNER_FLOATS + nth] = floats[corner * plain + nth]!;
    words[corner * ROOM_CORNER_FLOATS + plain] = bits[corner * 2]!;
    words[corner * ROOM_CORNER_FLOATS + plain + 1] = bits[corner * 2 + 1]!;
  }
  return { corners, runOf: (kind, level) => runs.get(kind)![level]!, rugOf: (room, level) => rugs[room]![level]! };
}
