/** @central A twig of a pine: one leaf whose sides are cut into needles that lean toward its tip. Where a needle is smaller than a pixel the leaf is whole again, so nothing sparkles from afar. Where a pine shows fewer twigs, the ones that are left grow longer but hardly wider (`slims`), so they never read as broad leaves. */
import { f } from './wgsl-values.ts';

export const SPRIG = { needles: 15, leans: 0.4, thick: [0.34, 0.2], stem: 0.07, whole: [0.35, 0.8], slims: 0.45 } as const;

const S = SPRIG;

export const SPRIG_WGSL = `
fn isBetweenNeedles(part: vec2f, pixel: vec2f) -> bool {
  let aside = abs(part.y);
  let row = (part.x - aside * ${f(S.leans)}) * ${f(S.needles)};
  let needle = step(abs(fract(row) - 0.5), mix(${f(S.thick[0])}, ${f(S.thick[1])}, aside * 2.0));
  let stem = step(aside, ${f(S.stem)});
  let tooSmall = smoothstep(${f(S.whole[0])}, ${f(S.whole[1])}, pixel.x * ${f(S.needles)});
  return max(max(needle, stem), tooSmall) < 0.5;
}
`;
