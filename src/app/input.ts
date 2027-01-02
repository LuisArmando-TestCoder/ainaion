import { FARTHEST_ZOOM, NEAREST_ZOOM } from './follow-camera.ts';
import { type PitchReach, pitchReach, CAMERA_PROFILES, rightedPitch, turnedPitch } from '../engine/camera/index.ts';
import type { Helm } from '../engine/physics/index.ts';
import type { GlanceHands } from './glance.ts';
import { handsFrom, type HandsCommand } from './rowing.ts';
import { STILL, withoutDeadZone, type MoveCommand } from './steering.ts';

export interface Controls {
  readonly move: MoveCommand;
  readonly hands: HandsCommand;
  readonly boards: boolean;
  readonly wings: boolean;
  readonly staff: boolean;
  readonly reads: boolean;
  readonly holdsBook: boolean;
  readonly rides: boolean;
  readonly holdsBoard: boolean;
  readonly portal: boolean;
  readonly again: boolean;
  readonly calls: boolean;
  readonly turns: number;
  readonly sits: boolean;
  readonly recalls: boolean;
  readonly charts: boolean;
  readonly looking: boolean;
  readonly orbit: number;
  readonly pitch: number;
  readonly turned: readonly [around: number, up: number];
  readonly zoom: number;
  readonly isUsing: boolean;
  readonly helm: Helm;
  readonly fires: boolean;
  readonly glance: GlanceHands;
}

export interface Input {
  readonly read: (seconds: number, isChoosing?: boolean) => Controls;
  readonly setZoom: (zoom: number) => void;
  readonly lookTo: (around: number, up: number) => void;
  readonly settlePitch: (reach: PitchReach, isMoving: boolean, seconds: number) => void;
  readonly centreStick: () => void;
  readonly stepAboard: () => void;
  readonly turnWings: () => void;
  readonly takeBook: () => void;
  readonly turnRide: () => void;
  readonly turnOn: () => void;
  readonly makePortal: () => void;
  readonly watchAgain: () => void;
  readonly takeSeat: () => void;
  readonly looks: () => Pick<Controls, 'orbit' | 'pitch' | 'zoom'>;
  readonly lockSprint: (locked: boolean) => void;
}

const AHEAD_KEYS = ['KeyW'];
const BACK_KEYS = ['KeyS'];
const LEFT_KEYS = ['KeyA'];
const RIGHT_KEYS = ['KeyD'];
const SPRINT_KEYS = ['ShiftLeft', 'ShiftRight'];
const SLIDE_KEYS = ['KeyC', 'ControlLeft'];
const JUMP_KEYS = ['Space'];
const DIG_KEYS = ['KeyF'];
const USE_KEYS = ['KeyE'];
const LEAP_KEYS = ['KeyH'];
const LOOK_BACK_KEYS = ['KeyC'];
const WALK_TOGGLE_KEYS = new Set(['CapsLock', 'KeyX']);
const LOOK_LEFT_KEYS = ['ArrowLeft'];
const LOOK_RIGHT_KEYS = ['ArrowRight'];
const LOOK_UP_KEYS = ['ArrowUp'];
const LOOK_DOWN_KEYS = ['ArrowDown'];
const LEFT_OAR_KEYS = ['KeyQ'];
const RIGHT_OAR_KEYS = ['KeyE'];
const BOARD_KEY = 'KeyB';
const WINGS_KEY = 'KeyG';
const STAFF_KEY = 'KeyJ';
const READ_KEY = 'KeyR';
const BOOK_KEY = 'KeyK';
const RIDE_KEY = 'KeyZ';
const HOLD_BOARD_KEY = 'KeyI';
const PORTAL_KEY = 'KeyT';
const AGAIN_KEY = 'KeyY';
const CALL_KEY = 'KeyN';
const RECALL_KEY = 'KeyU';
const CHART_KEY = 'KeyO';
const TURN_KEYS: Readonly<Record<string, number>> = { ArrowLeft: -1, ArrowRight: 1 };
const PAGE_KEYS = new Set(['Space', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);
const PAD = { moveX: 0, moveY: 1, lookX: 2, lookY: 3, sprintButtons: [7], slideButtons: [1, 6], jumpButtons: [0], sprintLatch: 10, walkToggle: 11, useButtons: [2], fireButtons: [5], leapButtons: [3], lookBackButtons: [13], boostButtons: [1], fasterButtons: [7], slowerButtons: [6], board: 3, ride: 13, wings: 12, staff: 14, portal: 8, turnBack: 14, turnOn: 15, reads: 15, leftOar: 6, rightOar: 7, leftOarBack: 4, rightOarBack: 5 } as const;
export const STICK = { reach: 0.42, still: 0.05, curve: 1.6 } as const;
const DRAG_RADIANS_PER_PIXEL = 0.005;
const LOOK_RADIANS_PER_SECOND = 2.2;

export function stickFrom(x: number, y: number): readonly [number, number] {
  const tilt = Math.hypot(x, y);
  if (tilt <= STICK.still) return [0, 0];
  const live = Math.min(1, (tilt - STICK.still) / (1 - STICK.still)) ** STICK.curve;
  return [(x / tilt) * live, (y / tilt) * live];
}

function connectedPad(): Gamepad | undefined {
  return [...navigator.getGamepads()].find((pad): pad is Gamepad => pad !== null && pad.mapping === 'standard');
}

export function createInput(target: HTMLElement, initialZoom: number, initialOrbit: number, isListening: () => boolean, signal: AbortSignal): Input {
  const held = new Set<string>();
  let walking = false;
  let sprintLatched = false;
  let sprintLocked = false;
  let boards = false;
  let wings = false;
  let staff = false;
  let reads = false;
  let holdsBook = false;
  let rides = false;
  let holdsBoard = false;
  let portal = false;
  let again = false;
  let calls = false;
  let turns = 0;
  let isTurning = false;
  let sits = false;
  let recalls = false;
  let charts = false;
  let padButtonsBefore: readonly boolean[] = [];
  let orbit = initialOrbit;
  let pitch = 0;
  let reach = pitchReach(CAMERA_PROFILES.walk);
  let turned: readonly [number, number] = [0, 0];
  let isLooking = false;
  let zoom = initialZoom;
  let drag: { x: number; y: number } | undefined;
  let dragged: readonly [number, number] = [0, 0];
  let stick: readonly [number, number] = [0, 0];

  const anyHeld = (keys: readonly string[]): boolean => keys.some((key) => held.has(key));
  const axis = (positive: readonly string[], negative: readonly string[]): number => (anyHeld(positive) ? 1 : 0) - (anyHeld(negative) ? 1 : 0);

  const turnView = (around: number, up: number): void => {
    orbit += around;
    pitch = turnedPitch(pitch, up, reach);
    turned = [turned[0] + around, turned[1] + up];
  };

  const heard = { signal };
  window.addEventListener('keydown', (event) => {
    if (!isListening()) return;
    if (PAGE_KEYS.has(event.code)) event.preventDefault();
    if (WALK_TOGGLE_KEYS.has(event.code) && !event.repeat) walking = !walking;
    if (event.code === BOARD_KEY && !event.repeat) boards = true;
    if (event.code === WINGS_KEY && !event.repeat) wings = true;
    if (event.code === STAFF_KEY && !event.repeat) staff = true;
    if (event.code === READ_KEY && !event.repeat) reads = true;
    if (event.code === BOOK_KEY && !event.repeat) holdsBook = true;
    if (event.code === RIDE_KEY && !event.repeat) rides = true;
    if (event.code === HOLD_BOARD_KEY && !event.repeat) holdsBoard = true;
    if (USE_KEYS.includes(event.code) && !event.repeat) sits = true;
    if (event.code === PORTAL_KEY && !event.repeat) portal = true;
    if (event.code === AGAIN_KEY && !event.repeat) again = true;
    if (event.code === CALL_KEY && !event.repeat) calls = true;
    if (event.code === RECALL_KEY && !event.repeat) recalls = true;
    if (event.code === CHART_KEY && !event.repeat) charts = true;
    const turn = TURN_KEYS[event.code];
    if (isTurning && turn) {
      turns += turn;
      return;
    }
    held.add(event.code);
  }, heard);
  window.addEventListener('keyup', (event) => held.delete(event.code), heard);
  window.addEventListener('blur', () => held.clear(), heard);
  target.addEventListener('pointerdown', (event) => {
    drag = { x: event.clientX, y: event.clientY };
    target.setPointerCapture(event.pointerId);
  }, heard);
  target.addEventListener('pointermove', (event) => {
    const reach = STICK.reach * Math.min(target.clientWidth, target.clientHeight);
    stick = stickFrom((event.clientX - target.clientWidth / 2) / reach, (event.clientY - target.clientHeight / 2) / reach);
    if (drag === undefined) return;
    const [around, up] = [(event.clientX - drag.x) * DRAG_RADIANS_PER_PIXEL, (event.clientY - drag.y) * DRAG_RADIANS_PER_PIXEL];
    dragged = [dragged[0] + around, dragged[1] + up];
    turnView(around, up);
    drag = { x: event.clientX, y: event.clientY };
  }, heard);
  target.addEventListener('pointerleave', () => (stick = [0, 0]), heard);
  target.addEventListener('pointerup', () => (drag = undefined), heard);
  target.addEventListener('pointercancel', () => (drag = undefined), heard);
  target.addEventListener(
    'wheel',
    (event) => {
      zoom = Math.min(FARTHEST_ZOOM, Math.max(NEAREST_ZOOM, zoom * Math.exp(event.deltaY * 0.0015)));
    },
    { passive: true, signal },
  );

  const readPad = (): { readonly move: readonly [number, number]; readonly look: readonly [number, number]; readonly sprinting: boolean; readonly sliding: boolean; readonly jumping: boolean; readonly using: boolean; readonly boosting: boolean; readonly push: number; readonly firing: boolean; readonly leaping: boolean; readonly lookingBack: boolean; readonly oars: readonly [number, number] } => {
    const pad = connectedPad();
    if (!pad) return { move: [0, 0], look: [0, 0], sprinting: false, sliding: false, jumping: false, using: false, boosting: false, push: 0, firing: false, leaping: false, lookingBack: false, oars: [0, 0] };
    const pressed = pad.buttons.map((button) => button.pressed);
    const anyPressed = (indices: readonly number[]): boolean => indices.some((index) => pressed[index] === true);
    const justPressed = (index: number): boolean => pressed[index] === true && padButtonsBefore[index] !== true;
    if (justPressed(PAD.sprintLatch)) sprintLatched = !sprintLatched;
    if (justPressed(PAD.walkToggle)) walking = !walking;
    if (justPressed(PAD.board)) boards = true;
    if (justPressed(PAD.wings)) wings = true;
    if (justPressed(PAD.ride)) rides = true;
    if (justPressed(PAD.portal)) portal = true;
    if (isTurning) turns += Number(justPressed(PAD.turnOn)) - Number(justPressed(PAD.turnBack));
    else {
      staff ||= justPressed(PAD.staff);
      reads ||= justPressed(PAD.reads);
    }
    if (PAD.useButtons.some(justPressed)) sits = true;
    padButtonsBefore = pressed;
    const squeezed = (forward: number, back: number): number => (pad.buttons[forward]?.value ?? 0) - (pad.buttons[back]?.value ?? 0);
    const move = withoutDeadZone(pad.axes[PAD.moveX] ?? 0, pad.axes[PAD.moveY] ?? 0);
    if (move[0] === 0 && move[1] === 0) sprintLatched = false;
    return { move, look: withoutDeadZone(pad.axes[PAD.lookX] ?? 0, pad.axes[PAD.lookY] ?? 0), sprinting: sprintLatched || PAD.sprintButtons.some((index) => pressed[index] === true), sliding: PAD.slideButtons.some((index) => pressed[index] === true), jumping: anyPressed(PAD.jumpButtons), using: anyPressed(PAD.useButtons), boosting: anyPressed(PAD.boostButtons), push: Number(anyPressed(PAD.fasterButtons)) - Number(anyPressed(PAD.slowerButtons)), firing: anyPressed(PAD.fireButtons), leaping: anyPressed(PAD.leapButtons), lookingBack: anyPressed(PAD.lookBackButtons), oars: [squeezed(PAD.leftOar, PAD.leftOarBack), squeezed(PAD.rightOar, PAD.rightOarBack)] };
  };

  return {
    read: (seconds, isChoosing = false) => {
      isTurning = isChoosing;
      if (!isListening()) held.clear();
      const pad = readPad();
      const keys: readonly [number, number] = [axis(RIGHT_KEYS, LEFT_KEYS), axis(AHEAD_KEYS, BACK_KEYS)];
      const usingKeys = keys[0] !== 0 || keys[1] !== 0;
      const lookX = pad.look[0] + axis(LOOK_RIGHT_KEYS, LOOK_LEFT_KEYS);
      const lookY = pad.look[1] + axis(LOOK_DOWN_KEYS, LOOK_UP_KEYS);
      isLooking = drag !== undefined || lookX !== 0 || lookY !== 0;
      if (lookX !== 0 || lookY !== 0) turnView(-lookX * LOOK_RADIANS_PER_SECOND * seconds, lookY * LOOK_RADIANS_PER_SECOND * seconds);
      const move: MoveCommand = {
        ...STILL,
        aside: usingKeys ? keys[0] : pad.move[0],
        ahead: usingKeys ? keys[1] : -pad.move[1],
        sprinting: sprintLocked || anyHeld(SPRINT_KEYS) || pad.sprinting,
        walking,
        sliding: anyHeld(SLIDE_KEYS) || pad.sliding,
        jumping: anyHeld(JUMP_KEYS) || pad.jumping,
        digging: anyHeld(DIG_KEYS),
      };
      const clampStick = (value: number): number => Math.max(-1, Math.min(1, value));
      const helm: Helm = {
        pitch: clampStick(-stick[1] - pad.move[1] + axis(LOOK_UP_KEYS, LOOK_DOWN_KEYS)),
        yaw: clampStick(stick[0] + pad.move[0] + axis(LOOK_RIGHT_KEYS, LOOK_LEFT_KEYS)),
        roll: clampStick(keys[0] + pad.look[0]),
        push: clampStick(keys[1] + pad.push),
        boosts: anyHeld(SPRINT_KEYS) || pad.boosting,
        lifts: move.jumping,
        leaps: anyHeld(LEAP_KEYS) || pad.leaping,
      };
      const both = keys[1] - pad.move[1];
      const hands: HandsCommand = {
        ...handsFrom(both, axis(LEFT_OAR_KEYS, LEFT_KEYS) + pad.move[0] + pad.oars[0], axis(RIGHT_OAR_KEYS, RIGHT_KEYS) - pad.move[0] + pad.oars[1]),
        hard: sprintLocked || sprintLatched || anyHeld(SPRINT_KEYS),
        hold: move.jumping,
        climbs: clampStick(axis(JUMP_KEYS, SLIDE_KEYS) + Number(pad.jumping) - Number(pad.boosting)),
      };
      const asked = { boards, wings, staff, reads, holdsBook, rides, holdsBoard, portal, again, calls, turns, sits, recalls, charts };
      [boards, wings, staff, reads, holdsBook, rides, holdsBoard, portal, again, calls, turns, sits, recalls, charts] = [false, false, false, false, false, false, false, false, false, false, 0, false, false, false];
      const glance: GlanceHands = { dragged, isDragging: drag !== undefined, back: anyHeld(LOOK_BACK_KEYS) || pad.lookingBack };
      dragged = [0, 0];
      const turnedNow = turned;
      turned = [0, 0];
      return { move, glance, isUsing: anyHeld(USE_KEYS) || pad.using, helm, fires: drag !== undefined || move.digging || pad.firing, hands, ...asked, looking: isLooking, turned: turnedNow, orbit, pitch, zoom };
    },
    setZoom: (value) => {
      zoom = value;
    },
    lookTo: (around, up) => {
      orbit = around;
      pitch = -up;
    },
    settlePitch: (within, isMoving, seconds) => {
      reach = within;
      if (isMoving && !isLooking) pitch = rightedPitch(pitch, reach, seconds);
    },
    centreStick: () => {
      stick = [0, 0];
    },
    stepAboard: () => {
      boards = true;
    },
    turnWings: () => {
      wings = true;
    },
    takeBook: () => {
      reads = true;
    },
    turnRide: () => {
      rides = true;
    },
    turnOn: () => {
      turns += 1;
    },
    makePortal: () => {
      portal = true;
    },
    watchAgain: () => {
      again = true;
    },
    takeSeat: () => {
      sits = true;
    },
    looks: () => ({ orbit, pitch, zoom }),
    lockSprint: (locked) => {
      sprintLocked = locked;
    },
  };
}
