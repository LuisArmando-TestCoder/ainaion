/** @central Every posture on the hoverboard, in the board's own frame with y up from the deck and z to the nose. All of them are the stance of the heel slide in anim/sliding.ts, so the feet, the lean along the push and the hand that comes down in a hard turn are the same; RIDING_STYLES only says how deep the legs fold, what the trunk adds and where the arms go. `styleOf` mixes the styles by what the ride feels: gathering speed, racing, carving, sliding, gathering a leap, hanging in the air or falling to a landing. A grab is a style with a hand on a named place of the plank, reached by the arm itself, so it holds the real edge. */
import { LIMB, sideSign, type BodyPose, type Side } from '../body/anatomy.ts';
import { elbowAim, enforceWithTurningHips, type MutablePose } from '../body/joint-limits.ts';
import { solveTwoBone } from '../body/two-bone.ts';
import { smoothstep } from '../math/smoothstep.ts';
import { add, distanceBetween, length, mix, normalize, scale, sub, type Vec3 } from '../math/vec3.ts';
import type { ArmSwing } from './leaping.ts';
import type { AboutEach } from '../mappings/rigging/index.ts';
import type { FootGesture, Gesture } from './trick-gestures.ts';
import { type Wound, woundUp } from './wound-body.ts';
import { feetInTheSlide, slidden, slidingYaw, type SlideStyle } from './sliding.ts';

interface RidingStyle {
  readonly sinks: number;
  readonly leans: number;
  readonly twists: number;
  readonly tilts: number;
  readonly across: number;
  readonly lead: ArmSwing;
  readonly rear: ArmSwing;
}

const style = (sinks: number, leans: number, twists: number, tilts: number, across: number, lead: readonly [number, number, number], rear: readonly [number, number, number]): RidingStyle => ({
  sinks, leans, twists, tilts, across,
  lead: { swing: lead[0], bend: lead[1], aside: lead[2] },
  rear: { swing: rear[0], bend: rear[1], aside: rear[2] },
});

export const RIDING_STYLES = {
  easy: style(-0.09, -0.24, 0.1, 0, 0.3, [0.22, 0.45, 0.42], [-0.1, 0.55, 0.5]),
  racing: style(0.1, -0.04, 0.2, 0, 0.12, [0.1, 0.5, 0.35], [-0.85, 0.2, 0.3]),
  carving: style(0.05, 0.02, 0.15, 0, 0.3, [0.35, 0.3, 1.0], [-0.3, 0.4, 1.15]),
  sliding: style(0.1, 0.04, -0.3, 0, 0.55, [0.5, 0.35, 1.25], [-0.45, 0.5, 1.0]),
  braking: style(0.06, -0.1, -0.1, 0, 0.9, [0.4, 0.4, 0.95], [-0.2, 0.5, 1.05]),
  gathering: style(0.17, 0.34, 0.1, 0, 0.35, [-0.55, 0.35, 0.3], [-0.75, 0.3, 0.35]),
  floating: style(0.06, 0.08, 0.05, 0, 0.4, [0.3, 0.45, 1.3], [-0.2, 0.55, 1.4]),
  spinning: style(0.04, 0.04, 0, 0, 0.4, [0.15, 2, -0.1], [0.15, 2, -0.1]),
  folded: style(0.24, 0.62, 0, 0, 0.4, [0.75, 0.9, 0.2], [0.7, 0.9, 0.2]),
  alighting: style(-0.04, 0.02, 0, 0, 0.35, [0.25, 0.35, 0.95], [-0.15, 0.4, 1.0]),
  prow: style(0.32, 0.49, 0.04, 0, 0.35, [0.6, 0.1, 0.35], [-0.5, 0.3, 1.5]),
  stern: style(0.32, 0.4, 0.14, 0.41, 0.35, [0.7, 0.3, 1.45], [0.4, 0.1, 0.3]),
  toeward: style(0.27, 0.64, 0, 0, 0.4, [0.3, 0.35, 1.6], [0.7, 0.1, 0.1]),
  heelward: style(0.32, 0.09, -0.01, -0.06, 0.4, [-0.3, 0.2, 0.35], [0.4, 0.3, 1.6]),
  crossed: style(0.32, 0.63, 0.24, 0, 0.4, [-0.4, 0.3, 1.35], [0.9, 0.15, 0.05]),
  weddle: style(0.36, 0.02, -0.43, 0.01, 0.6, [1.41, 1.3, -0.27], [-0.4, 0.3, 1.4]),
  spread: style(-0.1, -0.3, 0, 0, 0.3, [0.1, 0.05, 1.55], [0.1, 0.05, 1.55]),
} as const satisfies Record<string, RidingStyle>;

export type RidingStyleName = keyof typeof RIDING_STYLES;

export const GRABS = {
  prow: { hand: 'lead', at: [0, 0.7] },
  stern: { hand: 'rear', at: [0, -0.7] },
  toeward: { hand: 'rear', at: [0.95, 0] },
  heelward: { hand: 'lead', at: [-0.95, 0.116] },
  crossed: { hand: 'rear', at: [0.95, 0.62] },
  weddle: { hand: 'lead', at: [0.95, 0.3] },
} as const;

export type GrabName = keyof typeof GRABS;
export type TrickName = GrabName | 'spread' | 'folded';

export const RIDING_POSES = {
  races: [0.25, 0.8],
  handFrom: 0.03,
  groundStarts: 0.2,
  leansPerLean: 0.72,
  mostAside: 0.72,
  pulled: { body: 0.3, ahead: 0.45, aside: 0.2, sinks: 0.04, kneesIn: 1.4 },
  pressed: { torso: 0.5, sinks: 0.07, kneesIn: 1.4 },
  kneesApart: -0.5,
  most: { torso: 0.65, kneesIn: 0.5 },
  wobble: { tilts: 0.3, arms: 0.5, perSecond: 13 },
} as const;

export interface Plank {
  readonly topAt: (across: number, along: number) => number;
  readonly onItsSkin: (at: Vec3) => Vec3;
  readonly long: number;
  readonly wide: number;
}

export interface Pull {
  readonly left: number;
  readonly ahead: number;
}

export interface RideFeel {
  readonly plank: Plank;
  readonly lead: Side;
  readonly pace: number;
  readonly lean: number;
  readonly sliding: number;
  readonly crouch: number;
  readonly aloft: number;
  readonly falling: number;
  readonly spinning: number;
  readonly braking: number;
  readonly pull: Pull;
  readonly pressed: number;
  readonly clearance: number;
  readonly wobble: number;
  readonly seconds: number;
  readonly trick: TrickName | null;
  readonly tricking: number;
  readonly folds: number;
  readonly windings?: AboutEach<readonly number[]>;
  readonly gesture?: Gesture | null;
  readonly sways?: Vec3;
  readonly alsoGrabs: GrabName | null;
  readonly busy: Readonly<Record<Side, boolean>>;
}

const NOT_ASIDE: Vec3 = [0, 0, 0];
const NO_WINDINGS: AboutEach<readonly number[]> = [[], [], []];
const OTHER: Readonly<Record<Side, Side>> = { L: 'R', R: 'L' };
const blended = (from: number, to: number, share: number): number => from + (to - from) * share;
const swingBetween = (from: ArmSwing, to: ArmSwing, share: number): ArmSwing => ({ swing: blended(from.swing, to.swing, share), bend: blended(from.bend, to.bend, share), aside: blended(from.aside, to.aside, share) });

function toward(from: RidingStyle, name: RidingStyleName, share: number): RidingStyle {
  if (share <= 0) return from;
  const to = RIDING_STYLES[name];
  return {
    sinks: blended(from.sinks, to.sinks, share),
    leans: blended(from.leans, to.leans, share),
    twists: blended(from.twists, to.twists, share),
    tilts: blended(from.tilts, to.tilts, share),
    across: blended(from.across, to.across, share),
    lead: swingBetween(from.lead, to.lead, share),
    rear: swingBetween(from.rear, to.rear, share),
  };
}

export function styleOf(feel: RideFeel): RidingStyle {
  const grounded = 1 - feel.aloft;
  const steps: readonly (readonly [RidingStyleName, number])[] = [
    ['racing', smoothstep(...RIDING_POSES.races, feel.pace) * grounded],
    ['carving', smoothstep(0.12, 0.5, Math.abs(feel.lean)) * grounded],
    ['braking', feel.braking * grounded],
    ['sliding', feel.sliding * grounded],
    ['gathering', feel.crouch * grounded],
    ['floating', feel.aloft],
    ['spinning', feel.aloft * feel.spinning],
    ['alighting', feel.aloft * feel.falling * (1 - feel.tricking)],
    ['folded', feel.aloft * feel.folds],
    ...(feel.trick ? [[feel.trick, feel.aloft * feel.tricking] as const] : []),
  ];
  return steps.reduce<RidingStyle>((mixedStyle, [name, share]) => toward(mixedStyle, name, share), RIDING_STYLES.easy);
}

function gestured(style: RidingStyle, gesture: Gesture | null | undefined): RidingStyle {
  if (!gesture) return style;
  const { arms, armsBy, sinks, leans } = gesture;
  return { ...style, sinks: style.sinks + sinks, leans: style.leans + leans, lead: swingBetween(style.lead, arms.lead, armsBy), rear: swingBetween(style.rear, arms.rear, armsBy) };
}

function feetMoved({ feet }: Gesture, lead: Side): Readonly<Record<Side, FootGesture>> {
  const sided = ({ by: [toes, up, nose], dips }: FootGesture): FootGesture => ({ by: [-sideSign(lead) * toes, up, nose], dips });
  return { [lead]: sided(feet.lead), [OTHER[lead]]: sided(feet.rear) } as Record<Side, FootGesture>;
}

const layingOn = (at: Vec3): Vec3 => normalize([at[0] === 0 ? 0 : -Math.sign(at[0]) * 0.5, -1, at[0] === 0 ? -Math.sign(at[2]) * 0.5 : 0]);
const wristOnTheEdge = (at: Vec3): Vec3 => sub(at, scale(layingOn(at), LIMB.hand));

function onTheEdge(pose: BodyPose, side: Side, at: Vec3, share: number): BodyPose {
  const [shoulder, wrist] = [pose[`shoulder${side}`], pose[`wrist${side}`]];
  const isFar = smoothstep(0, LIMB.hand / 2, distanceBetween(shoulder, wristOnTheEdge(at)) - LIMB.upperArm - LIMB.forearm);
  const lays = normalize(mix(layingOn(at), normalize(sub(at, shoulder)), isFar));
  const goal = sub(at, scale(lays, LIMB.hand));
  const reached = mix(wrist, goal, share);
  const arm = solveTwoBone(shoulder, reached, LIMB.upperArm, LIMB.forearm, elbowAim(pose, side, sub(reached, shoulder)));
  const hand = scale(normalize(mix(scale(sub(pose[`hand${side}`], wrist), 1 / LIMB.hand), lays, share)), LIMB.hand);
  return { ...pose, [`elbow${side}`]: arm.middle, [`wrist${side}`]: arm.end, [`hand${side}`]: add(arm.end, hand) };
}

export function grabPlace(name: GrabName, lead: Side, { long, wide, onItsSkin }: Plank): { readonly side: Side; readonly at: Vec3 } {
  const { hand, at: [across, along] } = GRABS[name];
  return { side: hand === 'lead' ? lead : OTHER[lead], at: onItsSkin([(-sideSign(lead) * across * wide) / 2, 0, (along * long) / 2]) };
}

const easedWithin = (size: number, most: number): number => (Math.abs(size) > 1e-6 ? (most * Math.tanh(size / most)) / size : 1);

export function ridingPose(feel: RideFeel): BodyPose {
  const mixedStyle = gestured(styleOf(feel), feel.gesture);
  const { kneesApart, leansPerLean, mostAside, most, pressed, pulled, wobble, groundStarts } = RIDING_POSES;
  const shakes = feel.wobble * Math.sin(feel.seconds * wobble.perSecond);
  const aside = Math.max(-mostAside, Math.min(mostAside, -Math.tan(feel.lean * leansPerLean) * (1 - feel.aloft) * (1 - 0.35 * feel.sliding)));
  const tipped = Math.tan(feel.lean);
  const ground = (across: number, along: number): number => {
    const x = across * LIMB.hipHalfWidth;
    return Math.abs(x) < groundStarts ? feel.plank.topAt(x, along) : -feel.clearance + x * tipped;
  };
  const arms = { lead: { ...mixedStyle.lead, aside: mixedStyle.lead.aside + shakes * wobble.arms }, rear: { ...mixedStyle.rear, aside: mixedStyle.rear.aside - shakes * wobble.arms } };
  const edge = Math.max(-1, Math.min(1, -feel.lean * 1.5)) * (1 - feel.aloft);
  const faces = slidingYaw({ lead: feel.lead, dig: mixedStyle.across, edge });
  const pull = Math.hypot(feel.pull.left, feel.pull.ahead);
  const [ahead, left] = [pulled.ahead * feel.pull.ahead, pulled.aside * feel.pull.left];
  const leans = ahead * Math.cos(faces) + left * Math.sin(faces) + pressed.torso * feel.pressed;
  const tilts = left * Math.cos(faces) - ahead * Math.sin(faces);
  const eases = easedWithin(Math.hypot(leans, tilts), most.torso);
  const kneesIn = pulled.kneesIn * pull + pressed.kneesIn * Math.max(0, feel.pressed);
  const shape: SlideStyle = { doHipsTurn: true, kneesIn: kneesApart + (most.kneesIn - kneesApart) * Math.tanh(kneesIn), leans: mixedStyle.leans + leans * eases, twists: mixedStyle.twists * -sideSign(feel.lead), tilts: mixedStyle.tilts * -sideSign(feel.lead) + shakes * wobble.tilts + tilts * eases, arms };
  const motion = { aside, ahead: pulled.body * feel.pull.ahead, edge, dig: mixedStyle.across, lead: feel.lead, sunk: mixedStyle.sinks + pulled.sinks * pull + pressed.sinks * feel.pressed };
  const stood = slidden(motion, ground, shape);
  const held = smoothstep(0.05, 1, feel.tricking) * feel.aloft;
  const wanted = [feel.trick !== null && feel.trick in GRABS ? (feel.trick as GrabName) : null, feel.alsoGrabs].filter((name) => name !== null);
  const grabs = held > 0 ? wanted.map((name) => grabPlace(name, feel.lead, feel.plank)).filter(({ side }) => !feel.busy[side]) : [];
  const feet = feetInTheSlide(motion, ground);
  const asked: Wound = { windings: feel.windings ?? NO_WINDINGS, feet, sways: feel.sways ?? NOT_ASIDE, moved: feel.gesture ? feetMoved(feel.gesture, feel.lead) : undefined, reaches: grabs.map(({ side, at }) => ({ side, at: wristOnTheEdge(at), share: held })) };
  const pose = feel.windings || feel.gesture ? woundUp(stood, asked) : stood;
  if (grabs.length === 0) return pose;
  const reached = { ...grabs.reduce((holding, { side, at }) => onTheEdge(holding, side, at, held), pose) } as MutablePose;
  enforceWithTurningHips(reached);
  return reached;
}

export const handMisses = (pose: BodyPose, name: GrabName, lead: Side, plank: Plank): number => {
  const { side, at } = grabPlace(name, lead, plank);
  return length(sub(pose[`hand${side}`], at));
};
