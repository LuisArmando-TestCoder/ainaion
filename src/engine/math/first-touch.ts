/** @central How far a line goes before it comes near anything, when every point can tell how much room it has round it. Each answer is a ball of open air, and the line is free as far as the balls overlap. So the next ball is asked for where it should just touch the last one, guessed from how the room grew or shrank between the last two: along a wall that is twice as far as the room itself, away from it much farther. If the two balls leave a stretch between them unseen, the line goes only to the end of the ball it knows. The answer is as safe as a line of small steps, for a third of the questions. FIRST_TOUCH holds how eager the guess is. */

export const FIRST_TOUCH = { eager: 0.95, farthest: 8 } as const;

export type RoomAt = (metres: number) => number;

const nextAfter = (room: number, grows: number): number => room * Math.min(FIRST_TOUCH.farthest, Math.max(1, (2 * FIRST_TOUCH.eager) / Math.max(Number.EPSILON, 1 - grows)));

export function firstTouch(roomAt: RoomAt, from: number, to: number, near: number): number | null {
  let [metres, room, grows] = [from, roomAt(from), 0];
  while (room > near) {
    if (metres + room >= to) return null;
    const onward = Math.min(to - metres, nextAfter(room, grows));
    const ahead = roomAt(metres + onward);
    grows = (ahead - room) / onward;
    const isSeenWhole = ahead > 0 && room + ahead >= onward;
    [metres, room] = isSeenWhole ? [metres + onward, ahead] : [metres + room, roomAt(metres + room)];
  }
  return metres;
}
