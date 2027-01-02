/** @central What somebody may wear over their body, whichever body that is. An outfit is the set of garments that are on, and it is never changed: putting one on or taking it off gives a new outfit. Each garment keeps its own shape, skin and movement in its own place and asks here only for its name. To add one, name it at the end of GARMENTS, never before another, because its place in that list is its bit on the line to the other players and a page that does not know a garment leaves it out. */
export const GARMENTS = ['poncho', 'mask'] as const;
export type Garment = (typeof GARMENTS)[number];
export type Outfit = ReadonlySet<Garment>;

export const UNDRESSED: Outfit = new Set();

export const isGarment = (name: unknown): name is Garment => GARMENTS.some((each) => each === name);

export const outfitWith = (outfit: Outfit, garment: Garment, isOn: boolean): Outfit => new Set(GARMENTS.filter((each) => (each === garment ? isOn : outfit.has(each))));

export const outfitBits = (outfit: Outfit): number => GARMENTS.reduce((bits, garment, place) => bits | (Number(outfit.has(garment)) << place), 0);

export const outfitIn = (bits: number): Outfit => (bits > 0 ? new Set(GARMENTS.filter((_, place) => (bits & (1 << place)) !== 0)) : UNDRESSED);
