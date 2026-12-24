/** @central Builds the corners of a prism from its two ends, with no vertex data, for every pass that draws a list of prisms. `edges` tells how far a point on a block lies from each of its edges. */
export const PRISM_SHAPE_WGSL = `
struct Prism {
  start: vec4f,
  stop: vec4f,
  rest: vec4f,
}
override sides: u32 = 4u;
const TURN = 6.2831853;

struct Corner {
  side: u32,
  end: f32,
  across: f32,
  onSide: bool,
}

fn cornerOf(index: u32) -> Corner {
  let onSides = sides * 6u;
  if (index < onSides) {
    let step = index % 6u;
    let next = step == 1u || step == 2u || step == 4u;
    let far = step == 2u || step == 4u || step == 5u;
    return Corner(index / 6u + select(0u, 1u, next), select(0.0, 1.0, far), select(0.0, 1.0, next), true);
  }
  let capIndex = index - onSides;
  let capVertices = (sides - 2u) * 3u;
  let far = capIndex >= capVertices;
  let inCap = capIndex % capVertices;
  let point = select(2u - inCap % 3u, inCap % 3u, far);
  return Corner(select(inCap / 3u + point, 0u, point == 0u), select(0.0, 1.0, far), 0.0, false);
}

struct PrismPoint {
  local: vec3f,
  edges: vec4f,
}

fn prismPoint(prism: Prism, index: u32) -> PrismPoint {
  let corner = cornerOf(index);
  let along = prism.stop.xyz - prism.start.xyz;
  let u = select(vec3f(1.0, 0.0, 0.0), vec3f(0.0, 0.0, 1.0), prism.rest.z > 0.5);
  let v = normalize(cross(along, u));
  let angle = (f32(corner.side) + 0.5) * TURN / f32(sides);
  let around = vec2f(cos(angle), sin(angle)) / cos(TURN * 0.5 / f32(sides));
  let half = mix(vec2f(prism.start.w, prism.rest.x), vec2f(prism.stop.w, prism.rest.y), corner.end);
  let local = mix(prism.start.xyz, prism.stop.xyz, corner.end) + u * around.x * half.x + v * around.y * half.y;
  let far = length(along);
  let wide = 2.0 * select(half.x, half.y, (corner.side + u32(corner.across)) % 2u == 1u);
  var edges = vec4f(1.0);
  if (corner.onSide && sides == 4u) {
    edges = vec4f(corner.end * far, (1.0 - corner.end) * far, corner.across * wide, (1.0 - corner.across) * wide);
  }
  return PrismPoint(local, edges);
}
`;
