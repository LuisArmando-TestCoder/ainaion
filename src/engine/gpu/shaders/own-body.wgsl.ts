/** @central Where the being's own body, and whatever it wears, is left out of a picture, and how near it counts. It fades as the eye moves into its head, it is cut where a passage cuts it, and beside the glass ball of a wormhole it stands before the ball. Body and garments ask here alike, so a garment never stays behind when its wearer fades. The shader brings `frame`, `cutAway` and `interleaved`. */
export const OWN_BODY_WGSL = `
const JUST_BEFORE = 0.995;
const NEAREST = 0.06;

fn besideTheBall(at: vec3f) -> bool {
  let toward = normalize(at - frame.camera.xyz);
  let offset = frame.ball.xyz - frame.camera.xyz;
  let middle = dot(offset, toward);
  return frame.ball.w > 0.0 && (middle <= 0.0 || dot(offset, offset) - middle * middle >= frame.ball.w * frame.ball.w);
}

fn beforeTheBall(at: vec3f, plain: f32) -> f32 {
  let away = distance(at, frame.camera.xyz);
  let toward = (at - frame.camera.xyz) / away;
  let offset = frame.ball.xyz - frame.camera.xyz;
  let middle = dot(offset, toward);
  let deep = frame.ball.w * frame.ball.w - (dot(offset, offset) - middle * middle);
  let half = sqrt(max(deep, 0.0));
  let surface = middle - half;
  let deepest = min(middle + half, dot(offset, offset) / max(middle, 1e-4));
  if (frame.ball.w <= 0.0 || deep <= 0.0 || away <= surface || middle <= 0.0 || away >= deepest) {
    return plain;
  }
  let shown = frame.viewProjection * vec4f(frame.camera.xyz + toward * max(surface * JUST_BEFORE, NEAREST), 1.0);
  return max(plain, shown.z / shown.w);
}

fn isFaded(pixel: vec2f) -> bool {
  return interleaved(pixel, frame.screen.z % 64.0) >= frame.ownBody.x;
}

fn isOwnGone(at: vec3f, pixel: vec2f) -> bool {
  return (cutAway(at) && !besideTheBall(at)) || isFaded(pixel);
}
`;
