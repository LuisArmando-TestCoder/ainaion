/** @central Which hotel wears which style. */
import { DAWN_STYLE } from './dawn-style.ts';
import { HOUSE_STYLE } from './house-style.ts';
import { DUSK_STYLE } from './dusk-style.ts';
import type { HotelName } from './hotel-measures.ts';
import type { HotelStyle } from './hotel-theme.ts';

export const HOTEL_STYLES: Readonly<Record<HotelName, HotelStyle>> = { dusk: DUSK_STYLE, dawn: DAWN_STYLE, house: HOUSE_STYLE };
