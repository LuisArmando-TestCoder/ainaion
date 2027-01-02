/** @central The stones a great bridge is put together from, as shapes and nothing else. A bridge is one list of parts, and everybody reads that same list: the mesh draws it and the feet are stopped by it, so nothing that can be seen can be walked through. `spansOf` answers what the feet ask, like a column of blocks: between which heights is there stone over this one spot. Lengths are metres in the space of the bridge: ahead along it, up, and aside. A prism with a `bore` is a band: that share of its plan is left open. An angle turns from ahead toward aside. */
export type Stone = 'ashlar' | 'bossed' | 'dressed' | 'paving' | 'slate' | 'banner' | 'gold' | 'iron' | 'pane';
export type Seen = 'whole' | 'detail' | 'fine' | 'inside';
export type Flat = readonly [front: number, side: number];
export type Spot = readonly [front: number, height: number, side: number];

export interface Span {
  readonly low: number;
  readonly top: number;
}

interface Laid {
  readonly stone: Stone;
  readonly seen: Seen;
  readonly tower?: number;
  readonly isSoft?: boolean;
}

export interface Prism extends Laid {
  readonly shape: 'prism';
  readonly at: Spot;
  readonly plan: readonly Flat[];
  readonly tall: number;
  readonly grows: readonly [bottom: number, top: number];
  readonly slope: number;
  readonly bevel: number;
  readonly isRound: boolean;
  readonly showsUnder: boolean;
  readonly showsTop: boolean;
  readonly bore: number;
}

export interface Arch extends Laid {
  readonly shape: 'arch';
  readonly at: Spot;
  readonly runs: 'ahead' | 'aside';
  readonly opens: number;
  readonly crown: number;
  readonly wide: number;
  readonly half: number;
  readonly topAt: (along: number) => number;
  readonly voussoirs: number;
}

export interface Opening {
  readonly angle: number;
  readonly low: number;
  readonly tall: number;
  readonly outside: number;
  readonly inside: number;
}

export interface Tube extends Laid {
  readonly shape: 'tube';
  readonly at: Flat;
  readonly low: number;
  readonly tall: number;
  readonly outer: readonly [bottom: number, top: number];
  readonly inner: number;
  readonly openings: readonly Opening[];
  readonly sides: number;
}

export interface Stair extends Laid {
  readonly shape: 'stair';
  readonly at: Flat;
  readonly low: number;
  readonly inner: number;
  readonly outer: number;
  readonly from: number;
  readonly steps: number;
  readonly perTurn: number;
  readonly rise: number;
  readonly thick: number;
}

export interface Floor extends Laid {
  readonly shape: 'floor';
  readonly at: Flat;
  readonly top: number;
  readonly thick: number;
  readonly outer: number;
  readonly over?: number;
  readonly gap?: { readonly from: number; readonly sweep: number; readonly inner: number; readonly outer: number };
}

export type Part = Prism | Arch | Tube | Stair | Floor;

export const FULL_TURN = 2 * Math.PI;
export const turnFrom = (from: number, to: number): number => (((to - from) % FULL_TURN) + FULL_TURN) % FULL_TURN;
export const turnBetween = (one: number, other: number): number => Math.abs(turnFrom(one - Math.PI, other) - Math.PI);

export const rectangle = (front: number, side: number): readonly Flat[] => [[front, side], [-front, side], [-front, -side], [front, -side]];
export const roundPlan = (radius: number, sides: number): readonly Flat[] => Array.from({ length: sides }, (_, index): Flat => {
  const angle = (index / sides) * FULL_TURN;
  return [Math.cos(angle) * radius, Math.sin(angle) * radius];
});
export const turned = (plan: readonly Flat[], angle: number): readonly Flat[] => plan.map(([x, z]): Flat => [x * Math.cos(angle) - z * Math.sin(angle), x * Math.sin(angle) + z * Math.cos(angle)]);

type PrismWish = Pick<Prism, 'at' | 'plan' | 'tall' | 'stone' | 'seen'> & Partial<Prism>;
export const prism = (wish: PrismWish): Prism => ({ shape: 'prism', grows: [1, 1], slope: 0, bevel: 0, isRound: false, showsUnder: false, showsTop: true, bore: 0, ...wish });

export function archHeight({ opens, crown }: Pick<Arch, 'opens' | 'crown'>, along: number): number {
  return crown * Math.sqrt(Math.max(0, 1 - (along / opens) ** 2));
}

export function openingTop({ low, tall }: Opening, half: number, away: number): number {
  const rise = Math.min(half, tall * 0.4);
  return low + tall - rise + rise * Math.sqrt(Math.max(0, 1 - (away / half) ** 2));
}

export function openingHalf({ outside, inside }: Opening, { inner, outer }: Pick<Tube, 'inner' | 'outer'>, radius: number): number {
  const share = Math.min(1, Math.max(0, (radius - inner) / (Math.max(...outer) - inner)));
  return inside + (outside - inside) * share;
}

function gaugeOf(plan: readonly Flat[], x: number, z: number): number {
  return plan.reduce((most, [ax, az], index) => {
    const [bx, bz] = plan[(index + 1) % plan.length]!;
    const [nx, nz] = [bz - az, ax - bx];
    return Math.max(most, (x * nx + z * nz) / (ax * nx + az * nz));
  }, 0);
}

function prismSpans({ at, plan, tall, grows: [bottom, top], slope, bore }: Prism, x: number, z: number): readonly Span[] {
  const gauge = gaugeOf(plan, x - at[0], z - at[2]);
  if (gauge > Math.max(bottom, top) || gauge < bore) return [];
  const low = at[1] + slope * (x - at[0]);
  if (gauge <= Math.min(bottom, top)) return [{ low, top: low + tall }];
  const turns = low + (tall * (bottom - gauge)) / (bottom - top);
  return bottom > top ? [{ low, top: turns }] : [{ low: turns, top: low + tall }];
}

function archSpans(arch: Arch, x: number, z: number): readonly Span[] {
  const { at, runs, opens, wide, half, topAt } = arch;
  const [along, across] = runs === 'ahead' ? [x - at[0], z - at[2]] : [z - at[2], x - at[0]];
  if (Math.abs(across) > half || Math.abs(along) > wide) return [];
  return [{ low: at[1] + (Math.abs(along) < opens ? archHeight(arch, along) : 0), top: topAt(along) }];
}

function tubeSpans(tube: Tube, x: number, z: number): readonly Span[] {
  const { at, low, tall, outer: [wide, narrow], inner, openings } = tube;
  const [dx, dz] = [x - at[0], z - at[1]];
  const radius = Math.hypot(dx, dz);
  if (radius < inner || radius > Math.max(wide, narrow)) return [];
  const whole = prismSpans(prism({ at: [0, low, 0], plan: rectangle(1, 1), tall, grows: [wide, narrow], stone: 'ashlar', seen: 'whole' }), radius, 0)[0];
  if (!whole) return [];
  const angle = Math.atan2(dz, dx);
  return openings.reduce<readonly Span[]>((spans, opening) => {
    const away = turnBetween(angle, opening.angle) * radius;
    const half = openingHalf(opening, tube, radius);
    if (away >= half) return spans;
    const head = openingTop(opening, half, away);
    return spans.flatMap((span) => [{ low: span.low, top: Math.min(span.top, opening.low) }, { low: Math.max(span.low, head), top: span.top }].filter((left) => left.top - left.low > 1e-3));
  }, [whole]);
}

function stairSpans({ at, low, inner, outer, from, steps, perTurn, rise, thick }: Stair, x: number, z: number): readonly Span[] {
  const [dx, dz] = [x - at[0], z - at[1]];
  const radius = Math.hypot(dx, dz);
  if (radius < inner || radius > outer) return [];
  const first = Math.floor((turnFrom(from, Math.atan2(dz, dx)) / FULL_TURN) * perTurn);
  return Array.from({ length: Math.max(0, Math.ceil((steps - first) / perTurn)) }, (_, turn): Span => {
    const top = low + (first + turn * perTurn + 1) * rise;
    return { low: Math.max(low, top - thick), top };
  });
}

function floorSpans({ at, top, thick, outer, gap }: Floor, x: number, z: number): readonly Span[] {
  const [dx, dz] = [x - at[0], z - at[1]];
  const radius = Math.hypot(dx, dz);
  if (radius > outer) return [];
  if (gap && radius > gap.inner && radius < gap.outer && turnFrom(gap.from, Math.atan2(dz, dx)) < gap.sweep) return [];
  return [{ low: top - thick, top }];
}

export function spansOf(part: Part, x: number, z: number): readonly Span[] {
  switch (part.shape) {
    case 'prism': return prismSpans(part, x, z);
    case 'arch': return archSpans(part, x, z);
    case 'tube': return tubeSpans(part, x, z);
    case 'stair': return stairSpans(part, x, z);
    case 'floor': return floorSpans(part, x, z);
  }
}

export type Reach = readonly [x0: number, x1: number, z0: number, z1: number];

export function reachOf(part: Part): Reach {
  if (part.shape === 'prism') {
    const most = Math.max(...part.grows);
    const [xs, zs] = [part.plan.map(([x]) => x * most), part.plan.map(([, z]) => z * most)];
    return [part.at[0] + Math.min(...xs), part.at[0] + Math.max(...xs), part.at[2] + Math.min(...zs), part.at[2] + Math.max(...zs)];
  }
  if (part.shape === 'arch') {
    const [x, z] = part.runs === 'ahead' ? [part.wide, part.half] : [part.half, part.wide];
    return [part.at[0] - x, part.at[0] + x, part.at[2] - z, part.at[2] + z];
  }
  const radius = part.shape === 'tube' ? Math.max(...part.outer) : part.outer;
  return [part.at[0] - radius, part.at[0] + radius, part.at[1] - radius, part.at[1] + radius];
}
