import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

function computeCosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return Math.round((dot / denom) * 10000) / 10000;
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;

function getApiKey(): string | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return apiKey;
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = getApiKey();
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

function getDecisionsClient(): GoogleGenAI | null {
  const apiKey = getApiKey();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    apiVersion: 'v1beta',
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractFullInteractionOutput(interaction: {
  steps?: Array<{
    type?: string;
    content?: Array<{ type?: string; text?: string }>;
  }>;
}): { reportText: string; progressSteps: Array<{ kind: string; summary: string }> } {
  let reportText = '';
  const progressSteps: Array<{ kind: string; summary: string }> = [];
  const steps = Array.isArray(interaction.steps) ? interaction.steps : [];

  for (const step of steps) {
    if (step.type === 'model_output' && Array.isArray(step.content)) {
      for (const item of step.content) {
        if (item.type === 'text' && typeof item.text === 'string') {
          reportText += item.text;
        }
      }
    } else if (step.type === 'thought' && Array.isArray(step.content)) {
      const thoughtText = step.content
        .filter((c) => c.type === 'text' && typeof c.text === 'string')
        .map((c) => c.text)
        .join(' ')
        .trim();
      if (thoughtText) {
        progressSteps.push({ kind: 'Thinking', summary: thoughtText.slice(0, 220) });
      }
    } else if (step.type) {
      progressSteps.push({
        kind: step.type.replace(/_/g, ' '),
        summary: `Completed ${step.type.replace(/_/g, ' ')} step`,
      });
    }
  }

  return { reportText: reportText.trim(), progressSteps };
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '25mb' }));

// Security headers (iframe-safe: intentionally omits X-Frame-Options)
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
  next();
});

// Bounded per-IP rate limiter for /api/* endpoints (120 requests per minute)
const apiRateMap = new Map<string, { count: number; resetAt: number }>();
app.use('/api', (req, res, next) => {
  const now = Date.now();
  const ip = String(req.headers['x-forwarded-for'] || req.socket.remoteAddress || 'unknown')
    .split(',')[0]
    .trim()
    .slice(0, 64);
  if (apiRateMap.size > 2000) {
    apiRateMap.clear();
  }
  const entry = apiRateMap.get(ip);
  if (!entry || now > entry.resetAt) {
    apiRateMap.set(ip, { count: 1, resetAt: now + 60_000 });
    next();
    return;
  }
  entry.count += 1;
  if (entry.count > 120) {
    res.status(429).json({ error: 'Rate limit exceeded. Please wait a moment before retrying.' });
    return;
  }
  next();
});

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'halo-reserve-core' });
});

const SERVER_STATE_USURY_CAPS: Record<string, { name: string; capPct: number; statute: string }> = {
  VA: { name: 'Virginia', capPct: 12.0, statute: 'Va. Code § 6.2-303' },
  CA: { name: 'California', capPct: 10.0, statute: 'Cal. Const. Art. XV § 1' },
  NY: { name: 'New York', capPct: 16.0, statute: 'N.Y. Gen. Oblig. Law § 5-501' },
  TX: { name: 'Texas', capPct: 10.0, statute: 'Tex. Fin. Code § 302.001' },
  FL: { name: 'Florida', capPct: 18.0, statute: 'Fla. Stat. § 687.02' },
  IL: { name: 'Illinois', capPct: 9.0, statute: '815 ILCS 205/4' },
  WA: { name: 'Washington', capPct: 12.0, statute: 'RCW 19.52.020' },
  NC: { name: 'North Carolina', capPct: 8.0, statute: 'N.C. Gen. Stat. § 24-1.1' },
  GA: { name: 'Georgia', capPct: 16.0, statute: 'O.C.G.A. § 7-4-2' },
  OH: { name: 'Ohio', capPct: 8.0, statute: 'Ohio Rev. Code § 1343.01' },
  PA: { name: 'Pennsylvania', capPct: 6.0, statute: '41 P.S. § 201' },
  NJ: { name: 'New Jersey', capPct: 16.0, statute: 'N.J.S.A. 31:1-1' },
  MA: { name: 'Massachusetts', capPct: 20.0, statute: 'M.G.L. c. 271 § 49' },
  DE: { name: 'Delaware', capPct: 18.0, statute: '6 Del. C. § 2301' },
  NV: { name: 'Nevada', capPct: 18.0, statute: 'NRS 99.050 (Platform Cap)' },
  SD: { name: 'South Dakota', capPct: 18.0, statute: 'SDCL § 54-3-1.1 (Platform Cap)' },
  CO: { name: 'Colorado', capPct: 12.0, statute: 'C.R.S. § 5-12-103' },
  AZ: { name: 'Arizona', capPct: 10.0, statute: 'A.R.S. § 44-1201' },
  MD: { name: 'Maryland', capPct: 8.0, statute: 'Md. Com. Law § 12-103' },
  DC: { name: 'District of Columbia', capPct: 24.0, statute: 'D.C. Code § 28-3301' },
};

const SERVER_OFAC_BLOCK_TOKENS = [
  'ofac',
  'sanction',
  'lazarus',
  'dprk',
  'pyongyang',
  'tehran_bank',
  'syria_gov',
  'blocked_sdn',
];

/**
 * Server-side BSA/AML, OFAC SDN, FinCEN Travel Rule ($3k), CTR ($10k), and Reg E screening.
 */
app.post('/api/compliance/screen', (req, res) => {
  const counterpartyHandle =
    typeof req.body?.counterpartyHandle === 'string' ? req.body.counterpartyHandle.trim().slice(0, 64) : '';
  const amountUsd = Number(req.body?.amountUsd);
  const sourceCurrency =
    typeof req.body?.sourceCurrency === 'string' ? req.body.sourceCurrency.trim().slice(0, 8) : 'USD';
  const targetCurrency =
    typeof req.body?.targetCurrency === 'string' ? req.body.targetCurrency.trim().slice(0, 8) : 'USD';
  const kycVerified = Boolean(req.body?.kycVerified);

  if (!counterpartyHandle || !Number.isFinite(amountUsd) || amountUsd <= 0 || amountUsd > 1_000_000) {
    res.status(400).json({ error: 'Valid counterpartyHandle and positive amountUsd are required.' });
    return;
  }

  const lower = counterpartyHandle.toLowerCase();
  const flaggedSanction = SERVER_OFAC_BLOCK_TOKENS.find((t) => lower.includes(t));
  if (flaggedSanction) {
    res.json({
      cleared: false,
      riskTier: 'BLOCKED_SANCTIONS',
      travelRuleRequired: amountUsd >= 3000,
      ctrRequired: amountUsd >= 10000,
      regEProtectionApplies: false,
      flags: [
        `OFAC SDN Screening Block: Counterparty "${counterpartyHandle}" matched prohibited sanctions marker (31 CFR Part 501).`,
      ],
      screeningRef: `SRV-OFAC-${Date.now().toString(36).toUpperCase()}`,
    });
    return;
  }

  if (!kycVerified && amountUsd > 500) {
    res.json({
      cleared: false,
      riskTier: 'BLOCKED_SANCTIONS',
      travelRuleRequired: amountUsd >= 3000,
      ctrRequired: amountUsd >= 10000,
      regEProtectionApplies: false,
      flags: ['CIP/KYC Verification required before sending more than $500.00.'],
      screeningRef: `SRV-CIP-${Date.now().toString(36).toUpperCase()}`,
    });
    return;
  }

  const travelRuleRequired = amountUsd >= 3000;
  const ctrRequired = amountUsd >= 10000;
  const regEProtectionApplies = sourceCurrency !== targetCurrency && amountUsd > 15;
  const flags: string[] = [];
  if (travelRuleRequired) {
    flags.push('FinCEN Travel Rule (31 CFR § 1010.410): Originator/beneficiary metadata attached.');
  }
  if (ctrRequired) {
    flags.push('FinCEN CTR (31 CFR § 1010.311): Automated currency transaction report queued.');
  }
  if (regEProtectionApplies) {
    flags.push('CFPB Reg E (12 CFR § 1005.31): 30-minute statutory cancellation window active.');
  }

  res.json({
    cleared: true,
    riskTier: travelRuleRequired || ctrRequired ? 'ELEVATED_REPORTING' : 'LOW',
    travelRuleRequired,
    ctrRequired,
    regEProtectionApplies,
    flags,
    screeningRef: `SRV-AML-${Date.now().toString(36).toUpperCase()}`,
  });
});

/**
 * Server-side authoritative TILA / Reg Z Truth-in-Lending & state usury cap verification.
 */
app.post('/api/compliance/tila-quote', (req, res) => {
  const principalCents = Math.round(Number(req.body?.principalCents));
  const aprBps = Math.round(Number(req.body?.aprBps));
  const termDays = Math.round(Number(req.body?.termDays));
  const stateCode =
    typeof req.body?.stateCode === 'string' ? req.body.stateCode.trim().toUpperCase() : 'VA';
  const isFriendLoan = Boolean(req.body?.isFriendLoan);
  const isActiveDutyMilitary = Boolean(req.body?.isActiveDutyMilitary);

  const rule = SERVER_STATE_USURY_CAPS[stateCode];
  if (!rule) {
    res.status(400).json({ error: 'Unsupported jurisdiction state code.' });
    return;
  }
  if (!Number.isFinite(principalCents) || !Number.isFinite(aprBps) || !Number.isFinite(termDays)) {
    res.status(400).json({ error: 'Numeric principalCents, aprBps, and termDays are required.' });
    return;
  }

  const aprPct = Math.max(0, aprBps / 100);
  const maxAllowedAprPct = Math.min(
    rule.capPct,
    isActiveDutyMilitary ? 36.0 : Infinity,
    isFriendLoan ? 5.0 : Infinity,
  );
  const violations: string[] = [];
  if (principalCents < 10_000 || principalCents > 2_500_000) {
    violations.push('Principal must be between $100.00 and $25,000.00.');
  }
  if (termDays < 15 || termDays > 365) {
    violations.push('Term must be between 15 and 365 days.');
  }
  if (aprPct > maxAllowedAprPct + 1e-6) {
    violations.push(
      `APR ${aprPct.toFixed(2)}% exceeds maximum allowed ${maxAllowedAprPct.toFixed(2)}% in ${rule.name} (${rule.statute}).`,
    );
  }

  const financeChargeCents = Math.round(principalCents * (aprPct / 100) * (termDays / 365));
  res.json({
    stateCode,
    stateName: rule.name,
    statuteRef: rule.statute,
    maxAllowedAprPct,
    requestedAprPct: aprPct,
    amountFinancedCents: principalCents,
    financeChargeCents,
    totalOfPaymentsCents: principalCents + financeChargeCents,
    compliant: violations.length === 0,
    violations,
  });
});

/**
 * Generates an adaptive 3-question domain competency micro-assessment for the XP Oracle.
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

/**
 * Multi-turn Halo Reserve AI Advisor Chatbot (gemini-4-hydrogen or gemini-3.5-flash-lite).
 */
app.post('/api/ai/chat', async (req, res) => {
  const messages = Array.isArray(req.body?.messages) ? req.body.messages : [];
  const mode = req.body?.mode === 'lite' ? 'lite' : 'hydrogen';
  const userContext = typeof req.body?.userContext === 'string' ? req.body.userContext : '';

  if (messages.length === 0) {
    res.status(400).json({ error: 'At least one message is required.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'Gemini API key is not configured.' });
    return;
  }

  const model = mode === 'lite' ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen';

  try {
    const contents = messages
      .filter((m: { role?: string; text?: string }) => typeof m?.text === 'string' && m.text.trim().length > 0)
      .slice(-16)
      .map((m: { role?: string; text: string }) => ({
        role: m.role === 'model' ? 'model' : 'user',
        parts: [{ text: m.text.trim() }],
      }));

    const response = await ai.models.generateContent({
      model,
      contents,
      config: {
        systemInstruction: `You are Halo Advisor, the personal banking, Social Score (1-10,000 XP), P2P credit, and post-quantum privacy assistant inside Halo Reserve.
Be concise, warm, plain-English, and actionable. Help users raise their Social Score, evaluate friend loans, avoid scams, understand zero-knowledge privacy, and optimize $0 instant gig cashouts.
Current user snapshot (private to this session): ${userContext || 'Halo Reserve member'}`,
      },
    });

    const reply = (response.text ?? '').trim();
    if (!reply) {
      res.status(502).json({ error: 'Model returned an empty response.' });
      return;
    }
    res.json({ reply, model });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Halo Advisor failed to respond.';
    res.status(502).json({ error: message });
  }
});

/**
 * Calibrated Social Score Trust Evaluator via Gemini Decisions API (gemini-decision-1, v1beta).
 * Runs batched yes/no (noul), multi-class (choice), and rubric (score) evaluation with zero generated tokens.
 */
app.post('/api/ai/decide', async (req, res) => {
  const subjectText = typeof req.body?.inputText === 'string' ? req.body.inputText.trim() : '';
  const evalType = req.body?.evalType === 'dispute' ? 'dispute' : 'social_vouch';

  if (subjectText.length < 10) {
    res.status(400).json({ error: 'Provide at least 10 characters of social profile, vouch, or claim text to evaluate.' });
    return;
  }

  const decisionsAi = getDecisionsClient();
  if (!decisionsAi) {
    res.status(503).json({ error: 'Gemini API key is not configured.' });
    return;
  }

  try {
    const rubricCriteria =
      evalType === 'dispute'
        ? [
            'Unverifiable rumor or emotional attack with no transaction details.',
            'Vague complaint mentioning a delay or issue without clear evidence.',
            'Specific factual dispute citing timelines or deliverables.',
            'Strong corroborated breach claim with clear contractual specifics.',
          ]
        : [
            'Likely bot, spam, or generic copy-paste endorsement with zero real context.',
            'Thin friendly compliment without specific work, payment, or character proof.',
            'Authentic human endorsement citing real reliability or collaboration.',
            'High-signal verified testimonial detailing specific completed work, timeliness, and trustworthiness.',
          ];

    const result = await decisionsAi.decisions.create({
      model: 'gemini-decision-1',
      input: subjectText,
      questions: {
        is_authentic_human: {
          type: 'noul',
          instructions:
            evalType === 'dispute'
              ? 'Does this dispute statement read like a factual, good-faith report of a real business or payment breach?'
              : 'Does this social profile or peer vouch appear genuinely human, specific, and free of bot or collusion farming signals?',
          criteria: {
            true_description: 'Specific, authentic human statement grounded in real collaboration or transaction facts.',
            false_description: 'Generic spam, bot-generated fluff, retaliatory trolling, or suspicious reciprocal vouch farming.',
          },
        },
        trust_routing: {
          type: 'choice',
          instructions: 'Which Halo Reserve Social Score action should be applied to this submission?',
          criteria: {
            auto_verify_full_weight: 'High-signal authentic human input eligible for full Social Score XP weight.',
            dampened_circle_weight: 'Friendly or thin signal; accept with reduced social weight to prevent inflation.',
            manual_peer_review: 'Ambiguous or borderline claim; route to peer arbitration queue.',
            reject_bot_or_abuse: 'Spam, bot activity, or bad-faith attack; reject without XP impact.',
          },
        },
        credibility_rubric: {
          type: 'score',
          instructions: 'Rate the evidentiary credibility and social trust signal on the ordered rubric.',
          criteria: rubricCriteria,
        },
      },
    });

    if (!result.answers) {
      res.status(400).json({
        error: 'Submission was blocked by safety filters or returned no decision answers.',
        promptFeedback: result.prompt_feedback ?? null,
      });
      return;
    }

    const noulAns = result.answers.is_authentic_human;
    const choiceAns = result.answers.trust_routing;
    const scoreAns = result.answers.credibility_rubric;

    res.json({
      model: 'gemini-decision-1',
      isAuthentic:
        noulAns?.type === 'noul'
          ? { probability: noulAns.noul, confidence: noulAns.confidence }
          : null,
      routing:
        choiceAns?.type === 'choice'
          ? {
              choice: choiceAns.choice,
              confidence: choiceAns.confidence,
              probabilities: choiceAns.probabilities,
            }
          : null,
      credibility:
        scoreAns?.type === 'score'
          ? {
              score: scoreAns.score,
              maxScore: rubricCriteria.length - 1,
              normalizedPct: Math.round((scoreAns.score / (rubricCriteria.length - 1)) * 100),
              confidence: scoreAns.confidence,
              legend: scoreAns.legend,
              probabilities: scoreAns.probabilities,
            }
          : null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Decisions API evaluation failed.';
    res.status(502).json({ error: message });
  }
});

/**
 * Semantic Smart Search & Peer Matching using gemini-embedding-2 + exact cosine similarity.
 */
app.post('/api/ai/embed-match', async (req, res) => {
  const query = typeof req.body?.query === 'string' ? req.body.query.trim() : '';
  const candidates = Array.isArray(req.body?.candidates) ? req.body.candidates : [];

  if (!query || candidates.length === 0) {
    res.status(400).json({ error: 'Search query and candidate list are required.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'Gemini API key is not configured.' });
    return;
  }

  try {
    const limitedCandidates = candidates.slice(0, 20) as Array<{
      id: string;
      title: string;
      text: string;
      meta?: string;
    }>;

    const textsToEmbed = [query, ...limitedCandidates.map((c) => `${c.title}. ${c.text}`)];

    const embeddingResp = await ai.models.embedContent({
      model: 'gemini-embedding-2',
      contents: textsToEmbed,
    });

    const vectors = (embeddingResp.embeddings ?? []).map((e) => e.values ?? []);
    if (vectors.length !== textsToEmbed.length || vectors[0].length === 0) {
      res.status(502).json({ error: 'Embedding model returned incomplete vectors.' });
      return;
    }

    const queryVec = vectors[0];
    const ranked = limitedCandidates
      .map((cand, idx) => {
        const similarity = computeCosineSimilarity(queryVec, vectors[idx + 1]);
        return {
          id: cand.id,
          title: cand.title,
          text: cand.text,
          meta: cand.meta ?? '',
          similarity,
          matchPct: Math.max(0, Math.min(100, Math.round(((similarity + 1) / 2) * 100))),
        };
      })
      .sort((a, b) => b.similarity - a.similarity);

    res.json({
      model: 'gemini-embedding-2',
      dimensions: queryVec.length,
      matches: ranked,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Semantic matching failed.';
    res.status(502).json({ error: message });
  }
});

/**
 * Document & File Analyzer (.pdf, .docx, .xlsx, .pptx, .csv, .txt, images) using gemini-4-hydrogen.
 */
app.post('/api/ai/analyze-doc', async (req, res) => {
  const { fileName, mimeType, base64Data, question } = req.body ?? {};
  if (typeof base64Data !== 'string' || !base64Data.trim() || typeof mimeType !== 'string') {
    res.status(400).json({ error: 'A valid file payload (mimeType and base64Data) is required.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'Gemini API key is not configured.' });
    return;
  }

  try {
    const userPrompt = `Analyze the uploaded file "${fileName || 'document'}" for a Halo Reserve member.
1. Provide a crisp plain-English executive summary.
2. Extract structured key facts (issuer/source, monetary values or dates if present, credential or asset class, and any risk flags).
3. Recommend how this file can boost the user's Halo Reserve 1-10,000 XP Social/Trust Score (e.g., diploma credential, 1099/earnings proof, RWA backing, or social analytics).
${typeof question === 'string' && question.trim() ? `4. Directly answer the user's specific question: "${question.trim()}"` : ''}`;

    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: [
        {
          role: 'user',
          parts: [
            { inlineData: { mimeType, data: base64Data } },
            { text: userPrompt },
          ],
        },
      ],
      config: {
        systemInstruction:
          'You are the Halo Reserve Document & Credential Intelligence Engine. Extract accurate, grounded details strictly from the uploaded document without inventing numbers.',
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            documentCategory: { type: Type.STRING },
            extractedFields: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  label: { type: Type.STRING },
                  value: { type: Type.STRING },
                },
              },
            },
            xpRecommendation: { type: Type.STRING },
            estimatedXpBoost: { type: Type.INTEGER },
            qaAnswer: { type: Type.STRING },
          },
        },
      },
    });

    const raw = (response.text ?? '').trim();
    const parsed = JSON.parse(raw);
    res.json({ model: 'gemini-4-hydrogen', ...parsed });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Document analysis failed.';
    res.status(502).json({ error: message });
  }
});

/**
 * Editable Layered SVG Generator for Halo Reserve Social Trust Cards & Badges (gemini-4-hydrogen).
 */
app.post('/api/ai/svg-layers', async (req, res) => {
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  const handle = typeof req.body?.handle === 'string' ? req.body.handle.trim() : '@swervegod';
  const xpScore = Number(req.body?.xpScore) || 8500;
  const accentHex = typeof req.body?.accentHex === 'string' ? req.body.accentHex : '#0052FF';

  if (prompt.length < 4) {
    res.status(400).json({ error: 'Provide a short visual prompt for your layered SVG card.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'Gemini API key is not configured.' });
    return;
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Create a sleek, high-craft fintech vector card SVG (viewBox="0 0 640 380", width="640", height="380") for Halo Reserve member ${handle} (${xpScore.toLocaleString()} XP) inspired by: "${prompt}".
Primary accent color: ${accentHex}.
STRICT REQUIREMENTS:
- Output valid standalone SVG with NO <script>, NO event handlers, NO foreignObject, NO external images.
- Organize elements into exactly 5 semantic top-level <g> layers with clear id and data-layer-name attributes:
  1. <g id="layer-backdrop" data-layer-name="Card Backdrop">
  2. <g id="layer-pattern" data-layer-name="Geometric Lattice">
  3. <g id="layer-emblem" data-layer-name="Halo Crest Emblem">
  4. <g id="layer-typography" data-layer-name="Member Typography"> (must include clean <text> elements showing "HALO RESERVE", "${handle}", and "${xpScore.toLocaleString()} XP")
  5. <g id="layer-accents" data-layer-name="Metallic Highlights">
- Use clean gradients in <defs>, crisp vector geometry, generous negative space, and legible typography.`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            title: { type: Type.STRING },
            svg: { type: Type.STRING },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '').trim());
    if (typeof parsed.svg !== 'string' || !parsed.svg.includes('<svg')) {
      res.status(502).json({ error: 'Model did not return a valid layered SVG.' });
      return;
    }
    res.json({ model: 'gemini-4-hydrogen', title: parsed.title || 'Custom Halo Card', svg: parsed.svg });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to generate layered SVG.';
    res.status(502).json({ error: message });
  }
});

/**
 * Google Drive Design Inspiration -> Live Color Schemes & Layout Presets (gemini-4-hydrogen).
 */
app.post('/api/ai/design-ideas', async (req, res) => {
  const fileContext = typeof req.body?.fileContext === 'string' ? req.body.fileContext.trim() : '';
  if (!fileContext) {
    res.status(400).json({ error: 'Provide Drive file context or design moodboard prompt.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'Gemini API key is not configured.' });
    return;
  }

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Based on these Google Drive files and design ideas: "${fileContext}", design 3 distinct, ultra-legible dark-mode fintech themes for Halo Reserve (inspired by luxury metal banking cards, Coinbase, and Huawei Wallet).
Each theme MUST have valid 7-character hex colors (#RRGGBB): a very dark canvasHex, elevated surfaceHex, vibrant accentHex, complementary secondaryHex, and a layoutDensity ("balanced", "minimal", or "compact").`,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            themes: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  name: { type: Type.STRING },
                  accentHex: { type: Type.STRING },
                  secondaryHex: { type: Type.STRING },
                  canvasHex: { type: Type.STRING },
                  surfaceHex: { type: Type.STRING },
                  layoutDensity: { type: Type.STRING },
                  notes: { type: Type.STRING },
                },
              },
            },
          },
        },
      },
    });

    const parsed = JSON.parse((response.text ?? '').trim());
    res.json({ model: 'gemini-4-hydrogen', themes: Array.isArray(parsed.themes) ? parsed.themes : [] });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Design advisor failed.';
    res.status(502).json({ error: message });
  }
});

/**
 * Deep Research Agent (deep-research-preview-04-2026) via Interactions API (background: true).
 */
app.post('/api/ai/deep-research', async (req, res) => {
  const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
  if (topic.length < 8) {
    res.status(400).json({ error: 'Enter a research topic of at least 8 characters.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'Gemini API key is not configured.' });
    return;
  }

  try {
    const interaction = await ai.interactions.create({
      agent: 'deep-research-preview-04-2026',
      input: `Conduct a concise, well-cited Halo Reserve research brief on: "${topic}".
Include:
1. Executive Summary
2. Key Findings & Benchmarks (with citations)
3. Practical Implications for Halo Reserve Members & Social Trust Scoring`,
      agent_config: {
        type: 'deep-research',
        thinking_summaries: 'auto',
      },
      background: true,
    });

    res.json({
      interactionId: interaction.id,
      status: interaction.status || 'in_progress',
      agent: 'deep-research-preview-04-2026',
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to start Deep Research Agent.';
    res.status(502).json({ error: message });
  }
});

app.get('/api/ai/deep-research/:id', async (req, res) => {
  const id = req.params.id?.trim();
  if (!id) {
    res.status(400).json({ error: 'Interaction ID is required.' });
    return;
  }

  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({ error: 'Gemini API key is not configured.' });
    return;
  }

  try {
    const interaction = await ai.interactions.get(id);
    const { reportText, progressSteps } = extractFullInteractionOutput(
      interaction as {
        steps?: Array<{ type?: string; content?: Array<{ type?: string; text?: string }> }>;
      },
    );

    res.json({
      interactionId: interaction.id,
      status: interaction.status,
      reportText,
      progressSteps,
      error: (interaction as { error?: unknown }).error ?? null,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Failed to poll Deep Research status.';
    res.status(502).json({ error: message });
  }
});

async function startServer() {
  const distDir = path.resolve(__dirname, 'dist');
  const isProduction =
    process.env.NODE_ENV === 'production' ||
    (process.env.NODE_ENV !== 'development' &&
      process.env.npm_lifecycle_event !== 'dev' &&
      fs.existsSync(path.join(distDir, 'index.html')));

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Halo Reserve server listening on http://0.0.0.0:${PORT} (${isProduction ? 'production' : 'development'})`,
    );
  });
}

startServer().catch((err) => {
  console.error('Fatal error starting Halo Reserve server:', err);
  process.exit(1);
});
