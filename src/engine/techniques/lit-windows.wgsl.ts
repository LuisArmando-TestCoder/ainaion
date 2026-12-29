/** @central Windows that glow when the sun goes. Lamps hang along the axis of a tower, one to every so many metres, and are kindled as the sun sinks; they light the wall within, and whoever stands outside sees that lit wall through every window, bright enough for the glow of the picture to gather round it. `lampsWithin` gives the light on a spot of the inner wall, measured from the axis, for any building that is hollow and round. */
import { FLAME_LIGHT_WGSL } from './flame-light.wgsl.ts';
import { f, vec3 } from '../math/wgsl-values.ts';

export const LIT_WINDOWS = { every: 5, hangs: 3.1, warm: [1, 0.5, 0.17], power: 64, pane: 5.5, near: 0.5, kindled: [0.2, 0.02], burnsBy: 0.12, evenly: 0.3 } as const;

const W = LIT_WINDOWS;

export const LIT_WINDOWS_WGSL = `
${FLAME_LIGHT_WGSL}
fn lampsKindled(sunHeight: f32) -> f32 {
  return 1.0 - smoothstep(${f(W.kindled[1])}, ${f(W.kindled[0])}, sunHeight);
}

fn paneLight(sun: vec3f, up: vec3f, seconds: f32, own: f32) -> vec3f {
  let burns = flameWavers(${f(W.burnsBy)}, seconds * 5.3 + own, seconds * 2.3 + own * 2.1);
  return ${vec3(W.warm)} * ${f(W.pane)} * burns * lampsKindled(dot(sun, up));
}

fn lampsWithin(local: vec3f, n: vec3f, tall: f32, seconds: f32) -> vec3f {
  let highest = floor((tall - ${f(W.hangs)}) / ${f(W.every)});
  let floor_ = clamp(round((local.y - ${f(W.hangs)}) / ${f(W.every)}), 0.0, max(highest, 0.0));
  let toLamp = vec3f(0.0, floor_ * ${f(W.every)} + ${f(W.hangs)}, 0.0) - local;
  let square = dot(toLamp, toLamp);
  let faces = ${f(W.evenly)} + ${f(1 - W.evenly)} * max(dot(n, toLamp) / sqrt(max(square, 1e-4)), 0.0);
  let burns = flameWavers(${f(W.burnsBy)}, seconds * 7.3 + floor_ * 2.4, seconds * 3.1 + floor_ * 5.7);
  return ${vec3(W.warm)} * flameReaches(${f(W.power)} * burns * faces, square, ${f(W.near)});
}
`;
