/** @central Holds the veil that thins out whatever hides the being to its promise: from every height and distance the camera takes, on level ground and on slopes, no place of the ground may open, while a wall or an arch before the being's chest still does. */
import { GROUND_KEEPS_WGSL, SIGHT_KEEPS_WGSL } from '../src/engine/gpu/shaders/sight-veil.wgsl.ts';
import { runOverPoints } from './run-points.ts';

const SLOPES = [-0.6, -0.3, 0, 0.3, 0.6];
const EYES = { over: [0.5, 1, 2, 5, 12], back: [1, 2.5, 4, 9] } as const;
const GROUND = { along: 40, asides: [-1.5, -0.7, 0, 0.7, 1.5], bump: 0.4 } as const;
const CHEST = 0.95;
const BARRIER_SHARES = [0.45, 0.6, 0.75];
const CLEAR_OF_LENS = 1.5;

export interface GroundKept {
  readonly samples: number;
  readonly leastOfGround: number;
  readonly mostOfBarrier: number;
}

type Row = readonly [number, number, number, number];

const eyesOver = (slope: number): readonly (readonly [number, number])[] => EYES.back.flatMap((back) => EYES.over.map((over): readonly [number, number] => [slope * back + over, back]));

const groundUnder = (slope: number): readonly (readonly [Row, Row])[] =>
  eyesOver(slope).flatMap(([high, back]) =>
    Array.from({ length: GROUND.along + 1 }, (_, index) => (index / GROUND.along) * back).flatMap((z) =>
      GROUND.asides.flatMap((x) => [0, GROUND.bump].map((bump): readonly [Row, Row] => [[x, slope * z + bump * (z / back) * (1 - z / back) * 4 * Math.min(1, high - slope * back), z, slope], [0, high, back, 0]]))));

const barriersBefore = (slope: number): readonly (readonly [Row, Row])[] =>
  eyesOver(slope).flatMap(([high, back]) =>
    BARRIER_SHARES.filter((share) => (1 - share) * Math.hypot(back, high - CHEST) > CLEAR_OF_LENS).map((share): readonly [Row, Row] => [[0, high + (CHEST - high) * share, back * (1 - share), 99], [0, high, back, 0]]));

async function leastAndMost(device: GPUDevice, rows: readonly (readonly [Row, Row])[], normal: string): Promise<readonly [number, number]> {
  const points = new Float32Array([...rows.flatMap(([place]) => place), ...rows.flatMap(([, eye]) => eye)]);
  const answers = await runOverPoints(device, `${SIGHT_KEEPS_WGSL}${GROUND_KEEPS_WGSL}`, `vec4f(groundKeeps(point.xyz, ${normal}, points[(id.x + ${rows.length}u) % ${rows.length * 2}u].xyz, vec3f(0.0), vec3f(0.0, 1.0, 0.0)))`, points);
  const kept = rows.map((_, index) => answers[index * 4]!);
  return [Math.min(...kept), Math.max(...kept)];
}

export async function measureGroundKept(): Promise<GroundKept> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice();
  const ground = SLOPES.flatMap(groundUnder);
  const [leastOfGround] = await leastAndMost(device, ground, 'normalize(vec3f(0.0, 1.0, -point.w))');
  const [, mostOfBarrier] = await leastAndMost(device, SLOPES.flatMap(barriersBefore), 'vec3f(0.0, 0.0, 1.0)');
  return { samples: ground.length, leastOfGround, mostOfBarrier };
}

declare global {
  interface Window {
    measureGroundKept?: typeof measureGroundKept;
  }
}

window.measureGroundKept = measureGroundKept;
