/** @central One place where two bodies press on each other, or a body presses on the land. It holds them apart along one row and rubs along two others, never harder than friction allows for how hard it presses. A contact is known by its `key`, so it goes on in the next step with the push it had, which is what lets a pile stand still. It begins before the two really touch: a gap may close within the step but no farther, so nothing fast passes through anything. */
import { add, anyPerpendicular, cross, dot, length, normalize, scale, sub, tangentPart, type Vec3 } from '../../math/vec3.ts';
import { type Body, type BodyId, speedAt } from './body.ts';
import { aimAlong, type Heavy, keepApart, mendAs, newRow, pushAgain, RIGID_ROW, type Row, type Softness, solveRow, speedAlong, wayOf } from './row.ts';
import { NO_TENSOR } from './tensor.ts';

export interface Pressing {
  readonly feature: number;
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly gap: number;
  readonly friction?: number;
}

export interface Contact {
  readonly key: string;
  readonly pair: string;
  readonly press: Row;
  readonly slides: readonly [Row, Row];
  one: Body | null;
  other: Body;
  at: Vec3;
  normal: Vec3;
  gap: number;
  sank: number;
  meets: number;
  friction: number;
  bounce: number;
  total: number;
  isNew: boolean;
}

export interface Impact {
  readonly one: BodyId | null;
  readonly other: BodyId;
  readonly at: Vec3;
  readonly normal: Vec3;
  readonly speed: number;
  readonly impulse: number;
}

export const LAND_SLOT: Heavy = { slot: 0, lightness: 0, ease: NO_TENSOR };
const NOWHERE: Vec3 = [0, 0, 0];
const SLIPS_FROM = 0.01;

export const newContact = (key: string, pair: string, other: Body): Contact => ({ key, pair, press: newRow(), slides: [newRow(), newRow()], one: null, other, at: NOWHERE, normal: NOWHERE, gap: 0, sank: 0, meets: 0, friction: 0, bounce: 0, total: 0, isNew: true });

const slipOf = (one: Body | null, other: Body, at: Vec3): Vec3 => sub(speedAt(other, at), one ? speedAt(one, at) : NOWHERE);

export function noteContact(contact: Contact, one: Body | null, other: Body, { at, normal, gap, friction = other.matter.friction }: Pressing): void {
  Object.assign(contact, {
    one, other, at, normal, gap,
    sank: 0,
    total: 0,
    meets: -dot(slipOf(one, other, at), normal),
    isNew: contact.press.pushed === 0,
    friction: one ? Math.sqrt(one.matter.friction * other.matter.friction) : friction,
    bounce: Math.max(one?.matter.bounce ?? 0, other.matter.bounce),
  });
}

export function aimContact({ one, other, at, normal, press, slides }: Contact): void {
  const [heavy, armOne, armOther] = [one ?? LAND_SLOT, one ? sub(at, one.at) : NOWHERE, sub(at, other.at)];
  const sideways = tangentPart(slipOf(one, other, at), normal);
  const along = length(sideways) > SLIPS_FROM ? normalize(sideways) : anyPerpendicular(normal);
  const rubbed = slides.map((row) => scale(wayOf(row), row.pushed)).reduce(add);
  aimAlong(press, heavy, other, normal, armOne, armOther);
  press.least = 0;
  [along, cross(normal, along)].forEach((way, index) => {
    const row = slides[index]!;
    aimAlong(row, heavy, other, way, armOne, armOther);
    mendAs(row, 0, RIGID_ROW);
    row.pushed = dot(rubbed, way);
  });
}

export function beginContact(contact: Contact, soft: Softness, sinks: number, quickest: number, seconds: number, speeds: Float64Array): void {
  const gap = contact.gap + contact.sank;
  keepApart(contact.press, gap > 0 ? gap : Math.min(0, gap + sinks), soft, quickest, seconds);
  pushAgain(contact.press, speeds);
  contact.slides.forEach((row) => pushAgain(row, speeds));
}

export function solveContact({ press, slides, friction }: Contact, speeds: Float64Array, isMending: boolean): void {
  const most = friction * press.pushed;
  slides.forEach((row) => {
    [row.least, row.most] = [-most, most];
    solveRow(row, speeds, isMending);
  });
  solveRow(press, speeds, isMending);
}

export function followContact(contact: Contact, speeds: Float64Array, seconds: number): void {
  contact.sank += speedAlong(contact.press, speeds) * seconds;
  contact.total += contact.press.pushed;
}

export function bounceBack({ press, meets, bounce, total }: Contact, slowest: number, speeds: Float64Array): void {
  if (bounce === 0 || meets < slowest || total === 0) return;
  [press.mends, press.stiff, press.eases, press.isAlwaysSoft] = [-bounce * meets, 1, 0, true];
  solveRow(press, speeds, true);
}

export const impactOf = ({ one, other, at, normal, meets, total }: Contact): Impact => ({ one: one?.id ?? null, other: other.id, at, normal, speed: meets, impulse: total });
