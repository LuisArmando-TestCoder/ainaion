/** @central The journey from a collision in the sky to a ship of one's own, told one step at a time: begin with whichever part of the wrecks is nearest, bring the others to it in any order, draw glass, iron and hydrogen out of the world, watch two ships become one, and leave the ground. Every need, count and line of it is here. */
export const STORY = {
  needs: { sand: 4, iron: 2, hydrogen: 1 },
  holdSeconds: { first: 1.1, part: 0.7, iron: 1.2, hydrogen: 1.8 },
  handReach: 5.5,
  firstReach: 4.5,
  stoneReach: 1.8,
  carrySeconds: 3.4,
  carryLift: 9,
  risesSeconds: 3,
  forgeSeconds: 5.5,
  toldSeconds: 16,
} as const;

export type Need = 'part' | keyof typeof STORY.needs;
export type Chapter = 'calm' | 'meeting' | 'falling' | 'searching' | 'gathering' | 'forging' | 'whole';

export interface Story {
  readonly chapter: Chapter;
  readonly since: number;
  readonly held: Readonly<Record<Need, number>>;
  readonly wanted: Readonly<Record<Need, number>>;
}

const NEEDS: readonly Need[] = ['part', 'sand', 'iron', 'hydrogen'];
export const untoldStory = (parts: number): Story => ({ chapter: 'calm', since: 0, held: { part: 0, sand: 0, iron: 0, hydrogen: 0 }, wanted: { part: parts, ...STORY.needs } });

export const turned = (story: Story, chapter: Chapter, now: number): Story => ({ ...story, chapter, since: now });
export const lacks = ({ chapter, held, wanted }: Story, need: Need): boolean => chapter === 'gathering' && held[need] < wanted[need];
export const nextNeed = (story: Story): Need | undefined => NEEDS.find((need) => lacks(story, need));

export function gained(story: Story, need: Need, now: number): Story {
  if (!lacks(story, need)) return story;
  const richer = { ...story, held: { ...story.held, [need]: story.held[need] + 1 } };
  return nextNeed(richer) ? richer : turned(richer, 'forging', now);
}

export type AtHand = 'first' | 'part' | 'iron' | 'hydrogen' | 'ship';
export type Seated = 'afoot' | 'standing' | 'lifting' | 'flying' | 'landing';

export interface Moment {
  readonly atHand: AtHand | undefined;
  readonly seat: Seated;
  readonly now: number;
  readonly seatedFor: number;
  readonly hasFlown: boolean;
  readonly foundNoGround: boolean;
  readonly isOnSand: () => boolean;
}

export interface Told {
  readonly line: string;
  readonly tally: string;
}

const SEEKING: Readonly<Record<Need, string>> = {
  part: 'Bring in the other parts. Each one smokes where it fell.',
  sand: 'Find sand. The embers will melt it into glass.',
  iron: 'Find a stone and draw out its iron.',
  hydrogen: 'Wade into water and draw out its hydrogen.',
};

const OFFERED: Readonly<Record<AtHand, string>> = {
  first: 'Hold E to begin your ship with this part.',
  part: 'Hold E to wake this part.',
  iron: 'Hold E to draw iron from the stone.',
  hydrogen: 'Hold E to draw hydrogen from the water.',
  ship: 'Press E to climb in.',
};

const DIG_HERE = 'Hold F to dig sand. The embers will melt it into glass.';

const NAMES: Readonly<Record<Need, string>> = { part: 'Parts', sand: 'Glass', iron: 'Iron', hydrogen: 'Hydrogen' };
const tallyOf = ({ held, wanted }: Story): string => NEEDS.map((need) => `${NAMES[need]} ${held[need]} of ${wanted[need]}`).join('   ');

function aboard({ seat, hasFlown, seatedFor, foundNoGround }: Moment): string {
  if (seat === 'standing') return hasFlown ? 'Hold Space to lift off. Press E to step out.' : 'She is awake. Hold Space to lift off.';
  if (seat === 'landing') return '';
  if (foundNoGround) return 'There is no open ground to land on here.';
  return !hasFlown || seatedFor < STORY.toldSeconds ? 'Steer with the mouse or the arrows. W and S set the speed, A and D roll, Shift boosts, E lands.' : '';
}

export function toldBy(story: Story, moment: Moment): Told {
  if (moment.seat !== 'afoot') return { line: aboard(moment), tally: '' };
  const offered = moment.atHand && OFFERED[moment.atHand];
  switch (story.chapter) {
    case 'calm':
    case 'meeting':
      return { line: '', tally: '' };
    case 'falling':
      return { line: 'Two ships have struck each other. Watch where they fall.', tally: '' };
    case 'searching':
      return { line: offered ?? 'Follow the smoke. Your ship can begin with any part.', tally: '' };
    case 'gathering':
      return { line: offered ?? (nextNeed(story) === 'sand' && moment.isOnSand() ? DIG_HERE : SEEKING[nextNeed(story)!]), tally: tallyOf(story) };
    case 'forging':
      return { line: 'Two ships become one.', tally: '' };
    case 'whole':
      return { line: offered ?? (moment.hasFlown ? '' : 'Your ship is waiting for you.'), tally: '' };
  }
}
