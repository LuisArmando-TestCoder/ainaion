/** @central Holds the motes of the caves to their place: out of the middle of each chamber, in eight directions, at a run up to the rock and hours into the day, how fast does any mote move that is not its own slow drift or the fall of its climate? */
import { CAVE_AIR } from '../src/engine/gpu/shaders/cave-air.wgsl.ts';
import { SPORE_PLACE_WGSL } from '../src/engine/techniques/index.ts';
import { climateAt, stirredAfter, planCave, shapeCave } from '../src/engine/world/index.ts';
import { runOverPoints } from './run-points.ts';

const STEP = 1 / 30;
const STEPS = 90;
const METRES_PER_SECOND = 5;
const DIRECTIONS = 8;
const MOTES = 24;
const STARTS_AT = 9000;

export interface MoteAgreement {
  readonly chamber: number;
  readonly swept: number;
  readonly drift: number;
}

export async function measureMoteAgreement(): Promise<readonly MoteAgreement[]> {
  const adapter = await navigator.gpu.requestAdapter();
  if (!adapter) throw new Error('No WebGPU adapter.');
  const device = await adapter.requestDevice();
  const shape = shapeCave(planCave());
  const box = [CAVE_AIR.box, CAVE_AIR.tall, CAVE_AIR.box] as const;
  const measured: MoteAgreement[] = [];
  for (const { at, chamber, depth: middle } of shape.plan.places) {
    if (chamber === undefined) continue;
    const eyes: number[] = [];
    const airs: number[] = [];
    const falls: number[] = [];
    for (let direction = 0; direction < DIRECTIONS; direction++) {
      const turn = (direction / DIRECTIONS) * 2 * Math.PI;
      let depth = middle;
      let air = { ...stirredAfter(undefined, middle, 0), fallen: climateAt(middle).fall * STARTS_AT };
      let metres = 0;
      for (let step = 0; step < STEPS; step++) {
        const ahead = shape.column(at[0] + Math.cos(turn) * (metres + STEP * METRES_PER_SECOND), at[2] + Math.sin(turn) * (metres + STEP * METRES_PER_SECOND));
        if (ahead && ahead.inside > 0) metres += STEP * METRES_PER_SECOND;
        const eye = [at[0] + Math.cos(turn) * metres, at[1] + 1.6 + metres * 0.1, at[2] + Math.sin(turn) * metres] as const;
        depth = shape.column(eye[0], eye[2])?.depth ?? depth;
        air = stirredAfter(air, depth, STEP);
        for (let mote = 0; mote < MOTES; mote++) {
          eyes.push(...eye, mote);
          airs.push(air.fallen, air.drift, STARTS_AT + step * STEP, 0);
          falls.push(climateAt(depth).fall);
        }
      }
    }
    const half = eyes.length / 4;
    const places = await runOverPoints(device, SPORE_PLACE_WGSL, `vec4f(sporeFromEye(sporeOwn(u32(point.w)), point.xyz, points[(id.x + ${half}u) % ${half * 2}u].x, points[(id.x + ${half}u) % ${half * 2}u].y, points[(id.x + ${half}u) % ${half * 2}u].z, vec3f(${box.map((metres) => metres.toFixed(4)).join(', ')})), sporeOwn(u32(point.w)).x)`, new Float32Array([...eyes, ...airs]));
    let [swept, drift] = [0, 0];
    for (let index = MOTES; index < half; index++) {
      if (Math.floor(index / MOTES) % STEPS === 0) continue;
      const own = [0, 1, 2].map((axis) => {
        const moved = places[index * 4 + axis]! + eyes[index * 4 + axis]! - places[(index - MOTES) * 4 + axis]! - eyes[(index - MOTES) * 4 + axis]!;
        return (moved - box[axis]! * Math.round(moved / box[axis]!)) / STEP;
      });
      const falling = -falls[index]! * (0.7 + 0.6 * places[index * 4 + 3]!);
      swept = Math.max(swept, Math.hypot(own[0]!, own[1]! - falling, own[2]!));
      drift = Math.max(drift, Math.hypot(...own));
    }
    measured.push({ chamber, swept, drift });
  }
  return measured;
}

declare global {
  interface Window {
    measureMoteAgreement?: typeof measureMoteAgreement;
  }
}

window.measureMoteAgreement = measureMoteAgreement;
