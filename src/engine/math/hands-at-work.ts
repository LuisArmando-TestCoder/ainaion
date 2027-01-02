/** @central Shares chores among several workers. While somebody waits, every worker takes one chore at a time and the most urgent goes first. After `calm`, when nobody waits any more, only the first `keeps` workers go on, each with a few chores ahead so that none stands idle, and every other is let go the moment its last chore is done, which gives back its memory and its processor to whoever is playing. */
export type Hand<Chore> = (chore: Chore) => Promise<unknown>;

export interface Rest {
  readonly keeps: number;
  readonly letGo: (hand: number) => void;
}

export const everyoneStays: Rest = { keeps: Infinity, letGo: () => undefined };

export interface HandsAtWork<Chore> {
  readonly ask: (chore: Chore) => Promise<unknown>;
  readonly calm: () => void;
}

export interface Sharing<Chore> {
  readonly ahead: number;
  readonly mostUrgent: (waiting: readonly Chore[]) => number;
  readonly rest?: Rest;
}

interface Waiting<Chore> {
  readonly chore: Chore;
  readonly settle: (answer: unknown) => void;
  readonly fail: (reason: unknown) => void;
}

export function createHandsAtWork<Chore>(hands: readonly Hand<Chore>[], { ahead, mostUrgent, rest: { keeps, letGo } = everyoneStays }: Sharing<Chore>): HandsAtWork<Chore> {
  const busy = hands.map(() => 0);
  const waiting: Waiting<Chore>[] = [];
  const gone = new Set<number>();
  let isCalm = false;
  const helping = (): number => (isCalm ? Math.min(keeps, hands.length) : hands.length);
  const restSpareHands = (): void =>
    busy.forEach((chores, hand) => {
      if (hand < helping() || chores > 0 || gone.has(hand)) return;
      gone.add(hand);
      letGo(hand);
    });
  const share = (): void => {
    restSpareHands();
    while (waiting.length > 0) {
      const free = busy.indexOf(Math.min(...busy.slice(0, helping())));
      if (busy[free]! >= (isCalm ? ahead : 1)) return;
      const [{ chore, settle, fail }] = waiting.splice(mostUrgent(waiting.map((each) => each.chore)), 1) as [Waiting<Chore>];
      busy[free]! += 1;
      hands[free]!(chore).then((answer) => {
        busy[free]! -= 1;
        settle(answer);
        share();
      }).catch(fail);
    }
  };
  return {
    ask: (chore) =>
      new Promise((settle, fail) => {
        waiting.push({ chore, settle, fail });
        share();
      }),
    calm: () => {
      isCalm = true;
      share();
    },
  };
}
