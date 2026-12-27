/** @central Keeps the life in the world between visits, in this browser only, so that whoever comes back goes on where they were. It is written every few seconds and once more when the page is left. When the browser refuses, the world still works and simply begins again next time. */
import { type Life, lifeFrom } from './life.ts';

export const LIFE_KEEP = { everySeconds: 5 } as const;

export interface LifeKeep {
  readonly read: () => Life | undefined;
  readonly write: (life: Life) => void;
  readonly forget: () => void;
}

export function openLifeKeep(seed: number, store: () => Storage = () => localStorage): LifeKeep {
  const name = `ainaion-life-${seed}`;
  return {
    read: () => {
      try {
        return lifeFrom(JSON.parse(store().getItem(name) ?? 'null'));
      } catch {
        return undefined;
      }
    },
    write: (life) => {
      try {
        store().setItem(name, JSON.stringify(life));
      } catch {
        return;
      }
    },
    forget: () => {
      try {
        store().removeItem(name);
      } catch {
        return;
      }
    },
  };
}

export const NO_LIFE_KEEP: LifeKeep = { read: () => undefined, write: () => undefined, forget: () => undefined };

export interface LifeWriter {
  readonly step: (seconds: number) => void;
}

export function createLifeWriter(keep: LifeKeep, record: () => Life | undefined, page: Pick<Window, 'addEventListener'>, signal: AbortSignal): LifeWriter {
  let since = 0;
  const write = (): void => {
    since = 0;
    const life = record();
    if (life) keep.write(life);
  };
  page.addEventListener('pagehide', write, { signal });
  page.addEventListener('visibilitychange', write, { signal });
  return {
    step: (seconds) => {
      since += seconds;
      if (since >= LIFE_KEEP.everySeconds) write();
    },
  };
}
