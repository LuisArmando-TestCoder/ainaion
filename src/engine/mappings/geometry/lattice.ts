/** @central Two families of laths that cross in a frame: a celosia, a garden trellis, the side of a pierced lantern. One small form says all of it, `pitch` metres from lath to lath, `lath` metres wide, `deep` metres thick and how they are `turned`, and four askers read it: `latticeFaces` lays the laths, each with a broken edge that closes when it is lost in a pixel; `fitsThrough` tells a hand or a stone whether it fits through; `latticeOpenWgsl` tells a ray of light how much of it gets past, blurred by the width of the flame and of the pixel, so that a shadow goes over into the mean of its laths and never flickers; and `opennessOf` is that mean. */
import { normalize, type Vec3 } from '../../math/vec3.ts';
import { f } from '../../math/wgsl-values.ts';
import type { SettlingCorner } from './raised.ts';

export interface LatticeForm {
  readonly pitch: number;
  readonly lath: number;
  readonly deep: number;
  readonly turned: number;
}

type Spot = readonly [across: number, up: number];

interface Lath {
  readonly from: Spot;
  readonly to: Spot;
  readonly family: 0 | 1;
}

const LATH_EDGE = { share: 0.22, leans: 0.7 } as const;
const FAMILIES = [0, 1] as const;

const wayOf = ({ turned }: LatticeForm, family: 0 | 1): Spot => [Math.cos(turned + (family * Math.PI) / 2), Math.sin(turned + (family * Math.PI) / 2)];

export const opennessOf = ({ pitch, lath }: LatticeForm): number => (1 - lath / pitch) ** 2;

export const fitsThrough = (form: LatticeForm, [across, up]: Spot): boolean => FAMILIES.every((family) => {
  const [x, y] = wayOf(form, family);
  const aside = (up * x - across * y) / form.pitch;
  return Math.abs(aside - Math.round(aside)) * form.pitch > form.lath / 2;
});

function lathsIn(form: LatticeForm, [wide, tall]: Spot): readonly Lath[] {
  return FAMILIES.flatMap((family) => {
    const [x, y] = wayOf(form, family);
    const reach = Math.ceil((Math.abs(wide * y) + Math.abs(tall * x)) / form.pitch);
    return Array.from({ length: 2 * reach + 1 }, (_, nth) => (nth - reach) * form.pitch).flatMap((aside): readonly Lath[] => {
      const middle: Spot = [-y * aside, x * aside];
      const spans = ([[middle[0], x, wide], [middle[1], y, tall]] as const).map(([at, goes, half]) => (Math.abs(goes) < 1e-6 ? (Math.abs(at) < half ? [-Infinity, Infinity] : [1, -1]) : [(-half - at) / goes, (half - at) / goes].toSorted((one, other) => one - other)));
      const [start, end] = [Math.max(...spans.map(([from]) => from!)), Math.min(...spans.map(([, to]) => to!))];
      if (end - start < form.lath) return [];
      return [{ from: [middle[0] + x * start, middle[1] + y * start], to: [middle[0] + x * end, middle[1] + y * end], family }];
    });
  });
}

export function latticeFaces(form: LatticeForm, half: Spot, lay: (corners: readonly SettlingCorner[], lath: number, family: 0 | 1) => void): void {
  const edge = form.lath * LATH_EDGE.share;
  lathsIn(form, half).forEach(({ from, to, family }, nth) => {
    const [x, y] = wayOf(form, family);
    const side: Vec3 = [-y, x, 0];
    const [inner, outer] = family === 0 ? [0, form.deep / 2] : [-form.deep / 2, 0];
    const corner = (spot: Spot, aside: number, z: number, normal: Vec3, sinks: number, rests: Vec3): SettlingCorner => ({ at: [spot[0] + side[0] * aside, spot[1] + side[1] * aside, z], normal, sinks: [side[0] * sinks, side[1] * sinks, 0], rests, height: edge });
    for (const [z, faces] of [[outer, 1], [inner, -1]] as const) {
      const out: Vec3 = [0, 0, faces];
      const flat = form.lath / 2 - edge;
      lay([corner(from, -flat, z, out, -edge, out), corner(to, -flat, z, out, -edge, out), corner(to, flat, z, out, edge, out), corner(from, flat, z, out, edge, out)], nth, family);
      for (const hand of [-1, 1] as const) {
        const broken = normalize([side[0] * hand, side[1] * hand, faces * LATH_EDGE.leans]);
        const lower = z - faces * edge;
        lay([corner(from, hand * flat, z, broken, hand * edge, out), corner(to, hand * flat, z, broken, hand * edge, out), corner(to, hand * (flat + edge), lower, broken, 0, out), corner(from, hand * (flat + edge), lower, broken, 0, out)], nth, family);
      }
    }
    for (const hand of [-1, 1] as const) {
      const out: Vec3 = [side[0] * hand, side[1] * hand, 0];
      const aside = (hand * form.lath) / 2;
      lay([corner(from, aside, inner + edge, out, 0, out), corner(to, aside, inner + edge, out, 0, out), corner(to, aside, outer - edge, out, 0, out), corner(from, aside, outer - edge, out, 0, out)], nth, family);
    }
  });
}

export const lathsWay = ({ turned }: LatticeForm): string => `vec2f(${f(Math.cos(turned))}, ${f(Math.sin(turned))})`;

export const LATTICE_OPEN_WGSL = `
fn lathsPassed(at: f32, share: f32) -> f32 {
  return floor(at) * share + min(fract(at), share);
}

fn lathShade(aside: f32, share: f32, blur: f32) -> f32 {
  let wide = max(blur, 1e-3);
  let middle = aside + 0.5 * share;
  return (lathsPassed(middle + 0.5 * wide, share) - lathsPassed(middle - 0.5 * wide, share)) / wide;
}

fn lathsOpen(at: vec2f, pitch: f32, share: f32, way: vec2f, blur: f32) -> f32 {
  let wide = blur / pitch;
  return (1.0 - lathShade((at.y * way.x - at.x * way.y) / pitch, share, wide)) * (1.0 - lathShade((at.x * way.x + at.y * way.y) / pitch, share, wide));
}
`;
