import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const app = express();
app.use(express.json({ limit: '1mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'halo-reserve-core' });
});

/**
 * Generates an adaptive 3-question domain competency micro-assessment for the XP Oracle.
 * Uses server-side Gemini (gemini-4-hydrogen) when configured.
 */
app.post('/api/ai/knowledge-check', async (req, res) => {
  const domain = typeof req.body?.domain === 'string' ? req.body.domain.trim() : '';
  if (!domain) {
    res.status(400).json({ error: 'Domain or credential title is required.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini AI Oracle key is not configured in Settings > Secrets.',
    });
    return;
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Generate a 3-question anti-cheat, scenario-based competency verification check for the professional credential or domain: "${domain}". Each question must test practical operational mastery (not trivia), have 4 concise multiple-choice options, and identify the exact 0-based index of the correct option plus a 1-sentence rationale.`,
      config: {
        systemInstruction:
          'You are the Halo Reserve XP Underwriting Oracle. Create concise, rigorous, scenario-based verification questions suitable for a 3-minute timed competency check.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            domain: { type: Type.STRING },
            questions: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  prompt: { type: Type.STRING },
                  options: {
                    type: Type.ARRAY,
                    items: { type: Type.STRING },
                  },
                  correctIndex: { type: Type.INTEGER },
                  rationale: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });

    const raw = (response.text ?? '').trim();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      res.status(502).json({ error: 'AI Oracle returned an invalid question payload.' });
      return;
    }
    res.json(parsed);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to reach Gemini AI Oracle.';
    res.status(502).json({ error: message });
  }
});

/**
 * AI + Peer Staked Arbitration Oracle for challenged -1 XP strikes.
 * Evaluates the receipt, original strike statement, and challenger evidence to issue UPHELD or SLASHED.
 */
app.post('/api/ai/arbitrate', async (req, res) => {
  const { receiptSummary, strikeStatement, challengerEvidence, counterpartyHandle } = req.body ?? {};
  if (!strikeStatement || !challengerEvidence) {
    res.status(400).json({ error: 'Strike statement and challenger evidence are required.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini AI Arbitration Oracle key is not configured in Settings > Secrets.',
    });
    return;
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Review this challenged -1 XP dispute in Halo Reserve.
Counterparty: ${counterpartyHandle || 'Unknown'}
Verified Interaction Receipt: ${receiptSummary || 'Verified on-chain receipt'}
Issuer's -1 XP Strike Claim: "${strikeStatement}"
Challenger's Rebuttal & Evidence: "${challengerEvidence}"

Decide whether the -1 XP strike should be:
- "SLASHED" (the strike is malicious, disproportionate, or disproved by challenger evidence; issuer loses 50 XP bond)
- "UPHELD" (the strike is substantiated by the contract breach; challenger loses 50 XP bond)

Provide a concise 2-sentence institutional arbiter ruling.`,
      config: {
        systemInstruction:
          'You are the impartial Halo Reserve AI Arbitration Oracle. Weigh verifiable facts, contract timing, and force majeure fairly.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            verdict: {
              type: Type.STRING,
              description: 'Must be exactly UPHELD or SLASHED',
            },
            arbiterNotes: { type: Type.STRING },
            confidencePct: { type: Type.INTEGER },
          },
        },
      },
    });

    const raw = (response.text ?? '').trim();
    const parsed = JSON.parse(raw);
    const verdict = parsed.verdict === 'UPHELD' ? 'UPHELD' : 'SLASHED';
    res.json({
      verdict,
      arbiterNotes: parsed.arbiterNotes || 'Ruling finalized by Halo Reserve Arbitration Oracle.',
      confidencePct: typeof parsed.confidencePct === 'number' ? parsed.confidencePct : 91,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Arbitration Oracle failed.';
    res.status(502).json({ error: message });
  }
});

async function startServer() {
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
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Halo Reserve server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
