/** @central The complete elliptic integral of Bulirsch, found by halving: every field of a round coil is written with it. `kc` and `p` must be above zero. */
const PRECISE = 1e-7;

export function completeElliptic(kc: number, p: number, c: number, s: number): number {
  let [inner, outer] = [kc, 1];
  let [kept, root, cosine] = [kc, Math.sqrt(p), c];
  let sine = s / root;
  for (;;) {
    const cosineBefore = cosine;
    cosine += sine / root;
    const crossed = kept / root;
    sine = 2 * (sine + cosineBefore * crossed);
    root += crossed;
    const outerBefore = outer;
    outer += inner;
    if (Math.abs(outerBefore - inner) <= outerBefore * PRECISE) break;
    inner = 2 * Math.sqrt(kept);
    kept = inner * outer;
  }
  return ((Math.PI / 2) * (sine + cosine * outer)) / (outer * (outer + root));
}
