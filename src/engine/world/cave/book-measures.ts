/** @central The one size of a book. BOOK holds the measures of the magic book as it would be at a `size` of 1, and that `size`, in metres. Every book of the world is as large as it, floating, in a hand, at the belt, on a shelf, on a table or seen through a window, and a loose page is a page of it: whoever builds one asks SHUT_SIZE or OPEN_SIZE, in metres of the world, and furniture is made to fit them. */
export const BOOK = {
  size: 0.38,
  page: { wide: 0.52, tall: 0.72 },
  thick: 0.042,
  cover: 0.012,
  overhang: 0.014,
  hovers: 1.32,
  fromWall: 6,
  clear: 3,
  blocks: { body: 0.27, height: 3 },
  shadow: 1.1,
  text: { letter: 0.026, knitted: 0.8, title: 1.2, side: 0.048, top: 0.062, bottom: 0.05 },
  opening: 0.36,
} as const;

export const BOARD_WIDE = BOOK.page.wide + BOOK.overhang + BOOK.cover;
const TALL = (BOOK.page.tall + 2 * BOOK.overhang) * BOOK.size;
export const SHUT_SIZE = { tall: TALL, deep: BOARD_WIDE * BOOK.size, thick: 2 * (BOOK.thick + BOOK.cover) * BOOK.size } as const;
export const OPEN_SIZE = { tall: TALL, long: 2 * (BOOK.thick + BOOK.page.wide + BOOK.overhang) * BOOK.size } as const;
