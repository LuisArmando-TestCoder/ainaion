/** @central What the hotel is made of: the name of every surface, what a cell wears on its floor, its walls and its ceiling, and the colours it is dyed in. How each looks is painted in gpu/shaders/hotel.wgsl.ts. */

export const HOTEL_PAINTS = ['paving', 'boards', 'parquet', 'runner', 'treads', 'plaster', 'panels', 'beams', 'wood', 'darkwood', 'linen', 'quilt', 'books', 'brass', 'ashlar', 'carved', 'slate', 'glow', 'fire', 'pottery', 'leaf', 'rug', 'keys', 'picture', 'marble', 'mosaic', 'velvet', 'gilt', 'stars', 'water', 'tatami', 'shoji', 'chequer', 'rock', 'coffers', 'lacquer', 'gem', 'bottles', 'chart', 'silk', 'stone', 'flag', 'mortar', 'rubble', 'iron', 'glass', 'plank'] as const;
export type HotelPaint = (typeof HOTEL_PAINTS)[number];

export const SILKS = ['flowers', 'stripes', 'lozenges', 'moons', 'waves'] as const;
export type Colour = readonly [red: number, green: number, blue: number];

export interface Wear {
  readonly floor: HotelPaint;
  readonly wall: HotelPaint;
  readonly ceiling: HotelPaint;
  readonly silk: Colour;
  readonly pattern: (typeof SILKS)[number];
  readonly cloth: Colour;
  readonly wood: Colour;
  readonly stone: Colour;
  readonly lamp: Colour;
}
