/** @central What is far off or only seen and heard need not move between two pictures nobody sees. A slow picture catches up with up to four steps, and whatever is `paced` here takes them as one long step before the picture is drawn. At one step a picture nothing changes. Only hand over what nobody can touch, and what glides by how far apart its steps were, like app/in-between.ts. */
type Step = (seconds: number) => void;

export interface OncePicture {
  readonly turn: (isLastBeforePicture: boolean) => void;
  readonly paced: (step: Step) => Step;
}

export function createOncePicture(): OncePicture {
  let isDue = true;
  return {
    turn: (isLastBeforePicture) => {
      isDue = isLastBeforePicture;
    },
    paced: (step) => {
      let owed = 0;
      return (seconds) => {
        owed += seconds;
        if (!isDue) return;
        const passed = owed;
        owed = 0;
        step(passed);
      };
    },
  };
}
