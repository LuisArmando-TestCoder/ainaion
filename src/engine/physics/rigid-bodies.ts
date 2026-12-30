/** @central The rigid bodies of this game: one world of them, on the ground and under the pull of wherever they are. Whoever has something solid that falls, swings or is struck is `Embodied`: it enters the one world the simulation made, adds its bodies there and simulates nothing of its own. It says before the step what pushes them and reads after the step where they went; a `Company` does so for whoever is handed to `simulation.accompany`. RIGID_LAYERS says who meets whom, MATTERS how each stuff rubs and bounces, and RIGID_KINDS what everything solid in the game is: `dynamic` has weight, `kinematic` is led and pushes, `static` never moves, `land` is the ground itself, which is asked and is no body, `jointed` is dynamic and hangs on another, and `told` is a flight worked out whole before it begins, forwards and backwards, which touches only the land. `waits` names the file that still moves such a thing in a way of its own, and `turn` when it comes over: the lowest turn is next, and equal turns can go side by side. */
import { normalize, scale, type Vec3 } from '../math/vec3.ts';
import type { Restore } from '../math/restore.ts';
import type { HeavyThings } from './heavy-things.ts';
import { createRigidWorld, type Land, type Matter, type Motion, type RigidStep, type RigidWorld } from './rigid/index.ts';
import { createShiftingLand, landOfFloor, landOfSolid } from './rigid-land.ts';
import { solidIn } from './surface.ts';
import { gravityOf, type Ground } from './walker.ts';

export type RigidLayer = 'craft' | 'part' | 'limb' | 'being' | 'debris' | 'bulk' | 'built';

export const RIGID_LAYERS: Readonly<Record<RigidLayer, readonly RigidLayer[]>> = {
  craft: ['craft', 'part', 'limb', 'being', 'debris', 'bulk', 'built'],
  part: ['craft', 'part', 'limb', 'being', 'debris', 'bulk', 'built'],
  limb: ['craft', 'part', 'debris', 'bulk', 'built'],
  being: ['craft', 'part', 'bulk'],
  debris: ['craft', 'part', 'limb', 'bulk', 'built'],
  bulk: ['craft', 'part', 'limb', 'being', 'debris', 'bulk', 'built'],
  built: ['craft', 'part', 'limb', 'debris', 'bulk'],
};

export const MATTERS = {
  board: { name: 'board', friction: 0.62, bounce: 0.18 },
  hull: { name: 'hull', friction: 0.5, bounce: 0.12 },
  oar: { name: 'oar', friction: 0.45, bounce: 0.3 },
  flesh: { name: 'flesh', friction: 0.5, bounce: 0 },
  stone: { name: 'stone', friction: 0.7, bounce: 0.15 },
  bark: { name: 'bark', friction: 0.7, bounce: 0.05 },
  metal: { name: 'metal', friction: 0.4, bounce: 0.2 },
} as const satisfies Readonly<Record<string, Matter>>;

export interface RigidKind {
  readonly is: Motion | 'land' | 'jointed' | 'told';
  readonly layer?: RigidLayer;
  readonly matter?: keyof typeof MATTERS;
  readonly waits?: string;
  readonly turn?: number;
}

export const RIGID_KINDS = {
  looseBoard: { is: 'dynamic', layer: 'debris', matter: 'board' },
  emptyBoat: { is: 'dynamic', layer: 'craft', matter: 'hull' },
  rowedBoat: { is: 'dynamic', layer: 'craft', matter: 'hull', waits: 'rowboat.ts', turn: 5 },
  oar: { is: 'jointed', layer: 'part', matter: 'oar' },
  limpBody: { is: 'jointed', layer: 'limb', matter: 'flesh' },
  walkingBody: { is: 'kinematic', layer: 'being', matter: 'flesh', waits: 'walker.ts', turn: 6 },
  divingBody: { is: 'dynamic', layer: 'being', matter: 'flesh', waits: 'free-fall.ts', turn: 6 },
  fallenOak: { is: 'dynamic', layer: 'bulk', matter: 'bark' },
  wreckPiece: { is: 'kinematic', layer: 'bulk', matter: 'metal' },
  thrownStone: { is: 'told' },
  giant: { is: 'kinematic', layer: 'being', matter: 'flesh', waits: 'giants.ts', turn: 6 },
  greatShip: { is: 'kinematic', layer: 'craft', matter: 'metal', waits: 'spaceflight.ts', turn: 6 },
  building: { is: 'static', layer: 'built', matter: 'stone', waits: 'walls.ts', turn: 6 },
  hangingBridge: { is: 'kinematic', layer: 'built', matter: 'board', waits: 'timbers.ts', turn: 6 },
  planet: { is: 'land' },
  cave: { is: 'land' },
  sownRock: { is: 'land' },
  standingTree: { is: 'land' },
} as const satisfies Readonly<Record<string, RigidKind>>;

export interface Embodied {
  readonly enter: (rigid: RigidBodies) => void;
}

export interface Being {
  readonly at: Vec3;
  readonly isLimp: boolean;
}

export interface Company extends Embodied {
  readonly act: (being: Being, seconds: number) => void;
  readonly follow: (step: RigidStep) => void;
  readonly heavies: HeavyThings;
}

export interface RigidBodies extends Omit<RigidWorld<RigidLayer>, 'step'> {
  readonly step: (ground: Ground, seconds: number) => RigidStep;
  readonly keep: () => Restore;
}

const NOWHERE_YET: Ground = { under: () => ({ radius: -Infinity }) };

export const landOf = (ground: Ground): Land => (ground.isSolid ? landOfSolid(solidIn(ground)) : landOfFloor((at) => ground.under(normalize(at)).radius));

export function createRigidBodies(): RigidBodies {
  const { land, follow } = createShiftingLand();
  let ground = NOWHERE_YET;
  const world = createRigidWorld<RigidLayer>({
    pullAt: (at) => scale(normalize(at), -gravityOf(ground, at)),
    land,
    meets: (one, other) => RIGID_LAYERS[one].includes(other),
  });
  return {
    ...world,
    step: (here, seconds) => {
      if (here !== ground) follow(landOf(here));
      ground = here;
      return world.step(seconds);
    },
  };
}
