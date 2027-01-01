/** @central A turn that is shared by every joint that can help. Joints are listed from the tip to the root, as head, neck, chest, hips. The tip turns first; as it nears the end of its range it gives ever more of the turn to the next joint, and so on down to the root, and no joint goes past its lock. What not even all of them can reach is `left`, and the feet have to step round for it. Every joint is a spring of its own, so a heavy root follows late, and the tip makes up for it meanwhile and gives way again as the root arrives. `turnsOf` is how far each joint bends, and `carriedTurns` how far each part has turned in all, with everything that carries it. */
import { cushioned } from '../../math/cushion.ts';
import { sprungTo, type Springiness, type Sprung } from './springs.ts';

export interface Hinge extends Springiness {
  readonly least: number;
  readonly most: number;
}

export interface SharedTurn {
  readonly turns: readonly number[];
  readonly left: number;
}

export interface TurnChain {
  readonly joints: readonly Sprung<number>[];
  readonly left: number;
}

const TURN = 2 * Math.PI;
const within = (value: number, { least, most }: Hinge): number => Math.max(least, Math.min(most, value));
const sumOf = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0);

export const restingChain = (hinges: readonly Hinge[]): TurnChain => ({ joints: hinges.map(() => ({ value: 0, speed: 0 })), left: 0 });

export const turnsOf = ({ joints }: TurnChain): readonly number[] => joints.map(({ value }) => value);

export const carriedTurns = (chain: TurnChain): readonly number[] => turnsOf(chain).map((_, index, turns) => sumOf(turns.slice(index)));

export const wholeTurn = (chain: TurnChain): number => sumOf(turnsOf(chain));

export const nearestTurn = (wish: number, turned: number): number => wish + TURN * Math.round((turned - wish) / TURN);

export function sharedTurn(wish: number, hinges: readonly Hinge[]): SharedTurn {
  let left = wish;
  const turns = hinges.map(({ least, most }) => {
    const room = left < 0 ? -least : most;
    const taken = cushioned(left, room, room);
    left -= taken;
    return taken;
  });
  return { turns, left };
}

function locked({ value, speed }: Sprung<number>, hinge: Hinge): Sprung<number> {
  const held = within(value, hinge);
  return held === value ? { value, speed } : { value: held, speed: 0 };
}

export function steppedChain({ joints }: TurnChain, hinges: readonly Hinge[], wish: number, seconds: number): TurnChain {
  const { turns: goals, left } = sharedTurn(wish, hinges);
  const moved = (index: number, goal: number): Sprung<number> => locked(sprungTo(joints[index]!, goal, hinges[index]!, seconds), hinges[index]!);
  const helpers = goals.slice(1).map((goal, index) => moved(index + 1, goal));
  const late = sumOf(goals.slice(1)) - sumOf(helpers.map(({ value }) => value));
  return { joints: [moved(0, within(goals[0]! + late, hinges[0]!)), ...helpers], left };
}
