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
  companyToldSeconds: 7,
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

export type Company = 'ground' | 'rising' | 'above' | 'coming';

export interface Moment {
  readonly atHand: AtHand | undefined;
  readonly seat: Seated;
  readonly now: number;
  readonly seatedFor: number;
  readonly hasFlown: boolean;
  readonly foundNoGround: boolean;
  readonly isOnSand: () => boolean;
  readonly company: Company;
  readonly isShipNear: boolean;
  readonly companyFor: number;
}

export interface Told {
  readonly line: string;
  readonly tally: string;
}

const SEEKING: Readonly<Record<Need, string>> = {
  part: 'Apporta le altere partes. Cata un fuma ubi illo ha cadite.',
  sand: 'Trova arena. Le brasas lo fundera in vitro.',
  iron: 'Trova un petra e extrahe su ferro.',
  hydrogen: 'Entra in aqua e extrahe su hydrogeno.',
};

const OFFERED: Readonly<Record<AtHand, string>> = {
  first: 'Tene E pro comenciar tu nave con iste parte.',
  part: 'Tene E pro eveliar iste parte.',
  iron: 'Tene E pro extraher ferro del petra.',
  hydrogen: 'Tene E pro extraher hydrogeno del aqua.',
  ship: 'Preme E pro entrar.',
};

const DIG_HERE = 'Tene F pro excavar arena. Le brasas lo fundera in vitro.';

const NAMES: Readonly<Record<Need, string>> = { part: 'Partes', sand: 'Vitro', iron: 'Ferro', hydrogen: 'Hydrogeno' };
const tallyOf = ({ held, wanted }: Story): string => NEEDS.map((need) => `${NAMES[need]} ${held[need]} de ${wanted[need]}`).join('   ');

function aboard({ seat, hasFlown, seatedFor, foundNoGround }: Moment): string {
  if (seat === 'standing') return hasFlown ? 'Tene Spatio pro decollar. Preme E pro exir.' : 'Le nave es eveliate. Tene Spatio pro decollar.';
  if (seat === 'landing') return '';
  if (foundNoGround) return NO_GROUND;
  return !hasFlown || seatedFor < STORY.toldSeconds ? 'Guida con le mus o le sagittas. W e S fixa le velocitate, A e D rola, Shift accelera, E atterra.' : '';
}

const NO_GROUND = 'Hic il non ha terra aperte pro atterrar.';

function company({ atHand, hasFlown, foundNoGround, company: stage, companyFor, isShipNear }: Moment): string {
  if (foundNoGround) return NO_GROUND;
  if (stage === 'rising') return 'Tu nave ascende pro accompaniar te.';
  if (stage === 'coming') return 'Tu nave descende a te.';
  if (stage === 'above') return companyFor < STORY.companyToldSeconds ? 'Tu nave te accompania in alto. Preme N pro appellar lo.' : '';
  if (atHand === 'ship') return 'Preme E pro entrar, N pro inviar tu nave al celo.';
  return hasFlown ? '' : isShipNear ? 'Tu nave te attende. Preme N pro inviar lo al celo.' : 'Tu nave te attende. Preme N pro appellar lo.';
}

export function toldBy(story: Story, moment: Moment): Told {
  if (moment.seat !== 'afoot') return { line: aboard(moment), tally: '' };
  const offered = moment.atHand && OFFERED[moment.atHand];
  switch (story.chapter) {
    case 'calm':
    case 'meeting':
      return { line: '', tally: '' };
    case 'falling':
      return { line: 'Duo naves ha collidite. Observa ubi illos cade.', tally: '' };
    case 'searching':
      return { line: offered ?? 'Seque le fumo. Tu nave pote comenciar con omne parte.', tally: '' };
    case 'gathering':
      return { line: offered ?? (nextNeed(story) === 'sand' && moment.isOnSand() ? DIG_HERE : SEEKING[nextNeed(story)!]), tally: tallyOf(story) };
    case 'forging':
      return { line: 'Duo naves deveni un.', tally: '' };
    case 'whole':
      return { line: company(moment), tally: '' };
  }
}
