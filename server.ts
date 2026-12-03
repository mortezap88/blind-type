import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = 3000;
const FLASH_LITE_MODEL = 'gemini-3.5-flash-lite';

function sanitizeAsciiDrill(raw: string): string {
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

function normalizeDrillCasePreservingTokens(
  cleanedText: string,
  includePunctuation: boolean,
  includeNumbersSymbols: boolean,
): string {
  if (includePunctuation || includeNumbersSymbols) {
    return cleanedText;
  }
  return cleanedText
    .split(/(\u27E8[A-Z0-9_]+\u27E9)/g)
    .map((segment) => {
      if (/^\u27E8[A-Z0-9_]+\u27E9$/.test(segment)) {
        return segment;
      }
      return segment.toLowerCase().replace(/[^a-z0-9 \n]/g, '');
    })
    .join('')
    .replace(/ +/g, ' ')
    .trim();
}

function extractJsonObject<T>(rawText: string): T {
  const trimmed = rawText.trim();
  const unfenced = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(unfenced) as T;
  } catch {
    const firstBrace = unfenced.indexOf('{');
    const lastBrace = unfenced.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(unfenced.slice(firstBrace, lastBrace + 1)) as T;
    }
    throw new Error('Invalid JSON response from Gemini model.');
  }
}

function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '128kb' }));

  app.post('/api/generate-drill', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured in Secrets. Using instant local adaptive generator.',
      });
      return;
    }

    try {
      const body = req.body ?? {};
      const targetKeys: string[] = Array.isArray(body.targetKeys)
        ? body.targetKeys.slice(0, 8).map(String)
        : [];
      const targetTransitions: string[] = Array.isArray(body.targetTransitions)
        ? body.targetTransitions.slice(0, 8).map(String)
        : [];
      const verifyTransitions: string[] = Array.isArray(body.verifyTransitions)
        ? body.verifyTransitions.slice(0, 6).map(String)
        : [];
      const exceptionalKeys: string[] = Array.isArray(body.exceptionalKeys)
        ? body.exceptionalKeys.slice(0, 3).map(String)
        : [];
      const length: string =
        body.length === 'short' || body.length === 'long' ? body.length : 'medium';
      const includePunctuation = Boolean(body.includePunctuation);
      const includeNumbersSymbols = Boolean(body.includeNumbersSymbols);

      const wordGoal =
        length === 'short' ? '10 to 13' : length === 'long' ? '22 to 27' : '15 to 19';

      const prompt = [
        `Generate a single weird, surreal, playful sentence-like typing drill of ${wordGoal} words.`,
        'Normal English sentences must remain the primary flow.',
        targetTransitions.length > 0
          ? `Pack it heavily with these weak consecutive two-character transitions (inside words and across word boundaries): ${targetTransitions.join(', ')}.`
          : '',
        verifyTransitions.length > 0
          ? `Also re-test these low-confidence transitions to verify consistency even though the user typed them cleanly earlier: ${verifyTransitions.join(', ')}.`
          : '',
        targetKeys.length > 0
          ? `Also feature these target characters frequently: ${targetKeys.join(', ')}.`
          : '',
        exceptionalKeys.length > 0
          ? `Drop an exceptional keyboard checkpoint right in the middle of the sentence using exact token markers like ${exceptionalKeys
              .map((k) => (k === 'CAPS' ? '⟨CAPS⟩ UPPERCASEWORD ⟨CAPS⟩' : `⟨${k}⟩`))
              .join(', ')} so rarely used keyboard buttons are recorded inside normal sentences.`
          : '',
        'Playful nonsense or invented surreal words are welcome when needed to repeat difficult transitions naturally.',
        includePunctuation
          ? 'Include light natural punctuation (commas, periods, semicolons, capitals) using ASCII only.'
          : 'Use lowercase letters and spaces primarily, with no punctuation unless a specific symbol was targeted.',
        includeNumbersSymbols
          ? 'Naturally weave in a couple of digits (0-9) or keyboard brackets/symbols (-, =, [, ]) inside the sentence.'
          : '',
        'Return only printable ASCII plus optional ⟨KEY⟩ token markers. No emojis, no markdown.',
      ]
        .filter(Boolean)
        .join(' ');

      const response = await ai.models.generateContent({
        model: FLASH_LITE_MODEL,
        contents: prompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
          systemInstruction:
            'You are a precision touch-typing linguist. Prioritize readable, weird sentence-like prose that forces specific hand calibrations and two-key transitions.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              text: {
                type: Type.STRING,
                description: 'The generated weird sentence-like typing drill.',
              },
              rationale: {
                type: Type.STRING,
                description: 'One short sentence describing which transitions or keys are emphasized.',
              },
            },
            required: ['text', 'rationale'],
          },
        },
      });

      const parsed = extractJsonObject<{ text?: string; rationale?: string }>(
        response.text ?? '',
      );
      const cleanedText = sanitizeAsciiDrill(parsed.text ?? '');
      if (!cleanedText || cleanedText.length < 15) {
        res.status(502).json({ error: 'Model returned an empty or invalid drill.' });
        return;
      }

      const finalText = normalizeDrillCasePreservingTokens(
        cleanedText,
        includePunctuation,
        includeNumbersSymbols,
      );

      res.json({
        model: FLASH_LITE_MODEL,
        text: finalText,
        rationale: sanitizeAsciiDrill(parsed.rationale ?? 'Flash-Lite high-thinking transition drill.'),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to generate AI drill.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/plan-curriculum', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured in Secrets. Using instant local curriculum planner.',
      });
      return;
    }

    try {
      const body = req.body ?? {};
      const phase = body.phase === 'perfection' ? 'perfection' : 'remediation';
      const overallAccuracy =
        typeof body.overallAccuracy === 'number' ? body.overallAccuracy : 100;
      const avgLatencyMs =
        typeof body.avgLatencyMs === 'number' ? body.avgLatencyMs : 0;
      const weakKeys = Array.isArray(body.weakKeys) ? body.weakKeys.slice(0, 10) : [];
      const weakTransitions = Array.isArray(body.weakTransitions)
        ? body.weakTransitions.slice(0, 10)
        : [];
      const slowestTransitions = Array.isArray(body.slowestTransitions)
        ? body.slowestTransitions.slice(0, 8)
        : [];
      const verifyTransitions = Array.isArray(body.verifyTransitions)
        ? body.verifyTransitions.slice(0, 8)
        : [];
      const exceptionalKeys: string[] = Array.isArray(body.exceptionalKeys)
        ? body.exceptionalKeys.slice(0, 3).map(String)
        : [];
      const forcedTargetKeys: string[] = Array.isArray(body.forcedTargetKeys)
        ? body.forcedTargetKeys.slice(0, 4).map(String)
        : [];
      const forcedTargetTransitions: string[] = Array.isArray(body.forcedTargetTransitions)
        ? body.forcedTargetTransitions.slice(0, 4).map(String)
        : [];
      const recentSessions = Array.isArray(body.recentSessions)
        ? body.recentSessions.slice(0, 8)
        : [];
      const mode: string = typeof body.mode === 'string' ? body.mode : 'adaptive';
      const length: string =
        body.length === 'short' || body.length === 'long' ? body.length : 'medium';
      const includePunctuation = body.includePunctuation !== false;
      const includeNumbersSymbols = body.includeNumbersSymbols !== false;

      const wordGoal =
        length === 'short' ? '10 to 13' : length === 'long' ? '22 to 27' : '15 to 19';

      const isTargeted =
        forcedTargetKeys.length > 0 || forcedTargetTransitions.length > 0;

      const phaseGoal = isTargeted
        ? `User explicitly locked onto targeted filter: keys=${JSON.stringify(
            forcedTargetKeys,
          )}, transitions=${JSON.stringify(
            forcedTargetTransitions,
          )}. Craft 10 progressive sentences/pseudo-sentences that deeply drill those exact targets.`
        : phase === 'perfection'
          ? 'PERFECTION PHASE (Good -> Perfect): Accuracy is already strong, so shift focus to reducing hesitation on slowestTransitions, spot-checking older muscle memory (verifyTransitions), sharpening awkward finger rhythms, and keeping full-keyboard readiness sharp.'
          : 'REMEDIATION PHASE (Fixing Remaining Issues): Think hard about remaining errors, confusions, low-confidence pairs, and untested keys. Structure drills 1-5 to hammer top weakKeys and weakTransitions, drills 6-7 to re-verify clean-but-unproven verifyTransitions, drill 8 to test an exceptional mid-sentence button if provided, and drills 9-10 for mixed fluent synthesis.';

      const curriculumPrompt = [
        'Design a cohesive 10-drill typing curriculum list (exactly 10 items) after reviewing full keyboard telemetry.',
        'Each item can be a vivid normal sentence, surreal sentence, or targeted pseudo-sentence flow, always keeping smooth readable English cadence as the priority.',
        `Each drill should be roughly ${wordGoal} words.`,
        `Generator preference: ${mode}. Overall accuracy: ${overallAccuracy}%, Avg latency: ${avgLatencyMs}ms.`,
        phaseGoal,
        `weakKeys: ${JSON.stringify(weakKeys)}`,
        `weakTransitions: ${JSON.stringify(weakTransitions)}`,
        `slowestTransitions: ${JSON.stringify(slowestTransitions)}`,
        `verifyTransitions: ${JSON.stringify(verifyTransitions)}`,
        `recentSessions: ${JSON.stringify(recentSessions)}`,
        exceptionalKeys.length > 0
          ? `In drills 8 or 10, weave at least one exceptional keyboard checkpoint right mid-sentence using exact token markers like ${exceptionalKeys
              .map((k) => (k === 'CAPS' ? '⟨CAPS⟩ UPPERCASEWORD ⟨CAPS⟩' : `⟨${k}⟩`))
              .join(', ')}.`
          : '',
        'Automatically include natural ASCII capitalization (Shift), commas, semicolons, apostrophes, and periods across the 10 drills.',
        'Also naturally weave digits (0-9) and keyboard brackets/operators (-, =, [, ]) into roughly 3 or 4 of the 10 drills so full-keyboard coverage happens without replacing normal sentence flow.',
        'Return printable ASCII plus optional ⟨KEY⟩ token markers only. No markdown or emojis.',
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: FLASH_LITE_MODEL,
        contents: curriculumPrompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
          systemInstruction:
            'You are a world-class blind touch-typing coach. After every 10 drills you deeply audit remaining weaknesses or guide mastery from good to perfect across a structured 10-drill sequence.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: {
                type: Type.STRING,
                description: 'Concise curriculum theme for this 10-drill cycle.',
              },
              focusSummary: {
                type: Type.STRING,
                description: 'One or two crisp sentences explaining what remaining issues or perfection refinements this 10-drill list targets.',
              },
              drills: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    text: {
                      type: Type.STRING,
                      description: 'Sentence or pseudo-sentence typing drill.',
                    },
                    focus: {
                      type: Type.STRING,
                      description: 'Short rationale of what this drill trains.',
                    },
                  },
                  required: ['text', 'focus'],
                },
                description: 'Exactly 10 progressive typing drills.',
              },
            },
            required: ['headline', 'focusSummary', 'drills'],
          },
        },
      });

      const parsed = extractJsonObject<{
        headline?: string;
        focusSummary?: string;
        drills?: Array<{ text?: string; focus?: string }>;
      }>(response.text ?? '');

      const cleanedDrills = (Array.isArray(parsed.drills) ? parsed.drills : [])
        .map((item) => {
          const cleaned = sanitizeAsciiDrill(String(item?.text ?? ''));
          if (!cleaned || cleaned.length < 12) return null;
          return {
            text: normalizeDrillCasePreservingTokens(
              cleaned,
              includePunctuation,
              includeNumbersSymbols,
            ),
            focus: sanitizeAsciiDrill(String(item?.focus ?? '')) || 'Adaptive curriculum drill.',
          };
        })
        .filter((d): d is { text: string; focus: string } => d !== null)
        .slice(0, 10);

      if (cleanedDrills.length === 0) {
        res.status(502).json({ error: 'Model returned an empty curriculum.' });
        return;
      }

      res.json({
        model: `${FLASH_LITE_MODEL} (high)`,
        phase,
        headline:
          sanitizeAsciiDrill(parsed.headline ?? '') ||
          (phase === 'perfection'
            ? 'Good to Perfect: Latency & Fluency Refinement'
            : 'Fixing Remaining Issues & Unverified Keys'),
        focusSummary:
          sanitizeAsciiDrill(parsed.focusSummary ?? '') ||
          '10-drill sequence adapted from your full keyboard telemetry.',
        drills: cleanedDrills,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to plan 10-drill curriculum.';
      res.status(500).json({ error: message });
    }
  });

  app.post('/api/analyze-typing', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Gemini API key is not configured in Secrets.',
      });
      return;
    }

    try {
      const body = req.body ?? {};
      const weakKeys = Array.isArray(body.weakKeys) ? body.weakKeys.slice(0, 12) : [];
      const weakTransitions = Array.isArray(body.weakTransitions)
        ? body.weakTransitions.slice(0, 12)
        : [];
      const controlKeys = Array.isArray(body.controlKeys)
        ? body.controlKeys.slice(0, 12)
        : [];
      const recentSessions = Array.isArray(body.recentSessions)
        ? body.recentSessions.slice(0, 8)
        : [];

      if (weakKeys.length === 0 && weakTransitions.length === 0) {
        res.status(400).json({
          error: 'Complete at least one typing drill first so there is telemetry to analyze.',
        });
        return;
      }

      const analysisPrompt = [
        'Analyze this blind touch-typing telemetry profile and diagnose biomechanical & hand-calibration weaknesses.',
        'Prioritize normal sentence fluency first, while noting any number-row, symbol, Shift, Backspace, Delete, modifier, or low-confidence transition patterns needing re-verification.',
        `Weakest keys: ${JSON.stringify(weakKeys)}`,
        `Weakest & low-confidence transitions (from->to): ${JSON.stringify(weakTransitions)}`,
        `Modifier & control key telemetry: ${JSON.stringify(controlKeys)}`,
        `Recent session summary: ${JSON.stringify(recentSessions)}`,
        'Also craft one custom weird sentence-like drill (14-18 words, ASCII only) specifically engineered to fix the #1 bottleneck and re-verify low-confidence transitions.',
      ].join('\n');

      const response = await ai.models.generateContent({
        model: FLASH_LITE_MODEL,
        contents: analysisPrompt,
        config: {
          thinkingConfig: { thinkingLevel: ThinkingLevel.HIGH },
          systemInstruction:
            'You are a biomechanics-focused touch-typing coach. Diagnose finger travel, cross-hand calibration shifts, key confusion patterns, and modifier reach issues concisely.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              headline: {
                type: Type.STRING,
                description: 'One concise diagnosis headline summarizing the biggest typing bottleneck.',
              },
              biomechanicalInsights: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: '3 to 4 crisp biomechanical observations grounded in the provided key and transition numbers.',
              },
              priorityTargets: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    reason: { type: Type.STRING },
                    targetKeys: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                    targetTransitions: {
                      type: Type.ARRAY,
                      items: { type: Type.STRING },
                    },
                  },
                  required: ['label', 'reason', 'targetKeys', 'targetTransitions'],
                },
                description: '2 to 3 targeted practice focuses.',
              },
              recommendedDrill: {
                type: Type.STRING,
                description: 'Custom 14-18 word weird sentence-like drill targeting the top weaknesses.',
              },
              recommendedRationale: {
                type: Type.STRING,
                description: 'Short explanation of what the recommended drill tests.',
              },
            },
            required: [
              'headline',
              'biomechanicalInsights',
              'priorityTargets',
              'recommendedDrill',
              'recommendedRationale',
            ],
          },
        },
      });

      const rawJson = (response.text ?? '').trim();
      const parsed = JSON.parse(rawJson) as {
        headline?: string;
        biomechanicalInsights?: string[];
        priorityTargets?: Array<{
          label: string;
          reason: string;
          targetKeys: string[];
          targetTransitions: string[];
        }>;
        recommendedDrill?: string;
        recommendedRationale?: string;
      };

      res.json({
        model: `${FLASH_LITE_MODEL} (high)`,
        headline: parsed.headline ?? 'Calibration profile ready.',
        biomechanicalInsights: Array.isArray(parsed.biomechanicalInsights)
          ? parsed.biomechanicalInsights.slice(0, 5)
          : [],
        priorityTargets: Array.isArray(parsed.priorityTargets)
          ? parsed.priorityTargets.slice(0, 4)
          : [],
        recommendedDrill: sanitizeAsciiDrill(parsed.recommendedDrill ?? ''),
        recommendedRationale:
          parsed.recommendedRationale ?? 'Custom drill calibrated by Flash-Lite analysis.',
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to analyze typing data.';
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build not found');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Keyweave server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
