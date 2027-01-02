/** @central The smoke of something that glows without a flame: a cigarette, a stick of incense, the last ember of a camp fire. It is a thin sheet of smoke and not a cloud. Each bit of it left the ember at a moment of its own, and where it is now follows from that moment and its height alone: it climbs straight while the air is calm, then waves, its edges roll in, the sheet folds over itself and thins into haze. So nothing is stored, every eye sees the same smoke, and it can be asked at any time. `smokeAt` gives the place for a share of the height and a share across the sheet, `smokeThick` how much smoke is left there, and `sheetSeen` how much denser a sheet looks along its own face, which draws the bright edge of every fold. Air that moves is a `Stir`: where somebody passed, how long ago and how fast; it carries the smoke along and leaves a curl. */
import { f } from '../math/wgsl-values.ts';

export const SMOKE_RIBBON = {
  tall: 2.1, climbs: 0.34, calm: 0.4, calmWavers: 0.16,
  waves: { by: 0.2, grows: 1.35, quick: [2.3, 3.9, 1.7, 3.1] },
  wide: { at: 0.004, widens: 0.028, unrolls: 0.13 },
  rolls: 5.2, folds: 0.34, leans: 0.05,
  thins: 9, fades: [0.5, 1], edge: 0.13,
  stir: { reach: 0.42, lasts: 1.5, drags: 0.55, curls: 0.3, tall: 1.8 },
  levels: [{ rows: 88, columns: 12 }, { rows: 34, columns: 6 }],
} as const;

const S = SMOKE_RIBBON;
const [quickX, slowX, quickZ, slowZ] = S.waves.quick;

export const SMOKE_RIBBON_WGSL = `
struct Stir {
  at: vec4f,
  goes: vec4f,
}

fn smokeUnrest(high: f32, born: f32) -> f32 {
  return max(high - ${f(S.calm)} * (1.0 + ${f(S.calmWavers)} * sin(born * 0.9)), 0.0);
}

fn smokeAt(share: vec2f, seconds: f32, own: f32, amount: f32) -> vec3f {
  let high = share.y * ${f(S.tall)} * amount;
  let born = seconds - high / ${f(S.climbs)} + own * 37.0;
  let unrest = smokeUnrest(high, born);
  let waves = ${f(S.waves.by)} * pow(unrest, ${f(S.waves.grows)});
  let way = vec2f(sin(born * ${f(quickX)} + own * 5.0) + 0.55 * sin(born * ${f(slowX)}), cos(born * ${f(quickZ)} + own * 3.0) + 0.55 * sin(born * ${f(slowZ)} + 1.3)) * waves;
  let turn = born * 0.55 + high * 0.9;
  let across = vec2f(cos(turn), sin(turn));
  let over = vec2f(-across.y, across.x);
  let wide = ${f(S.wide.at)} + ${f(S.wide.widens)} * high + ${f(S.wide.unrolls)} * unrest;
  let rolls = 0.25 + ${f(S.rolls)} * unrest;
  let bow = share.x * rolls;
  let sheet = across * sin(bow) / rolls * wide * 2.0 + over * (1.0 - cos(bow)) / rolls * wide * 2.0 * sin(born * 1.3);
  let folds = over * waves * ${f(S.folds)} * sin(born * 4.3 + share.x * 2.6);
  let draught = vec2f(sin(seconds * 0.31), cos(seconds * 0.23)) * ${f(S.leans)} * high * high;
  let level = way + sheet + folds + draught;
  return vec3f(level.x, high - 0.16 * unrest * share.x * share.x, level.y);
}

fn stirredBy(stir: Stir, at: vec3f) -> vec3f {
  let away = at.xz - stir.at.xz;
  let near = exp(-dot(away, away) * ${f(1 / S.stir.reach ** 2)}) * smoothstep(${f(S.stir.tall + 0.4)}, ${f(S.stir.tall)}, at.y - stir.at.y);
  let left = exp(-stir.at.w / ${f(S.stir.lasts)}) * (1.0 - exp(-stir.at.w * 5.0)) * step(0.0, stir.at.w);
  let moved = (stir.goes.xz * ${f(S.stir.drags)} + vec2f(-away.y, away.x) * stir.goes.w * ${f(S.stir.curls)} + away * 0.6) * near * left;
  return vec3f(moved.x, 0.1 * near * left * stir.goes.w, moved.y);
}

fn smokeThick(share: vec2f, seconds: f32, own: f32, amount: f32) -> f32 {
  let high = share.y * ${f(S.tall)} * amount;
  let unrest = smokeUnrest(high, seconds - high / ${f(S.climbs)} + own * 37.0);
  let edge = share.x * share.x;
  return (1.0 - edge * edge) * (1.0 - smoothstep(${S.fades.map(f).join(', ')}, share.y)) * smoothstep(0.0, 0.01, share.y) / (1.0 + ${f(S.thins)} * unrest);
}

fn sheetSeen(facing: f32) -> f32 {
  return ${f(S.edge)} / max(abs(facing), ${f(S.edge)});
}
`;
