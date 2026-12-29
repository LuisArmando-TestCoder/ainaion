/** @central How strongly the ring round an opening bends what is seen through it: fully at the rim, less to both sides, not at all once the impact is `width` away from it on a logarithmic scale. The mouth of a wormhole and the glass of the flying lens bend by this one law; `ringTurn` in world/wormhole.ts is the same law on the CPU. */
export const ringShareWgsl = (width: number): string => `
fn ringShare(impact: f32) -> f32 {
  return pow(max(1.0 - abs(log(max(impact, 1e-4))) / ${width.toFixed(4)}, 0.0), 3.0);
}
`;
