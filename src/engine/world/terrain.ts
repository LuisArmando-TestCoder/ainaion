/** @central The wild ground of a planet before anything is laid over it: continents, mountains, craters, dunes and hills. `terrainOf` grows it from the terrain table of a planet's recipe; world.wgsl.ts is its twin on the graphics card. */
import { erodedFbm3, fbm3, gradientNoise3, gradientNoiseDerivative3, hash3, smoothMax, smoothMin, smoothstep } from './noise.ts';
import { TERRAIN, type TerrainTable } from './terrain-params.ts';

const UNIT = 2 ** 32;

export type Field = (x: number, y: number, z: number, seed: number) => number;

export type Terrain = Readonly<Record<'continentShape' | 'mountainMask' | 'craters' | 'dunes' | 'moisture' | 'dryness' | 'wildHeight', Field>>;

export function terrainOf(T: TerrainTable): Terrain {
  function ridge(x: number, y: number, z: number, seed: number): number {
    const crest = Math.max(1 - Math.abs(gradientNoise3(x, y, z, seed)) * T.ridgeSharpness, 0);
    return crest ** T.ridgeExponent;
  }

  function slipFaceCrest(x: number, y: number, z: number, seed: number): number {
    const [value, dx, dy, dz] = gradientNoiseDerivative3(x, y, z, seed);
    const downwind = (dx * T.windX + dy * T.windY + dz * T.windZ) / (Math.hypot(dx, dy, dz) + 1e-6);
    const lee = smoothstep(-T.duneSideSoftness, T.duneSideSoftness, Math.sign(value) * downwind);
    const sharpness = T.duneWindwardSharpness + (T.duneLeeSharpness - T.duneWindwardSharpness) * lee;
    return Math.max(1 - Math.abs(value) * sharpness, 0) ** T.ridgeExponent;
  }

  function continentShape(x: number, y: number, z: number, seed: number): number {
    const f = T.continentFrequency;
    const raw = fbm3(x * f, y * f, z * f, seed + 20, T.continentOctaves);
    return smoothMax(raw, T.basinFloor, T.basinSmoothing);
  }

  function mountainMask(x: number, y: number, z: number, seed: number): number {
    const f = T.mountainMaskFrequency;
    return smoothstep(T.mountainMaskLow, T.mountainMaskHigh, fbm3(x * f, y * f, z * f, seed + 30, 2));
  }

  function mountains(x: number, y: number, z: number, seed: number): number {
    const f = T.mountainFrequency;
    return erodedFbm3(x * f, y * f, z * f, seed + 40, T.mountainOctaves, T.mountainErosion) * 0.5 + 0.5;
  }

  function craterProfile(distance: number, radius: number): number {
    const x = distance / radius;
    const cavity = x * x - 1;
    const rimX = Math.min(x - 1 - T.craterRimWidth, 0);
    const rim = T.craterRimSteepness * rimX * rimX;
    const bowl = smoothMax(cavity, T.craterFloor, T.craterSmoothing);
    return smoothMin(bowl, rim, T.craterSmoothing) * radius * T.craterDepth;
  }

  function craters(x: number, y: number, z: number, seed: number): number {
    const cell = T.craterCell;
    const cx = Math.floor(x / cell);
    const cy = Math.floor(y / cell);
    const cz = Math.floor(z / cell);
    let sum = 0;
    for (let i = -1; i <= 1; i++) {
      for (let j = -1; j <= 1; j++) {
        for (let k = -1; k <= 1; k++) {
          const h = hash3(cx + i, cy + j, cz + k, seed + 50);
          if (h / UNIT >= T.craterChance) continue;
          const ox = (cx + i + hash3(cx + i, cy + j, cz + k, seed + 51) / UNIT) * cell;
          const oy = (cy + j + hash3(cx + i, cy + j, cz + k, seed + 52) / UNIT) * cell;
          const oz = (cz + k + hash3(cx + i, cy + j, cz + k, seed + 53) / UNIT) * cell;
          const radius = T.craterMinRadius + (T.craterMaxRadius - T.craterMinRadius) * (hash3(cx + i, cy + j, cz + k, seed + 54) / UNIT);
          sum += craterProfile(Math.hypot(x - ox, y - oy, z - oz), radius);
        }
      }
    }
    return sum;
  }

  function dunes(x: number, y: number, z: number, seed: number): number {
    const wf = T.warpFrequency;
    const px = x + T.warpAmplitude * gradientNoise3(x * wf + 5.2, y * wf + 1.3, z * wf + 7.7, seed);
    const py = y + T.warpAmplitude * gradientNoise3(x * wf + 1.7, y * wf + 9.2, z * wf + 3.1, seed + 1);
    const pz = z + T.warpAmplitude * gradientNoise3(x * wf + 8.3, y * wf + 2.8, z * wf + 4.4, seed + 2);
    const along = (px * T.windX + py * T.windY + pz * T.windZ) * T.duneFrequency * (1 - 1 / T.duneStretch);
    const qx = (px * T.duneFrequency) / T.duneStretch + T.windX * along;
    const qy = (py * T.duneFrequency) / T.duneStretch + T.windY * along;
    const qz = (pz * T.duneFrequency) / T.duneStretch + T.windZ * along;
    const crests = slipFaceCrest(qx, qy, qz, seed + 3) + T.duneDetailWeight * ridge(qx * 2.1 + 3.1, qy * 2.1 - 1.7, qz * 2.1 + 0.4, seed + 4);
    const swells = fbm3(x * T.swellFrequency, y * T.swellFrequency, z * T.swellFrequency, seed + 5, T.swellOctaves);
    return T.duneAmplitude * crests + T.swellAmplitude * swells;
  }

  function moisture(x: number, y: number, z: number, seed: number): number {
    const f = T.moistureFrequency;
    const latitude = Math.abs(y) / Math.hypot(x, y, z);
    const desertBelt = 1 - smoothstep(T.desertBeltInner, T.desertBeltOuter, latitude);
    return 0.5 + T.moistureNoise * fbm3(x * f, y * f, z * f, seed + 60, T.moistureOctaves) - T.desertBeltDryness * desertBelt + 0.25 * (1 - desertBelt);
  }

  function dryness(x: number, y: number, z: number, seed: number): number {
    return 1 - smoothstep(T.wetEdge, T.dryEdge, moisture(x, y, z, seed));
  }

  function hills(x: number, y: number, z: number, seed: number): number {
    const f = T.hillFrequency;
    return T.hillAmplitude * (fbm3(x * f, y * f, z * f, seed + 70, T.hillOctaves) * 0.5 + 0.5);
  }

  function wildHeight(x: number, y: number, z: number, seed: number): number {
    const mask = mountainMask(x, y, z, seed);
    const lowland = 1 - mask;
    const dry = dryness(x, y, z, seed);
    return (
      T.baseHeight +
      T.continentAmplitude * continentShape(x, y, z, seed) +
      T.mountainAmplitude * mask * mountains(x, y, z, seed) +
      craters(x, y, z, seed) +
      lowland * (dry * dunes(x, y, z, seed) + (1 - dry) * hills(x, y, z, seed))
    );
  }

  return { continentShape, mountainMask, craters, dunes, moisture, dryness, wildHeight };
}

export const { continentShape, mountainMask, craters, dunes, moisture, dryness, wildHeight } = terrainOf(TERRAIN);
