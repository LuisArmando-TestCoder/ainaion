/** @central Paints the waves of world/surf.ts where a sea meets its beach: crests that crowd and break, a foaming front that runs up the sand, and lace that is left behind, torn into cells and dragged back by the water. `grain` names a noise from 0 to 1 that the shader holding this piece already has. `surfStirs` tells the light of living water (techniques/sea-sparkle.wgsl.ts) where the same waves churn, where their tongues end one behind the other, and where a thin sheet still runs. */
import { SURF } from '../../world/surf.ts';
import { f } from './wgsl-values.ts';

export const surfWgsl = (grain: (at: string) => string): string => `
struct Surf { height: f32, covers: f32, foam: f32, wet: f32 }

fn laceOf(at: vec2f, seconds: f32) -> f32 {
  let folds = vec2f(${grain('vec3f(at * 0.9, seconds * 0.12)')}, ${grain('vec3f(at.yx * 0.9 + 17.0, seconds * 0.12)')}) * 1.6;
  let broad = 1.0 - abs(2.0 * ${grain('vec3f(at * 1.9 + folds, seconds * 0.16)')} - 1.0);
  let fine = 1.0 - abs(2.0 * ${grain('vec3f(at * 5.3 + folds * 2.0, seconds * 0.22)')} - 1.0);
  let froth = ${grain('vec3f(at * 17.0 + folds * 3.0, seconds * 0.5)')};
  return broad * 0.42 + fine * 0.38 + froth * 0.2;
}

fn thrownBy(wave: f32, along: f32) -> f32 {
  return ${f(SURF.throws)} * (1.0 + ${f(SURF.uneven)} * (2.0 * ${grain('vec3f(along * 0.11, wave * 1.7, 5.0)')} - 1.0));
}

fn swashSince(since: f32, thrown: f32, slope: f32) -> f32 {
  return max(thrown * since - ${f(SURF.gravity / 2)} * slope * since * since, 0.0);
}

struct Coming { wave: f32, since: f32 }

fn comingTo(out: f32, along: f32, slope: f32, seconds: f32) -> Coming {
  let late = ${f(SURF.wobble)} * (2.0 * ${grain('vec3f(along * 0.045, 3.0, seconds * 0.02)')} - 1.0);
  let clock = (seconds + late + 2.0 * sqrt(max(out, 0.0) / (${f(SURF.gravity)} * slope))) / ${f(SURF.seconds)};
  return Coming(floor(clock), fract(clock) * ${f(SURF.seconds)});
}

fn edgeAt(coming: Coming, thrown: f32, along: f32, slope: f32) -> f32 {
  return swashSince(coming.since, thrown, slope) + 0.35 * (${grain('vec3f(along * 0.9, coming.wave, coming.since * 0.3)')} - 0.5);
}

fn swashOver(out: f32, along: f32, slope: f32, seconds: f32) -> Surf {
  let coming = comingTo(0.0, along, slope, seconds);
  let since = coming.since;
  let thrown = thrownBy(coming.wave, along);
  let edge = edgeAt(coming, thrown, along, slope);
  let before = thrownBy(coming.wave - 1.0, along);
  let reached = max(before * before, thrown * thrown * step(thrown, ${f(SURF.gravity)} * slope * since)) / ${f(2 * SURF.gravity)} / slope;
  let inside = edge + out;
  let lace = laceOf(vec2f(along, out - 0.7 * edge), seconds);
  let comesBack = smoothstep(0.0, 1.0, since * ${f(SURF.gravity)} * slope / thrown - 0.7);
  let front = exp(-max(inside, 0.0) / mix(0.9, 0.22, comesBack));
  let behind = smoothstep(0.52 + 0.12 * comesBack, 0.72, lace) * exp(-since / ${f(SURF.trails.lace)});
  let dries = 1.0 - smoothstep(0.0, ${f(SURF.dries)}, since);
  return Surf(0.05 * clamp(inside, 0.0, 1.0), smoothstep(0.0, 0.05, inside), clamp(front * (0.5 + 0.9 * lace) + behind, 0.0, 1.0), smoothstep(0.5, 0.0, -out - reached) * mix(0.55, 1.0, dries));
}

fn swellOver(out: f32, along: f32, slope: f32, seconds: f32) -> Surf {
  let coming = comingTo(out, along, slope, seconds);
  let since = coming.since;
  let deep = max(out, 0.0) * slope;
  let grown = ${f(SURF.offshore.height)} * pow(max(${f(SURF.offshore.deep)} / max(deep, 1e-3), 0.0), 0.25);
  let most = ${f(SURF.breaksAt)} * deep;
  let height = min(grown, most) * (0.7 + 0.6 * ${grain('vec3f(along * 0.06, coming.wave, 9.0)')});
  let left = ${f(SURF.seconds)} - since;
  let shape = max(exp(-since * 1.1), exp(-left * left * 3.2));
  let breaks = smoothstep(0.75, 1.35, grown / max(most, 1e-3) * (0.8 + 0.4 * ${grain('vec3f(along * 0.16, coming.wave, 2.0)')}));
  let lace = laceOf(vec2f(along, out - 0.6 * since), seconds);
  let crest = max(exp(-since / ${f(SURF.trails.white)}), exp(-left * left * 14.0) * 0.8) * (0.45 + 0.9 * lace);
  let trail = smoothstep(0.54, 0.74, lace) * exp(-since / ${f(SURF.trails.lace)}) * 0.8;
  return Surf(height * (shape - 0.3), 1.0, clamp((crest + trail) * breaks, 0.0, 1.0), 1.0);
}

fn surfAt(out: f32, along: f32, slope: f32, seconds: f32) -> Surf {
  if (out <= 0.0) {
    return swashOver(out, along, slope, seconds);
  }
  let swell = swellOver(out, along, slope, seconds);
  if (out >= ${f(SURF.meets)}) {
    return swell;
  }
  let share = smoothstep(0.0, ${f(SURF.meets)}, out);
  let swash = swashOver(out, along, slope, seconds);
  return Surf(mix(swash.height, swell.height, share), 1.0, mix(swash.foam, swell.foam, share), 1.0);
}

fn tongueOf(inside: f32, metresPerPixel: f32) -> f32 {
  let edge = max(${f(SURF.stirs.edge)}, metresPerPixel);
  return select(exp(-inside * inside / (edge * edge)), max(exp(-inside / edge), 0.35 * exp(-inside / ${f(SURF.stirs.trails)})), inside > 0.0);
}

fn surfStirs(at: vec3f, out: f32, slope: f32, metresPerPixel: f32, seconds: f32) -> Stirred {
  let along = dot(at, vec3f(0.577));
  let ashore = comingTo(0.0, along, slope, seconds);
  let inside = edgeAt(ashore, thrownBy(ashore.wave, along), along, slope) + out;
  let rests = exp(-ashore.since / ${f(SURF.stirs.rests)});
  let wander = 2.0 * ${grain('at * 0.42 + vec3f(ashore.wave)')} - 1.0 + 0.45 * (2.0 * ${grain('at * 1.5 - vec3f(ashore.wave)')} - 1.0);
  var line = 0.0;
  ${SURF.stirs.tongues.map((back, which) => `line = max(line, ${f(0.72 ** which)} * tongueOf(inside - ${f(back)} - ${f(which === 0 ? 0 : SURF.stirs.wanders)} * wander * ${f(which % 2 === 0 ? 1 : -1.3)}, metresPerPixel));`).join('\n  ')}
  let washed = smoothstep(0.0, 0.15, inside) * exp(-max(inside, 0.0) / 5.0);
  let offshore = comingTo(max(out, 0.0), along, slope, seconds);
  let left = ${f(SURF.seconds)} - offshore.since;
  let deep = max(out, 0.0) * slope;
  let breaks = (1.0 - smoothstep(${f(SURF.stirs.deep * 0.25)}, ${f(SURF.stirs.deep)}, deep * (0.7 + 0.6 * ${grain('vec3f(along * 0.16, offshore.wave, 2.0)')}))) * smoothstep(0.0, 0.5, inside);
  let churned = max(exp(-offshore.since / ${f(SURF.stirs.churns)}), exp(-left * left * 7.0)) * breaks;
  return Stirred(max(churned, 0.5 * washed * rests), line * (0.55 + 0.65 * rests) + 0.35 * churned * churned, clamp(washed * (0.3 + 0.7 * rests) + 0.5 * churned, 0.0, 1.0));
}
`;
