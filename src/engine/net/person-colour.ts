/** @central The colour by which people tell each other apart. The relay picks it from where a line comes from, and only this small number ever leaves the relay: nought is nobody's, and the others go once round the wheel of hues. `colourFrom` folds the bytes of a keyed digest, so no address can be read back from a colour. */
export const PERSON_COLOURS = 192;
export const NO_COLOUR = 0;

export const isColour = (told: number): boolean => Number.isInteger(told) && told >= NO_COLOUR && told <= PERSON_COLOURS;

export const colourFrom = (digest: Uint8Array): number => 1 + (((digest[0] ?? 0) * 256 + (digest[1] ?? 0)) % PERSON_COLOURS);
