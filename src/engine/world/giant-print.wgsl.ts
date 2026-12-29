/** @central The GPU twin of giant-print.ts: how far giants' feet and hard landings have pushed the ground up or down at a place, and in `churnedAt` how much of its skin a landing has torn open there. */
export interface PrintSizes {
  readonly shown: number;
  readonly groups: number;
  readonly reach: number;
  readonly centreBehind: number;
  readonly flatMargin: number;
  readonly gone: number;
  readonly toesMelt: number;
  readonly grassFlatAt: number;
  readonly grassKept: number;
  readonly levelWithin: number;
  readonly levelUntil: number;
  readonly churnedAt: number;
}

type Part = readonly [number, number, number, number, number, number];

const f = (value: number): string => value.toFixed(5);

export function giantPrintWgsl(sizes: PrintSizes, soles: readonly (readonly Part[])[], dent: number): string {
  const parts = soles.flat();
  const each = soles[0]!.length;
  if (soles.some((sole) => sole.length !== each)) throw new Error('every sole needs the same number of parts');
  return `
struct GiantPrint {
  place: vec4f,
  forward: vec4f,
  look: vec4f,
}

struct GiantPrints {
  count: vec4f,
  bounds: array<vec4f, ${sizes.groups}>,
  ends: vec4f,
  each: array<GiantPrint, ${sizes.shown}>,
}

const SOLE_PARTS = ${each};
const SOLE_LINES = array<vec4f, ${parts.length}>(${parts.map(([a, b, c, d]) => `vec4f(${[a, b, c, d].map(f).join(', ')})`).join(', ')});
const SOLE_WIDTHS = array<vec2f, ${parts.length}>(${parts.map((part) => `vec2f(${f(part[4])}, ${f(part[5])})`).join(', ')});
const PRINT_REACH = ${f(sizes.reach)};
const PRINT_CENTRE_BEHIND = ${f(sizes.centreBehind)};
const PRINT_FLAT_MARGIN = ${f(sizes.flatMargin)};
const PRINT_GONE = ${f(sizes.gone)};

fn meltedToes(one: f32, other: f32) -> f32 {
  let near = max(${f(sizes.toesMelt)} - abs(one - other), 0.0) / ${f(sizes.toesMelt)};
  return max(0.0, min(one, other) - near * near * ${f(sizes.toesMelt * 0.25)});
}

fn soleSquared(sole: i32, at: vec2f) -> f32 {
  var nearest = 1e9;
  for (var part = 0; part < SOLE_PARTS; part++) {
    let index = sole * SOLE_PARTS + part;
    let line = SOLE_LINES[index];
    let along = line.zw - line.xy;
    let share = clamp(dot(at - line.xy, along) / max(dot(along, along), 1e-9), 0.0, 1.0);
    let off = at - line.xy - along * share;
    let width = mix(SOLE_WIDTHS[index].x, SOLE_WIDTHS[index].y, share);
    nearest = meltedToes(nearest, dot(off, off) / (width * width));
  }
  return nearest;
}

fn onSole(print: GiantPrint, point: vec3f) -> vec2f {
  let away = (point - print.place.xyz) / print.look.y;
  return vec2f(dot(away, cross(print.forward.xyz, normalize(print.place.xyz))), dot(away, print.forward.xyz));
}

fn insidePrint(at: vec2f, share: f32) -> bool {
  let off = at + vec2f(0.0, PRINT_CENTRE_BEHIND);
  return dot(off, off) <= PRINT_REACH * PRINT_REACH * share * share;
}

fn nearPrint(print: GiantPrint, point: vec3f, share: f32) -> bool {
  let away = point - print.place.xyz;
  let lift = dot(away, print.place.xyz);
  let flat = dot(away, away) - lift * lift / dot(print.place.xyz, print.place.xyz);
  let reach = (PRINT_REACH * share + PRINT_CENTRE_BEHIND) * print.look.y * PRINT_FLAT_MARGIN;
  return flat <= reach * reach;
}

fn levelledShare(squared: f32) -> f32 {
  return 1.0 - smoothstep(${f(sizes.levelWithin)}, ${f(sizes.levelUntil)}, squared);
}

fn pressedBy(print: GiantPrint, point: vec3f) -> f32 {
  if (!nearPrint(print, point, 1.0)) {
    return 0.0;
  }
  let at = onSole(print, point);
  if (!insidePrint(at, 1.0)) {
    return 0.0;
  }
  let squared = soleSquared(i32(print.forward.w), at);
  if (squared > PRINT_GONE) {
    return 0.0;
  }
  let change = -print.place.w * (1.0 - squared) * exp(-squared);
  let levelled = dot(print.look.zw, at + vec2f(0.0, PRINT_CENTRE_BEHIND)) * print.look.y * levelledShare(squared);
  return select(change, change * print.look.x, change > 0.0) - levelled;
}

fn churnedBy(print: GiantPrint, point: vec3f) -> f32 {
  if (i32(print.forward.w) != ${dent} || !nearPrint(print, point, 1.0)) {
    return 0.0;
  }
  return levelledShare(soleSquared(${dent}, onSole(print, point))) * clamp(print.place.w / ${f(sizes.churnedAt)}, 0.0, 1.0);
}
`;
}

export function giantGroundWgsl(sizes: PrintSizes): string {
  return `
fn withinPrints(point: vec3f, bounds: vec4f) -> bool {
  let away = point - bounds.xyz;
  return dot(away, away) < bounds.w * bounds.w;
}

fn giantPress(point: vec3f) -> f32 {
  var hole = 0.0;
  var rim = 0.0;
  var first = 0;
  for (var group = 0; group < ${sizes.groups}; group++) {
    let end = i32(giantPrints.ends[group]);
    if (withinPrints(point, giantPrints.bounds[group])) {
      for (var index = first; index < first + min(end - first, ${sizes.shown}); index++) {
        let change = pressedBy(giantPrints.each[index], point);
        hole = min(hole, change);
        rim = max(rim, change);
      }
    }
    first = end;
  }
  return hole + rim;
}

fn insideGiantPrint(point: vec3f, share: f32) -> bool {
  var first = 0;
  for (var group = 0; group < ${sizes.groups}; group++) {
    let end = i32(giantPrints.ends[group]);
    if (withinPrints(point, giantPrints.bounds[group])) {
      for (var index = first; index < first + min(end - first, ${sizes.shown}); index++) {
        if (nearPrint(giantPrints.each[index], point, share) && insidePrint(onSole(giantPrints.each[index], point), share)) {
          return true;
        }
      }
    }
    first = end;
  }
  return false;
}

fn churnedAt(point: vec3f) -> f32 {
  var churned = 0.0;
  var first = 0;
  for (var group = 0; group < ${sizes.groups}; group++) {
    let end = i32(giantPrints.ends[group]);
    if (withinPrints(point, giantPrints.bounds[group])) {
      for (var index = first; index < first + min(end - first, ${sizes.shown}); index++) {
        churned = max(churned, churnedBy(giantPrints.each[index], point));
      }
    }
    first = end;
  }
  return churned;
}

fn keptUnderGiant(press: f32) -> f32 {
  return mix(1.0, ${f(sizes.grassKept)}, clamp(-press / ${f(sizes.grassFlatAt)}, 0.0, 1.0));
}
`;
}
