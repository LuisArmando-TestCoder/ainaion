/** @central Which body the being wears, and everything the screen shows of it. The simulation moves one skeleton and knows nothing of this; what it gives is laid onto the worn body here, before anything is drawn. While the being hangs from an edge or flies, its hands carry it and its feet are free, and `step` eases from one to the other. On the paper of the white room the body is ink, and `ink` says how much of it is left once it has stepped into the world. Whatever rides on the body, the staff on the back, the book and the board at the hips, moves with it. */
import { BODIES, type BodyName, type BodyPose, createWardrobe, FIRST_BODY, hangsNow, type HandsPose, laidOn, STATURE } from '../engine/body/index.ts';
import type { FigureShape } from '../engine/gpu/index.ts';
import { add, normalize, scale, sub, type Vec3 } from '../engine/math/index.ts';
import type { Simulation } from '../engine/physics/index.ts';
import { BOARD_ROW, GLIDER_ROW, HELD_BOOK_ROW } from '../engine/world/index.ts';
import { POINT_OF_VIEW } from './point-of-view.ts';

export const INK_DRIES = { seconds: 0.9 } as const;

export type Wearer = Pick<Simulation, 'body' | 'hands' | 'headTurn' | 'chestSwell'>;
export type Climber = Pick<Simulation, 'walker' | 'gliding' | 'falling'>;

export interface WornBody {
  readonly name: () => BodyName;
  readonly wear: (name: BodyName) => void;
  readonly dress: (shape: Pick<FigureShape, 'wear'>) => void;
  readonly step: (being: Climber, seconds: number, isOnPaper?: boolean) => void;
  readonly ink: () => number;
  readonly fitted: (being: Pick<Wearer, 'body' | 'hands'>) => BodyPose;
  readonly bones: (body: BodyPose, being: Pick<Wearer, 'headTurn' | 'chestSwell'>, hands?: HandsPose) => Float32Array;
  readonly eyesOver: (feet: Vec3) => Vec3;
  readonly onItsBack: (staff: Float32Array, being: Simulation) => Float32Array;
  readonly atItsHip: (book: Float32Array, being: Simulation) => Float32Array;
  readonly onItsBelt: (board: Float32Array, being: Simulation) => Float32Array;
}

const eyesLower = (name: BodyName): number => POINT_OF_VIEW.eyeHeight * (1 - BODIES[name].stature / STATURE);

function moved(row: Float32Array, at: number, by: Vec3): Float32Array {
  by.forEach((value, axis) => (row[at + axis]! += value));
  return row;
}

const stowedShare = (carried: number): number => Math.max(0, 1 - carried);

export function createWornBody(): WornBody {
  const wardrobe = createWardrobe();
  let worn = FIRST_BODY;
  let dressed: Pick<FigureShape, 'wear'> | undefined;
  let hangs = 0;
  let ink = 0;
  const fitted: WornBody['fitted'] = (being) => laidOn(wardrobe[worn], being.body(), being.hands(), hangs);
  const shiftOf = (being: Wearer, joint: 'neck' | 'pelvis', share: number): Vec3 => scale(sub(fitted(being)[joint], being.body()[joint]), share);
  return {
    name: () => worn,
    wear: (name) => {
      worn = name;
      dressed?.wear(name);
    },
    dress: (shape) => {
      dressed = shape;
      shape.wear(worn);
    },
    ink: () => ink,
    step: ({ walker, gliding, falling }, seconds, isOnPaper = false) => {
      ink = isOnPaper ? 1 : Math.max(0, ink - seconds / INK_DRIES.seconds);
      hangs = hangsNow(hangs, walker().hold !== null || gliding.isFlying() || falling.isFalling(), seconds);
    },
    fitted,
    bones: (body, being, hands) => wardrobe[worn].skinning.boneDualQuaternions(body, being.headTurn(), being.chestSwell(), hands && wardrobe[worn].fitHands(hands)),
    eyesOver: (feet) => add(feet, scale(normalize(feet), -eyesLower(worn))),
    onItsBack: (staff, being) => {
      const { stage, carried } = being.gliding;
      const isWorn = stage() !== 'none' && stage() !== 'waiting' && stage() !== 'taking';
      return isWorn ? moved(staff, GLIDER_ROW.at, shiftOf(being, 'neck', stowedShare(carried()))) : staff;
    },
    atItsHip: (book, being) => {
      const { stage, carried } = being.book;
      return stage() === 'taking' ? book : moved(book, HELD_BOOK_ROW.at, shiftOf(being, 'pelvis', stowedShare(carried())));
    },
    onItsBelt: (board, being) => (being.boarding.isRiding() ? board : moved(board, BOARD_ROW.at, shiftOf(being, 'pelvis', stowedShare(being.boarding.carried())))),
  };
}
