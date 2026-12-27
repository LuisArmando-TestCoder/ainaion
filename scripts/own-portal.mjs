/** @central Lets a script open a portal as a player does and turn the being so that walking ahead leads through it. The camera looks from the side, so a few trial steps tell which way ahead is. */
import { cross, distanceBetween, dot, normalize, rotateAround, scale, sub } from '../src/engine/math/vec3.ts';

const OPENS_IN = 1.2;
const PROBE = 0.6;
const MOST_PRESSES = 3;
const BEFORE_HIM = 7.5;

const advance = (page, seconds) => page.evaluate((lasts) => window.ainaion.advance(lasts), seconds);
const pairNow = (page) => page.evaluate(() => window.ainaion.state().portals.pair);
const positionNow = (page) => page.evaluate(() => window.ainaion.state().position);

export async function openOwnPortal(page) {
  for (let press = 0; press < MOST_PRESSES; press++) {
    await page.keyboard.press('KeyT');
    await advance(page, OPENS_IN);
    const pair = await pairNow(page);
    if (pair && distanceBetween(pair.near.origin, await positionNow(page)) < BEFORE_HIM) return;
  }
  throw new Error('no portal opened');
}

export async function faceOwnPortal(page) {
  const start = await positionNow(page);
  const { near, far } = await pairNow(page);
  const ahead = scale(near.normal, -1);
  const face = (way) => page.evaluate((at, facing) => window.ainaion.standAt(at, facing), start, way);
  await face(ahead);
  await page.keyboard.down('KeyW');
  await advance(page, PROBE);
  await page.keyboard.up('KeyW');
  const walked = sub(await positionNow(page), start);
  await face(rotateAround(ahead, normalize(start), -Math.atan2(dot(cross(ahead, walked), normalize(start)), dot(ahead, walked))));
  await advance(page, PROBE);
  return { start, near, far };
}
