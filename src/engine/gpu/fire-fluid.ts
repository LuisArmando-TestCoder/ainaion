/** @central Runs fire-fluid.wgsl.ts on the one fluid of the engine for the few fires nearest the eye. A fire that comes near is given a tank of air; its flames pass over from the cheap flow to the carried one while the fluid warms up, and back again as one walks away, so nothing is seen to change. The fluid steps at a fixed pace and never more than a few times in one picture, and two states of the gas are blended, which hides the pace. Fires far off cost nothing here. */
import { distanceBetween, scale, type Vec3 } from '../math/vec3.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { FIRE_LAYERS, FIRE_TANK, type FireBody, type FireTank, type Flame, isCarried, isSameAir, movedInTank, packTankAir, SHOWN_ROW, STILL, TANK_AIR_FLOATS, tankOf } from '../mappings/fire/index.ts';
import { GRAVITY } from '../gravity/pull.ts';
import { createBoxFluid, FLUID_BINDINGS, type FluidPhase } from './box-fluid.ts';
import { fireBlocks, fireFluidWgsl, TANK_FLOATS } from './shaders/fire-fluid.wgsl.ts';

export const FIRES_CARRIED = { tanks: 2, within: [9, 13], warmsIn: [0.4, 1.2], stepsAtOnce: 2, keepsTankBy: 0.8 } as const;

export interface FireNear {
  readonly body: FireBody;
  readonly flames: readonly Flame[];
}

export interface CarriedFire {
  readonly group: GPUBindGroup;
  readonly tank: FireTank;
  readonly share: number;
}

export interface FireFluid {
  readonly layout: GPUBindGroupLayout;
  readonly still: GPUBindGroup;
  readonly step: (encoder: GPUCommandEncoder, near: readonly FireNear[], eye: Vec3, seconds: number) => void;
  readonly carriedOf: (fire: FireNear) => CarriedFire | undefined;
}

interface Vessel {
  readonly air: GPUBuffer;
  readonly look: GPUBuffer;
  readonly group: GPUBindGroup;
  readonly gases: readonly [now: GPUTexture, next: GPUTexture, before: GPUTexture];
  readonly phases: readonly FluidPhase[];
  readonly showing: readonly FluidPhase[];
  key: string | undefined;
  tank: FireTank | undefined;
  moved: Vec3;
  stepped: number;
  litAt: number;
  share: number;
}

const GAS: GPUTextureFormat = 'rgba16float';
const keyOf = ({ body }: FireNear): string => `${body.isWorn} ${body.own}`;
const heightsAway = ({ body }: FireNear, eye: Vec3): number => distanceBetween(body.middle, eye) / body.tall;

export function createFireFluid(device: GPUDevice): FireFluid {
  const label = 'fire fluid';
  const { COMPUTE, FRAGMENT } = GPUShaderStage;
  const size = [...FIRE_TANK.grid];
  const volume: GPUTextureBindingLayout = { sampleType: 'float', viewDimension: '3d' };
  const fluid = createBoxFluid(device, { label, code: fireFluidWgsl(), grid: FIRE_TANK.grid, pressurePasses: FIRE_TANK.pressurePasses, moves: ['carry', 'hollow', 'show'], beside: [{ binding: FLUID_BINDINGS.beside, visibility: COMPUTE, texture: volume }] });
  const layout = device.createBindGroupLayout({
    label,
    entries: [
      { binding: 1, visibility: FRAGMENT, texture: volume },
      { binding: 3, visibility: FRAGMENT, sampler: { type: 'filtering' } },
      { binding: 4, visibility: FRAGMENT, buffer: { type: 'uniform' } },
      { binding: 5, visibility: FRAGMENT, texture: volume },
    ],
  });
  const gasOf = (): GPUTexture => device.createTexture({ label, size, dimension: '3d', format: GAS, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_SRC | GPUTextureUsage.COPY_DST });
  const lookOf = (): GPUBuffer => device.createBuffer({ label, size: TANK_FLOATS * 4, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
  const blocksOf = (): GPUTextureView => device.createTexture({ label: 'fire blocks', size: [...fireBlocks], dimension: '3d', format: GAS, usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING }).createView();
  const groupOf = (gas: GPUTextureView, look: GPUBuffer, blocks: GPUTextureView): GPUBindGroup =>
    device.createBindGroup({ label, layout, entries: [{ binding: 1, resource: gas }, { binding: 3, resource: fluid.sampler }, { binding: 4, resource: { buffer: look } }, { binding: 5, resource: blocks }] });
  const noGas = gasOf();
  const still = groupOf(noGas.createView(), lookOf(), blocksOf());
  const vesselOf = (): Vessel => {
    const air = device.createBuffer({ label, size: TANK_AIR_FLOATS * 4, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    const look = lookOf();
    const gases = [gasOf(), gasOf(), gasOf()] as const;
    const [now, next, before] = gases;
    const [blocks, shown] = [blocksOf(), fluid.texture()];
    const { flowing, moving } = fluid.tank(air, [{ binding: FLUID_BINDINGS.beside, resource: now.createView() }]);
    return { air, look, gases, group: groupOf(shown, look, blocks), showing: [moving('show', before.createView(), shown)], phases: [...flowing, moving('carry', now.createView(), next.createView()), moving('hollow', next.createView(), blocks)], key: undefined, tank: undefined, moved: STILL, stepped: 0, litAt: 0, share: 0 };
  };
  const vessels = Array.from({ length: FIRES_CARRIED.tanks }, vesselOf);
  const airRows = new Float32Array(TANK_AIR_FLOATS);

  const emptied = (encoder: GPUCommandEncoder, vessel: Vessel): void => vessel.gases.forEach((texture) => encoder.copyTextureToTexture({ texture: noGas }, { texture }, size));
  const stepped = (encoder: GPUCommandEncoder, vessel: Vessel, tank: FireTank, due: number): void => {
    const passed = due - vessel.stepped;
    const steps = passed > 0 ? Math.min(passed, FIRES_CARRIED.stepsAtOnce) : 1;
    const [now, next, before] = vessel.gases;
    packTankAir(tank, passed > 0 ? vessel.tank : undefined, due / FIRE_TANK.stepsPerSecond, Math.max(passed, 1) / FIRE_TANK.stepsPerSecond, GRAVITY, airRows);
    device.queue.writeBuffer(vessel.air, 0, airRows);
    for (let step = 0; step < steps; step++) {
      encoder.copyTextureToTexture({ texture: now }, { texture: before }, size);
      fluid.run(encoder, vessel.phases);
      encoder.copyTextureToTexture({ texture: next }, { texture: now }, size);
    }
  };
  const lookedAt = (encoder: GPUCommandEncoder, { air, look, showing, tank, moved, share }: Vessel, { body }: FireNear, beats: number): void => {
    const { origin, axes: [along, up, aside], unit, life } = tank!;
    const due = Math.floor(beats);
    device.queue.writeBuffer(look, 0, new Float32Array([...origin, unit, ...along, 0, ...up, (beats - 1) / FIRE_TANK.stepsPerSecond, ...aside, share, life / FIRE_TANK.livesFor, body.puffs, body.own * 7.3, (unit / body.grown) * FIRE_LAYERS.folds.cells]));
    device.queue.writeBuffer(air, SHOWN_ROW * 16, new Float32Array([...moved, beats - due]));
    fluid.run(encoder, showing);
  };
  const assign = (encoder: GPUCommandEncoder, near: readonly FireNear[], seconds: number): void => {
    const keys = near.map(keyOf);
    const free = vessels.filter(({ key }) => key === undefined || !keys.includes(key));
    for (const [nth, key] of keys.entries()) {
      if (vessels.some((vessel) => vessel.key === key)) continue;
      const vessel = free.shift();
      if (!vessel || !near[nth]) return;
      Object.assign(vessel, { key, tank: undefined, litAt: seconds, stepped: Math.floor(seconds * FIRE_TANK.stepsPerSecond) - 1, share: 0 });
      emptied(encoder, vessel);
    }
    for (const vessel of free) Object.assign(vessel, { key: undefined, tank: undefined, share: 0 });
  };

  return {
    layout,
    still,
    carriedOf: (fire) => {
      const vessel = vessels.find(({ key }) => key === keyOf(fire));
      return vessel?.tank && vessel.share > 0 ? { group: vessel.group, tank: vessel.tank, share: vessel.share } : undefined;
    },
    step: (encoder, fires, eye, seconds) => {
      const away = (fire: FireNear): number => heightsAway(fire, eye) * (vessels.some(({ key }) => key === keyOf(fire)) ? FIRES_CARRIED.keepsTankBy : 1);
      const near = fires.filter((fire) => fire.flames.some(isCarried) && heightsAway(fire, eye) < FIRES_CARRIED.within[1]).toSorted((one, other) => away(one) - away(other)).slice(0, vessels.length);
      assign(encoder, near, seconds);
      const beats = seconds * FIRE_TANK.stepsPerSecond;
      const due = Math.floor(beats);
      for (const fire of near) {
        const vessel = vessels.find(({ key }) => key === keyOf(fire))!;
        const tank = tankOf(fire.flames);
        if (vessel.tank && !isSameAir(tank, vessel.tank)) emptied(encoder, vessel);
        if (due !== vessel.stepped) {
          stepped(encoder, vessel, tank, due);
          Object.assign(vessel, { moved: vessel.tank ? scale(movedInTank(tank, vessel.tank), 1 / Math.max(due - vessel.stepped, 1)) : STILL, tank, stepped: due });
        }
        vessel.share = smoothstep(FIRES_CARRIED.warmsIn[0], FIRES_CARRIED.warmsIn[1], seconds - vessel.litAt) * (1 - smoothstep(FIRES_CARRIED.within[0], FIRES_CARRIED.within[1], heightsAway(fire, eye)));
        lookedAt(encoder, vessel, fire, beats);
      }
    },
  };
}

