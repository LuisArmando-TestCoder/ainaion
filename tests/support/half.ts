const SMALLEST_EXPONENT = -14;
const FRACTION_BITS = 10;

export function toHalf(value: number): number {
  if (value === 0 || !Number.isFinite(value)) return value;
  const exponent = Math.max(Math.floor(Math.log2(Math.abs(value))), SMALLEST_EXPONENT);
  const unit = 2 ** (exponent - FRACTION_BITS);
  return Math.round(value / unit) * unit;
}

export function halves(values: Float32Array): Float32Array {
  return values.map(toHalf);
}
