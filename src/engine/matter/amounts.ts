/** @central How amounts are written. A count of atoms is a whole number of any length, shown as its groups of three digits with the prefix each group carries, as how many groups of zeros it holds, and in scientific notation. */
export const PREFIXES = ['', 'kilo', 'mega', 'giga', 'tera', 'peta', 'exa', 'zetta', 'yotta', 'ronna', 'quetta'] as const;
export const PREFIX_LETTERS = ['', 'k', 'M', 'G', 'T', 'P', 'E', 'Z', 'Y', 'R', 'Q'] as const;
export const AVOGADRO = 602214076000000000000000n;
const SHOWN_DIGITS = 4;

export interface DigitGroup {
  readonly digits: string;
  readonly prefix: string;
  readonly power: number;
}

export function digitGroups(count: bigint): readonly DigitGroup[] {
  const written = count.toString();
  const total = Math.ceil(written.length / 3);
  return Array.from({ length: total }, (_, index) => {
    const step = total - 1 - index;
    const end = written.length - step * 3;
    return { digits: written.slice(Math.max(0, end - 3), end), prefix: PREFIXES[step] ?? `10^${step * 3}`, power: step * 3 };
  });
}

export const groupsOfThree = (count: bigint): number => digitGroups(count).length - 1;

export interface Scientific {
  readonly lead: string;
  readonly power: number;
}

export function scientific(count: bigint): Scientific {
  const written = count.toString();
  const power = written.length - 1;
  if (count === 0n) return { lead: '0', power: 0 };
  const kept = SHOWN_DIGITS - 1;
  const rounded = power > kept ? (count + 5n * 10n ** BigInt(power - kept - 1)) / 10n ** BigInt(power - kept) : count * 10n ** BigInt(kept - power);
  const digits = rounded.toString();
  const carried = digits.length > SHOWN_DIGITS ? 1 : 0;
  const fraction = digits.slice(1, SHOWN_DIGITS).replace(/0+$/, '');
  return { lead: fraction ? `${digits[0]}.${fraction}` : digits[0]!, power: power + carried };
}

export function spoken(count: bigint): string {
  const groups = digitGroups(count);
  const [first, second] = groups;
  if (!first || groups.length === 1) return count.toString();
  const fraction = second!.digits.slice(0, 3 - first.digits.length).replace(/0+$/, '');
  const { lead, power } = scientific(count);
  return groups.length > PREFIXES.length ? `${lead} × 10^${power}` : `${first.digits}${fraction ? `.${fraction}` : ''} ${first.prefix}`;
}

export function gramsOf(count: bigint, massOfOne: number): number {
  return (Number(count) * massOfOne) / Number(AVOGADRO);
}

export function atomsInGrams(grams: number, massOfOne: number): bigint {
  if (!(grams > 0)) return 0n;
  const [lead, power] = ((grams / massOfOne) * 6.02214076).toExponential(15).split('e') as [string, string];
  const shift = Number(power) + 23 - 15;
  const digits = BigInt(lead.replace('.', ''));
  return shift >= 0 ? digits * 10n ** BigInt(shift) : digits / 10n ** BigInt(-shift);
}
