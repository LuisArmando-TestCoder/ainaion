/** @central The hour on screen. At rest it is only the time; pressed, it opens into the day around it, twelve hours to each side, coloured by how high the sun really stands here at each hour, and the time slides along it under the finger. */
import { DAY_SECONDS } from '../engine/world/index.ts';

export const HOUR_SLIDER = { widest: 960, ofWindow: 0.88, stops: 48, labelEvery: 3, keepsOffEnds: 0.03 } as const;

type Rgb = readonly [number, number, number];
const DAY_COLOURS: readonly (readonly [sunHeight: number, colour: Rgb])[] = [
  [-0.4, [11, 16, 48]],
  [-0.12, [46, 44, 100]],
  [0, [219, 122, 92]],
  [0.12, [240, 190, 132]],
  [0.35, [122, 176, 226]],
  [1, [70, 140, 214]],
];
const HOURS = 24;

export interface HeldHour {
  readonly hour: number;
  readonly sunHeight: (secondsAhead: number) => number;
}

export interface HourHands {
  readonly take: () => HeldHour;
  readonly drag: (seconds: number) => void;
  readonly letGo: () => void;
}

export function dayColour(sunHeight: number): string {
  const above = DAY_COLOURS.findIndex(([height]) => height >= sunHeight);
  const [from, to] = above === 0 ? [DAY_COLOURS[0]!, DAY_COLOURS[0]!] : above < 0 ? [DAY_COLOURS.at(-1)!, DAY_COLOURS.at(-1)!] : [DAY_COLOURS[above - 1]!, DAY_COLOURS[above]!];
  const share = to[0] === from[0] ? 0 : (sunHeight - from[0]) / (to[0] - from[0]);
  return `rgb(${from[1].map((value, channel) => Math.round(value + (to[1][channel]! - value) * share)).join(' ')})`;
}

export const slidTo = (pixels: number, track: number): number => Math.max(-track / 2, Math.min(track / 2, pixels));
export const secondsAlong = (pixels: number, track: number): number => (pixels / track) * DAY_SECONDS;

export function hourLabels(middle: number): readonly { readonly hour: number; readonly share: number }[] {
  const first = Math.ceil((middle - HOURS / 2) / HOUR_SLIDER.labelEvery) * HOUR_SLIDER.labelEvery;
  return Array.from({ length: HOURS / HOUR_SLIDER.labelEvery + 1 }, (_, index) => first + index * HOUR_SLIDER.labelEvery)
    .map((hour) => ({ hour: (hour + HOURS) % HOURS, share: 0.5 + (hour - middle) / HOURS }))
    .filter(({ share }) => share > HOUR_SLIDER.keepsOffEnds && share < 1 - HOUR_SLIDER.keepsOffEnds);
}

function paintDay(day: HTMLElement, { hour, sunHeight }: HeldHour): void {
  const stops = Array.from({ length: HOUR_SLIDER.stops + 1 }, (_, stop) => stop / HOUR_SLIDER.stops);
  day.style.background = `linear-gradient(90deg, ${stops.map((share) => `${dayColour(sunHeight((share - 0.5) * DAY_SECONDS))} ${(share * 100).toFixed(1)}%`).join(', ')})`;
  day.replaceChildren(...hourLabels(hour).map((label) => {
    const mark = document.createElement('small');
    mark.textContent = String(label.hour).padStart(2, '0');
    mark.style.left = `${label.share * 100}%`;
    return mark;
  }));
}

export function bindHourSlider(slider: HTMLElement, hands: HourHands, signal: AbortSignal): void {
  const day = slider.querySelector<HTMLElement>('[data-day]')!;
  let grip: { readonly from: number; readonly track: number; slid: number } | undefined;
  slider.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    const track = Math.min(HOUR_SLIDER.widest, window.innerWidth * HOUR_SLIDER.ofWindow);
    grip = { from: event.clientX, track, slid: 0 };
    slider.setPointerCapture(event.pointerId);
    slider.style.setProperty('--track', `${track}px`);
    paintDay(day, hands.take());
    slider.toggleAttribute('data-held', true);
  }, { signal });
  slider.addEventListener('pointermove', (event) => {
    if (!grip || !event.isPrimary) return;
    const slid = slidTo(event.clientX - grip.from, grip.track);
    hands.drag(secondsAlong(slid - grip.slid, grip.track));
    grip.slid = slid;
    slider.style.setProperty('--slid', `${slid}px`);
  }, { signal });
  slider.addEventListener('lostpointercapture', () => {
    grip = undefined;
    hands.letGo();
    slider.style.setProperty('--slid', '0px');
    slider.toggleAttribute('data-held', false);
  }, { signal });
}
