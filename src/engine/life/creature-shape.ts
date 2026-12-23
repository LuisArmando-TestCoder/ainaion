import { add, cross, mix, normalize, scale, sub, tangentPart, type Vec3 } from '../math/vec3.ts';
import type { Creature } from './creature.ts';
import { legBones, legFrame } from './limb-motor.ts';

export interface Capsule {
  readonly from: Vec3;
  readonly to: Vec3;
  readonly fromRadius: number;
  readonly toRadius: number;
  readonly fromColor: Vec3;
  readonly toColor: Vec3;
  readonly glow?: number;
}

const LOOK_SHARE = 0.6;
const EYE_RADIUS = 0.017;
const EYE_SPACING = 0.55;
const EYE_LIFT = 0.45;
const SNOUT_TAPER = 0.55;
const BAND_EVERY = 3;
const TOE_LENGTH = 0.06;
const TOE_SPLAY = 0.5;

function spineColor(creature: Creature, index: number): Vec3 {
  const { colors } = creature.species;
  return index % BAND_EVERY === BAND_EVERY - 1 ? colors.band : colors.back;
}

function solid(color: Vec3): Pick<Capsule, 'fromColor' | 'toColor'> {
  return { fromColor: color, toColor: color };
}

function headDirection(creature: Creature): Vec3 {
  const [neck, shoulders] = creature.body.spine;
  const along = normalize(sub(neck, shoulders));
  const look = creature.mind.lookAt;
  if (!look) return along;
  const up = normalize(neck);
  const toward = normalize(tangentPart(sub(look, neck), up));
  return normalize(mix(along, toward, LOOK_SHARE));
}

export function creatureCapsules(creature: Creature): Capsule[] {
  const { species, body } = creature;
  const { colors } = species;
  const spine = body.spine.slice(0, -1).map((point, index) => ({
    from: point,
    to: body.spine[index + 1],
    fromRadius: species.spineRadii[index],
    toRadius: species.spineRadii[index + 1],
    fromColor: spineColor(creature, index),
    toColor: spineColor(creature, index + 1),
  }));
  const legs = body.legs.flatMap((leg) => {
    const frame = legFrame(species, body.spine, leg);
    const bones = legBones(species, leg, frame);
    const toe = add(bones.foot, scale(normalize(add(frame.forward, scale(frame.right, leg.side * TOE_SPLAY))), TOE_LENGTH));
    return [
      { from: bones.hip, to: bones.knee, fromRadius: species.legRadius * 1.2, toRadius: species.legRadius, fromColor: colors.back, toColor: colors.back },
      { from: bones.knee, to: bones.foot, fromRadius: species.legRadius, toRadius: species.legRadius * 0.7, fromColor: colors.back, toColor: colors.belly },
      { from: bones.foot, to: toe, fromRadius: species.legRadius * 0.7, toRadius: species.legRadius * 0.35, ...solid(colors.belly) },
    ];
  });
  const neck = body.spine[0];
  const up = normalize(neck);
  const facing = headDirection(creature);
  const snout = add(neck, scale(facing, species.headLength));
  const right = normalize(cross(facing, up));
  const eyeBase = add(add(neck, scale(facing, species.headLength * 0.35)), scale(up, species.headRadius * EYE_LIFT));
  const eyes = [-1, 1].map((side) => {
    const eye = add(eyeBase, scale(right, side * species.headRadius * EYE_SPACING));
    return { from: eye, to: eye, fromRadius: EYE_RADIUS, toRadius: EYE_RADIUS, ...solid(colors.eye) };
  });
  const head = { from: neck, to: snout, fromRadius: species.headRadius, toRadius: species.headRadius * SNOUT_TAPER, ...solid(colors.back) };
  return [...spine, ...legs, head, ...eyes];
}
