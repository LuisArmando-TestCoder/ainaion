/** @central Packs line pictures into the bytes a page carries: one pack for the menu, one for the laboratory. */
import { packedPicture } from '../../src/app/pictures/line-form.ts';
import { packLineModels, type PackedPicture } from '../../src/app/pictures/line-models.ts';
import { LABORATORY_PICTURES } from './laboratory.ts';
import { type LinePicture, PICTURES } from './pictures.ts';

const packed = (group: string, pictures: Readonly<Record<string, () => LinePicture>>): readonly PackedPicture[] => Object.entries(pictures).map(([name, make]) => {
  const { form, ...movement } = make();
  return packedPicture(`${group} ${name}`, form, movement);
});
export const linePictures = (): readonly PackedPicture[] => Object.entries(PICTURES).flatMap(([group, pictures]) => packed(group, pictures));
export const laboratoryPictures = (): readonly PackedPicture[] => packed('laboratory', LABORATORY_PICTURES);
export const lineModelBytes = (): Uint8Array => packLineModels(linePictures());
export const laboratoryModelBytes = (): Uint8Array => packLineModels(laboratoryPictures());
