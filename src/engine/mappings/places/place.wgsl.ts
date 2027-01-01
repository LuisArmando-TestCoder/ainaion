/** @central What a place tells every thing in it, in six numbers, the same for a petal and for a giant. Each runs from -1 to 1 and nought means that nobody has said anything, so `PLACELESS`, all noughts, is a thing by itself and must look right: a place only ever bends a thing away from that. `damp` is parched to soaked; `steep` is level, at nought, to a wall; `shaded` is open to sun and wind all day to never lit; `rich` is bare ground to deep dark earth; `cold` is mild, at nought, to frozen; `aged` is new and whole to old, worn and dirty. A parent hands its place down with `handedDown(parent, own)`, which adds what the child knows of itself and keeps each number in its range, so places stack as deep as anyone likes: a planet, a valley, a path, a stone. Read it once for each thing where that is enough, for each plant or body and not for each pixel. A thing that walks goes from one place to the next with `easedToward`, so it never changes at a border. A layered texture hears it by name: a grammar lists some of `PLACE_SAYS` in `hears`, and `saidByPlace` writes them out in that order for the call. PLACE_WGSL is its twin on the graphics card and needs nothing. */
export const PLACE_SAYS = ['damp', 'steep', 'shaded', 'rich', 'cold', 'aged'] as const;

export type PlaceWord = (typeof PLACE_SAYS)[number];
export type Place = Readonly<Record<PlaceWord, number>>;

const placeOf = (said: (word: PlaceWord) => number): Place => Object.fromEntries(PLACE_SAYS.map((word) => [word, said(word)])) as Place;
const isWord = (name: string): name is PlaceWord => (PLACE_SAYS as readonly string[]).includes(name);

export const PLACELESS: Place = placeOf(() => 0);

export const handedDown = (parent: Place, own: Partial<Place>): Place => placeOf((word) => Math.min(Math.max(parent[word] + (own[word] ?? 0), -1), 1));

export const easedToward = (from: Place, to: Place, share: number): Place => placeOf((word) => from[word] + (to[word] - from[word]) * share);

export type Hears = Partial<Record<PlaceWord, number>>;

export const heardFrom = (hears: Hears | undefined, place: Place): number => (hears ? Math.max(0, PLACE_SAYS.reduce((sum, word) => sum + (hears[word] ?? 0) * place[word], 1)) : 1);

export const saidByPlace = (hears: readonly string[], place = 'place'): string => hears.map((name) => (isWord(name) ? `${place}.${name}` : name)).join(', ');

const each = (write: (word: PlaceWord) => string, between = ', '): string => PLACE_SAYS.map(write).join(between);

export const PLACE_WGSL = `
struct Place {
  ${each((word) => `${word}: f32,`, '\n  ')}
}

const PLACELESS = Place(${each(() => '0.0')});

fn handedDown(parent: Place, own: Place) -> Place {
  return Place(${each((word) => `clamp(parent.${word} + own.${word}, -1.0, 1.0)`)});
}
`;
