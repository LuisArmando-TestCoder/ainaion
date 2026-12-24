/** @central The line pictures as the page carries them and as they are drawn. A picture is a small mesh of points, faces and lines, moved through a round of frames, slowly turned and drawn in one colour. Which way the faces beside a line look decides how strong the line is: an outline is bright, an edge in front is fine, an edge behind shows faintly through. At every moment the picture lies in the middle of its place, however it turns, so it never drifts off centre; only flakes and streaks that begin anew elsewhere are not counted. */
export type Beat = 'time' | 'hour' | 'pace' | 'on';

export interface PackedPicture {
  readonly name: string;
  readonly seconds: number;
  readonly sways: boolean;
  readonly beat: Beat;
  readonly pitch: number;
  readonly reach: readonly [across: number, up: number];
  readonly frames: readonly (readonly number[])[];
  readonly faces: readonly number[];
  readonly anchors: readonly number[];
  readonly lines: readonly number[];
}

export interface LineModel extends Pick<PackedPicture, 'name' | 'seconds' | 'sways' | 'beat' | 'pitch' | 'reach'> {
  readonly points: number;
  readonly still: Int16Array;
  readonly frames: readonly Int16Array[];
  readonly faces: Uint16Array;
  readonly anchors: Uint16Array;
  readonly lines: Uint16Array;
}

export interface Moment {
  readonly seconds: number;
  readonly on: number;
  readonly hour: number;
  readonly pace: number;
}

export const LINE_LOOK = {
  colour: '#ffffff',
  fills: 0.92,
  viewedFrom: 5,
  turnSeconds: 26,
  swaySeconds: 13,
  swayTurn: 0.42,
  width: 0.0034,
  thinnest: 1.05,
  outline: 1,
  front: 0.62,
  behind: 0.16,
  loose: 0.9,
  outlineWidth: 1.3,
  offLight: 0.6,
  fineFrom: 90,
  smallFront: 0.34,
  smallBehind: 0.05,
} as const;

export const POINT_SPAN = 2;
const STEPS = 32767 / POINT_SPAN;
const NOBODY = 0xffff;
const TURN = 2 * Math.PI;

type Head = Pick<PackedPicture, 'name' | 'seconds' | 'sways' | 'beat' | 'pitch' | 'reach'> & { readonly points: number; readonly still: number; readonly frames: number; readonly faces: number; readonly lines: number; readonly anchors: number };

interface Sorted extends Pick<PackedPicture, 'faces' | 'lines' | 'anchors'> {
  readonly still: Int16Array;
  readonly frames: readonly Int16Array[];
}

function stillFirst({ frames, faces, lines, anchors }: PackedPicture): Sorted {
  const steps = frames.map((points) => Int16Array.from(points, (value) => Math.round(value * STEPS)));
  const count = steps[0]!.length / 3;
  const isStill = (point: number): boolean => steps.every((points) => [0, 1, 2].every((axis) => points[point * 3 + axis] === steps[0]![point * 3 + axis]));
  const [resting, moving]: [number[], number[]] = [[], []];
  for (let point = 0; point < count; point++) (isStill(point) ? resting : moving).push(point);
  const place = new Map([...resting, ...moving].map((point, index) => [point, index]));
  const taken = (points: Int16Array, chosen: readonly number[]): Int16Array => Int16Array.from(chosen.flatMap((point) => [points[point * 3]!, points[point * 3 + 1]!, points[point * 3 + 2]!]));
  return {
    still: taken(steps[0]!, resting),
    frames: moving.length === 0 ? [] : steps.map((points) => taken(points, moving)),
    faces: faces.map((corner) => place.get(corner)!),
    anchors: anchors.map((point) => place.get(point)!),
    lines: lines.map((value, index) => (index % 4 < 2 ? place.get(value)! : value)),
  };
}

export function packLineModels(pictures: readonly PackedPicture[]): Uint8Array {
  const sorted = pictures.map(stillFirst);
  const heads = pictures.map(({ name, seconds, sways, beat, pitch, reach, frames: [first] }, index): Head => {
    const { still, frames, faces, lines, anchors } = sorted[index]!;
    return { name, seconds, sways, beat, pitch, reach, points: first!.length / 3, still: still.length, frames: frames.length, faces: faces.length, lines: lines.length, anchors: anchors.length };
  });
  const text = new TextEncoder().encode(JSON.stringify(heads));
  const numbers = sorted.flatMap(({ still, frames, faces, lines, anchors }) => [still, ...frames, Uint16Array.from(faces), Uint16Array.from(lines), Uint16Array.from(anchors)]);
  const first = 4 + text.length + (text.length % 2);
  const bytes = new Uint8Array(first + numbers.reduce((sum, { byteLength }) => sum + byteLength, 0));
  new DataView(bytes.buffer).setUint32(0, text.length, true);
  bytes.set(text, 4);
  let at = first;
  for (const block of numbers) {
    bytes.set(new Uint8Array(block.buffer), at);
    at += block.byteLength;
  }
  return bytes;
}

export function unpackLineModels(packed: Uint8Array): ReadonlyMap<string, LineModel> {
  const bytes = packed.slice();
  const long = new DataView(bytes.buffer).getUint32(0, true);
  const heads = JSON.parse(new TextDecoder().decode(bytes.subarray(4, 4 + long))) as readonly Head[];
  let at = 4 + long + (long % 2);
  const next = <Block>(Kind: new (buffer: ArrayBuffer, from: number, length: number) => Block, length: number): Block => {
    const block = new Kind(bytes.buffer, at, length);
    at += length * 2;
    return block;
  };
  return new Map(heads.map(({ points, still, frames, faces, lines, anchors, ...head }) => [head.name, { ...head, points, still: next(Int16Array, still), frames: Array.from({ length: frames }, () => next(Int16Array, points * 3 - still)), faces: next(Uint16Array, faces), lines: next(Uint16Array, lines), anchors: next(Uint16Array, anchors) }]));
}

function momentIn({ frames, seconds, beat }: LineModel, { seconds: now, hour, pace, on }: Moment): readonly [from: number, to: number, share: number] {
  const count = frames.length;
  if (count === 0) return [0, 0, 0];
  const isRound = beat === 'time' || beat === 'hour';
  const along = beat === 'time' ? now / seconds : beat === 'hour' ? hour / 24 : beat === 'pace' ? pace : on;
  const place = isRound ? (along - Math.floor(along)) * count : Math.min(1, Math.max(0, along)) * (count - 1);
  const from = Math.min(Math.floor(place), count - 1);
  return [from, isRound ? (from + 1) % count : Math.min(count - 1, from + 1), place - from];
}

interface View {
  readonly ct: number;
  readonly st: number;
  readonly cp: number;
  readonly sp: number;
}

export function seenAt({ ct, st, cp, sp }: View, x: number, y: number, z: number): readonly [across: number, up: number] {
  const deep = z * ct - x * st;
  const near = LINE_LOOK.viewedFrom / (LINE_LOOK.viewedFrom - (y * sp + deep * cp));
  return [(x * ct + z * st) * near, (y * cp - deep * sp) * near];
}

export function middleOf(places: ArrayLike<number>, anchors: ArrayLike<number>): readonly [across: number, up: number] {
  let [least, most, low, high] = [Infinity, -Infinity, Infinity, -Infinity];
  for (let at = 0; at < anchors.length; at++) {
    const point = anchors[at]!;
    const [across, up] = [places[point * 2]!, places[point * 2 + 1]!];
    least = Math.min(least, across);
    most = Math.max(most, across);
    low = Math.min(low, up);
    high = Math.max(high, up);
  }
  return [(least + most) / 2, (low + high) / 2];
}

let seen = new Float32Array(4096);
let faces = new Uint8Array(4096);

function placePoints(model: LineModel, moment: Moment, width: number, height: number): void {
  if (seen.length < model.points * 2) seen = new Float32Array(model.points * 4);
  const [from, to, share] = momentIn(model, moment);
  const [now, next] = [model.frames[from] ?? model.still, model.frames[to] ?? model.still];
  const turn = model.sways ? LINE_LOOK.swayTurn * Math.sin((TURN * moment.seconds) / LINE_LOOK.swaySeconds) : (TURN * moment.seconds) / LINE_LOOK.turnSeconds;
  const view: View = { ct: Math.cos(turn), st: Math.sin(turn), cp: Math.cos(model.pitch), sp: Math.sin(model.pitch) };
  const [half, middle] = [width / 2, height / 2];
  const size = LINE_LOOK.fills * Math.min(half / model.reach[0], middle / model.reach[1]);
  const place = (point: number, x: number, y: number, z: number): void => {
    const [across, up] = seenAt(view, x / STEPS, y / STEPS, z / STEPS);
    seen[point * 2] = size * across;
    seen[point * 2 + 1] = -size * up;
  };
  const { still } = model;
  const kept = still.length / 3;
  for (let point = 0; point < kept; point++) place(point, still[point * 3]!, still[point * 3 + 1]!, still[point * 3 + 2]!);
  for (let point = kept; point < model.points; point++) {
    const at = (point - kept) * 3;
    place(point, now[at]! + (next[at]! - now[at]!) * share, now[at + 1]! + (next[at + 1]! - now[at + 1]!) * share, now[at + 2]! + (next[at + 2]! - now[at + 2]!) * share);
  }
  const [across, down] = middleOf(seen, model.anchors);
  for (let point = 0; point < model.points; point++) {
    seen[point * 2]! += half - across;
    seen[point * 2 + 1]! += middle - down;
  }
}

function lookAtFaces({ faces: corners }: LineModel): void {
  const count = corners.length / 3;
  if (faces.length < count) faces = new Uint8Array(count * 2);
  for (let face = 0; face < count; face++) {
    const [a, b, c] = [corners[face * 3]! * 2, corners[face * 3 + 1]! * 2, corners[face * 3 + 2]! * 2];
    faces[face] = (seen[b]! - seen[a]!) * (seen[c + 1]! - seen[a + 1]!) - (seen[c]! - seen[a]!) * (seen[b + 1]! - seen[a + 1]!) < 0 ? 1 : 0;
  }
}

const STRENGTHS = ['behind', 'front', 'loose', 'outline'] as const;

function strengthOf(one: number, other: number): number {
  if (one === NOBODY) return 2;
  if (other === NOBODY) return faces[one] === 1 ? 3 : 1;
  return faces[one] === faces[other] ? faces[one]! : 3;
}

export function drawLines(pen: CanvasRenderingContext2D, side: number, model: LineModel, moment: Moment, across = side): void {
  placePoints(model, moment, across, side);
  lookAtFaces(model);
  const small = Math.min(1, Math.max(0, 2 - side / LINE_LOOK.fineFrom));
  const lights = { outline: LINE_LOOK.outline, loose: LINE_LOOK.loose, front: LINE_LOOK.front + (LINE_LOOK.smallFront - LINE_LOOK.front) * small, behind: LINE_LOOK.behind + (LINE_LOOK.smallBehind - LINE_LOOK.behind) * small };
  const light = model.beat === 'on' ? 1 : LINE_LOOK.offLight + (1 - LINE_LOOK.offLight) * moment.on;
  const width = Math.max(LINE_LOOK.thinnest, side * LINE_LOOK.width);
  pen.clearRect(0, 0, across, side);
  pen.strokeStyle = LINE_LOOK.colour;
  pen.lineCap = 'butt';
  pen.lineJoin = 'round';
  const { lines } = model;
  STRENGTHS.forEach((name, strength) => {
    pen.beginPath();
    for (let at = 0; at < lines.length; at += 4) {
      if (strengthOf(lines[at + 2]!, lines[at + 3]!) !== strength) continue;
      const [a, b] = [lines[at]! * 2, lines[at + 1]! * 2];
      pen.moveTo(seen[a]!, seen[a + 1]!);
      pen.lineTo(seen[b]!, seen[b + 1]!);
    }
    pen.globalAlpha = light * lights[name];
    pen.lineWidth = name === 'outline' ? width * LINE_LOOK.outlineWidth : width;
    pen.stroke();
  });
  pen.globalAlpha = 1;
}
