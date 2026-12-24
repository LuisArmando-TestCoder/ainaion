export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, by) => [a[0] * by, a[1] * by, a[2] * by];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const size = (a) => Math.sqrt(dot(a, a));
export const apart = (a, b) => size(sub(a, b));
export const unit = (a) => scale(a, 1 / (size(a) || 1));
export const mix = (a, b, share) => add(a, scale(sub(b, a), share));
export const mean = (points) => scale(points.reduce(add, [0, 0, 0]), 1 / Math.max(1, points.length));
export const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
export const smooth = (value) => {
  const t = clamp(value, 0, 1);
  return t * t * (3 - 2 * t);
};

export function nearestOnSegment(point, from, to) {
  const along = sub(to, from);
  const share = clamp(dot(sub(point, from), along) / (dot(along, along) || 1), 0, 1);
  return { share, away: apart(point, add(from, scale(along, share))) };
}
