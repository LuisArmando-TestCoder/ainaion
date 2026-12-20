export interface MinHeap<T> {
  readonly push: (item: T, priority: number) => void;
  readonly pop: () => T | undefined;
  readonly size: () => number;
}

export function createMinHeap<T>(): MinHeap<T> {
  const items: T[] = [];
  const priorities: number[] = [];
  const swap = (a: number, b: number): void => {
    [items[a], items[b]] = [items[b], items[a]];
    [priorities[a], priorities[b]] = [priorities[b], priorities[a]];
  };
  const rise = (start: number): void => {
    let index = start;
    while (index > 0) {
      const parent = (index - 1) >> 1;
      if (priorities[parent] <= priorities[index]) return;
      swap(parent, index);
      index = parent;
    }
  };
  const sink = (start: number): void => {
    let index = start;
    for (;;) {
      const smallest = [2 * index + 1, 2 * index + 2].filter((child) => child < items.length).reduce((best, child) => (priorities[child] < priorities[best] ? child : best), index);
      if (smallest === index) return;
      swap(smallest, index);
      index = smallest;
    }
  };
  return {
    push: (item, priority) => {
      items.push(item);
      priorities.push(priority);
      rise(items.length - 1);
    },
    pop: () => {
      if (items.length === 0) return undefined;
      const top = items[0];
      swap(0, items.length - 1);
      items.pop();
      priorities.pop();
      sink(0);
      return top;
    },
    size: () => items.length,
  };
}
