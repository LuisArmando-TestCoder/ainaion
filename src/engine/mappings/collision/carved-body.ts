/** @central A carved figure as hands meet it (geometry/carved.ts): the very formula its closest picture is laid from, so a hand lies between two curls of a mane. The formula grows by at most `steepest` metres for each metre, so its number over that is never larger than the truth, and nothing has to be laid or kept. */
import type { Vec3 } from '../../math/vec3.ts';
import type { Skin } from '../geometry/index.ts';
import { bounded, type LayeredBody, TOUCHED_BODY } from './body.ts';

export const CARVED_BODY = { steepest: 2.5 } as const;

export const carvedBody = (skin: Skin, middle: Vec3, reach: number): LayeredBody => bounded(middle, reach, (at, within) => {
  const metres = skin(...at);
  return within <= TOUCHED_BODY.asksOnlySide ? Math.sign(metres) * within : metres / CARVED_BODY.steepest;
});
