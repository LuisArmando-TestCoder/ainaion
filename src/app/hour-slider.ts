/** @central The hour on screen. At rest it is only the time; pressed, it opens into the day around it, twelve hours to each side, coloured by how high the sun really stands here at each hour, and the time slides along it under the finger. A tap that neither drags nor lingers opens the menu instead. */
import { DAY_SECONDS } from '../engine/world/index.ts';

export const HOUR_SLIDER = { widest: 960, ofWindow: 0.88, stops: 48, labelEvery: 3, keepsOffEnds: 0.03, tap: { reach: 6, milliseconds: 350 } } as const;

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
const PALE_FROM = 118;
const DARK_INK = '#10131c';
const LIGHT_INK = '#ffffff';

export interface HeldHour {
  readonly hour: number;
  readonly sunHeight: (secondsAhead: number) => number;
}

export interface HourHands {
  readonly take: () => HeldHour;
  readonly drag: (seconds: number) => void;
  readonly letGo: () => void;
  readonly tap: () => void;
}

function dayRgb(sunHeight: number): Rgb {
  const above = DAY_COLOURS.findIndex(([height]) => height >= sunHeight);
  const [from, to] = above === 0 ? [DAY_COLOURS[0]!, DAY_COLOURS[0]!] : above < 0 ? [DAY_COLOURS.at(-1)!, DAY_COLOURS.at(-1)!] : [DAY_COLOURS[above - 1]!, DAY_COLOURS[above]!];
  const share = to[0] === from[0] ? 0 : (sunHeight - from[0]) / (to[0] - from[0]);
  const mixed = (channel: 0 | 1 | 2): number => Math.round(from[1][channel] + (to[1][channel] - from[1][channel]) * share);
  return [mixed(0), mixed(1), mixed(2)];
}

export const dayColour = (sunHeight: number): string => `rgb(${dayRgb(sunHeight).join(' ')})`;

export function inkOver(sunHeight: number): string {
  const [red, green, blue] = dayRgb(sunHeight);
  return 0.299 * red + 0.587 * green + 0.114 * blue > PALE_FROM ? DARK_INK : LIGHT_INK;
}

interface Grip {
  readonly from: number;
  readonly since: number;
  readonly track: number;
  slid: number;
  farthest: number;
}

export const isTap = (farthest: number, milliseconds: number): boolean => farthest <= HOUR_SLIDER.tap.reach && milliseconds <= HOUR_SLIDER.tap.milliseconds;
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
    mark.style.color = inkOver(sunHeight((label.share - 0.5) * DAY_SECONDS));
    mark.style.left = `${label.share * 100}%`;
    return mark;
  }));
}

export function bindHourSlider(slider: HTMLElement, hands: HourHands, signal: AbortSignal): void {
  const day = slider.querySelector<HTMLElement>('[data-day]')!;
  let grip: Grip | undefined;
  let wasTapped = false;
  slider.addEventListener('pointerdown', (event) => {
    if (!event.isPrimary || event.button !== 0) return;
    const track = Math.min(HOUR_SLIDER.widest, window.innerWidth * HOUR_SLIDER.ofWindow);
    grip = { from: event.clientX, since: event.timeStamp, track, slid: 0, farthest: 0 };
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
    grip.farthest = Math.max(grip.farthest, Math.abs(slid));
    slider.style.setProperty('--slid', `${slid}px`);
  }, { signal });
  slider.addEventListener('pointerup', (event) => {
    wasTapped = grip !== undefined && event.isPrimary && isTap(grip.farthest, event.timeStamp - grip.since);
  }, { signal });
  slider.addEventListener('click', () => {
    if (wasTapped) hands.tap();
    wasTapped = false;
  }, { signal });
  slider.addEventListener('lostpointercapture', () => {
    grip = undefined;
    hands.letGo();
    slider.style.setProperty('--slid', '0px');
    slider.toggleAttribute('data-held', false);
  }, { signal });
}
