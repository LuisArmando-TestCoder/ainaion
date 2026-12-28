/** @central A graphics card made of software cannot build the program that paints the temple, and its whole browser goes down with it. `paintTemplePlainly` runs inside the page before the world loads and gives the temple plain paint, lit by the sky outside and by the shafts, the windows and the lanterns inside, so everything around the temple and in its hall can still be watched there. Glass glows like the sky behind it, and the ground of the meadow is green. A real graphics card does not need it. */
export const paintTemplePlainly = () => {
  const PLAIN = `
  let p = in.at;
  let n = normalize(in.normal);
  if (in.isHall == 1u && isOpening(p, in.normal, in.matter)) {
    discard;
    return vec4f(0.0, 0.0, 0.0, 1.0);
  }
  let paint = select(in.paint, vec3f(0.05, 0.09, 0.02), in.matter == 24u && n.y > 0.5);
  let isWithin = in.isHall == 1u && all(abs(p.xz) < HALL_HALF.xz + 0.01) && p.y > -0.02 && p.y < WELL_HALF.y;
  if (!isWithin) {
    return vec4f(litSurface(in.world, worldOf(in, n), paint, 1.0), 1.0);
  }
  if (in.matter == 11u) {
    return vec4f(hallDay.open.rgb * 0.6 + 0.3, 1.0);
  }
  let lit = Lit(n, inHallSpace(in, frame.sun.xyz), hallDay.open.rgb);
  let straight = lit.open * shaftAt(p + n * 0.02) * 1.5 * max(dot(n, lit.sun), 0.0);
  return vec4f(paint * (straight + hallGlow(p, n, lit) + lanternGlow(p, n) + 0.045), 1.0);`;
  const { createShaderModule } = GPUDevice.prototype;
  const painted = /(fn templeFragment\([^{]*\{)[\s\S]*?\n\}/;
  GPUDevice.prototype.createShaderModule = function (descriptor) {
    const code = descriptor.code.replace(painted, (_, opens) => `${opens}\n${PLAIN}\n}`);
    return createShaderModule.call(this, { ...descriptor, code });
  };
};
