import { createRng } from '../src/engine/rng/rng.ts';
import { biomeAt, buildPlanet, surfaceRadius } from '../src/engine/world/index.ts';
import { createSimulation, planetGround, type WalkerIntent } from '../src/engine/physics/index.ts';
import type { Vec3 } from '../src/engine/math/index.ts';

const SPOTS = 6000;
const STEP_SECONDS = 1 / 60;
const LEG_SECONDS = 6;
const LEGS: readonly WalkerIntent[] = [
  { forward: 1, turn: 0 },
  { forward: 3.3, turn: 0.2 },
  { forward: 3.3, turn: 0, jump: true },
  { forward: 3.3, turn: -0.3, slide: true },
  { forward: 0, turn: 0 },
  { forward: 1.7, turn: 0.6, jump: true },
];
const STARTS = 3;

function spots(seed: number): readonly Vec3[] {
  const random = createRng(seed);
  return Array.from({ length: SPOTS }, () => {
    const up = random() * 2 - 1;
    const turn = random() * 2 * Math.PI;
    const ring = Math.sqrt(1 - up * up);
    return [ring * Math.cos(turn), up, ring * Math.sin(turn)];
  });
}

export function groundPrint(seed: number): readonly unknown[] {
  const planet = buildPlanet(seed);
  return spots(seed).map((up) => {
    const radius = surfaceRadius(planet, up);
    return [radius, biomeAt([up[0] * radius, up[1] * radius, up[2] * radius], up, seed)];
  });
}

export function movementPrint(seed: number): readonly unknown[] {
  const ground = planetGround(buildPlanet(seed));
  return spots(seed + 1).slice(0, STARTS).flatMap((start) => {
    const simulation = createSimulation(ground, start);
    return LEGS.map((intent) => {
      for (let spent = 0; spent < LEG_SECONDS; spent += STEP_SECONDS) simulation.step({ ...intent, jump: intent.jump === true && spent % 1 < 0.5 }, STEP_SECONDS);
      return [simulation.walker(), simulation.body(), simulation.sun()];
    });
  });
}
