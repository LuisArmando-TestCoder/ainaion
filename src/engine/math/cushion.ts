export function cushioned(wish: number, room: number, cushion: number): number {
  const farthest = Math.max(0, room);
  const soft = Math.min(cushion, farthest);
  const free = farthest - soft;
  if (Math.abs(wish) <= free || soft === 0) return Math.max(-farthest, Math.min(farthest, wish));
  return Math.sign(wish) * (free + soft * (1 - Math.exp(-(Math.abs(wish) - free) / soft)));
}
