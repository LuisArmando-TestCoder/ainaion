/** @central Turns any points, faces and edges into a picture of turning fine lines. A form is what a picture is made of: corners that may move through a round of frames, the faces between them and the lines worth drawing. `lineModel` fits a form to its place and readies it for drawing, so a page can draw a mesh, a graph or a molecule it only knows while it runs. */
import { add, normalize, scale, type Vec3 } from '../../engine/math/index.ts';
import { type Beat, LINE_LOOK, type LineModel, middleOf, packLineModels, type PackedPicture, POINT_SPAN, seenAt, unpackLineModels } from './line-models.ts';

export type Face = readonly [number, number, number];
export type Line = readonly [number, number];

export interface Form {
  readonly frames: readonly (readonly Vec3[])[];
  readonly faces: readonly Face[];
  readonly lines: readonly Line[];
}

export interface Movement {
  readonly seconds: number;
  readonly sways: boolean;
  readonly beat: Beat;
  readonly pitch: number;
}

export interface Ball {
  readonly at: Vec3;
  readonly size: number;
}

const NOBODY = 0xffff;
const LEAP = 0.2;
const SOLID_LEAP = 0.65;
const LOOKS = 24;
const FITTINGS = 4;
const TURNING: Movement = { seconds: 6, sways: false, beat: 'time', pitch: 0.3 };

const GOLDEN = (1 + Math.sqrt(5)) / 2;
const TWENTY_CORNERS = ([[-1, GOLDEN, 0], [1, GOLDEN, 0], [-1, -GOLDEN, 0], [1, -GOLDEN, 0], [0, -1, GOLDEN], [0, 1, GOLDEN], [0, -1, -GOLDEN], [0, 1, -GOLDEN], [GOLDEN, 0, -1], [GOLDEN, 0, 1], [-GOLDEN, 0, -1], [-GOLDEN, 0, 1]] as const).map((corner) => normalize(corner));
const TWENTY_FACES: readonly Face[] = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];

export function edgesOf(faces: readonly Face[]): ReadonlyMap<string, { readonly line: Line; readonly sides: number[] }> {
  const edges = new Map<string, { readonly line: Line; readonly sides: number[] }>();
  faces.forEach((face, index) => {
    for (let corner = 0; corner < 3; corner++) {
      const [a, b] = [face[corner]!, face[(corner + 1) % 3]!];
      const line: Line = a < b ? [a, b] : [b, a];
      const known = edges.get(line.join());
      if (known) known.sides.push(index);
      else edges.set(line.join(), { line, sides: [index] });
    }
  });
  return edges;
}

export function wireBall(splits = 1): Form {
  const corners: Vec3[] = [...TWENTY_CORNERS];
  let faces = TWENTY_FACES;
  for (let split = 0; split < splits; split++) {
    const halfway = new Map<string, number>();
    const between = (a: number, b: number): number => {
      const key = a < b ? `${a},${b}` : `${b},${a}`;
      const known = halfway.get(key);
      if (known !== undefined) return known;
      halfway.set(key, corners.length);
      return corners.push(normalize(add(corners[a]!, corners[b]!))) - 1;
    };
    faces = faces.flatMap(([a, b, c]): readonly Face[] => {
      const [ab, bc, ca] = [between(a, b), between(b, c), between(c, a)];
      return [[a, ab, ca], [ab, b, bc], [ca, bc, c], [ab, bc, ca]];
    });
  }
  return { frames: [corners], faces, lines: [...edgesOf(faces).values()].map(({ line }) => line) };
}

export function ballsAndEdges(balls: readonly Ball[], edges: readonly Line[], splits = 0): Form {
  const ball = wireBall(splits);
  const corners = ball.frames[0]!;
  const first = balls.length * corners.length;
  const ends = edges.map(([a, b]): readonly [Vec3, Vec3] => {
    const [one, other] = [balls[a]!, balls[b]!];
    const along = normalize(add(other.at, scale(one.at, -1)));
    return [add(one.at, scale(along, one.size)), add(other.at, scale(along, -other.size))];
  });
  return {
    frames: [[...balls.flatMap(({ at, size }) => corners.map((corner) => add(at, scale(corner, size)))), ...ends.flat()]],
    faces: balls.flatMap((_, index) => ball.faces.map((face) => face.map((corner) => corner + index * corners.length) as unknown as Face)),
    lines: [...balls.flatMap((_, index) => ball.lines.map(([a, b]): Line => [a + index * corners.length, b + index * corners.length])), ...edges.map((_, index): Line => [first + 2 * index, first + 2 * index + 1])],
  };
}

type Reach = PackedPicture['reach'];

function anchorsOf({ frames, faces }: Form, size: number): readonly number[] {
  const solid = new Set(faces.flat());
  const every = frames[0]!.map((_, point) => point);
  const leapOf = (point: number): number => frames.reduce((most, each, index) => Math.max(most, Math.hypot(...add(each[point]!, scale(frames[(index + 1) % frames.length]![point]!, -1))) * size), 0);
  const kept = every.filter((point) => leapOf(point) <= (solid.has(point) ? SOLID_LEAP : LEAP));
  return kept.length > 0 ? kept : every;
}

function fitted(form: Form, { pitch, sways }: Movement): { readonly frames: readonly (readonly Vec3[])[]; readonly reach: Reach; readonly anchors: readonly number[] } {
  const { frames } = form;
  const points = frames.flat();
  const middle = [0, 1, 2].map((axis) => points.reduce(([least, most], point) => [Math.min(least, point[axis]!), Math.max(most, point[axis]!)] as const, [Infinity, -Infinity] as const)).map(([least, most]) => (least + most) / 2) as unknown as Vec3;
  const around = frames.map((each) => each.map((point) => add(point, scale(middle, -1))));
  const turns = Array.from({ length: LOOKS }, (_, look) => (sways ? LINE_LOOK.swayTurn * ((2 * look) / (LOOKS - 1) - 1) : (2 * Math.PI * look) / LOOKS));
  let size = 1 / around.flat().reduce((most, point) => Math.max(most, Math.hypot(...point)), 1e-6);
  const anchors = anchorsOf(form, size);
  let reach: Reach = [1, 1];
  for (let fitting = 0; fitting < FITTINGS; fitting++) {
    let [across, up] = [1e-6, 1e-6];
    for (const turn of turns) {
      const view = { ct: Math.cos(turn), st: Math.sin(turn), cp: Math.cos(pitch), sp: Math.sin(pitch) };
      for (const each of around) {
        const places = each.flatMap((point) => seenAt(view, ...scale(point, size)));
        const middleNow = middleOf(places, anchors);
        places.forEach((place, index) => (index % 2 === 0 ? (across = Math.max(across, Math.abs(place - middleNow[0]))) : (up = Math.max(up, Math.abs(place - middleNow[1])))));
      }
    }
    const most = Math.max(across, up);
    size /= most;
    reach = [across / most, up / most];
  }
  const placed = around.map((each) => each.map((point) => scale(point, size)));
  const furthest = placed.flat(2).reduce((far, value) => Math.max(far, Math.abs(value)), 0);
  if (furthest > POINT_SPAN) throw new Error(`A picture reaches ${furthest.toFixed(2)}, further than its points can be packed.`);
  return { frames: placed, reach, anchors };
}

export function packedPicture(name: string, form: Form, movement: Movement): PackedPicture {
  const edges = edgesOf(form.faces);
  const { frames, reach, anchors } = fitted(form, movement);
  return {
    name,
    ...movement,
    reach,
    anchors,
    frames: frames.map((points) => points.flat()),
    faces: form.faces.flat(),
    lines: form.lines.flatMap(([a, b]) => {
      const [one, other] = edges.get(a < b ? `${a},${b}` : `${b},${a}`)?.sides ?? [];
      return [a, b, one ?? NOBODY, other ?? NOBODY];
    }),
  };
}

export const lineModel = (name: string, form: Form, movement: Partial<Movement> = {}): LineModel => unpackLineModels(packLineModels([packedPicture(name, form, { ...TURNING, ...movement })])).get(name)!;
