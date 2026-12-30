/** @central The marks a pilot sees over the picture: where the nose points, which rock the cannons follow and how far off it is, and the way home when the planet is small or behind. They are placed from the same camera as the picture. */
import type { CameraPose } from '../engine/camera/index.ts';
import { add, length, normalize, scale, sub, type Vec3 } from '../engine/math/index.ts';
import { type PlanetName, type Rush, seenFrom } from '../engine/world/index.ts';
import { lensOf } from './portal-views.ts';

export interface Marked {
  readonly aim: Vec3;
  readonly rock: { readonly at: Vec3; readonly radius: number; readonly metres: number } | null;
  readonly toward: { readonly at: Vec3; readonly metres: number } | null;
  readonly home: { readonly at: Vec3; readonly metres: number; readonly planet: PlanetName } | null;
  readonly course: { readonly at: Vec3; readonly metres: number; readonly planet: PlanetName; readonly seconds: number | null } | null;
}

export interface FlightMarks {
  readonly show: (marked: Marked | null, camera: CameraPose, rush: Rush, width: number, height: number) => void;
}

export const MARKS = { edge: 0.88, leastRock: 26, widest: 0.6, turnsLabel: 0.6 } as const;

export function placedOn(matrix: Float32Array, [x, y, z]: Vec3): { readonly x: number; readonly y: number; readonly isAhead: boolean } {
  const row = (at: number): number => matrix[at]! * x + matrix[at + 4]! * y + matrix[at + 8]! * z + matrix[at + 12]!;
  const deep = row(3);
  const isAhead = deep > 1e-3;
  const by = Math.max(1e-3, Math.abs(deep));
  const [across, up] = [row(0) / by, row(1) / by];
  const out = Math.max(Math.abs(across), Math.abs(up)) / MARKS.edge;
  const kept = isAhead ? Math.max(1, out) : Math.max(1e-3, out);
  return { x: across / kept, y: up / kept, isAhead };
}

export function bentTo(at: Vec3, eye: Vec3, { toward, beta }: Rush): Vec3 {
  const away = sub(at, eye);
  return beta > 0 ? add(eye, scale(seenFrom(normalize(away), toward, beta), length(away))) : at;
}

const CALLED: Readonly<Record<PlanetName, string>> = { terra: 'Casa', voluna: 'Voluna' };

export const farOff = (metres: number): string => (metres >= 1e9 ? `${(metres / 1e9).toFixed(1).replace('.', ',')} milliones km` : metres < 1000 ? `${Math.round(metres)} m` : `${(metres / 1000).toFixed(metres < 10000 ? 1 : 0)} km`);

export function createFlightMarks(element: HTMLElement | null): FlightMarks {
  const part = (name: string): HTMLElement | null => element?.querySelector<HTMLElement>(`[data-mark="${name}"]`) ?? null;
  const [aim, rock, toward, home, course] = [part('aim'), part('rock'), part('toward'), part('home'), part('course')];
  const label = (mark: HTMLElement | null, words: string): void => {
    const written = mark?.querySelector('b');
    if (written && written.textContent !== words) written.textContent = words;
  };
  return {
    show: (marked, camera, rush, width, height) => {
      if (!element) return;
      element.hidden = marked === null;
      if (!marked) return;
      const { viewProjection } = lensOf(camera, width / height);
      const put = (mark: HTMLElement | null, at: Vec3 | null): void => {
        if (!mark) return;
        const place = at && placedOn(viewProjection, at);
        mark.hidden = !place;
        if (place) mark.dataset.side = place.x > MARKS.turnsLabel ? 'left' : 'right';
        if (place) mark.style.transform = `translate(${(((place.x + 1) / 2) * width).toFixed(1)}px, ${(((1 - place.y) / 2) * height).toFixed(1)}px)`;
      };
      put(aim, marked.aim);
      put(rock, marked.rock?.at ?? null);
      put(toward, marked.toward && bentTo(marked.toward.at, camera.eye, rush));
      put(home, marked.home && bentTo(marked.home.at, camera.eye, rush));
      put(course, marked.course && (marked.course.seconds === null ? bentTo(marked.course.at, camera.eye, rush) : marked.course.at));
      if (marked.rock) {
        const away = Math.max(1, length([marked.rock.at[0] - camera.eye[0], marked.rock.at[1] - camera.eye[1], marked.rock.at[2] - camera.eye[2]]));
        const seen = (marked.rock.radius * 1.5 * height) / (away * Math.tan(camera.fieldOfView / 2));
        rock?.style.setProperty('--size', `${Math.min(height * MARKS.widest, Math.max(MARKS.leastRock, seen)).toFixed(1)}px`);
        label(rock, farOff(marked.rock.metres));
      }
      if (marked.toward) label(toward, `Asteroides ${farOff(marked.toward.metres)}`);
      if (marked.home) label(home, `${CALLED[marked.home.planet]} ${farOff(marked.home.metres)}`);
      if (marked.course) label(course, `${CALLED[marked.course.planet]} ${farOff(marked.course.metres)}${marked.course.seconds === null ? '' : `, ${Math.ceil(marked.course.seconds)} s`}`);
    },
  };
}
