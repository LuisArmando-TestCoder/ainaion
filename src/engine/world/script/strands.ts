/** @central The two ways a line of the cave writing can run. A knot is a smooth ribbon, as in Celtic interlace; a weave is a ribbon that only goes along and up, as a thread does on a Navajo loom, so its slopes are stairs. Wherever two ribbons cross, one passes over and the next time under, worked out here from the lines themselves. A gem is a weaver's diamond. */
export type PaintPoint = readonly [x: number, y: number];

export interface Strand {
  readonly kind: 'knot' | 'weave';
  readonly points: readonly PaintPoint[];
  readonly half: number;
}

export interface Gem {
  readonly at: PaintPoint;
  readonly radius: number;
}

export interface Drawing {
  readonly width: number;
  readonly strands: readonly Strand[];
  readonly gems: readonly Gem[];
}

export interface Overpass {
  readonly over: number;
  readonly under: number;
  readonly along: number;
  readonly beneath: number;
  readonly at: PaintPoint;
}

export const RIBBON = { half: 0.07, thin: 0.042, curveSteps: 7, bridge: 0.17 } as const;

const apart = (a: PaintPoint, b: PaintPoint): number => Math.hypot(b[0] - a[0], b[1] - a[1]);

function curvedBetween(before: PaintPoint, from: PaintPoint, to: PaintPoint, after: PaintPoint, share: number): PaintPoint {
  const along = (axis: 0 | 1): number => {
    const [a, b, c, d] = [before[axis], from[axis], to[axis], after[axis]];
    return 0.5 * (2 * b + (c - a) * share + (2 * a - 5 * b + 4 * c - d) * share ** 2 + (3 * b - a - 3 * c + d) * share ** 3);
  };
  return [along(0), along(1)];
}

export function knot(through: readonly PaintPoint[], half: number = RIBBON.half): Strand {
  const last = through.length - 1;
  const isClosed = apart(through[0]!, through[last]!) < 1e-6;
  const at = (index: number): PaintPoint => (isClosed ? through[(index + last) % last]! : through[Math.max(0, Math.min(last, index))]!);
  const points = through.slice(1).flatMap((_, index) => Array.from({ length: RIBBON.curveSteps }, (_, step) => curvedBetween(at(index - 1), at(index), at(index + 1), at(index + 2), step / RIBBON.curveSteps)));
  return { kind: 'knot', points: [...points, through[last]!], half };
}

export const thread = (points: readonly PaintPoint[], half: number = RIBBON.half): Strand => ({ kind: 'weave', points, half });

export function stairs(from: PaintPoint, to: PaintPoint, steps: number, half: number = RIBBON.half): Strand {
  const [across, up] = [(to[0] - from[0]) / steps, (to[1] - from[1]) / (steps + 1)];
  const points = Array.from({ length: steps + 1 }, (_, step): readonly PaintPoint[] => {
    const x = from[0] + across * step;
    return [[x, from[1] + up * step], [x, from[1] + up * (step + 1)]];
  });
  return thread(points.flat(), half);
}

export const lengthsOf = (points: readonly PaintPoint[]): readonly number[] =>
  points.slice(1).reduce<number[]>((lengths, point, index) => [...lengths, lengths[index]! + apart(points[index]!, point)], [0]);

function meeting(a: PaintPoint, b: PaintPoint, c: PaintPoint, d: PaintPoint): readonly [number, number] | undefined {
  const [ux, uy, vx, vy] = [b[0] - a[0], b[1] - a[1], d[0] - c[0], d[1] - c[1]];
  const turn = ux * vy - uy * vx;
  if (Math.abs(turn) < 1e-9) return undefined;
  const first = ((c[0] - a[0]) * vy - (c[1] - a[1]) * vx) / turn;
  const second = ((c[0] - a[0]) * uy - (c[1] - a[1]) * ux) / turn;
  return first >= 0 && first < 1 && second >= 0 && second < 1 ? [first, second] : undefined;
}

interface Pass {
  readonly strand: number;
  readonly along: number;
}

export function crossingsOf(strands: readonly Strand[]): readonly Overpass[] {
  const lengths = strands.map(({ points }) => lengthsOf(points));
  const isClosed = strands.map(({ points }) => apart(points[0]!, points.at(-1)!) < 1e-6);
  const met: { readonly at: PaintPoint; readonly passes: readonly [Pass, Pass] }[] = [];
  strands.forEach(({ points }, one) => {
    for (let other = one; other < strands.length; other++) {
      const across = strands[other]!.points;
      for (let i = 1; i < points.length; i++) {
        for (let j = other === one ? i + 2 : 1; j < across.length; j++) {
          const shares = meeting(points[i - 1]!, points[i]!, across[j - 1]!, across[j]!);
          if (!shares) continue;
          const passOf = (strand: number, index: number, share: number): Pass => ({ strand, along: lengths[strand]![index - 1]! + share * (lengths[strand]![index]! - lengths[strand]![index - 1]!) });
          const passes = [passOf(one, i, shares[0]), passOf(other, j, shares[1])] as const;
          const isEnd = passes.some(({ strand, along }) => !isClosed[strand] && Math.min(along, lengths[strand]!.at(-1)! - along) < RIBBON.half * 0.9);
          const isJoin = other === one && isClosed[one] && i === 1 && j === points.length - 1;
          if (isEnd || isJoin) continue;
          const [from, to] = [points[i - 1]!, points[i]!];
          met.push({ at: [from[0] + (to[0] - from[0]) * shares[0], from[1] + (to[1] - from[1]) * shares[0]], passes });
        }
      }
    }
  });
  const isOver = new Map<Pass, boolean>();
  strands.forEach((_, strand) => {
    const own = met.flatMap(({ passes }) => passes.filter((pass) => pass.strand === strand)).sort((a, b) => a.along - b.along);
    const known = own.findIndex((pass) => isOver.has(pass));
    const starts = known < 0 ? true : isOver.get(own[known]!)! === (known % 2 === 0);
    own.forEach((pass, index) => {
      if (isOver.has(pass)) return;
      const over = (index % 2 === 0) === starts;
      isOver.set(pass, over);
      const partner = met.find(({ passes }) => passes.includes(pass))!.passes.find((each) => each !== pass)!;
      if (!isOver.has(partner)) isOver.set(partner, !over);
    });
  });
  return met.map(({ at, passes }) => {
    const [over, under] = isOver.get(passes[0]) ? passes : [passes[1], passes[0]];
    return { at, over: over.strand, under: under.strand, along: over.along, beneath: under.along };
  });
}
