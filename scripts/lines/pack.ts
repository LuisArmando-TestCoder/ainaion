/** @central Packs the menu's line pictures into the bytes the page carries. */
import { packedPicture } from '../../src/app/pictures/line-form.ts';
import { packLineModels, type PackedPicture } from '../../src/app/pictures/line-models.ts';
import { PICTURES } from './pictures.ts';

export const linePictures = (): readonly PackedPicture[] => Object.entries(PICTURES).flatMap(([group, pictures]) => Object.entries(pictures).map(([name, make]) => {
  const { form, ...movement } = make();
  return packedPicture(`${group} ${name}`, form, movement);
}));
export const lineModelBytes = (): Uint8Array => packLineModels(linePictures());
