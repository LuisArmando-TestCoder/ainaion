/** @central Packs the giant's twelve pictures of one kind into a single sheet, so the whole body is one draw. Each tile keeps a gutter of its own edge colour, so smaller mip sizes never bleed a neighbour in. */
import jpeg from 'jpeg-js';

const GUTTER = 8;
export const SHEET = { width: 2048, height: 2816, quality: 85 };
const TILES = [[0, 0, 1024], [1024, 0, 1024], [0, 2560, 256], [768, 2560, 64], [0, 1024, 1024], [1024, 1024, 1024], [0, 2048, 512], [512, 2048, 512], [1024, 2048, 512], [256, 2560, 256], [1536, 2048, 512], [512, 2560, 256]];

const LUMINANCE = [0.2126, 0.7152, 0.0722];

const gutterOf = (side) => Math.min(GUTTER, side / 8);

export function onSheet(part, u, v) {
  const [left, top, side] = TILES[part];
  const gutter = gutterOf(side);
  const inside = (value) => gutter + Math.max(0, Math.min(1, value)) * (side - 2 * gutter);
  return [(left + inside(u)) / SHEET.width, (top + inside(v)) / SHEET.height];
}

export function sampled({ width, height, data }, u, v, channel) {
  const x = Math.max(0, Math.min(width - 1.001, u * width - 0.5));
  const y = Math.max(0, Math.min(height - 1.001, v * height - 0.5));
  const [left, top] = [Math.floor(x), Math.floor(y)];
  const at = (i, j) => data[((top + j) * width + left + i) * 4 + channel];
  const upper = at(0, 0) + (at(1, 0) - at(0, 0)) * (x - left);
  const lower = at(0, 1) + (at(1, 1) - at(0, 1)) * (x - left);
  return upper + (lower - upper) * (y - top);
}

export function shadesOf(picture, uvs) {
  const source = jpeg.decode(picture, { useTArray: true });
  return Array.from({ length: uvs.length / 2 }, (_, vertex) => LUMINANCE.reduce((sum, share, channel) => sum + (share * sampled(source, uvs[vertex * 2], uvs[vertex * 2 + 1], channel)) / 255, 0));
}

export function sheetOf(pictures) {
  const data = new Uint8Array(SHEET.width * SHEET.height * 4).fill(255);
  pictures.forEach((picture, part) => {
    const source = jpeg.decode(picture, { useTArray: true });
    const [left, top, side] = TILES[part];
    const gutter = gutterOf(side);
    const back = (pixel) => (pixel + 0.5 - gutter) / (side - 2 * gutter);
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        for (let channel = 0; channel < 3; channel++) data[((top + y) * SHEET.width + left + x) * 4 + channel] = sampled(source, back(x), back(y), channel);
      }
    }
  });
  return jpeg.encode({ width: SHEET.width, height: SHEET.height, data }, SHEET.quality).data;
}
