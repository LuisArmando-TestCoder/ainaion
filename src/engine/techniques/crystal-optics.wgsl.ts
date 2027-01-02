/** @central How light goes through a clear body with flat faces. A ray is bent at the way in by Snell's law, runs inside until it meets a wall, and there either leaves or is thrown back: past the critical angle all of it is thrown back, which is why a crystal glitters. Fresnel's law shares the light between the two, Beer and Lambert's law dims it on the way, and Cauchy's law bends blue more than red, which parts white light into its colours. `skinShare` is the shimmer of a skin thinner than a wave of light: what its two faces throw back adds up for some colours and cancels for others. A crack filled with air is such a skin too, which is where the rainbows inside a clear crystal come from. The body is told as planes in `crystalPlane`, which whoever includes this must bring. Nothing here knows what stands around the crystal. The laws themselves are LIGHT_LAWS_WGSL, for clear bodies that are round, such as a drop of dew (dew.wgsl.ts). */
import { f } from '../math/wgsl-values.ts';

export const CRYSTAL_OPTICS = { mostHits: 6, leavesFrom: 0.5, waves: [0.612, 0.549, 0.465], bandWide: 0.05, trapped: 0.45 } as const;

export const LIGHT_LAWS_WGSL = `
const WAVES = vec3f(${CRYSTAL_OPTICS.waves.map(f).join(', ')});

fn indexFor(rests: f32, spreads: f32, wave: f32, fire: f32) -> f32 {
  let green = 1.0 / (WAVES.y * WAVES.y);
  return rests + spreads * (green + fire * (1.0 / (wave * wave) - green));
}

fn thrownBack(facing: f32, inner: f32, outer: f32) -> f32 {
  let bent = inner / outer;
  let sine = bent * bent * (1.0 - facing * facing);
  if (sine >= 1.0) {
    return 1.0;
  }
  let onward = sqrt(max(1.0 - sine, 0.0));
  let across = (inner * facing - outer * onward) / (inner * facing + outer * onward);
  let along = (outer * facing - inner * onward) / (outer * facing + inner * onward);
  return 0.5 * (across * across + along * along);
}

fn addedWaves(first: vec3f, second: vec3f, turned: vec3f) -> vec3f {
  let both = 2.0 * first * second * cos(turned);
  return (first * first + second * second + both) / (1.0 + first * first * second * second + both);
}

fn skinShare(facing: f32, outer: f32, film: f32, thick: f32, inner: f32) -> vec3f {
  let sine = outer * outer * (1.0 - facing * facing);
  if (sine >= 0.998 * min(film * film, inner * inner)) {
    return vec3f(1.0);
  }
  let inFilm = sqrt(1.0 - sine / (film * film));
  let within = sqrt(1.0 - sine / (inner * inner));
  let turned = 4.0 * 3.14159265 * film * thick * 0.001 * inFilm / WAVES;
  let across = addedWaves(vec3f((outer * facing - film * inFilm) / (outer * facing + film * inFilm)), vec3f((film * inFilm - inner * within) / (film * inFilm + inner * within)), turned);
  let along = addedWaves(vec3f((film * facing - outer * inFilm) / (film * facing + outer * inFilm)), vec3f((inner * inFilm - film * within) / (inner * inFilm + film * within)), turned);
  return 0.5 * (across + along);
}

`;

export const CRYSTAL_OPTICS_WGSL = `
const MOST_HITS = ${CRYSTAL_OPTICS.mostHits};
${LIGHT_LAWS_WGSL}
struct ClearBody {
  first: u32,
  long: f32,
  index: f32,
}

struct Wall {
  normal: vec3f,
  metres: f32,
  isRoot: bool,
}

struct Passed {
  at: vec3f,
  way: vec3f,
  metres: f32,
  kept: f32,
  isRooted: bool,
}

fn wallAhead(body: ClearBody, at: vec3f, way: vec3f) -> Wall {
  var wall = Wall(vec3f(0.0, -1.0, 0.0), 1e6, true);
  for (var face = 0u; face < CRYSTAL_FACES; face++) {
    let plane = crystalPlane(body, face);
    let closing = dot(plane.xyz, way);
    if (closing > 1e-5) {
      let metres = max((plane.w - dot(plane.xyz, at)) / closing, 0.0);
      if (metres < wall.metres) {
        wall = Wall(plane.xyz, metres, face == CRYSTAL_FACES - 1u);
      }
    }
  }
  return wall;
}

fn edgeSoftened(body: ClearBody, at: vec3f, n: vec3f, wide: f32) -> vec3f {
  var soft = n;
  for (var face = 0u; face < CRYSTAL_FACES - 1u; face++) {
    let plane = crystalPlane(body, face);
    let apart = plane.w - dot(plane.xyz, at);
    if (dot(plane.xyz, n) < 0.99 && apart < wide) {
      soft += plane.xyz * smoothstep(wide, 0.0, apart);
    }
  }
  return normalize(soft);
}

fn throughCrystal(body: ClearBody, enters: vec3f, bent: vec3f, hits: i32) -> Passed {
  var passed = Passed(enters, bent, 0.0, 1.0, false);
  for (var hit = 0; hit < MOST_HITS; hit++) {
    if (hit >= hits) {
      break;
    }
    let wall = wallAhead(body, passed.at, passed.way);
    passed.at += passed.way * wall.metres;
    passed.metres += wall.metres;
    if (wall.isRoot) {
      passed.isRooted = true;
      return passed;
    }
    let share = thrownBack(dot(passed.way, wall.normal), body.index, 1.0);
    if (share < ${f(CRYSTAL_OPTICS.leavesFrom)}) {
      passed.kept *= 1.0 - share;
      passed.way = refract(passed.way, -wall.normal, body.index);
      return passed;
    }
    passed.kept *= share;
    passed.way = reflect(passed.way, wall.normal);
  }
  passed.kept *= ${f(CRYSTAL_OPTICS.trapped)};
  return passed;
}
`;
