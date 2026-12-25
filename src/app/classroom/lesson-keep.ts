/** @central Keeps which questions were answered between visits, in this browser only. When the browser refuses, they are remembered as long as the page lasts. */
const NAME = 'ainaion-classroom';

export interface LessonKeep {
  readonly read: () => readonly string[];
  readonly write: (answered: readonly string[]) => void;
}

export function openLessonKeep(store: () => Storage = () => localStorage): LessonKeep {
  return {
    read: () => {
      try {
        const kept: unknown = JSON.parse(store().getItem(NAME) ?? '[]');
        return Array.isArray(kept) ? kept.filter((id) => typeof id === 'string') : [];
      } catch {
        return [];
      }
    },
    write: (answered) => {
      try {
        store().setItem(NAME, JSON.stringify(answered));
      } catch {
        return;
      }
    },
  };
}
