import {
  EXCEPTIONAL_TOKEN_SPECS,
  injectExceptionalKeyIntoText,
} from './drillTokens';
import {
  computeKeyConfidence,
  evaluateCurriculumState,
  formatKeyDisplay,
  formatTransitionDisplay,
  rankVerificationTransitions,
  rankWeakKeys,
  rankWeakTransitions,
} from './typingMetrics';
import type {
  CurriculumPlan,
  DrillLength,
  DrillPrompt,
  GeneratorMode,
  KeyRecord,
  TransitionRecord,
} from '../types/typing';

export const CURRICULUM_BATCH_SIZE = 10;

const LEXICON_NOUNS = [
  'pylon', 'pygmy', 'yak', 'yacht', 'zephyr', 'quartz', 'sphinx', 'kayak', 'oxygen', 'myopia',
  'kiosk', 'jockey', 'glyph', 'lynx', 'onyx', 'vortex', 'pixel', 'proxy', 'syrup', 'coyote',
  'voyage', 'labyrinth', 'synapse', 'xylophone', 'knapsack', 'blackbird', 'spyglass', 'typewriter',
  'apricot', 'beaker', 'canyon', 'dolphin', 'ember', 'falcon', 'glacier', 'harbor', 'ivory',
  'jasmine', 'kettle', 'lantern', 'marble', 'nectar', 'orchid', 'pebble', 'quiver', 'ribbon',
  'saffron', 'thimble', 'umbrella', 'velvet', 'walnut', 'yarrow', 'zenith', 'anchor', 'biscuit',
  'compass', 'drizzle', 'echo', 'feather', 'goblet', 'horizon', 'inkwell', 'journal', 'kernel',
  'leopard', 'meadow', 'noodle', 'octopus', 'paradox', 'quokka', 'rhythm', 'scaffold', 'tangerine',
  'utensil', 'verdict', 'whisper', 'yolk', 'zipper', 'prism', 'trophy', 'crypt', 'myth', 'abyss',
  'typhoon', 'hyperbole', 'byway', 'polyp', 'puppy', 'guppy', 'poppy', 'sloppy', 'copycat',
  'kyoto', 'kayaker', 'yodel', 'yonder', 'bayou', 'buoy', 'loyalist', 'royalty', 'alloy',
  'enzyme', 'byzantine', 'zephyrs', 'jukebox', 'fjord', 'waltz', 'topaz', 'quail', 'banjo',
];

const LEXICON_ADJECTIVES = [
  'crispy', 'happy', 'dizzy', 'jumpy', 'peppy', 'zippy', 'floppy', 'cryptic', 'hypnotic',
  'quixotic', 'awkward', 'brisk', 'clumsy', 'drowsy', 'eager', 'fragile', 'glossy', 'hollow',
  'icy', 'jolly', 'keen', 'lively', 'murky', 'nimble', 'odd', 'plump', 'quirky', 'rusty',
  'sharp', 'tidy', 'unruly', 'vivid', 'wobbly', 'yellow', 'zany', 'amber', 'bitter', 'cobalt',
  'damp', 'electric', 'frosty', 'golden', 'hazy', 'inky', 'jagged', 'knotted', 'loyal',
  'mellow', 'neon', 'opaque', 'playful', 'quiet', 'royal', 'spicy', 'tangled', 'urgent',
  'velvety', 'wiry', 'young', 'zealous', 'asymmetrical', 'pyramidal', 'syrupy', 'mythical',
];

const LEXICON_VERBS = [
  'calibrates', 'types', 'copies', 'replies', 'applies', 'spies', 'juggles', 'whispers',
  'sketches', 'bounces', 'carves', 'drifts', 'etches', 'flickers', 'glides', 'hovers',
  'ignites', 'jumps', 'knits', 'launches', 'melts', 'nudges', 'orbits', 'pivots', 'quizzes',
  'ripples', 'sprints', 'tumbles', 'unfolds', 'vibrates', 'wanders', 'yawns', 'zips',
  'juxtaposes', 'puzzles', 'oxidizes', 'hypnotizes', 'paralyzes', 'analyzes', 'syncs',
  'loops', 'taps', 'swaps', 'clips', 'drops', 'flips', 'grips', 'hops', 'keeps',
];

const LEXICON_ADVERBS = [
  'quickly', 'quietly', 'awkwardly', 'briskly', 'calmly', 'coyly', 'dizzily', 'eagerly',
  'firmly', 'gently', 'happily', 'ironically', 'jauntily', 'keenly', 'loyally', 'mildly',
  'neatly', 'oddly', 'playfully', 'quirkily', 'rapidly', 'sharply', 'tightly', 'usually',
  'vividly', 'wildly', 'yesterday', 'zealously', 'cryptically', 'rhythmically', 'blindly',
];

const CONNECTORS = [
  'beside', 'around', 'beneath', 'beyond', 'toward', 'inside', 'near', 'under', 'across', 'past',
];

const ARTICLES = ['the', 'a', 'one', 'every', 'each', 'some'];

const ALL_REAL_WORDS = Array.from(
  new Set([
    ...LEXICON_NOUNS,
    ...LEXICON_ADJECTIVES,
    ...LEXICON_VERBS,
    ...LEXICON_ADVERBS,
    ...CONNECTORS,
    ...ARTICLES,
  ]),
);

const VOWELS = ['a', 'e', 'i', 'o', 'u', 'y'];
const CONSONANTS = ['b', 'c', 'd', 'f', 'g', 'h', 'j', 'k', 'l', 'm', 'n', 'p', 'q', 'r', 's', 't', 'v', 'w', 'x', 'z'];

function createRng(seed?: number): () => number {
  if (seed === undefined) return Math.random;
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function sanitizeDrillText(raw: string): string {
  // Preserve intentional newlines and ⟨TOKEN⟩ checkpoints while normalizing smart quotes/dashes
  return raw
    .split('\n')
    .map((line) =>
      line
        .replace(/[\u2018\u2019]/g, "'")
        .replace(/[\u201C\u201D]/g, '"')
        .replace(/[\u2013\u2014]/g, '-')
        .replace(/\u2026/g, '...')
        .replace(/[^a-zA-Z0-9 .,;:'"?!\-`\[\]\\\/=\u27E8\u27E9_]/g, ' ')
        .replace(/ +/g, ' ')
        .trim(),
    )
    .filter(Boolean)
    .join('\n');
}

export function buildPseudowordWithPattern(
  pattern: string,
  rng: () => number,
): string {
  const clean = pattern.toLowerCase().replace(/[^a-z]/g, '');
  if (!clean) return 'pylon';
  const pick = <T,>(arr: T[]): T => arr[Math.floor(rng() * arr.length)];
  const prefix = rng() > 0.45 ? pick(CONSONANTS) + pick(VOWELS) : pick(VOWELS);
  const suffix = rng() > 0.5 ? pick(VOWELS) + pick(CONSONANTS) : pick(CONSONANTS) + pick(VOWELS);
  const candidate = `${prefix}${clean}${suffix}`;
  return candidate.slice(0, 8);
}

function scoreWordForTargets(
  word: string,
  prevWord: string | null,
  targetKeys: string[],
  targetTransitions: Array<{ from: string; to: string }>,
): number {
  let score = 0;

  for (const tr of targetTransitions) {
    const pair = `${tr.from}${tr.to}`;
    if (tr.from !== ' ' && tr.to !== ' ') {
      if (word.includes(pair)) {
        score += 24;
      }
      if (prevWord && prevWord.endsWith(tr.from) && word.startsWith(tr.to)) {
        score += 18;
      }
    } else if (tr.from === ' ' && word.startsWith(tr.to)) {
      score += 14;
    } else if (tr.to === ' ' && word.endsWith(tr.from)) {
      score += 14;
    }
  }

  for (let i = 0; i < targetKeys.length; i++) {
    const k = targetKeys[i];
    if (k === ' ' || k.length > 1) continue;
    const weight = Math.max(2, 8 - i);
    for (const ch of word) {
      if (ch === k) score += weight;
    }
  }

  return score;
}

function pickTargetedWord(
  pool: string[],
  prevWord: string | null,
  targetKeys: string[],
  targetTransitions: Array<{ from: string; to: string }>,
  rng: () => number,
  allowNonsense: boolean,
): string {
  if (targetKeys.length === 0 && targetTransitions.length === 0) {
    return pool[Math.floor(rng() * pool.length)];
  }

  const candidates = pool;
  const scored: Array<{ word: string; score: number }> = [];

  for (const w of candidates) {
    const s = scoreWordForTargets(w, prevWord, targetKeys, targetTransitions);
    if (s > 0) {
      scored.push({ word: w, score: s + rng() * 4 });
    }
  }

  if (scored.length > 0 && rng() < 0.85) {
    scored.sort((a, b) => b.score - a.score);
    const topSlice = scored.slice(0, Math.min(6, scored.length));
    return topSlice[Math.floor(rng() * topSlice.length)].word;
  }

  if (allowNonsense && targetTransitions.length > 0 && rng() < 0.65) {
    const tr = targetTransitions[Math.floor(rng() * targetTransitions.length)];
    if (tr.from !== ' ' && tr.to !== ' ' && /^[a-z]$/.test(tr.from) && /^[a-z]$/.test(tr.to)) {
      return buildPseudowordWithPattern(`${tr.from}${tr.to}`, rng);
    }
  }

  return pool[Math.floor(rng() * pool.length)];
}

function wrapWordWithSpecialKey(
  word: string,
  specialKey: string,
  rng: () => number,
): string {
  if (/^[0-9]$/.test(specialKey)) {
    const digit2 = String(Math.floor(rng() * 10));
    return rng() < 0.5 ? `${specialKey}${digit2}` : `${word}-${specialKey}`;
  }
  switch (specialKey) {
    case '[':
    case ']':
      return `[${word}]`;
    case '-':
      return `${word}-${Math.floor(1 + rng() * 9)}`;
    case '=':
      return `${word}=${Math.floor(1 + rng() * 9)}`;
    case '\\':
      return `${word}\\${Math.floor(1 + rng() * 9)}`;
    case '`':
      return `\`${word}\``;
    case ';':
      return `${word};`;
    case "'":
      return `'${word}'`;
    case ',':
      return `${word},`;
    case '.':
      return `${word}.`;
    case '/':
      return `${word}/`;
    default:
      return word;
  }
}

export const EXCEPTIONAL_SENTENCE_KEYS = [
  'TAB',
  'CAPS',
  'DELETE',
  'BACKSPACE',
  'ESC',
  'ARROW_RIGHT',
  'ARROW_LEFT',
  'ARROW_UP',
  'ARROW_DOWN',
  'ENTER',
] as const;

export function pickExceptionalTargetKeys(
  keyRecords: Record<string, KeyRecord>,
  forcedTargetKeys?: string[],
  maxCount = 1,
): string[] {
  if (forcedTargetKeys && forcedTargetKeys.length > 0) {
    const forced = forcedTargetKeys.filter(
      (k) => k === 'ENTER' || Boolean(EXCEPTIONAL_TOKEN_SPECS[k]),
    );
    if (forced.length > 0) return forced.slice(0, maxCount);
  }

  const untested: string[] = [];
  const needVerify: Array<{ key: string; confidence: number; lastPracticedAt: number }> = [];

  for (const key of EXCEPTIONAL_SENTENCE_KEYS) {
    const rec = keyRecords[key];
    if (!rec || rec.hits + rec.misses === 0) {
      untested.push(key);
    } else {
      const conf = computeKeyConfidence(rec);
      if (conf.confidence < 75 || conf.isDueForVerification) {
        needVerify.push({
          key,
          confidence: conf.confidence,
          lastPracticedAt: rec.lastPracticedAt,
        });
      }
    }
  }

  if (untested.length > 0) {
    return untested.slice(0, maxCount);
  }

  needVerify.sort(
    (a, b) => a.confidence - b.confidence || a.lastPracticedAt - b.lastPracticedAt,
  );
  return needVerify.slice(0, maxCount).map((item) => item.key);
}

export interface GenerateDrillOptions {
  keyRecords: Record<string, KeyRecord>;
  transitionRecords: Record<string, TransitionRecord>;
  mode: GeneratorMode;
  length: DrillLength;
  includePunctuation: boolean;
  includeNumbersSymbols?: boolean;
  includeExceptionalKeys?: boolean;
  forcedTargetKeys?: string[];
  forcedTargetTransitions?: Array<{ from: string; to: string }>;
  verifyTransitions?: Array<{ from: string; to: string }>;
  seed?: number;
}

export function generateAdaptiveDrill(options: GenerateDrillOptions): DrillPrompt {
  const rng = createRng(options.seed);

  // Normal sentences are the priority: automatic adaptive targets focus on letters & standard text bigrams
  const weakKeysRanked = rankWeakKeys(options.keyRecords, 6, true);
  const weakTransitionsRanked = rankWeakTransitions(options.transitionRecords, 4, false);
  const verifyRanked = rankVerificationTransitions(options.transitionRecords, 4);

  const targetKeys =
    options.forcedTargetKeys && options.forcedTargetKeys.length > 0
      ? options.forcedTargetKeys
      : weakKeysRanked.map((w) => w.key);

  const rawWeakTransitions =
    options.forcedTargetTransitions && options.forcedTargetTransitions.length > 0
      ? options.forcedTargetTransitions
      : weakTransitionsRanked.map((w) => ({ from: w.record.from, to: w.record.to }));

  const verifyList =
    options.forcedTargetTransitions && options.forcedTargetTransitions.length > 0
      ? []
      : (options.verifyTransitions ??
          verifyRanked.map((v) => ({ from: v.record.from, to: v.record.to })));

  // Interleave weak transitions with spaced re-verification pairs (deduplicated)
  const seenPairs = new Set<string>();
  const combinedTransitions: Array<{ from: string; to: string }> = [];
  const maxLen = Math.max(rawWeakTransitions.length, verifyList.length);
  for (let i = 0; i < maxLen; i++) {
    for (const pair of [rawWeakTransitions[i], verifyList[i]]) {
      if (!pair) continue;
      const sig = `${pair.from}->${pair.to}`;
      if (!seenPairs.has(sig)) {
        seenPairs.add(sig);
        combinedTransitions.push(pair);
      }
    }
  }
  const targetTransitions = combinedTransitions.slice(0, 6);

  const targetWordCount =
    options.length === 'short' ? 10 : options.length === 'long' ? 24 : 16;

  const isBalanced = options.mode === 'balanced';
  const allowNonsense = options.mode === 'adaptive' || options.mode === 'transitions';

  const effectiveKeys = isBalanced ? [] : targetKeys;
  const effectiveTransitions = isBalanced ? [] : targetTransitions;

  const forcedShift = Boolean(
    options.forcedTargetKeys?.some((k) =>
      ['SHIFT', 'SHIFT_L', 'SHIFT_R', 'shift'].includes(k),
    ),
  );
  const forcedEnter = Boolean(
    options.forcedTargetKeys?.some((k) =>
      ['ENTER', 'NP_ENTER', 'enter'].includes(k),
    ),
  );
  const NP_TO_CHAR: Record<string, string> = {
    NP_0: '0', NP_1: '1', NP_2: '2', NP_3: '3', NP_4: '4',
    NP_5: '5', NP_6: '6', NP_7: '7', NP_8: '8', NP_9: '9',
    NP_DOT: '.', NP_ADD: '+', NP_SUB: '-', NP_MUL: '*', NP_DIV: '/',
  };
  const forcedSpecialChars = (options.forcedTargetKeys ?? [])
    .map((k) => NP_TO_CHAR[k] ?? k)
    .filter((k) => /^[0-9\-\=\[\]\\`;',\.\/`]$/.test(k));

  const words: string[] = [];

  const clauseSlots: Array<'article' | 'adj' | 'noun' | 'adverb' | 'verb' | 'connector'> = [
    'article',
    'adj',
    'noun',
    'adverb',
    'verb',
    'connector',
    'article',
    'adj',
    'noun',
  ];

  let slotIndex = 0;
  let injectedSyntheticCount = 0;
  let wovenSpecialCount = 0;

  while (words.length < targetWordCount) {
    const prevWord = words.length > 0 ? words[words.length - 1] : null;
    const slot = clauseSlots[slotIndex % clauseSlots.length];
    slotIndex++;

    let word: string;

    if (
      allowNonsense &&
      effectiveTransitions.length > 0 &&
      (slot === 'noun' || slot === 'adj') &&
      injectedSyntheticCount < 3 &&
      rng() < (options.mode === 'transitions' ? 0.55 : 0.25)
    ) {
      const tr = effectiveTransitions[injectedSyntheticCount % effectiveTransitions.length];
      const slotPool = slot === 'noun' ? LEXICON_NOUNS : LEXICON_ADJECTIVES;
      const realMatch = slotPool.filter(
        (w) => w !== prevWord && w.includes(`${tr.from}${tr.to}`),
      );
      if (realMatch.length > 0 && rng() < 0.65) {
        word = realMatch[Math.floor(rng() * realMatch.length)];
      } else if (/^[a-z]$/.test(tr.from) && /^[a-z]$/.test(tr.to)) {
        word = buildPseudowordWithPattern(`${tr.from}${tr.to}`, rng);
        injectedSyntheticCount++;
      } else {
        word = LEXICON_NOUNS[Math.floor(rng() * LEXICON_NOUNS.length)];
      }
    } else {
      switch (slot) {
        case 'article': {
          const choices = ARTICLES.filter((a) => a !== prevWord);
          word = choices[Math.floor(rng() * choices.length)] ?? ARTICLES[0];
          break;
        }
        case 'adj':
          word = pickTargetedWord(
            LEXICON_ADJECTIVES.filter((w) => w !== prevWord),
            prevWord,
            effectiveKeys,
            effectiveTransitions,
            rng,
            allowNonsense,
          );
          break;
        case 'noun':
          word = pickTargetedWord(
            LEXICON_NOUNS.filter((w) => w !== prevWord),
            prevWord,
            effectiveKeys,
            effectiveTransitions,
            rng,
            allowNonsense,
          );
          break;
        case 'adverb':
          word = pickTargetedWord(
            LEXICON_ADVERBS.filter((w) => w !== prevWord),
            prevWord,
            effectiveKeys,
            effectiveTransitions,
            rng,
            false,
          );
          break;
        case 'verb':
          word = pickTargetedWord(
            LEXICON_VERBS.filter((w) => w !== prevWord),
            prevWord,
            effectiveKeys,
            effectiveTransitions,
            rng,
            false,
          );
          break;
        case 'connector':
          word = pickTargetedWord(
            CONNECTORS.filter((w) => w !== prevWord),
            prevWord,
            effectiveKeys,
            effectiveTransitions,
            rng,
            false,
          );
          break;
      }
    }

    if (word === prevWord) {
      const alt = ALL_REAL_WORDS.find((w) => w !== prevWord);
      if (alt) word = alt;
    }

    // Capitalize selectively when practicing Shift or starting sentences with punctuation
    if (forcedShift && (slot === 'noun' || slot === 'adj' || words.length === 0)) {
      word = word.charAt(0).toUpperCase() + word.slice(1);
    } else if (options.includePunctuation && words.length === 0) {
      word = word.charAt(0).toUpperCase() + word.slice(1);
    }

    // Weave in forced numbers/symbols or optional Numbers & Symbols mode inside normal sentences
    if (forcedSpecialChars.length > 0 && (slot === 'noun' || slot === 'adj') && rng() < 0.55) {
      const special = forcedSpecialChars[words.length % forcedSpecialChars.length];
      word = wrapWordWithSpecialKey(word, special, rng);
      wovenSpecialCount++;
    } else if (
      options.includeNumbersSymbols &&
      ((slot === 'noun' && rng() < 0.35 && wovenSpecialCount < 3) ||
        (words.length === targetWordCount - 1 && wovenSpecialCount === 0))
    ) {
      const numOrSym = ['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '[', '-', '='][
        Math.floor(rng() * 13)
      ];
      word = wrapWordWithSpecialKey(word, numOrSym, rng);
      wovenSpecialCount++;
    }

    if (options.includePunctuation && slotIndex % 9 === 0 && words.length < targetWordCount - 2) {
      const mark = rng() < 0.7 ? ',' : ';';
      word = `${word}${mark}`;
    }

    words.push(word);
  }

  const forcedExceptional = (options.forcedTargetKeys ?? []).filter(
    (k) => k !== 'ENTER' && Boolean(EXCEPTIONAL_TOKEN_SPECS[k]),
  );
  const autoExceptional =
    !isBalanced &&
    options.includeExceptionalKeys !== false &&
    !(options.forcedTargetTransitions && options.forcedTargetTransitions.length > 0) &&
    !forcedEnter &&
    forcedExceptional.length === 0
      ? pickExceptionalTargetKeys(options.keyRecords, undefined, 1)
      : [];

  let text: string;
  if (forcedEnter && words.length >= 6) {
    const chunk = Math.max(3, Math.ceil(words.length / 3));
    const lines = [
      words.slice(0, chunk).join(' '),
      words.slice(chunk, chunk * 2).join(' '),
      words.slice(chunk * 2).join(' '),
    ].filter(Boolean);
    text = lines.join('\n');
  } else {
    text = words.join(' ');
    if (options.includePunctuation) {
      text = `${text}.`;
    }
  }

  if (forcedExceptional.length > 0) {
    text = injectExceptionalKeyIntoText(text, forcedExceptional[0], 3);
  } else if (autoExceptional.length > 0) {
    text = injectExceptionalKeyIntoText(text, autoExceptional[0], 1);
  }

  text = sanitizeDrillText(text);

  const transitionLabels = effectiveTransitions
    .slice(0, 4)
    .map((t) => formatTransitionDisplay(t.from, t.to));
  const combinedKeysForLabel = Array.from(
    new Set([...effectiveKeys, ...forcedExceptional, ...autoExceptional]),
  );
  const keyLabels = combinedKeysForLabel.slice(0, 4).map((k) => formatKeyDisplay(k));

  let rationale = 'Balanced normal sentence drill across home, top, and bottom rows.';
  if (forcedExceptional.length > 0) {
    rationale = `Sentence drill weaving inline ${formatKeyDisplay(
      forcedExceptional[0],
    )} checkpoints into normal prose.`;
  } else if (forcedShift) {
    rationale = 'Capitalized sentence drill targeting Shift hand synchronization.';
  } else if (forcedEnter) {
    rationale = 'Multi-line sentence drill targeting Enter return key calibration.';
  } else if (!isBalanced && (transitionLabels.length > 0 || keyLabels.length > 0)) {
    const parts: string[] = [];
    if (transitionLabels.length > 0) {
      parts.push(`transitions ${transitionLabels.join(', ')}`);
    }
    if (keyLabels.length > 0) {
      parts.push(`keys ${keyLabels.join(', ')}`);
    }
    rationale = `Normal sentence flow adapted for ${parts.join(' and ')}.`;
  }

  return {
    id: `drill-${Date.now()}-${Math.floor(rng() * 100000)}`,
    text,
    mode:
      options.forcedTargetKeys || options.forcedTargetTransitions
        ? 'targeted'
        : options.mode,
    targetKeys: keyLabels,
    targetTransitions: transitionLabels,
    rationale,
  };
}

export interface GenerateCurriculumOptions {
  keyRecords: Record<string, KeyRecord>;
  transitionRecords: Record<string, TransitionRecord>;
  sessionsCount?: number;
  mode: GeneratorMode;
  length: DrillLength;
  includePunctuation: boolean;
  includeNumbersSymbols?: boolean;
  forcedTargetKeys?: string[];
  forcedTargetTransitions?: Array<{ from: string; to: string }>;
  seed?: number;
}

/**
 * Generates a cohesive 10-drill curriculum list tailored either to fixing
 * remaining weak/untested bottlenecks ('remediation') or sharpening latency
 * and confidence from good to perfect ('perfection').
 */
export function generateCurriculumBatch(
  options: GenerateCurriculumOptions,
): CurriculumPlan {
  const baseSeed = options.seed ?? Date.now();
  const assessment = evaluateCurriculumState(
    options.keyRecords,
    options.transitionRecords,
    options.sessionsCount ?? 0,
  );
  const isTargeted = Boolean(
    (options.forcedTargetKeys && options.forcedTargetKeys.length > 0) ||
      (options.forcedTargetTransitions && options.forcedTargetTransitions.length > 0),
  );
  const exceptionalPool = pickExceptionalTargetKeys(
    options.keyRecords,
    options.forcedTargetKeys,
    3,
  );

  const prompts: DrillPrompt[] = [];

  for (let i = 0; i < CURRICULUM_BATCH_SIZE; i++) {
    const drillSeed = baseSeed + i * 7919 + 17;
    let slotKeys = options.forcedTargetKeys;
    let slotTransitions = options.forcedTargetTransitions;
    let slotVerify: Array<{ from: string; to: string }> | undefined;
    let slotExceptional = false;
    const hasWeakNumberOrSymbol = assessment.weakKeys.some((k) =>
      /^[0-9\-\=\[\]\\`;',\.\/]$/.test(k.key),
    );
    let slotNumbers =
      options.includeNumbersSymbols !== false &&
      (i === 2 || i === 4 || i === 7 || i === 9 || (hasWeakNumberOrSymbol && i % 2 === 0));
    let slotMode = options.mode;

    if (!isTargeted && options.mode !== 'balanced') {
      if (assessment.phase === 'remediation') {
        if (i <= 2) {
          // Drills 1-3: Hammer #1-#2 weakest transitions & weak keys
          slotTransitions = assessment.weakTransitions
            .slice(0, 3)
            .map((t) => ({ from: t.record.from, to: t.record.to }));
          slotKeys = assessment.weakKeys
            .filter((k) => /^[a-z]$/.test(k.key))
            .slice(0, 3)
            .map((k) => k.key);
        } else if (i <= 4) {
          // Drills 4-5: Hit secondary weak transitions & letter confusions
          slotTransitions = assessment.weakTransitions
            .slice(2, 6)
            .map((t) => ({ from: t.record.from, to: t.record.to }));
          slotKeys = assessment.weakKeys
            .filter((k) => /^[a-z]$/.test(k.key))
            .slice(2, 6)
            .map((k) => k.key);
        } else if (i <= 6) {
          // Drills 6-7: Spaced re-verification of clean-but-low-confidence transitions
          slotVerify = assessment.verifyTransitions
            .slice(0, 4)
            .map((t) => ({ from: t.record.from, to: t.record.to }));
          slotTransitions = slotVerify;
          slotMode = 'transitions';
        } else if (i === 7) {
          // Drill 8: Drop inline exceptional key checkpoint (Tab, Caps Lock, Del, etc.)
          slotExceptional = true;
          if (exceptionalPool.length > 0) {
            slotKeys = [exceptionalPool[0]];
          }
        } else {
          // Drills 9-10: Compound review across mixed transitions & punctuation/symbols
          slotVerify = assessment.verifyTransitions
            .slice(0, 3)
            .map((t) => ({ from: t.record.from, to: t.record.to }));
          slotExceptional = i === 9;
        }
      } else {
        // Perfection phase: good -> perfect (latency bottlenecks + spot-checks + rhythm)
        if (i <= 3) {
          // Drills 1-4: Accelerate slowest accurate transitions
          slotTransitions = assessment.slowestTransitions
            .slice(0, 4)
            .map((t) => ({ from: t.record.from, to: t.record.to }));
          slotMode = 'transitions';
        } else if (i <= 6) {
          // Drills 5-7: Spaced spot-checks on older / lower-confidence pairs
          slotVerify = assessment.verifyTransitions
            .slice(0, 5)
            .map((t) => ({ from: t.record.from, to: t.record.to }));
          slotTransitions = slotVerify;
        } else if (i === 7) {
          // Drill 8: Full-keyboard edge-key sharpness (Tab/Caps/Esc/Arrows + numbers/symbols)
          slotExceptional = true;
          if (exceptionalPool.length > 0) {
            slotKeys = [exceptionalPool[0]];
          }
          slotNumbers = true;
        } else {
          // Drills 9-10: High-cadence integration across slowest + spot-checked pairs
          slotTransitions = assessment.slowestTransitions
            .slice(2, 6)
            .map((t) => ({ from: t.record.from, to: t.record.to }));
          slotExceptional = i === 9;
        }
      }
    } else if (options.mode !== 'balanced' && (i === 2 || i === 7)) {
      slotExceptional = true;
    } else if (options.mode !== 'balanced' && i === 0) {
      slotExceptional = true;
    }

    const prompt = generateAdaptiveDrill({
      keyRecords: options.keyRecords,
      transitionRecords: options.transitionRecords,
      mode: slotMode === 'ai-weird' ? 'adaptive' : slotMode,
      length: options.length,
      includePunctuation: options.includePunctuation,
      includeNumbersSymbols: slotNumbers,
      includeExceptionalKeys: slotExceptional || Boolean(
        options.forcedTargetKeys?.some((k) => k !== 'ENTER'),
      ),
      forcedTargetKeys: slotKeys,
      forcedTargetTransitions: slotTransitions,
      verifyTransitions: slotVerify,
      seed: drillSeed,
    });

    prompts.push(prompt);
  }

  let headline =
    assessment.phase === 'perfection'
      ? 'Good to Perfect: Latency & Fluency Refinement'
      : 'Fixing Remaining Issues & Unverified Keys';
  let focusSummary =
    assessment.phase === 'perfection'
      ? `Overall accuracy is ${assessment.overallAccuracy}%. This 10-drill block sharpens your slowest transitions (${assessment.avgLatencyMs}ms avg) and spot-checks older muscle memory.`
      : assessment.remainingWeakTransitionCount > 0 || assessment.remainingWeakKeyCount > 0
        ? `Targeting ${assessment.remainingWeakTransitionCount} weak transitions and ${assessment.remainingWeakKeyCount} keys across 10 progressive sentences before re-evaluating.`
        : `Building broad confidence across ${assessment.trackedKeyCount} tracked keys and ${assessment.verifyTransitions.length} re-verification pairs before advancing to Perfection mode.`;

  if (isTargeted) {
    headline = 'Targeted 10-Drill Calibration Block';
    focusSummary =
      '10 progressive sentence drills locked onto your selected key or transition filter.';
  } else if (options.mode === 'balanced') {
    headline = 'Balanced 10-Drill Calibration Set';
    focusSummary =
      '10 neutral sentences spanning all rows and finger reaches.';
  }

  return {
    id: `plan-${baseSeed}`,
    phase: assessment.phase,
    headline,
    focusSummary,
    prompts,
    currentIndex: 0,
    completedInBatch: 0,
    createdAtMs: Date.now(),
    source: 'local',
  };
}

