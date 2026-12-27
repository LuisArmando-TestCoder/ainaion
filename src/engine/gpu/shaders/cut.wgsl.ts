/** @central A view through a portal starts at the exit's plane, not at its camera. Everything solid asks cutAway before it is drawn, and every ray into sea, cloud, mist or space starts at entryMetres. In the open the plane is OPEN_SPACE, which cuts nothing and starts every ray at the eye. The view that the salt flat mirrors is seen by an eye under the water: there everything below the sea is cut, and so is whatever the round film hides behind its own horizon, and every ray starts where it leaves the water. The air it looks through is another matter: the water is round, so a ray that seems to come from the eye below really left the film at filmPoint, nearly level at the far edge, and the air, clouds and mist are gathered from there. */
export const CUT_WGSL = `
fn isMirrored() -> bool {
  return frame.mirror.x > 0.5;
}

fn hidesFromFilm(world: vec3f) -> bool {
  let away = length(world);
  let sea = frame.mirror.y;
  if (away < sea) {
    return true;
  }
  let edge = min(sea / (2.0 * sea - length(frame.camera.xyz)), 1.0);
  let along = dot(world, normalize(frame.camera.xyz)) / away;
  if (along > edge) {
    return false;
  }
  return away * (along * edge + sqrt(max(1.0 - along * along, 0.0) * (1.0 - edge * edge))) < sea;
}

fn cutAway(world: vec3f) -> bool {
  return dot(world, frame.clip.xyz) + frame.clip.w < 0.0 || (isMirrored() && hidesFromFilm(world));
}

fn entryMetres(origin: vec3f, direction: vec3f) -> f32 {
  if (isMirrored()) {
    let along = dot(origin, direction);
    return sqrt(max(along * along - dot(origin, origin) + frame.mirror.y * frame.mirror.y, 0.0)) - along;
  }
  let short = -(dot(origin, frame.clip.xyz) + frame.clip.w);
  let closing = dot(direction, frame.clip.xyz);
  return select(0.0, short / max(closing, 1e-5), short > 0.0 && closing > 1e-5);
}

fn filmPoint(origin: vec3f, toward: vec3f) -> vec3f {
  let up = normalize(origin);
  let sea = frame.mirror.y;
  let eye = 2.0 * sea - length(origin);
  let rises = asin(clamp(dot(toward, up), -1.0, 1.0));
  let level = toward - up * dot(toward, up);
  let ahead = level / max(length(level), 1e-5);
  var near = 0.0;
  var far = acos(min(sea / eye, 1.0));
  for (var step = 0; step < 12; step++) {
    let middle = 0.5 * (near + far);
    if (atan2(eye * cos(middle) - sea, eye * sin(middle)) > rises + middle) {
      near = middle;
    } else {
      far = middle;
    }
  }
  let turned = 0.5 * (near + far);
  return (up * cos(turned) + ahead * sin(turned)) * sea;
}

fn entryPoint(origin: vec3f, direction: vec3f) -> vec3f {
  if (isMirrored()) {
    return filmPoint(origin, direction);
  }
  return origin + direction * entryMetres(origin, direction);
}
`;
