/** @central What the hotel is made of: the name of every surface, what a cell wears on its floor, its walls and its ceiling, and the colours it is dyed in. A finish is what only a craftsman can lay, and mesh/hotel/hotel-joinery.ts builds it out of plain paints. How each paint looks is painted in gpu/shaders/hotel.wgsl.ts. */

export const HOTEL_PAINTS = ['paving', 'boards', 'parquet', 'slabs', 'plaster', 'wainscot', 'beam', 'rose', 'wood', 'darkwood', 'linen', 'quilt', 'book', 'brass', 'ashlar', 'carved', 'slate', 'glow', 'charred', 'pottery', 'leaf', 'rug', 'canvas', 'marble', 'mosaic', 'velvet', 'gilt', 'stars', 'water', 'tatami', 'shoji', 'chequer', 'rock', 'lacquer', 'gem', 'bottlerow', 'chart', 'silk', 'stone', 'flag', 'mortar', 'rubble', 'iron', 'glass', 'plank', 'bookrow', 'plush', 'bottle'] as const;
export type HotelPaint = (typeof HOTEL_PAINTS)[number];

export const HOTEL_FINISHES = ['runner', 'panels', 'beams', 'coffers', 'masonry', 'books', 'bottles', 'picture'] as const;
export type HotelFinish = HotelPaint | (typeof HOTEL_FINISHES)[number];

export const SILKS = ['flowers', 'stripes', 'lozenges', 'moons', 'waves'] as const;
export type Colour = readonly [red: number, green: number, blue: number];

export interface Wear {
  readonly floor: HotelFinish;
  readonly wall: HotelFinish;
  readonly ceiling: HotelFinish;
  readonly silk: Colour;
  readonly pattern: (typeof SILKS)[number];
  readonly cloth: Colour;
  readonly wood: Colour;
  readonly stone: Colour;
  readonly lamp: Colour;
}
