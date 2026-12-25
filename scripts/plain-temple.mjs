/** @central A graphics card made of software cannot build the program that paints the temple, and its whole browser goes down with it. `paintTemplePlainly` runs inside the page before the world loads and gives the temple plain, lit paint, so everything around the temple can still be watched there. A real graphics card does not need it. */
export const paintTemplePlainly = () => {
  const { createShaderModule } = GPUDevice.prototype;
  const painted = /(fn templeFragment\([^{]*\{)[\s\S]*?\n\}/;
  GPUDevice.prototype.createShaderModule = function (descriptor) {
    const code = descriptor.code.replace(painted, '$1\n  return vec4f(litSurface(in.world, worldOf(in, normalize(in.normal)), in.paint, 1.0), 1.0);\n}');
    return createShaderModule.call(this, { ...descriptor, code });
  };
};
