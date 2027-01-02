/** @central Shows the stones of a wall to whoever stands close to it (mesh/laid-cells.ts). The laying itself is never done here: `IndexWall` does it beside the running world, and until a cell has come the plain wall is seen, which carries the picture of the same stones. The walls are handed over the first time one of them is in sight. After that the nearest missing cell is asked for, one at a time, and a cell is kept as long as one of the eyes that look is near it. There may be more than one eye in a picture, for a doorway shows another place; what was found for an eye stays with it until it has moved (`looksAgain`), so eyes never undo each other's work. A mirror is no eye: who draws one leaves the stones out. A wall may move, as what rises from the sea does: `worldOf` says where it stands now. A cell is laid before its stones would show and its stones sink into their bed before it goes, so nothing steps in or out. A buffer is let go some draws after its last use (`rests`), since the picture it was drawn in may not be sent yet. */
import { distanceBetween, type Vec3 } from '../math/vec3.ts';
import { STONE_LEVELS, type StoneLevel, stoneLevelAt, stonesSeen } from '../mappings/geometry/index.ts';
import { type Cell, LAID_CELLS, LAID_WORDS, type LaidMesh, shapeOf, type WallFaces } from '../mesh/laid-cells.ts';
import { seenBy } from '../world/in-view.ts';
import type { FrameView } from './view.ts';

export const LAID_WALLS = { ahead: 1.25, keeps: 1.6, looksAgain: 0.75, eyeStays: 90, rests: 16 } as const;

export type LaidCell = Pick<Cell, 'kind' | 'place'> & { readonly key: string };

export interface WallBeside {
  readonly cells: readonly LaidCell[];
  readonly lay: (key: string, level: StoneLevel) => Promise<LaidMesh>;
}

export type IndexWall = (faces: readonly WallFaces[]) => Promise<WallBeside>;

export const laidVertexBuffer: GPUVertexBufferLayout = {
  arrayStride: LAID_WORDS * 4,
  attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }, { shaderLocation: 1, offset: 12, format: 'float32x2' }, { shaderLocation: 2, offset: 20, format: 'snorm8x4' }, { shaderLocation: 3, offset: 24, format: 'snorm8x4' }, { shaderLocation: 4, offset: 28, format: 'snorm16x2' }, { shaderLocation: 5, offset: 32, format: 'uint32' }, { shaderLocation: 6, offset: 36, format: 'snorm8x4' }],
};

export interface Walled {
  readonly worldOf: (local: Vec3) => Vec3;
  readonly faces: readonly WallFaces[];
  readonly row: number;
}

interface Near {
  readonly cell: LaidCell;
  readonly row: number;
  readonly lay: WallBeside['lay'];
  readonly middle: () => Vec3;
  readonly reach: number;
}

interface Laid {
  readonly near: Near;
  readonly level: StoneLevel;
  readonly corners: number;
  readonly vertices: GPUBuffer | null;
}

interface Eye {
  readonly at: Vec3;
  readonly close: readonly Near[];
  lookedAt: number;
}

export interface LaidWalls {
  readonly draw: (pass: GPURenderPassEncoder, view: Pick<FrameView, 'viewProjection' | 'camera'>) => number;
}

const OVERHANGS = 1.5;
const FOOT: Vec3 = [0, 0, 0];

function nearsOf({ worldOf, row }: Walled, { cells, lay }: WallBeside): readonly Near[] {
  return cells.map((cell) => {
    const size = LAID_CELLS.size[cell.kind];
    const local = cell.place.map((each) => (each + 0.5) * size) as unknown as Vec3;
    return { cell, row, lay, middle: () => worldOf(local), reach: size * 0.87 + OVERHANGS };
  });
}

const reachOf = ({ cell: { kind } }: Near): number => stonesSeen(shapeOf(kind));
const awayFrom = (eye: Vec3, { middle, reach }: Near): number => Math.max(0, distanceBetween(middle(), eye) - reach);
const levelAt = ({ cell: { kind } }: Near, away: number): StoneLevel => stoneLevelAt(shapeOf(kind), away);
const isFiner = (one: StoneLevel, other: StoneLevel): boolean => STONE_LEVELS.indexOf(one) > STONE_LEVELS.indexOf(other);

export function createLaidWalls(device: GPUDevice, walls: readonly Walled[], indexWall?: IndexWall): LaidWalls {
  const laid = new Map<Near, Laid>();
  const retired: { readonly buffer: GPUBuffer; readonly since: number }[] = [];
  let all: readonly Near[] = [];
  let eyes: readonly Eye[] = [];
  let stood: readonly Vec3[] = [];
  let draws = 0;
  let isHandedOver = false;
  let isLaying = false;

  const handOver = (): void => {
    if (isHandedOver || !indexWall) return;
    isHandedOver = true;
    walls.forEach((walled) => void indexWall(walled.faces).then((beside) => {
      all = [...all, ...nearsOf(walled, beside)];
      eyes = [];
    }, () => undefined));
  };
  const retire = ({ vertices }: Laid): void => {
    if (vertices) retired.push({ buffer: vertices, since: draws });
  };
  const letGo = (): void => {
    for (const [near, each] of laid) {
      if (eyes.some(({ at }) => awayFrom(at, near) <= reachOf(near) * LAID_WALLS.keeps)) continue;
      retire(each);
      laid.delete(near);
    }
  };
  const sweep = (): void => {
    while (retired[0] && draws - retired[0].since > LAID_WALLS.rests) retired.shift()!.buffer.destroy();
  };
  const followWalls = (): void => {
    const stands = walls.map(({ worldOf }) => worldOf(FOOT));
    if (stood.length > 0 && stands.every((foot, nth) => distanceBetween(foot, stood[nth]!) < LAID_WALLS.looksAgain)) return;
    stood = stands;
    eyes = [];
  };
  const eyeAt = (at: Vec3): Eye => {
    const known = eyes.find((eye) => distanceBetween(eye.at, at) < LAID_WALLS.looksAgain);
    if (known) {
      known.lookedAt = draws;
      return known;
    }
    const close = all.map((near) => ({ near, away: awayFrom(at, near) })).filter(({ near, away }) => away < reachOf(near) * LAID_WALLS.ahead).toSorted((one, other) => one.away - other.away).map(({ near }) => near);
    const eye: Eye = { at, close, lookedAt: draws };
    eyes = [...eyes.filter(({ lookedAt }) => draws - lookedAt < LAID_WALLS.eyeStays), eye];
    letGo();
    return eye;
  };
  const shelve = (near: Near, level: StoneLevel, { words, corners }: LaidMesh): void => {
    const before = laid.get(near);
    if (before) retire(before);
    const vertices = corners === 0 ? null : device.createBuffer({ label: `laid ${near.cell.kind}`, size: words.byteLength, usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST });
    if (vertices) device.queue.writeBuffer(vertices, 0, words);
    laid.set(near, { near, level, corners, vertices });
  };
  const layNext = ({ at, close }: Eye): void => {
    if (isLaying) return;
    const wanted = (near: Near, by: number): StoneLevel => levelAt(near, awayFrom(at, near) / by);
    const isMissing = (near: Near): boolean => {
      const known = laid.get(near);
      return !known || isFiner(wanted(near, LAID_WALLS.ahead), known.level);
    };
    const isTooFine = (near: Near): boolean => isFiner(laid.get(near)!.level, wanted(near, LAID_WALLS.keeps));
    const next = close.find(isMissing) ?? close.find(isTooFine);
    if (!next) return;
    const level = wanted(next, LAID_WALLS.ahead);
    isLaying = true;
    next.lay(next.cell.key, level).then((mesh) => {
      isLaying = false;
      shelve(next, level, mesh);
    }, () => undefined);
  };
  return {
    draw: (pass, view) => {
      draws += 1;
      handOver();
      sweep();
      if (all.length === 0) return 0;
      followWalls();
      const eye = eyeAt(view.camera);
      layNext(eye);
      const sees = seenBy(view);
      let triangles = 0;
      for (const { near, vertices, corners } of laid.values()) {
        if (!vertices || awayFrom(view.camera, near) > reachOf(near) || !sees(near.middle(), near.reach)) continue;
        pass.setVertexBuffer(0, vertices);
        pass.draw(corners, 1, 0, near.row);
        triangles += corners / 3;
      }
      return triangles;
    },
  };
}
