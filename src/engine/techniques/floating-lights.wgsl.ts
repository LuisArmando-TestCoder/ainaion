/** @central How a small light in the air is laid before the eye: a spore, a mote, an ember, a firefly, a glowworm and the halo of a night butterfly are all a square that turns toward whoever looks. `FACING_CORNERS` are the corners of that square and `facingEye` gives the way from the middle of the light to one of them; `toEye` is one metre long. Even a light straight overhead keeps its shape. Where a light lives, how it moves and how it shines stays in its own file. */
export const FLOATING_LIGHT_WGSL = `
const FACING_CORNERS = array<vec2f, 6>(vec2f(-1.0, -1.0), vec2f(1.0, -1.0), vec2f(-1.0, 1.0), vec2f(-1.0, 1.0), vec2f(1.0, -1.0), vec2f(1.0, 1.0));

fn facingEye(toEye: vec3f, up: vec3f, corner: vec2f) -> vec3f {
  let across = normalize(cross(up, toEye) + vec3f(1e-6));
  return across * corner.x + cross(toEye, across) * corner.y;
}
`;
