/** @central Keeps what was worked out for the last few who asked. A picture is drawn for more than one eye: the mirror of a water looks from below and the shade from the sun, and they take turns. Whoever keeps only the very last answer works everything out anew at each turn, twice a picture. Give every eye a seat of its own instead. */
export const LAST_FEW = { eyes: 3 } as const;

export function keptForFew<Asked, Told>(stillHolds: (before: Asked, now: Asked) => boolean, tell: (asked: Asked) => Told, few: number = LAST_FEW.eyes): (asked: Asked) => Told {
  const seats: { readonly asked: Asked; readonly told: Told }[] = [];
  return (asked) => {
    const place = seats.findIndex((seat) => stillHolds(seat.asked, asked));
    const seat = place < 0 ? { asked, told: tell(asked) } : seats.splice(place, 1)[0]!;
    seats.unshift(seat);
    seats.length = Math.min(seats.length, few);
    return seat.told;
  };
}
