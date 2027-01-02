/** @central Which body the being wears, and everything the screen shows of it. The simulation moves one skeleton and knows nothing of this; what it gives is laid onto the worn body here, before anything is drawn. While the being hangs from an edge or flies, its hands carry it and its feet are free, and `step` eases from one to the other. Whatever rides on the body, the staff on the back, the book and the board at the hips, moves with it. What the being wears over the body (engine/body/garments.ts) is kept here too: `put` puts a garment on or takes it off, and `outfit` is what it wears now. */
import { BODIES, type BodyName, type BodyPose, createWardrobe, FIRST_BODY, type Garment, hangsNow, type HandsPose, laidOn, type Outfit, outfitWith, STATURE, UNDRESSED } from '../engine/body/index.ts';
import type { FigureShape, FrameView } from '../engine/gpu/index.ts';
import { add, normalize, scale, sub, type Vec3 } from '../engine/math/index.ts';
import type { Simulation } from '../engine/physics/index.ts';
import { BOARD_ROW, GLIDER_ROW, HELD_BOOK_ROW, OPEN_SPACE } from '../engine/world/index.ts';
import { POINT_OF_VIEW } from './point-of-view.ts';

export type Wearer = Pick<Simulation, 'body' | 'hands' | 'headTurn' | 'chestSwell'>;
export type Climber = Pick<Simulation, 'walker' | 'gliding' | 'falling'>;

export interface WornBody {
  readonly name: () => BodyName;
  readonly outfit: () => Outfit;
  readonly put: (garment: Garment, isOn: boolean) => void;
  readonly wear: (name: BodyName) => void;
  readonly dress: (shape: Pick<FigureShape, 'wear'>) => void;
  readonly step: (being: Climber, seconds: number) => void;
  readonly fitted: (being: Pick<Wearer, 'body' | 'hands'>) => BodyPose;
  readonly bones: (body: BodyPose, being: Pick<Wearer, 'headTurn' | 'chestSwell'>, hands?: HandsPose) => Float32Array;
  readonly eyesOver: (feet: Vec3) => Vec3;
  readonly onItsBack: (staff: Float32Array, being: Simulation) => Float32Array;
  readonly atItsHip: (book: Float32Array, being: Simulation) => Float32Array;
  readonly onItsBelt: (board: Float32Array, being: Simulation) => Float32Array;
}

export const OWN = -1;

export const dressedBeing = ({ name, outfit }: Pick<WornBody, 'name' | 'outfit'>, pose: BodyPose, bones: Float32Array): FrameView['dressed'] => (outfit().size > 0 ? [{ bones, pose, body: name(), outfit: outfit(), clip: OPEN_SPACE, who: OWN, isOwn: true }] : []);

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
  let outfit = UNDRESSED;
  const fitted: WornBody['fitted'] = (being) => laidOn(wardrobe[worn], being.body(), being.hands(), hangs);
  const shiftOf = (being: Wearer, joint: 'neck' | 'pelvis', share: number): Vec3 => scale(sub(fitted(being)[joint], being.body()[joint]), share);
  return {
    name: () => worn,
    outfit: () => outfit,
    put: (garment, isOn) => {
      outfit = outfitWith(outfit, garment, isOn);
    },
    wear: (name) => {
      worn = name;
      dressed?.wear(name);
    },
    dress: (shape) => {
      dressed = shape;
      shape.wear(worn);
    },
    step: ({ walker, gliding, falling }, seconds) => {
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
    onItsBelt: (board, being) => (['riding', 'away'].includes(being.boarding.stage()) ? board : moved(board, BOARD_ROW.at, shiftOf(being, 'pelvis', stowedShare(being.boarding.carried())))),
  };
}
