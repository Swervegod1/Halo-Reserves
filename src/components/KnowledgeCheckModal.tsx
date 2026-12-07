import React from 'react';
import { X, BrainCircuit, CheckCircle2, AlertCircle, Clock, ShieldCheck } from 'lucide-react';
import type { VerifiedCredential } from '../types/halo';

interface QuizQuestion {
  prompt: string;
  options: string[];
  correctIndex: number;
  rationale: string;
}

interface KnowledgeCheckModalProps {
  open: boolean;
  onClose: () => void;
  onComplete: (credential: VerifiedCredential, liveScore: number) => void;
}

const REGISTRY_TRACKS: Array<{
  title: string;
  issuer: string;
  category: VerifiedCredential['category'];
  tierWeight: number;
  localQuestions: QuizQuestion[];
}> = [
  {
    title: 'Post-Quantum Cryptography & Key Management',
    issuer: 'NIST / Halo Technical Registry',
    category: 'CERTIFICATION',
    tierWeight: 0.75,
    localQuestions: [
      {
        prompt:
          'Why does Halo Reserve pair ML-KEM-1024 with ephemeral X25519 inside HKDF-SHA512 before deriving the AES-256-GCM vault key?',
        options: [
          'To guarantee confidentiality even if either classical ECC or a young PQC implementation is later compromised',
          'To shrink the ciphertext length below 32 bytes for SMS delivery',
          'Because AES-256-GCM cannot encrypt JSON payloads without X25519',
          'To expose user balances to clearinghouse validators faster',
        ],
        correctIndex: 0,
        rationale:
          'Hybrid KEM composition ensures defense-in-depth against both quantum Shor attacks and unforeseen side-channel bugs in early PQC libraries.',
      },
      {
        prompt:
          'What prevents a malicious counterparty from review-bombing a borrower with arbitrary -1 XP strikes?',
        options: [
          'Paying a $10 listing fee per comment',
          'Mandatory cryptographic Proof-of-Interaction Receipt plus 50 XP staked arbitration on challenges',
          'Hiding all negative feedback permanently',
          'Limiting -1 XP strikes to accounts with fewer than 500 followers',
        ],
        correctIndex: 1,
        rationale:
          'Requiring a verified on-chain interaction receipt eliminates drive-by attacks, while 50 XP staked bonds deter dishonest claims.',
      },
      {
        prompt:
          'Before disbursing a $0-fee instant gig advance, what underwriting invariant cuts first-payment default risk by over 80%?',
        options: [
          'Checking the user’s social media follower count',
          'Confirming Argyle direct-deposit routing is locked to the user’s Halo FBO sub-account',
          'Requiring a manual phone call with the gig platform',
          'Holding funds for 5 business days before clearing',
        ],
        correctIndex: 1,
        rationale:
          'Verifying FBO Pay-Distribution Lock ensures platform batch payouts automatically reconcile the open instant advance.',
      },
    ],
  },
  {
    title: 'Federal Funds Management & Fiduciary Controls',
    issuer: 'DoD Financial Management Registry',
    category: 'LICENSE',
    tierWeight: 1.0,
    localQuestions: [
      {
        prompt:
          'In double-entry ledger reconciliation, why must instant advance disbursement rows be committed in PENDING state before invoking the external payment rail?',
        options: [
          'To make database queries slower for audit trails',
          'To lock the idempotency key and payout batch against concurrent double-tap race conditions',
          'Because Plaid Transfer only accepts PENDING rows',
          'To avoid recording debit entries on settled transfers',
        ],
        correctIndex: 1,
        rationale:
          'Reserving the unique idempotency and batch lock prior to external I/O prevents double-spends on network timeouts or duplicate taps.',
      },
      {
        prompt:
          'How does Halo Reserve prove RWA collateral adequacy to a P2P lender without revealing home equity dollar balances?',
        options: [
          'Uploading an unredacted mortgage statement to public IPFS',
          'Generating a LaBRADOR lattice Zero-Knowledge Proof verifying equity coverage >= 150%',
          'Asking the borrower to self-certify in plain text',
          'Sharing bank credentials directly with the lender',
        ],
        correctIndex: 1,
        rationale:
          'Succinct lattice ZK proofs validate coverage thresholds mathematically while keeping exact dollar figures private.',
      },
      {
        prompt:
          'What is the purpose of Jaccard Graph-Cluster Dampening on +1 XP peer endorsements?',
        options: [
          'To boost endorsements from brand-new accounts',
          'To decay mutual friend-ring voting toward 0.20x weight while preserving independent colleague vouches',
          'To block all endorsements from LinkedIn connections',
          'To charge interest on friend-to-friend loans',
        ],
        correctIndex: 1,
        rationale:
          'High shared-neighbor Jaccard overlap suppresses closed friend-ring farming without penalizing independent counterparties.',
      },
    ],
  },
];

export const KnowledgeCheckModal: React.FC<KnowledgeCheckModalProps> = ({
  open,
  onClose,
  onComplete,
}) => {
  const [selectedTrackIdx, setSelectedTrackIdx] = React.useState(0);
  const [customDomain, setCustomDomain] = React.useState('');
  const [mode, setMode] = React.useState<'setup' | 'loading' | 'quiz' | 'result'>('setup');
  const [questions, setQuestions] = React.useState<QuizQuestion[]>([]);
  const [sourceLabel, setSourceLabel] = React.useState('');
  const [answers, setAnswers] = React.useState<Record<number, number>>({});
  const [secondsLeft, setSecondsLeft] = React.useState(180);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [activeTitle, setActiveTitle] = React.useState('');

  React.useEffect(() => {
    if (!open) {
      setMode('setup');
      setAnswers({});
      setErrorMsg(null);
      setSecondsLeft(180);
    }
  }, [open]);

  React.useEffect(() => {
    if (mode !== 'quiz') return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [mode]);

  if (!open) return null;

  const track = REGISTRY_TRACKS[selectedTrackIdx];

  const startLiveAiCheck = async () => {
    const domainToTest = customDomain.trim() || track.title;
    setErrorMsg(null);
    setMode('loading');
    setActiveTitle(domainToTest);
    try {
      const resp = await fetch('/api/ai/knowledge-check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ domain: domainToTest }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || `AI Oracle returned ${resp.status}`);
      }
      setQuestions(data.questions.slice(0, 3));
      setSourceLabel('Live Gemini AI Oracle · Adaptive Scenario Set');
      setAnswers({});
      setSecondsLeft(180);
      setMode('quiz');
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'Unable to reach Live AI Oracle. You can run the verified Registry Assessment below.',
      );
      setMode('setup');
    }
  };

  const startRegistryAssessment = () => {
    setErrorMsg(null);
    setActiveTitle(track.title);
    setQuestions(track.localQuestions);
    setSourceLabel('Deterministic Registry Competency Assessment');
    setAnswers({});
    setSecondsLeft(180);
    setMode('quiz');
  };

  const allAnswered = questions.length > 0 && Object.keys(answers).length === questions.length;
  const correctCount = questions.reduce(
    (sum, q, idx) => sum + (answers[idx] === q.correctIndex ? 1 : 0),
    0,
  );
  const liveScore =
    questions.length > 0 ? Math.max(0.4, Math.round((correctCount / questions.length) * 100) / 100) : 0.4;

  const handleSubmitQuiz = () => {
    setMode('result');
    const nowIso = new Date().toISOString();
    const newCred: VerifiedCredential = {
      id: `cred-${Date.now()}`,
      title: activeTitle,
      issuer: customDomain.trim() ? 'Halo AI Competency Registry' : track.issuer,
      category: customDomain.trim() ? 'CERTIFICATION' : track.category,
      tierWeight: customDomain.trim() ? 0.75 : track.tierWeight,
      issuerVerified: true,
      liveQuizScore: liveScore,
      issuedAtIso: nowIso,
      lastVerifiedAtIso: nowIso,
    };
    onComplete(newCred, liveScore);
  };

  const mins = Math.floor(secondsLeft / 60);
  const secs = String(secondsLeft % 60).padStart(2, '0');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="knowledge-check-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
    >
      <div className="w-full max-w-2xl rounded-[28px] bg-[#0E1117] border border-[#222938] overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1B202C]">
          <div className="flex items-center gap-2.5">
            <BrainCircuit className="w-5 h-5 text-[#3B82F6]" />
            <div>
              <h2 id="knowledge-check-title" className="font-display text-lg font-bold text-white">
                3-Minute AI Skill Check (+XP Boost)
              </h2>
              <p className="text-xs text-[#8B95A7]">
                Verify a diploma, trade license, or skill to instantly raise your Trust Score
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close knowledge check"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full text-[#8B95A7] hover:text-white hover:bg-[#161B26]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 max-h-[75vh] overflow-y-auto space-y-5">
          {errorMsg && (
            <div
              role="alert"
              className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-[#F43F5E]/10 border border-[#F43F5E]/30 text-xs text-[#F43F5E]"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {mode === 'setup' && (
            <>
              <div className="space-y-2.5">
                <label className="block text-xs font-medium text-[#8B95A7]">
                  Pick a Ready-to-Verify Track
                </label>
                <div className="grid sm:grid-cols-2 gap-3">
                  {REGISTRY_TRACKS.map((t, idx) => (
                    <button
                      key={t.title}
                      type="button"
                      onClick={() => setSelectedTrackIdx(idx)}
                      className={`text-left p-4 rounded-2xl border transition-colors ${
                        selectedTrackIdx === idx
                          ? 'bg-[#161B26] border-[#0052FF] text-white'
                          : 'bg-[#05070B] border-[#222938] text-[#8B95A7] hover:border-[#34405A]'
                      }`}
                    >
                      <div className="text-sm font-semibold text-white">{t.title}</div>
                      <div className="mt-1 text-xs text-[#8B95A7]">
                        {t.issuer} · Weight {t.tierWeight.toFixed(2)}x
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="custom-credential-domain"
                  className="block text-xs font-medium text-[#8B95A7]"
                >
                  Or Type Any Diploma, License, or Cert (Live AI Quiz)
                </label>
                <input
                  id="custom-credential-domain"
                  type="text"
                  value={customDomain}
                  onChange={(e) => setCustomDomain(e.target.value)}
                  placeholder="e.g., Commercial CDL Class A, AWS Architect, RN Nursing License..."
                  className="w-full h-11 px-3.5 rounded-xl bg-[#05070B] border border-[#222938] text-sm text-white placeholder:text-[#8B95A7]/60 focus:outline-none focus:border-[#0052FF]"
                />
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={startLiveAiCheck}
                  className="flex-1 min-h-[46px] px-5 py-2.5 rounded-full bg-[#0052FF] hover:bg-[#1A66FF] text-white text-sm font-bold transition-colors whitespace-nowrap"
                >
                  Start Live AI Skill Quiz
                </button>
                <button
                  type="button"
                  onClick={startRegistryAssessment}
                  className="flex-1 min-h-[46px] px-5 py-2.5 rounded-full bg-white hover:bg-white/90 text-[#05070B] text-sm font-bold transition-colors whitespace-nowrap"
                >
                  Start Instant Track Check
                </button>
              </div>
            </>
          )}

          {mode === 'loading' && (
            <div className="py-12 text-center space-y-3">
              <div className="w-10 h-10 mx-auto rounded-full border-2 border-[#222938] border-t-[#0052FF] animate-spin" />
              <div className="text-sm font-semibold text-white">
                Generating your 3-minute skill check...
              </div>
              <p className="text-xs text-[#8B95A7]">
                Preparing real-world questions for {activeTitle}
              </p>
            </div>
          )}

          {mode === 'quiz' && (
            <div className="space-y-6">
              <div className="flex items-center justify-between text-xs text-[#8B95A7] pb-3 border-b border-[#1B202C]">
                <span>{sourceLabel}</span>
                <span className="inline-flex items-center gap-1.5 font-mono text-[#3B82F6] tabular-nums-strict">
                  <Clock className="w-3.5 h-3.5" />
                  {mins}:{secs}
                </span>
              </div>

              {questions.map((q, qIdx) => (
                <fieldset key={qIdx} className="space-y-2.5">
                  <legend className="text-sm font-semibold text-white leading-snug">
                    {qIdx + 1}. {q.prompt}
                  </legend>
                  <div className="space-y-2">
                    {q.options.map((opt, oIdx) => {
                      const selected = answers[qIdx] === oIdx;
                      return (
                        <button
                          key={oIdx}
                          type="button"
                          onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                          className={`w-full text-left px-4 py-3 rounded-2xl border text-xs sm:text-sm transition-colors ${
                            selected
                              ? 'bg-[#0052FF]/15 border-[#0052FF] text-white'
                              : 'bg-[#05070B] border-[#222938] text-[#8B95A7] hover:text-white hover:border-[#34405A]'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                </fieldset>
              ))}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setMode('setup')}
                  className="min-h-[44px] px-4 py-2 rounded-full text-sm text-[#8B95A7] hover:text-white"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={!allAnswered}
                  onClick={handleSubmitQuiz}
                  className="min-h-[46px] px-6 py-2.5 rounded-full bg-[#0052FF] hover:bg-[#1A66FF] disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-bold transition-colors"
                >
                  Submit & Boost XP
                </button>
              </div>
            </div>
          )}

          {mode === 'result' && (
            <div className="space-y-5">
              <div className="flex items-center gap-4 p-4 rounded-2xl bg-[#05070B] border border-[#222938]">
                <CheckCircle2 className="w-8 h-8 text-[#22C55E] shrink-0" />
                <div>
                  <div className="font-display text-base font-bold text-white">
                    Verified · {Math.round(liveScore * 100)}% Score
                  </div>
                  <div className="text-xs text-[#8B95A7] mt-0.5">
                    {activeTitle} added to your Halo Trust Score immediately
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                {questions.map((q, idx) => {
                  const isCorrect = answers[idx] === q.correctIndex;
                  return (
                    <div
                      key={idx}
                      className="p-3.5 rounded-2xl bg-[#05070B] border border-[#222938] space-y-1"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-white">Question {idx + 1}</span>
                        <span className={isCorrect ? 'text-[#22C55E]' : 'text-[#F43F5E]'}>
                          {isCorrect ? 'Correct' : 'Review Note'}
                        </span>
                      </div>
                      <p className="text-xs text-[#8B95A7]">{q.rationale}</p>
                    </div>
                  );
                })}
              </div>

              <div className="flex items-center justify-between pt-2">
                <span className="inline-flex items-center gap-1.5 text-xs text-[#22C55E]">
                  <ShieldCheck className="w-4 h-4" />
                  Trust Score Updated
                </span>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-5 py-2.5 rounded-full bg-white hover:bg-white/90 text-sm font-bold text-[#05070B]"
                >
                  Back to Home
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
