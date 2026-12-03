export interface DrillStep {
  expectedKey: string;
  display: string;
  shortLabel: string;
  isSpecialToken: boolean;
  tokenRaw: string;
}

interface TokenSpec {
  key: string;
  display: string;
  shortLabel: string;
}

export const EXCEPTIONAL_TOKEN_SPECS: Record<string, TokenSpec> = {
  TAB: { key: 'TAB', display: 'Tab ⇥', shortLabel: 'Tab' },
  CAPS: { key: 'CAPS', display: 'Caps ⇪', shortLabel: 'Caps' },
  ESC: { key: 'ESC', display: 'Esc', shortLabel: 'Esc' },
  BACKSPACE: { key: 'BACKSPACE', display: 'Bksp ⌫', shortLabel: 'Bksp' },
  DELETE: { key: 'DELETE', display: 'Del', shortLabel: 'Del' },
  ARROW_LEFT: { key: 'ARROW_LEFT', display: '◄', shortLabel: '◄' },
  ARROW_RIGHT: { key: 'ARROW_RIGHT', display: '►', shortLabel: '►' },
  ARROW_UP: { key: 'ARROW_UP', display: '▲', shortLabel: '▲' },
  ARROW_DOWN: { key: 'ARROW_DOWN', display: '▼', shortLabel: '▼' },
  CTRL_L: { key: 'CTRL_L', display: 'L-Ctrl', shortLabel: 'LCtrl' },
  CTRL_R: { key: 'CTRL_R', display: 'R-Ctrl', shortLabel: 'RCtrl' },
  ALT_L: { key: 'ALT_L', display: 'L-Alt', shortLabel: 'LAlt' },
  ALT_R: { key: 'ALT_R', display: 'R-Alt', shortLabel: 'RAlt' },
  F1: { key: 'F1', display: 'F1', shortLabel: 'F1' },
  F2: { key: 'F2', display: 'F2', shortLabel: 'F2' },
  F3: { key: 'F3', display: 'F3', shortLabel: 'F3' },
  F4: { key: 'F4', display: 'F4', shortLabel: 'F4' },
  F5: { key: 'F5', display: 'F5', shortLabel: 'F5' },
  F6: { key: 'F6', display: 'F6', shortLabel: 'F6' },
  F7: { key: 'F7', display: 'F7', shortLabel: 'F7' },
  F8: { key: 'F8', display: 'F8', shortLabel: 'F8' },
  F9: { key: 'F9', display: 'F9', shortLabel: 'F9' },
  F10: { key: 'F10', display: 'F10', shortLabel: 'F10' },
  F11: { key: 'F11', display: 'F11', shortLabel: 'F11' },
  F12: { key: 'F12', display: 'F12', shortLabel: 'F12' },
};

export function makeTokenMarker(controlKey: string): string | null {
  return EXCEPTIONAL_TOKEN_SPECS[controlKey] ? `⟨${controlKey}⟩` : null;
}

const TOKEN_REGEX = /⟨([A-Z0-9_]+)⟩|\t|\n|[\s\S]/g;

export function parseDrillSteps(text: string): DrillStep[] {
  const steps: DrillStep[] = [];
  if (!text) return steps;

  TOKEN_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TOKEN_REGEX.exec(text)) !== null) {
    const raw = match[0];
    const tokenName = match[1];
    if (tokenName && EXCEPTIONAL_TOKEN_SPECS[tokenName]) {
      const spec = EXCEPTIONAL_TOKEN_SPECS[tokenName];
      steps.push({
        expectedKey: spec.key,
        display: spec.display,
        shortLabel: spec.shortLabel,
        isSpecialToken: true,
        tokenRaw: raw,
      });
    } else if (raw === '\t') {
      steps.push({
        expectedKey: 'TAB',
        display: 'Tab ⇥',
        shortLabel: 'Tab',
        isSpecialToken: true,
        tokenRaw: raw,
      });
    } else if (raw === '\n') {
      steps.push({
        expectedKey: '\n',
        display: '↵',
        shortLabel: 'Enter',
        isSpecialToken: false,
        tokenRaw: raw,
      });
    } else {
      steps.push({
        expectedKey: raw,
        display: raw,
        shortLabel: raw,
        isSpecialToken: false,
        tokenRaw: raw,
      });
    }
  }
  return steps;
}

export function formatPromptPreview(text: string): string {
  return text
    .replace(/\t/g, '[Tab]')
    .replace(/\n/g, ' ↵ ')
    .replace(/⟨([A-Z0-9_]+)⟩/g, (_full, name: string) => {
      const spec = EXCEPTIONAL_TOKEN_SPECS[name];
      return spec ? `[${spec.shortLabel}]` : `[${name}]`;
    });
}

export function injectExceptionalKeyIntoText(
  text: string,
  controlKey: string,
  occurrences = 1,
): string {
  const words = text.split(' ').filter(Boolean);
  if (words.length < 3) return text;

  if (controlKey === 'ENTER') {
    const splitIdx = Math.max(2, Math.floor(words.length / 2));
    return `${words.slice(0, splitIdx).join(' ')}\n${words.slice(splitIdx).join(' ')}`;
  }

  const marker = makeTokenMarker(controlKey);
  if (!marker) return text;

  if (controlKey === 'CAPS') {
    const copy = [...words];
    const positions =
      occurrences > 1 && copy.length >= 10
        ? [Math.floor(copy.length * 0.35), Math.floor(copy.length * 0.72)]
        : [Math.floor(copy.length * 0.5)];

    let offset = 0;
    for (const basePos of positions) {
      const idx = Math.min(copy.length - 1, Math.max(1, basePos + offset));
      const cleanWord = copy[idx].replace(/[^a-zA-Z]/g, '');
      if (!cleanWord) continue;
      const upperWord = copy[idx].toUpperCase();
      copy.splice(idx, 1, '⟨CAPS⟩', upperWord, '⟨CAPS⟩');
      offset += 2;
    }
    return copy.join(' ');
  }

  const copy = [...words];
  const slots =
    occurrences >= 3 && copy.length >= 12
      ? [
          Math.floor(copy.length * 0.25),
          Math.floor(copy.length * 0.55),
          Math.floor(copy.length * 0.82),
        ]
      : occurrences === 2 && copy.length >= 10
        ? [Math.floor(copy.length * 0.38), Math.floor(copy.length * 0.72)]
        : [Math.floor(copy.length * 0.52)];

  let offset = 0;
  for (const basePos of slots) {
    const insertAt = Math.min(copy.length - 1, Math.max(1, basePos + offset));
    copy.splice(insertAt, 0, marker);
    offset += 1;
  }
  return copy.join(' ');
}
