/** @central The laboratory over the world: one key opens and closes it, and while it is open no key reaches the menu. */
import assert from 'node:assert/strict';
import { afterEach, beforeEach, test } from 'node:test';
import { createShipLaboratory, type ShipLaboratory } from '../src/app/ship-laboratory.ts';

const visits: AbortSignal[] = [];
let page: { readonly marked: Set<string> };
let playing: AbortController;
let mayOpen: boolean;
let laboratory: ShipLaboratory;

const press = (code: string): boolean => {
  const event = Object.assign(new Event('keydown', { cancelable: true }), { code, repeat: false });
  globalThis.window.dispatchEvent(event);
  return event.defaultPrevented;
};

beforeEach(() => {
  visits.length = 0;
  const marked = new Set<string>();
  page = { marked };
  playing = new AbortController();
  mayOpen = true;
  Object.assign(globalThis, { window: new EventTarget() });
  const element = { setAttribute: (name: string) => marked.add(name), removeAttribute: (name: string) => marked.delete(name) } as unknown as HTMLElement;
  const cabinet = { open: (_: HTMLElement, __: unknown, signal: AbortSignal) => void visits.push(signal) } as unknown as Parameters<typeof createShipLaboratory>[1];
  laboratory = createShipLaboratory(element, cabinet, { canMine: false, world: undefined }, () => mayOpen, playing.signal);
});

afterEach(() => {
  playing.abort();
  Reflect.deleteProperty(globalThis, 'window');
});

test('L opens the laboratory and L or Escape closes it, and the menu never answers the same key', () => {
  for (const closing of ['KeyL', 'Escape']) {
    assert.ok(press('KeyL'));
    assert.ok(laboratory.isOpen() && page.marked.has('data-laboratory'));
    assert.ok(press(closing));
    assert.ok(!laboratory.isOpen() && page.marked.size === 0);
  }
  assert.ok(visits.length === 2 && visits.every(({ aborted }) => aborted));
});

test('it stays closed while the menu is open, and leaves every other key alone', () => {
  mayOpen = false;
  assert.equal(press('KeyL'), false);
  assert.equal(press('Escape'), false);
  assert.equal(laboratory.isOpen(), false);
});

test('a restart closes an open laboratory', () => {
  laboratory.open();
  playing.abort();
  assert.ok(visits[0]!.aborted && !laboratory.isOpen());
});
