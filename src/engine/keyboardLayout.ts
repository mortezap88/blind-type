import type { FingerId, HandSide, TransitionBiomechanics } from '../types/typing';

export interface KeyMeta {
  key: string;
  label: string;
  hand: HandSide;
  finger: FingerId;
  row: number; // 0 = fn, 1 = number, 2 = top, 3 = home, 4 = bottom, 5 = modifier/space/numpad
}

export interface KeyboardVisualKey {
  id: string;
  key: string; // logical key name used in storage/records
  label: string;
  topLegend?: string;
  subLegend?: string;
  widthUnits: number; // relative to 15u main block or 3u numpad block
  hardwareOnly?: boolean;
  stackedWith?: {
    id: string;
    key: string;
    label: string;
  };
}

export interface LaptopKeyboardRow {
  isFunctionRow?: boolean;
  mainKeys: KeyboardVisualKey[];
}

export const KEY_META_MAP: Record<string, KeyMeta> = {
  ESC: { key: 'ESC', label: 'Esc', hand: 'left', finger: 'left-pinky', row: 0 },
  F1: { key: 'F1', label: 'F1', hand: 'left', finger: 'left-pinky', row: 0 },
  F2: { key: 'F2', label: 'F2', hand: 'left', finger: 'left-ring', row: 0 },
  F3: { key: 'F3', label: 'F3', hand: 'left', finger: 'left-middle', row: 0 },
  F4: { key: 'F4', label: 'F4', hand: 'left', finger: 'left-index', row: 0 },
  F5: { key: 'F5', label: 'F5', hand: 'left', finger: 'left-index', row: 0 },
  F6: { key: 'F6', label: 'F6', hand: 'right', finger: 'right-index', row: 0 },
  F7: { key: 'F7', label: 'F7', hand: 'right', finger: 'right-index', row: 0 },
  F8: { key: 'F8', label: 'F8', hand: 'right', finger: 'right-middle', row: 0 },
  F9: { key: 'F9', label: 'F9', hand: 'right', finger: 'right-ring', row: 0 },
  F10: { key: 'F10', label: 'F10', hand: 'right', finger: 'right-pinky', row: 0 },
  F11: { key: 'F11', label: 'F11', hand: 'right', finger: 'right-pinky', row: 0 },
  F12: { key: 'F12', label: 'F12', hand: 'right', finger: 'right-pinky', row: 0 },
  FN_LOCK: { key: 'FN_LOCK', label: 'Fn Lock', hand: 'right', finger: 'right-pinky', row: 0 },
  PRT_SC: { key: 'PRT_SC', label: 'Ins / PrtSc', hand: 'right', finger: 'right-pinky', row: 0 },
  DELETE: { key: 'DELETE', label: 'Del', hand: 'right', finger: 'right-pinky', row: 0 },

  '`': { key: '`', label: '`', hand: 'left', finger: 'left-pinky', row: 1 },
  '1': { key: '1', label: '1', hand: 'left', finger: 'left-pinky', row: 1 },
  '2': { key: '2', label: '2', hand: 'left', finger: 'left-ring', row: 1 },
  '3': { key: '3', label: '3', hand: 'left', finger: 'left-middle', row: 1 },
  '4': { key: '4', label: '4', hand: 'left', finger: 'left-index', row: 1 },
  '5': { key: '5', label: '5', hand: 'left', finger: 'left-index', row: 1 },
  '6': { key: '6', label: '6', hand: 'right', finger: 'right-index', row: 1 },
  '7': { key: '7', label: '7', hand: 'right', finger: 'right-index', row: 1 },
  '8': { key: '8', label: '8', hand: 'right', finger: 'right-middle', row: 1 },
  '9': { key: '9', label: '9', hand: 'right', finger: 'right-ring', row: 1 },
  '0': { key: '0', label: '0', hand: 'right', finger: 'right-pinky', row: 1 },
  '-': { key: '-', label: '-', hand: 'right', finger: 'right-pinky', row: 1 },
  '=': { key: '=', label: '=', hand: 'right', finger: 'right-pinky', row: 1 },
  BACKSPACE: { key: 'BACKSPACE', label: 'Backspace', hand: 'right', finger: 'right-pinky', row: 1 },

  TAB: { key: 'TAB', label: 'Tab', hand: 'left', finger: 'left-pinky', row: 2 },
  q: { key: 'q', label: 'Q', hand: 'left', finger: 'left-pinky', row: 2 },
  w: { key: 'w', label: 'W', hand: 'left', finger: 'left-ring', row: 2 },
  e: { key: 'e', label: 'E', hand: 'left', finger: 'left-middle', row: 2 },
  r: { key: 'r', label: 'R', hand: 'left', finger: 'left-index', row: 2 },
  t: { key: 't', label: 'T', hand: 'left', finger: 'left-index', row: 2 },
  y: { key: 'y', label: 'Y', hand: 'right', finger: 'right-index', row: 2 },
  u: { key: 'u', label: 'U', hand: 'right', finger: 'right-index', row: 2 },
  i: { key: 'i', label: 'I', hand: 'right', finger: 'right-middle', row: 2 },
  o: { key: 'o', label: 'O', hand: 'right', finger: 'right-ring', row: 2 },
  p: { key: 'p', label: 'P', hand: 'right', finger: 'right-pinky', row: 2 },
  '[': { key: '[', label: '[', hand: 'right', finger: 'right-pinky', row: 2 },
  ']': { key: ']', label: ']', hand: 'right', finger: 'right-pinky', row: 2 },
  '\\': { key: '\\', label: '\\', hand: 'right', finger: 'right-pinky', row: 2 },

  CAPS: { key: 'CAPS', label: 'Caps Lock', hand: 'left', finger: 'left-pinky', row: 3 },
  a: { key: 'a', label: 'A', hand: 'left', finger: 'left-pinky', row: 3 },
  s: { key: 's', label: 'S', hand: 'left', finger: 'left-ring', row: 3 },
  d: { key: 'd', label: 'D', hand: 'left', finger: 'left-middle', row: 3 },
  f: { key: 'f', label: 'F', hand: 'left', finger: 'left-index', row: 3 },
  g: { key: 'g', label: 'G', hand: 'left', finger: 'left-index', row: 3 },
  h: { key: 'h', label: 'H', hand: 'right', finger: 'right-index', row: 3 },
  j: { key: 'j', label: 'J', hand: 'right', finger: 'right-index', row: 3 },
  k: { key: 'k', label: 'K', hand: 'right', finger: 'right-middle', row: 3 },
  l: { key: 'l', label: 'L', hand: 'right', finger: 'right-ring', row: 3 },
  ';': { key: ';', label: ';', hand: 'right', finger: 'right-pinky', row: 3 },
  "'": { key: "'", label: "'", hand: 'right', finger: 'right-pinky', row: 3 },
  ENTER: { key: 'ENTER', label: 'Enter', hand: 'right', finger: 'right-pinky', row: 3 },

  SHIFT: { key: 'SHIFT', label: 'Shift', hand: 'left', finger: 'left-pinky', row: 4 },
  SHIFT_L: { key: 'SHIFT_L', label: 'Left Shift', hand: 'left', finger: 'left-pinky', row: 4 },
  z: { key: 'z', label: 'Z', hand: 'left', finger: 'left-pinky', row: 4 },
  x: { key: 'x', label: 'X', hand: 'left', finger: 'left-ring', row: 4 },
  c: { key: 'c', label: 'C', hand: 'left', finger: 'left-middle', row: 4 },
  v: { key: 'v', label: 'V', hand: 'left', finger: 'left-index', row: 4 },
  b: { key: 'b', label: 'B', hand: 'left', finger: 'left-index', row: 4 },
  n: { key: 'n', label: 'N', hand: 'right', finger: 'right-index', row: 4 },
  m: { key: 'm', label: 'M', hand: 'right', finger: 'right-index', row: 4 },
  ',': { key: ',', label: ',', hand: 'right', finger: 'right-middle', row: 4 },
  '.': { key: '.', label: '.', hand: 'right', finger: 'right-ring', row: 4 },
  '/': { key: '/', label: '/', hand: 'right', finger: 'right-pinky', row: 4 },
  SHIFT_R: { key: 'SHIFT_R', label: 'Right Shift', hand: 'right', finger: 'right-pinky', row: 4 },

  CTRL_L: { key: 'CTRL_L', label: 'Left Ctrl', hand: 'left', finger: 'left-pinky', row: 5 },
  FN: { key: 'FN', label: 'Fn', hand: 'left', finger: 'left-pinky', row: 5 },
  WIN: { key: 'WIN', label: 'Win', hand: 'left', finger: 'left-ring', row: 5 },
  ALT_L: { key: 'ALT_L', label: 'Left Alt', hand: 'thumb', finger: 'thumb', row: 5 },
  ' ': { key: ' ', label: 'Space', hand: 'thumb', finger: 'thumb', row: 5 },
  ALT_R: { key: 'ALT_R', label: 'Right Alt', hand: 'thumb', finger: 'thumb', row: 5 },
  CTRL_R: { key: 'CTRL_R', label: 'Right Ctrl', hand: 'right', finger: 'right-pinky', row: 5 },
  NP_DOT: { key: 'NP_DOT', label: 'Numpad . / Del', hand: 'right', finger: 'right-ring', row: 5 },
  ARROW_LEFT: { key: 'ARROW_LEFT', label: 'Arrow Left', hand: 'right', finger: 'right-ring', row: 5 },
  ARROW_UP: { key: 'ARROW_UP', label: 'Arrow Up', hand: 'right', finger: 'right-pinky', row: 5 },
  ARROW_DOWN: { key: 'ARROW_DOWN', label: 'Arrow Down', hand: 'right', finger: 'right-pinky', row: 5 },
  ARROW_RIGHT: { key: 'ARROW_RIGHT', label: 'Arrow Right', hand: 'right', finger: 'right-pinky', row: 5 },
};

// Exact 15u main ANSI block + right-edge arrow key matching the user's laptop keyboard
export const LAPTOP_KEYBOARD_ROWS: LaptopKeyboardRow[] = [
  {
    isFunctionRow: true,
    mainKeys: [
      { id: 'esc', key: 'ESC', label: 'Esc', widthUnits: 1 },
      { id: 'f1', key: 'F1', label: 'F1', widthUnits: 1 },
      { id: 'f2', key: 'F2', label: 'F2', widthUnits: 1 },
      { id: 'f3', key: 'F3', label: 'F3', widthUnits: 1 },
      { id: 'f4', key: 'F4', label: 'F4', widthUnits: 1 },
      { id: 'f5', key: 'F5', label: 'F5', widthUnits: 1 },
      { id: 'f6', key: 'F6', label: 'F6', widthUnits: 1 },
      { id: 'f7', key: 'F7', label: 'F7', widthUnits: 1 },
      { id: 'f8', key: 'F8', label: 'F8', widthUnits: 1 },
      { id: 'f9', key: 'F9', label: 'F9', widthUnits: 1 },
      { id: 'f10', key: 'F10', label: 'F10', widthUnits: 1 },
      { id: 'f11', key: 'F11', label: 'F11', widthUnits: 1 },
      { id: 'f12', key: 'F12', label: 'F12', widthUnits: 1 },
      { id: 'fnlock', key: 'FN_LOCK', label: 'FnLk', widthUnits: 1, hardwareOnly: true },
      { id: 'prtsc', key: 'PRT_SC', label: 'PrtSc', subLegend: 'Ins', widthUnits: 1 },
      { id: 'del', key: 'DELETE', label: 'Del', widthUnits: 1 },
    ],
  },
  {
    mainKeys: [
      { id: 'backtick', key: '`', label: '`', topLegend: '~', widthUnits: 1 },
      { id: '1', key: '1', label: '1', topLegend: '!', widthUnits: 1 },
      { id: '2', key: '2', label: '2', topLegend: '@', widthUnits: 1 },
      { id: '3', key: '3', label: '3', topLegend: '#', widthUnits: 1 },
      { id: '4', key: '4', label: '4', topLegend: '$', widthUnits: 1 },
      { id: '5', key: '5', label: '5', topLegend: '%', widthUnits: 1 },
      { id: '6', key: '6', label: '6', topLegend: '^', widthUnits: 1 },
      { id: '7', key: '7', label: '7', topLegend: '&', widthUnits: 1 },
      { id: '8', key: '8', label: '8', topLegend: '*', widthUnits: 1 },
      { id: '9', key: '9', label: '9', topLegend: '(', widthUnits: 1 },
      { id: '0', key: '0', label: '0', topLegend: ')', widthUnits: 1 },
      { id: 'minus', key: '-', label: '-', topLegend: '_', widthUnits: 1 },
      { id: 'equals', key: '=', label: '=', topLegend: '+', widthUnits: 1 },
      { id: 'backspace', key: 'BACKSPACE', label: 'Backspace', widthUnits: 2 },
    ],
  },
  {
    mainKeys: [
      { id: 'tab', key: 'TAB', label: 'Tab', widthUnits: 1.5 },
      { id: 'q', key: 'q', label: 'Q', widthUnits: 1 },
      { id: 'w', key: 'w', label: 'W', widthUnits: 1 },
      { id: 'e', key: 'e', label: 'E', widthUnits: 1 },
      { id: 'r', key: 'r', label: 'R', widthUnits: 1 },
      { id: 't', key: 't', label: 'T', widthUnits: 1 },
      { id: 'y', key: 'y', label: 'Y', widthUnits: 1 },
      { id: 'u', key: 'u', label: 'U', widthUnits: 1 },
      { id: 'i', key: 'i', label: 'I', widthUnits: 1 },
      { id: 'o', key: 'o', label: 'O', widthUnits: 1 },
      { id: 'p', key: 'p', label: 'P', widthUnits: 1 },
      { id: 'lbracket', key: '[', label: '[', topLegend: '{', widthUnits: 1 },
      { id: 'rbracket', key: ']', label: ']', topLegend: '}', widthUnits: 1 },
      { id: 'backslash', key: '\\', label: '\\', topLegend: '|', widthUnits: 1.5 },
    ],
  },
  {
    mainKeys: [
      { id: 'caps', key: 'CAPS', label: 'Caps Lock', widthUnits: 1.75 },
      { id: 'a', key: 'a', label: 'A', widthUnits: 1 },
      { id: 's', key: 's', label: 'S', widthUnits: 1 },
      { id: 'd', key: 'd', label: 'D', widthUnits: 1 },
      { id: 'f', key: 'f', label: 'F', widthUnits: 1 },
      { id: 'g', key: 'g', label: 'G', widthUnits: 1 },
      { id: 'h', key: 'h', label: 'H', widthUnits: 1 },
      { id: 'j', key: 'j', label: 'J', widthUnits: 1 },
      { id: 'k', key: 'k', label: 'K', widthUnits: 1 },
      { id: 'l', key: 'l', label: 'L', widthUnits: 1 },
      { id: 'semicolon', key: ';', label: ';', topLegend: ':', widthUnits: 1 },
      { id: 'apos', key: "'", label: "'", topLegend: '"', widthUnits: 1 },
      { id: 'enter', key: 'ENTER', label: 'Enter', widthUnits: 2.25 },
    ],
  },
  {
    mainKeys: [
      { id: 'lshift', key: 'SHIFT_L', label: 'Shift', widthUnits: 2.25 },
      { id: 'z', key: 'z', label: 'Z', widthUnits: 1 },
      { id: 'x', key: 'x', label: 'X', widthUnits: 1 },
      { id: 'c', key: 'c', label: 'C', widthUnits: 1 },
      { id: 'v', key: 'v', label: 'V', widthUnits: 1 },
      { id: 'b', key: 'b', label: 'B', widthUnits: 1 },
      { id: 'n', key: 'n', label: 'N', widthUnits: 1 },
      { id: 'm', key: 'm', label: 'M', widthUnits: 1 },
      { id: 'comma', key: ',', label: ',', topLegend: '<', widthUnits: 1 },
      { id: 'period', key: '.', label: '.', topLegend: '>', widthUnits: 1 },
      { id: 'slash', key: '/', label: '/', topLegend: '?', widthUnits: 1 },
      { id: 'rshift', key: 'SHIFT_R', label: 'Shift', widthUnits: 2.75 },
    ],
  },
  {
    mainKeys: [
      { id: 'lctrl', key: 'CTRL_L', label: 'Ctrl', widthUnits: 1.25 },
      { id: 'fn', key: 'FN', label: 'Fn', widthUnits: 1, hardwareOnly: true },
      { id: 'win', key: 'WIN', label: 'Win', widthUnits: 1 },
      { id: 'lalt', key: 'ALT_L', label: 'Alt', widthUnits: 1.25 },
      { id: 'space', key: ' ', label: 'Space', widthUnits: 4.5 },
      { id: 'ralt', key: 'ALT_R', label: 'Alt', widthUnits: 1 },
      { id: 'rctrl', key: 'CTRL_R', label: 'Ctrl', widthUnits: 1 },
      { id: 'np_dot', key: 'NP_DOT', label: '.', subLegend: 'Del', widthUnits: 1 },
      { id: 'arrow_left', key: 'ARROW_LEFT', label: '◄', widthUnits: 1 },
      {
        id: 'arrow_up',
        key: 'ARROW_UP',
        label: '▲',
        widthUnits: 1,
        stackedWith: { id: 'arrow_down', key: 'ARROW_DOWN', label: '▼' },
      },
      { id: 'arrow_right', key: 'ARROW_RIGHT', label: '►', widthUnits: 1 },
    ],
  },
];

export const ALPHA_KEYS = 'abcdefghijklmnopqrstuvwxyz'.split('');

export function classifyTransition(fromChar: string, toChar: string): TransitionBiomechanics {
  const from = fromChar.toLowerCase();
  const to = toChar.toLowerCase();
  if (from === ' ' || to === ' ') {
    return 'space-reset';
  }
  const metaA = KEY_META_MAP[from] ?? KEY_META_MAP[fromChar];
  const metaB = KEY_META_MAP[to] ?? KEY_META_MAP[toChar];
  if (!metaA || !metaB) {
    return 'other';
  }
  if (metaA.hand !== metaB.hand) {
    return 'cross-hand';
  }
  if (metaA.finger === metaB.finger) {
    return 'same-finger';
  }
  return 'same-hand';
}

export function formatBiomechanicsLabel(biomechanics: TransitionBiomechanics): string {
  switch (biomechanics) {
    case 'cross-hand':
      return 'Cross-hand jump';
    case 'same-finger':
      return 'Same-finger travel';
    case 'same-hand':
      return 'Same-hand roll';
    case 'space-reset':
      return 'Space boundary';
    default:
      return 'Key transition';
  }
}

export function formatFingerLabel(finger: FingerId): string {
  return finger
    .split('-')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}
