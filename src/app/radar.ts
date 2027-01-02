/** @central The radar of the great ship, and the map it opens into. Both are one dial drawn from the same contacts: the radar turns with the ship, the map is larger, stands still by Saturn's rings and names everything. A contact stands on a stalk that says how far above or below the plane it is. Under the dial the contact ahead is told with its distance, how fast it comes nearer and when the ship would be there. */
import { dialAxes, type DialAxes, dialReach, RING_AHEAD, SKY_FRAME, spotOnDial } from '../engine/world/index.ts';
import type { Contact, ContactKind } from '../game/space.ts';
import { farOff, paceOf, SPACE_NAMES, timeTo } from './space-words.ts';

export const RADAR_DIAL = { reach: 92, tilt: 0.46, stands: 0.8, rings: [1000, 100000, 1e7, 1e9], dots: { planet: 4.2, body: 3.2, small: 1.7 }, tellsFasterThan: 1, names: { aside: 7, apart: 6 } } as const;

export interface Scan {
  readonly contacts: readonly Contact[];
  readonly axes: DialAxes;
  readonly aimed: Contact | undefined;
  readonly closing: number;
  readonly secondsLeft: number | null;
}

export interface Radar {
  readonly show: (scan: Scan | null) => void;
  readonly turnMap: () => void;
}

const SVG = 'http://www.w3.org/2000/svg';
const BIG: ReadonlySet<ContactKind> = new Set(['terra', 'voluna']);
const SMALL: ReadonlySet<ContactKind> = new Set(['rock', 'ship']);
const MAP_AXES = dialAxes(RING_AHEAD, SKY_FRAME.axis);

const dotOf = (kind: ContactKind): number => (BIG.has(kind) ? RADAR_DIAL.dots.planet : SMALL.has(kind) ? RADAR_DIAL.dots.small : RADAR_DIAL.dots.body);

function tellAimed({ aimed, closing, secondsLeft }: Scan): string {
  if (!aimed) return '';
  const far = `${SPACE_NAMES[aimed.kind]} ${farOff(aimed.metres)}`;
  if (Math.abs(closing) < RADAR_DIAL.tellsFasterThan) return far;
  if (closing < 0) return `${far}\n${paceOf(closing)} a retro`;
  return `${far}\n${paceOf(closing)}, ${timeTo(secondsLeft ?? aimed.metres / closing)}`;
}

interface Drawn {
  readonly group: SVGGElement;
  readonly stalk: SVGLineElement;
  readonly dot: SVGCircleElement;
  readonly name: SVGTextElement;
}

interface Named {
  readonly name: SVGTextElement;
  readonly x: number;
  readonly y: number;
  readonly words: string;
}

export function createRadar(element: HTMLElement | null): Radar {
  const dial = element?.querySelector('svg') ?? null;
  const told = element?.querySelector<HTMLElement>('[data-told]') ?? null;
  const page = dial?.ownerDocument;
  const { reach, tilt, stands, rings, names } = RADAR_DIAL;
  const add = <Name extends 'g' | 'line' | 'circle' | 'text' | 'ellipse'>(name: Name, parent: SVGElement): SVGElementTagNameMap[Name] => parent.appendChild(page!.createElementNS(SVG, name));
  const set = (part: SVGElement, values: Readonly<Record<string, number | string>>): void => Object.entries(values).forEach(([name, value]) => part.setAttribute(name, typeof value === 'number' ? value.toFixed(1) : value));
  const drawn: Drawn[] = [];
  let isMap = false;

  if (dial) {
    for (const metres of [...rings, Infinity]) {
      const wide = dialReach(metres) * reach;
      set(add('ellipse', dial), { cx: 0, cy: 0, rx: wide, ry: wide * tilt });
    }
    set(add('line', dial), { x1: 0, y1: 0, x2: 0, y2: -reach * tilt });
  }
  const drawnAt = (index: number): Drawn => {
    const kept = drawn[index];
    if (kept) return kept;
    const group = add('g', dial!);
    const made = { group, stalk: add('line', group), dot: add('circle', group), name: add('text', group) };
    drawn.push(made);
    return made;
  };
  const place = (contact: Contact, axes: DialAxes, index: number): Named => {
    const { group, stalk, dot, name } = drawnAt(index);
    const { aside, above, ahead } = spotOnDial(contact, axes);
    const [x, foot] = [aside * reach, -ahead * reach * tilt];
    const y = foot - above * reach * stands;
    group.removeAttribute('display');
    group.dataset.contact = contact.kind;
    set(stalk, { x1: x, y1: foot, x2: x, y2: y });
    set(dot, { cx: x, cy: y, r: dotOf(contact.kind) });
    const words = isMap && !SMALL.has(contact.kind) ? `${SPACE_NAMES[contact.kind]} ${farOff(contact.metres)}` : '';
    if (name.textContent !== words) name.textContent = words;
    return { name, x, y, words };
  };
  const placeNames = (named: readonly Named[]): void => {
    for (const side of [-1, 1]) {
      const column = named.filter(({ x, words }) => words && (x > 0 ? 1 : -1) === side).sort((one, other) => one.y - other.y);
      let taken = -Infinity;
      for (const { name, x, y } of column) {
        taken = Math.max(y, taken + names.apart);
        set(name, { x: x - side * names.aside, y: taken + 2, 'text-anchor': side > 0 ? 'end' : 'start' });
      }
    }
  };

  return {
    show: (scan) => {
      if (!element || !dial) return;
      element.hidden = scan === null;
      if (!scan) return;
      placeNames(scan.contacts.map((contact, index) => place(contact, isMap ? MAP_AXES : scan.axes, index)));
      drawn.slice(scan.contacts.length).forEach(({ group }) => group.setAttribute('display', 'none'));
      const words = tellAimed(scan);
      if (told && told.textContent !== words) told.textContent = words;
    },
    turnMap: () => {
      isMap = !isMap;
      element?.toggleAttribute('data-map', isMap);
    },
  };
}
