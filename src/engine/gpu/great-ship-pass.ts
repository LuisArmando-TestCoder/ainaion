/** @central Draws the wrecks and the great ship built from them, block by block, inside the pass of the land, so they share its depth, shadows and air. A piece that is not in the world is skipped by its power being below zero, and while no piece is, nothing is drawn. */
import type { PlanetPlan } from '../world/planet-recipe.ts';
import { renderPipeline, shaderOf } from './late-pipeline.ts';
import { rotateByQuaternion } from '../math/dual-quaternion.ts';
import type { Capsule } from '../math/capsule.ts';
import type { Pose } from '../math/pose.ts';
import { add, distanceBetween, length, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import { CORE_PIECE, GREAT_PIECES } from '../world/great-ship.ts';
import type { Flyer } from '../world/sun-rays.ts';
import { seenBy } from '../world/in-view.ts';
import { PRISM_SIDES, type PrismForm } from '../world/prism.ts';
import type { SilhouetteKind } from './sun-rays-pass.ts';
import type { FrameView } from './view.ts';
import { DEPTH_FORMAT, SCENE_FORMAT } from './scene-targets.ts';
import { greatShipWgsl, PAINTS_EACH } from './shaders/great-ship.wgsl.ts';
import { PRISM_FLOATS, prismFloats, verticesOf } from './ship-pass.ts';
import { GREAT_SHIP_SILHOUETTE_WGSL } from './shaders/silhouettes.wgsl.ts';
import type { ShipSkin } from './ship-skin.ts';
import type { WorldResources } from './world-resources.ts';

type Lens = Pick<FrameView, 'camera' | 'viewProjection'>;

export const PIECE_FLOATS = 20;
const REACH_SLACK = 1.5;
const PIECE_REACHES = GREAT_PIECES.map(({ shapes, centre }) => REACH_SLACK + Math.max(...shapes.flatMap(({ from, to }) => [from, to].map(({ at, half: [wide, high] }) => length(sub(at, centre)) + Math.SQRT2 * Math.hypot(wide, high)))));
export const GREAT_SHIPS_MOST = 6;
export const GREAT_PIECE_FLOATS = GREAT_PIECES.length * PIECE_FLOATS;

export interface PieceShown {
  readonly pose: Pose;
  readonly tone: number;
  readonly heat: number;
  readonly power: number;
  readonly isPrinted: boolean;
}

export interface GreatShipPass {
  readonly silhouettes: SilhouetteKind;
  readonly upload: (pieces: Float32Array) => void;
  readonly draw: (pass: GPURenderPassEncoder, view: Lens) => number;
}

type ShipPieces = readonly (PieceShown | undefined)[];

export function packGreatShips(ships: readonly ShipPieces[], out: Float32Array): number {
  const shown = ships.slice(0, GREAT_SHIPS_MOST);
  shown.forEach((pieces, ship) => packPieces(pieces, out.subarray(ship * GREAT_PIECE_FLOATS, (ship + 1) * GREAT_PIECE_FLOATS)));
  return shown.length;
}

export function packPieces(pieces: ShipPieces, out: Float32Array): void {
  GREAT_PIECES.forEach(({ centre }, index) => {
    const piece = pieces[index];
    const at = index * PIECE_FLOATS;
    if (!piece) {
      out.fill(-1, at, at + PIECE_FLOATS);
      return;
    }
    const { pose, tone, heat, power, isPrinted } = piece;
    const axis = (direction: Vec3): Vec3 => rotateByQuaternion(pose.turn, scale(direction, pose.size));
    out.set([...axis([1, 0, 0]), 0, ...axis([0, 1, 0]), 0, ...axis([0, 0, 1]), 0, ...sub(pose.at, axis(centre)), 1, tone, heat, power, isPrinted ? 2 : 1], at);
  });
}

export function ballsOf(pieces: Float32Array): readonly Capsule[] {
  return Array.from({ length: pieces.length / PIECE_FLOATS }, (_, row) => row).flatMap((row): readonly Capsule[] => {
    const index = row % GREAT_PIECES.length;
    const { centre } = GREAT_PIECES[index]!;
    const at = row * PIECE_FLOATS;
    if (pieces[at + PIECE_FLOATS - 1]! <= 0) return [];
    const along = (axis: number): Vec3 => [pieces[at + axis * 4]!, pieces[at + axis * 4 + 1]!, pieces[at + axis * 4 + 2]!];
    const middle = add(along(3), add(scale(along(0), centre[0]), add(scale(along(1), centre[1]), scale(along(2), centre[2]))));
    return [{ from: middle, to: middle, radius: PIECE_REACHES[index]! * length(along(0)) }];
  });
}

const GREAT_REACH = Math.max(...GREAT_PIECES.map(({ mount }, index) => distanceBetween(mount.at, GREAT_PIECES[CORE_PIECE]!.mount.at) + PIECE_REACHES[index]!));

export function greatShipAloft(pieces: Float32Array): readonly Flyer[] {
  const at = CORE_PIECE * PIECE_FLOATS;
  if (pieces[at + PIECE_FLOATS - 1]! <= 0) return [];
  const row = (axis: number): Vec3 => [pieces[at + axis * 4]!, pieces[at + axis * 4 + 1]!, pieces[at + axis * 4 + 2]!];
  const [side, back, heading, foot] = [row(0), row(1), row(2), row(3)];
  const [x, y, z] = GREAT_PIECES[CORE_PIECE]!.centre;
  return [{ at: add(foot, add(scale(side, x), add(scale(back, y), scale(heading, z)))), heading: normalize(heading), back: normalize(back), metres: 2 * GREAT_REACH * length(heading), grain: 0.61, haze: 1, lands: true, share: 1, which: 0 }];
}

export function anyInView(balls: readonly Capsule[], lens: Lens): boolean {
  if (balls.length === 0) return false;
  const sees = seenBy(lens);
  return balls.some(({ from, radius }) => sees(from, radius));
}

export function createGreatShipPass(device: GPUDevice, world: WorldResources, skin: ShipSkin, plan: PlanetPlan): GreatShipPass {
  const label = 'great ship';
  const { VERTEX, FRAGMENT } = GPUShaderStage;
  const poses = device.createBuffer({ label, size: GREAT_SHIPS_MOST * GREAT_PIECE_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
  const layout = device.createBindGroupLayout({ label, entries: [...[0, 1].map((binding) => ({ binding, visibility: VERTEX | FRAGMENT, buffer: { type: 'read-only-storage' as const } })), ...skin.layout] });
  const module = shaderOf(device, { label, code: greatShipWgsl(plan) });
  const forms = (Object.keys(PRISM_SIDES) as PrismForm[]).map((form) => {
    const floats = Float32Array.from(GREAT_PIECES.flatMap(({ shapes }, piece) => [...prismFloats(shapes.filter((shape) => shape.form === form))].map((value, at) => (at % PRISM_FLOATS === PRISM_FLOATS - 1 ? value + piece * PAINTS_EACH : value))));
    const shapes = device.createBuffer({ label: `${label} ${form}s`, size: floats.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(shapes, 0, floats);
    const pipeline = renderPipeline(device, {
      label: `${label} ${form}s`,
      layout: device.createPipelineLayout({ bindGroupLayouts: [world.layout, layout] }),
      vertex: { module, entryPoint: 'pieceVertex', constants: { sides: PRISM_SIDES[form] } },
      fragment: { module, entryPoint: 'pieceFragment', targets: [{ format: SCENE_FORMAT }] },
      primitive: { topology: 'triangle-list', cullMode: 'back' },
      depthStencil: { format: DEPTH_FORMAT, depthWriteEnabled: true, depthCompare: 'greater' },
    });
    const group = device.createBindGroup({ label, layout, entries: [...[poses, shapes].map((buffer, binding) => ({ binding, resource: { buffer } })), ...skin.entries] });
    return { pipeline, group, sides: PRISM_SIDES[form], count: floats.length / PRISM_FLOATS, vertices: verticesOf(PRISM_SIDES[form]) };
  });
  let balls: readonly Capsule[] = [];
  let shipCount = 0;
  let aloft: readonly Flyer[] = [];
  return {
    silhouettes: {
      part: 'ships',
      code: GREAT_SHIP_SILHOUETTE_WGSL,
      layout,
      forms: forms.map(({ group, sides, count, vertices }) => ({ group: () => group, constants: { sides }, draw: (pass) => pass.draw(vertices, count) })),
      flyers: () => aloft,
    },
    upload: (pieces) => {
      aloft = greatShipAloft(pieces);
      balls = ballsOf(pieces);
      shipCount = pieces.length / GREAT_PIECE_FLOATS;
      if (balls.length > 0) device.queue.writeBuffer(poses, 0, pieces as Float32Array<ArrayBuffer>);
    },
    draw: (pass, view) => {
      if (!anyInView(balls, view)) return 0;
      pass.setBindGroup(0, world.group);
      forms.forEach(({ pipeline, group, count, vertices }) => {
        pass.setPipeline(pipeline.now);
        pass.setBindGroup(1, group);
        pass.draw(vertices, count * shipCount);
      });
      return forms.reduce((sum, { count, vertices }) => sum + (count * shipCount * vertices) / 3, 0);
    },
  };
}
