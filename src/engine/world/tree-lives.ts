/** @central The lives a tree can have had. Trees of one kind share their models, so a model is not any tree but one that lived through something: TREE_LIVES says what each of them heard from its place, in the words of engine/mappings/places, and whoever grows a model bends it by them. `lifeAt` finds the life that fits a place best, with a little luck, so trees that stand together are alike and never the same. Where a plant picks its model by its `own` number from nought to one, `livedOwn` gives that number back with the life in it. */
import { type Place, PLACE_SAYS, PLACELESS } from '../mappings/places/index.ts';

export interface TreeLife {
  readonly name: string;
  readonly like: string;
  readonly place: Place;
}

export const TREE_LIVES: readonly TreeLife[] = [
  { name: 'young', like: 'smooth and straight, with every bough still on it', place: { ...PLACELESS, aged: -0.8, rich: 0.2, shaded: 0.1 } },
  { name: 'sheltered', like: 'drawn up tall and slender among its neighbours, mossy to the shoulder', place: { ...PLACELESS, shaded: 0.8, damp: 0.5, rich: 0.3 } },
  { name: 'windblown', like: 'low, wide and swept to one side on poor ground', place: { ...PLACELESS, shaded: -0.8, damp: -0.4, rich: -0.4, cold: 0.3, steep: 0.4, aged: 0.2 } },
  { name: 'old', like: 'stout, knotted and roped, with dead wood in its crown', place: { ...PLACELESS, aged: 0.9, damp: 0.2, rich: 0.1 } },
];

export const LIFE_LUCK = 0.7;

export function lifeAt(place: Place, rollFor: (life: number) => number): number {
  const strangeness = TREE_LIVES.map((life, index) => Math.sqrt(PLACE_SAYS.reduce((sum, word) => sum + (life.place[word] - place[word]) ** 2, 0)) + LIFE_LUCK * rollFor(index));
  return strangeness.indexOf(Math.min(...strangeness));
}

const MIXES = [7.13, 11.71, 17.29, 23.57] as const;
const fraction = (value: number): number => value - Math.floor(value);

export function livedOwn(place: Place, own: number): number {
  const lives = TREE_LIVES.length;
  const life = lifeAt(place, (index) => fraction(own * lives * MIXES[index % MIXES.length]!));
  return (life + fraction(own * lives)) / lives;
}

export const livedVariant = (own: number): number => Math.min(TREE_LIVES.length - 1, Math.floor(own * TREE_LIVES.length));
