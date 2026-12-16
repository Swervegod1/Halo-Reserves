import React from 'react';
import {
  FileText,
  Upload,
  Globe,
  Gamepad2,
  Sparkles,
  AlertCircle,
  Loader2,
  ArrowUp,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  Compass,
  CheckCircle2,
  RotateCcw,
} from 'lucide-react';
import type { HaloAppState, XpBreakdown } from '../types/halo';

interface AiHubViewProps {
  state: HaloAppState;
  breakdown: XpBreakdown;
}

interface DocAnalysisResult {
  summary: string;
  documentCategory: string;
  extractedFields: Array<{ label: string; value: string }>;
  xpRecommendation: string;
  estimatedXpBoost: number;
  qaAnswer?: string;
}

interface WorldKiosk {
  id: string;
  name: string;
  x: number;
  y: number;
  color: string;
  badge: string;
  summary: (state: HaloAppState, breakdown: XpBreakdown) => string;
}

const WORLD_KIOSKS: WorldKiosk[] = [
  {
    id: 'social-spire',
    name: 'Social Score Spire',
    x: 170,
    y: 115,
    color: '#38BDF8',
    badge: 'XP',
    summary: (s, b) =>
      `${s.socialAccounts.filter((a) => a.connected).length} social networks verified · Pillar 5 Social Score is ${b.socialReachPts}/1,000 pts · Total ${b.finalXp.toLocaleString()} XP.`,
  },
  {
    id: 'zk-vault',
    name: 'Zero-Knowledge Vault',
    x: 545,
    y: 115,
    color: '#E5C07B',
    badge: 'ZK',
    summary: (s) =>
      `Post-quantum ${s.pqcSuiteLabel} active. Counterparties see your solvency proofs (${s.solvencyProofs.length} minted) without ever seeing your private balance.`,
  },
  {
    id: 'gig-terminal',
    name: '$0 Gig Cashout Hub',
    x: 170,
    y: 315,
    color: '#22C55E',
    badge: '$0',
    summary: (s) =>
      `${s.gigStreams.filter((g) => g.connected).length} gig apps linked (DoorDash, Uber Eats, Amazon Flex, eBay). Instant 8-second RTP payouts with $0 fees.`,
  },
  {
    id: 'p2p-commons',
    name: 'P2P Credit Commons',
    x: 545,
    y: 315,
    color: '#A855F7',
    badge: 'P2P',
    summary: (s) =>
      `${s.p2pLoans.filter((l) => l.status === 'OPEN').length} open verified borrower listings and ${s.rwaVaults.length} private asset vaults ready for instant matching.`,
  },
];

const RESEARCH_PRESETS = [
  'Compare instant cashout fees for DoorDash, Uber Eats, and Amazon Flex drivers in 2026',
  'Post-quantum cryptography ML-KEM-1024 and ML-DSA-87 banking adoption benchmarks',
  'How social trust graphs and peer vouching reduce P2P lending default rates',
];

export const AiHubView: React.FC<AiHubViewProps> = ({ state, breakdown }) => {
  const [hubTab, setHubTab] = React.useState<'docs' | 'research' | 'world'>('docs');

  // Document & File Analyzer state
  const [selectedFile, setSelectedFile] = React.useState<{
    name: string;
    mimeType: string;
    base64Data: string;
    sizeKb: number;
  } | null>(null);
  const [docQuestion, setDocQuestion] = React.useState(
    'What verified credentials or earnings signals in this document can boost my Halo Social Score?',
  );
  const [docLoading, setDocLoading] = React.useState(false);
  const [docError, setDocError] = React.useState<string | null>(null);
  const [docResult, setDocResult] = React.useState<DocAnalysisResult | null>(null);

  // Deep Research Agent state
  const [researchTopic, setResearchTopic] = React.useState(RESEARCH_PRESETS[0]);
  const [researchId, setResearchId] = React.useState<string | null>(null);
  const [researchStatus, setResearchStatus] = React.useState<string | null>(null);
  const [researchSteps, setResearchSteps] = React.useState<
    Array<{ kind: string; summary: string }>
  >([]);
  const [researchReport, setResearchReport] = React.useState<string>('');
  const [researchError, setResearchError] = React.useState<string | null>(null);
  const [researchBusy, setResearchBusy] = React.useState(false);

  // Playable Halo World interactive canvas state
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const playerRef = React.useRef({ x: 360, y: 215, vx: 0, vy: 0 });
  const keysRef = React.useRef<Set<string>>(new Set());
  const [activeKiosk, setActiveKiosk] = React.useState<WorldKiosk | null>(WORLD_KIOSKS[0]);
  const [visitedIds, setVisitedIds] = React.useState<string[]>(['social-spire']);
  const [worldImpulse, setWorldImpulse] = React.useState('');

  // File upload handler (.pdf, .docx, .xlsx, .pptx, .csv, .txt, images)
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      setDocError('Please choose a file under 15 MB.');
      return;
    }
    setDocError(null);
    const reader = new FileReader();
    reader.onload = () => {
      const resultStr = typeof reader.result === 'string' ? reader.result : '';
      const base64 = resultStr.includes(',') ? resultStr.split(',')[1] : resultStr;
      const inferredMime =
        file.type ||
        (file.name.endsWith('.pdf')
          ? 'application/pdf'
          : file.name.endsWith('.docx')
            ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
            : file.name.endsWith('.xlsx')
              ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
              : file.name.endsWith('.pptx')
                ? 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
                : 'text/plain');
      setSelectedFile({
        name: file.name,
        mimeType: inferredMime,
        base64Data: base64,
        sizeKb: Math.max(1, Math.round(file.size / 1024)),
      });
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyzeDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setDocError('Select a PDF, Word, Excel, PowerPoint, or image file first.');
      return;
    }
    setDocLoading(true);
    setDocError(null);
    try {
      const resp = await fetch('/api/ai/analyze-doc', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fileName: selectedFile.name,
          mimeType: selectedFile.mimeType,
          base64Data: selectedFile.base64Data,
          question: docQuestion,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || `Document analyzer returned ${resp.status}`);
      }
      setDocResult(data);
    } catch (err) {
      setDocError(err instanceof Error ? err.message : 'Unable to analyze document.');
    } finally {
      setDocLoading(false);
    }
  };

  // Start & Poll Deep Research Agent
  const handleStartDeepResearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (researchTopic.trim().length < 8) {
      setResearchError('Enter a clear research question (at least 8 characters).');
      return;
    }
    setResearchBusy(true);
    setResearchError(null);
    setResearchReport('');
    setResearchSteps([{ kind: 'Starting', summary: 'Dispatching autonomous Deep Research Agent...' }]);

    try {
      const resp = await fetch('/api/ai/deep-research', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: researchTopic }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || `Deep Research returned ${resp.status}`);
      }
      setResearchId(data.interactionId);
      setResearchStatus(data.status || 'in_progress');
    } catch (err) {
      setResearchError(err instanceof Error ? err.message : 'Deep Research failed to launch.');
      setResearchBusy(false);
    }
  };

  React.useEffect(() => {
    if (!researchId || !researchBusy) return;
    let cancelled = false;

    const timer = window.setInterval(async () => {
      try {
        const resp = await fetch(`/api/ai/deep-research/${encodeURIComponent(researchId)}`);
        const data = await resp.json();
        if (cancelled) return;
        if (!resp.ok) {
          setResearchError(data.error || 'Polling failed.');
          setResearchBusy(false);
          return;
        }
        setResearchStatus(data.status);
        if (Array.isArray(data.progressSteps) && data.progressSteps.length > 0) {
          setResearchSteps(data.progressSteps);
        }
        if (data.status === 'completed') {
          setResearchReport(data.reportText || 'Research completed with no text output.');
          setResearchBusy(false);
        } else if (data.status === 'failed') {
          setResearchError(
            typeof data.error === 'string'
              ? data.error
              : 'Deep Research job ended with an error.',
          );
          setResearchBusy(false);
        }
      } catch (err) {
        if (!cancelled) {
          setResearchError(err instanceof Error ? err.message : 'Network error while polling.');
          setResearchBusy(false);
        }
      }
    }, 5000);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [researchId, researchBusy]);

  // Playable Halo World canvas rendering & WASD/Arrow movement
  const drawWorldFrame = React.useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Obsidian plaza floor
    const bgGrad = ctx.createLinearGradient(0, 0, w, h);
    bgGrad.addColorStop(0, '#070B14');
    bgGrad.addColorStop(1, '#0E1526');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, w, h);

    // Architectural grid lines
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
    ctx.lineWidth = 1;
    for (let x = 0; x <= w; x += 40) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }
    for (let y = 0; y <= h; y += 40) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }

    // Connecting glowing pathways between kiosks and central hub
    ctx.strokeStyle = 'rgba(0, 82, 255, 0.35)';
    ctx.lineWidth = 3;
    for (const k of WORLD_KIOSKS) {
      ctx.beginPath();
      ctx.moveTo(w / 2, h / 2);
      ctx.lineTo(k.x, k.y);
      ctx.stroke();
    }

    // Center Halo Sovereign Seal
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 34, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(229, 192, 123, 0.08)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(229, 192, 123, 0.45)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.fillStyle = '#E5C07B';
    ctx.font = 'bold 11px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText('HALO CORE', w / 2, h / 2 + 4);

    // Kiosks
    for (const k of WORLD_KIOSKS) {
      const dist = Math.hypot(playerRef.current.x - k.x, playerRef.current.y - k.y);
      const isNear = dist < 68;

      ctx.beginPath();
      ctx.arc(k.x, k.y, isNear ? 32 : 26, 0, Math.PI * 2);
      ctx.fillStyle = isNear ? `${k.color}33` : `${k.color}1A`;
      ctx.fill();
      ctx.strokeStyle = k.color;
      ctx.lineWidth = isNear ? 3 : 2;
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 12px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.fillText(k.badge, k.x, k.y + 4);

      ctx.fillStyle = '#CBD5E1';
      ctx.font = '600 11px system-ui, sans-serif';
      ctx.fillText(k.name, k.x, k.y + 48);
    }

    // Player Avatar (Luminous Quantum Token)
    const p = playerRef.current;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 14, 0, Math.PI * 2);
    ctx.fillStyle = '#0052FF';
    ctx.fill();
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(p.x, p.y - 20, 11, 4, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#E5C07B';
    ctx.lineWidth = 2;
    ctx.stroke();
  }, []);

  const nudgePlayer = React.useCallback(
    (dx: number, dy: number) => {
      const p = playerRef.current;
      p.x = Math.max(30, Math.min(690, p.x + dx));
      p.y = Math.max(30, Math.min(400, p.y + dy));

      let nearest: WorldKiosk | null = null;
      for (const k of WORLD_KIOSKS) {
        if (Math.hypot(p.x - k.x, p.y - k.y) < 72) {
          nearest = k;
          break;
        }
      }
      if (nearest) {
        setActiveKiosk(nearest);
        setVisitedIds((prev) => (prev.includes(nearest!.id) ? prev : [...prev, nearest!.id]));
      }
      drawWorldFrame();
    },
    [drawWorldFrame],
  );

  React.useEffect(() => {
    if (hubTab !== 'world') return;
    drawWorldFrame();

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement &&
        ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)
      ) {
        return;
      }
      const key = e.key.toLowerCase();
      if (['w', 'a', 's', 'd', 'arrowup', 'arrowdown', 'arrowleft', 'arrowright'].includes(key)) {
        e.preventDefault();
        keysRef.current.add(key);
        const step = 18;
        if (key === 'w' || key === 'arrowup') nudgePlayer(0, -step);
        if (key === 's' || key === 'arrowdown') nudgePlayer(0, step);
        if (key === 'a' || key === 'arrowleft') nudgePlayer(-step, 0);
        if (key === 'd' || key === 'arrowright') nudgePlayer(step, 0);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [hubTab, drawWorldFrame, nudgePlayer]);

  const teleportToKiosk = (kiosk: WorldKiosk) => {
    playerRef.current.x = kiosk.x;
    playerRef.current.y = kiosk.y + 12;
    setActiveKiosk(kiosk);
    setVisitedIds((prev) => (prev.includes(kiosk.id) ? prev : [...prev, kiosk.id]));
    drawWorldFrame();
  };

  const handleWorldCommand = (e: React.FormEvent) => {
    e.preventDefault();
    const q = worldImpulse.trim().toLowerCase();
    if (!q) return;
    const match =
      WORLD_KIOSKS.find(
        (k) =>
          k.name.toLowerCase().includes(q) ||
          k.badge.toLowerCase().includes(q) ||
          (q.includes('social') && k.id === 'social-spire') ||
          (q.includes('vault') && k.id === 'zk-vault') ||
          (q.includes('gig') && k.id === 'gig-terminal') ||
          (q.includes('loan') && k.id === 'p2p-commons'),
      ) || WORLD_KIOSKS[0];
    teleportToKiosk(match);
    setWorldImpulse('');
  };

  return (
    <div className="space-y-6">
      {/* 3-Tab Segmented Switcher */}
      <div
        role="tablist"
        aria-label="AI Intelligence and Playable World Tabs"
        className="inline-flex flex-wrap items-center gap-1 p-1.5 sm:p-1 rounded-2xl sm:rounded-full bg-[#0E1117] border border-[#222938]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={hubTab === 'docs'}
          onClick={() => setHubTab('docs')}
          className={`min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
            hubTab === 'docs'
              ? 'bg-[#0052FF] text-white'
              : 'text-[#8B95A7] hover:text-white'
          }`}
        >
          <FileText className="w-4 h-4" />
          Doc & File Analyzer
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={hubTab === 'research'}
          onClick={() => setHubTab('research')}
          className={`min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
            hubTab === 'research'
              ? 'bg-[#0052FF] text-white'
              : 'text-[#8B95A7] hover:text-white'
          }`}
        >
          <Globe className="w-4 h-4" />
          Deep Research Agent
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={hubTab === 'world'}
          onClick={() => setHubTab('world')}
          className={`min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-sm font-semibold inline-flex items-center gap-2 transition-colors ${
            hubTab === 'world'
              ? 'bg-[#0052FF] text-white'
              : 'text-[#8B95A7] hover:text-white'
          }`}
        >
          <Gamepad2 className="w-4 h-4" />
          Playable Halo World
        </button>
      </div>

      {/* TAB 1: DOCUMENT & FILE ANALYZER */}
      {hubTab === 'docs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-5 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Analyze Diplomas, 1099s & Asset Files
              </h2>
              <p className="text-xs text-[#8B95A7] mt-1">
                Upload PDF, DOCX, XLSX, PPTX, CSV, or screenshots. Gemini extracts verified fields and shows how the file lifts your Social Score.
              </p>
            </div>

            <form onSubmit={handleAnalyzeDocument} className="space-y-4">
              <label
                htmlFor="halo-doc-upload"
                className="block p-5 rounded-2xl border border-dashed border-[#334155] hover:border-[#0052FF] bg-[#05070B] text-center cursor-pointer transition-colors"
              >
                <Upload className="w-6 h-6 text-[#38BDF8] mx-auto mb-2" />
                <div className="text-xs font-bold text-white">
                  {selectedFile
                    ? `${selectedFile.name} (${selectedFile.sizeKb} KB)`
                    : 'Click to Upload .PDF, .DOCX, .XLSX, .PPTX, or Image'}
                </div>
                <div className="text-[11px] text-[#8B95A7] mt-1">
                  Private analysis · Max 15 MB
                </div>
                <input
                  id="halo-doc-upload"
                  type="file"
                  accept=".pdf,.docx,.xlsx,.pptx,.txt,.csv,image/*"
                  onChange={handleFileChange}
                  className="sr-only"
                />
              </label>

              <div className="space-y-1.5">
                <label htmlFor="doc-qa-input" className="block text-xs text-[#8B95A7]">
                  Ask a Question About This File (Optional)
                </label>
                <textarea
                  id="doc-qa-input"
                  rows={2}
                  value={docQuestion}
                  onChange={(e) => setDocQuestion(e.target.value)}
                  className="w-full p-3 rounded-xl bg-[#05070B] border border-[#222938] text-xs text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>

              {docError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-[#F43F5E]/10 border border-[#F43F5E]/30 text-xs text-[#F43F5E] flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{docError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={docLoading}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-full bg-[#0052FF] hover:bg-[#1A66FF] disabled:opacity-50 text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                {docLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                {docLoading ? 'Analyzing Document...' : 'Analyze File with Gemini'}
              </button>
            </form>
          </section>

          <section className="lg:col-span-7 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-white">
                Extracted Intelligence & XP Impact
              </h3>
              <span className="text-xs font-mono text-[#8B95A7]">gemini-4-hydrogen</span>
            </div>

            {!docResult ? (
              <div className="p-8 rounded-2xl bg-[#05070B] border border-[#222938] text-center space-y-2">
                <FileText className="w-8 h-8 text-[#8B95A7] mx-auto" />
                <div className="text-sm font-semibold text-white">Ready for Your Document</div>
                <p className="text-xs text-[#8B95A7] max-w-md mx-auto">
                  Upload a college diploma, certification PDF, DoorDash/Uber 1099 summary, home equity statement, or social media analytics report to extract structured facts.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="p-4 rounded-2xl bg-[#05070B] border border-[#222938] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono text-[#38BDF8] font-semibold">
                      {docResult.documentCategory}
                    </span>
                    <span className="text-xs font-mono text-[#22C55E] font-bold">
                      Est. +{docResult.estimatedXpBoost || 0} XP Potential
                    </span>
                  </div>
                  <p className="text-sm text-white/90 leading-relaxed">{docResult.summary}</p>
                </div>

                {docResult.extractedFields?.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {docResult.extractedFields.map((field, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-[#05070B] border border-[#222938]"
                      >
                        <div className="text-[11px] text-[#8B95A7]">{field.label}</div>
                        <div className="text-xs font-semibold text-white mt-0.5">{field.value}</div>
                      </div>
                    ))}
                  </div>
                )}

                <div className="p-4 rounded-2xl bg-[#0052FF]/10 border border-[#0052FF]/30 text-xs text-white/90 space-y-1">
                  <div className="font-bold text-[#38BDF8]">Social Score Action Plan</div>
                  <p>{docResult.xpRecommendation}</p>
                </div>

                {docResult.qaAnswer && (
                  <div className="p-4 rounded-2xl bg-[#05070B] border border-[#222938] text-xs text-white/90 space-y-1">
                    <div className="font-bold text-[#E5C07B]">Direct Q&A Answer</div>
                    <p className="leading-relaxed">{docResult.qaAnswer}</p>
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 2: DEEP RESEARCH AGENT */}
      {hubTab === 'research' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-5 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-4">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Autonomous Deep Research Agent
              </h2>
              <p className="text-xs text-[#8B95A7] mt-1">
                Runs multi-step web research in the background with live progress tracking and cited findings.
              </p>
            </div>

            <div className="space-y-1.5">
              <span className="block text-[11px] font-semibold text-[#8B95A7]">
                Quick Research Briefs
              </span>
              <div className="space-y-1.5">
                {RESEARCH_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setResearchTopic(preset)}
                    className="w-full text-left px-3 py-2 rounded-xl bg-[#05070B] hover:bg-[#161B26] border border-[#222938] text-xs text-[#CBD5E1] transition-colors"
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <form onSubmit={handleStartDeepResearch} className="space-y-3">
              <label htmlFor="deep-research-topic" className="block text-xs text-[#8B95A7]">
                Research Topic
              </label>
              <textarea
                id="deep-research-topic"
                rows={3}
                value={researchTopic}
                onChange={(e) => setResearchTopic(e.target.value)}
                className="w-full p-3.5 rounded-xl bg-[#05070B] border border-[#222938] text-xs text-white focus:outline-none focus:border-[#0052FF]"
              />

              {researchError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-[#F43F5E]/10 border border-[#F43F5E]/30 text-xs text-[#F43F5E] flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{researchError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={researchBusy}
                className="w-full min-h-[46px] px-4 py-2.5 rounded-full bg-white hover:bg-white/90 disabled:opacity-50 text-[#05070B] text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                {researchBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Globe className="w-4 h-4" />
                )}
                {researchBusy ? 'Research Running in Background...' : 'Launch Deep Research'}
              </button>
            </form>
          </section>

          <section className="lg:col-span-7 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display text-base font-bold text-white">
                Live Progress & Cited Findings
              </h3>
              {researchStatus && (
                <span className="text-xs font-mono text-[#38BDF8] uppercase">
                  {researchStatus}
                </span>
              )}
            </div>

            {researchSteps.length > 0 && (
              <div className="space-y-2">
                {researchSteps.slice(-5).map((step, i) => (
                  <div
                    key={i}
                    className="p-3 rounded-xl bg-[#05070B] border border-[#222938] text-xs flex items-start gap-2.5"
                  >
                    <CheckCircle2 className="w-4 h-4 text-[#22C55E] shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-white capitalize">{step.kind}: </span>
                      <span className="text-[#8B95A7]">{step.summary}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {researchReport ? (
              <div className="p-5 rounded-2xl bg-[#05070B] border border-[#222938] text-sm text-white/90 whitespace-pre-wrap leading-relaxed max-h-[480px] overflow-y-auto">
                {researchReport}
              </div>
            ) : (
              <div className="p-8 rounded-2xl bg-[#05070B] border border-[#222938] text-center space-y-2">
                <Globe className="w-8 h-8 text-[#8B95A7] mx-auto" />
                <div className="text-sm font-semibold text-white">
                  {researchBusy ? 'Synthesizing Web Sources...' : 'No Report Yet'}
                </div>
                <p className="text-xs text-[#8B95A7] max-w-md mx-auto">
                  Deep Research autonomously searches the web, cross-checks data, and compiles a cited brief for Halo Reserve due diligence.
                </p>
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 3: PLAYABLE HALO WORLD */}
      {hubTab === 'world' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-8 rounded-[24px] bg-[#0E1117] border border-[#222938] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Halo Reserve Plaza · Interactive World
                </h2>
                <p className="text-xs text-[#8B95A7]">
                  Walk around with WASD / Arrow keys (or buttons below) to visit all 4 live Halo Reserve kiosks.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-mono text-[#E5C07B]">
                  {visitedIds.length}/{WORLD_KIOSKS.length} Kiosks Explored
                </span>
                <button
                  type="button"
                  onClick={() => {
                    playerRef.current = { x: 360, y: 215, vx: 0, vy: 0 };
                    setActiveKiosk(null);
                    drawWorldFrame();
                  }}
                  className="min-h-[36px] px-3 py-1.5 rounded-full bg-[#161B26] hover:bg-[#222938] text-xs font-semibold text-white inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Center
                </button>
              </div>
            </div>

            <div className="rounded-2xl overflow-hidden border border-[#222938] bg-[#05070B]">
              <canvas
                ref={canvasRef}
                data-testid="playable-halo-world-canvas"
                width={720}
                height={430}
                className="w-full h-auto block"
              />
            </div>

            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
              {/* Directional Pad for Touch & Click */}
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  aria-label="Move Left"
                  onClick={() => nudgePlayer(-28, 0)}
                  className="w-10 h-10 rounded-xl bg-[#161B26] hover:bg-[#222938] text-white flex items-center justify-center"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Move Up"
                  onClick={() => nudgePlayer(0, -28)}
                  className="w-10 h-10 rounded-xl bg-[#161B26] hover:bg-[#222938] text-white flex items-center justify-center"
                >
                  <ArrowUp className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Move Down"
                  onClick={() => nudgePlayer(0, 28)}
                  className="w-10 h-10 rounded-xl bg-[#161B26] hover:bg-[#222938] text-white flex items-center justify-center"
                >
                  <ArrowDown className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  aria-label="Move Right"
                  onClick={() => nudgePlayer(28, 0)}
                  className="w-10 h-10 rounded-xl bg-[#161B26] hover:bg-[#222938] text-white flex items-center justify-center"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleWorldCommand} className="flex-1 flex items-center gap-2">
                <input
                  type="text"
                  aria-label="Navigate world command"
                  value={worldImpulse}
                  onChange={(e) => setWorldImpulse(e.target.value)}
                  placeholder="Type a destination: social, vault, gig, loan..."
                  className="flex-1 h-10 px-3.5 rounded-xl bg-[#05070B] border border-[#222938] text-xs text-white"
                />
                <button
                  type="submit"
                  className="min-h-[40px] px-4 rounded-full bg-[#0052FF] hover:bg-[#1A66FF] text-white text-xs font-bold shrink-0"
                >
                  Go
                </button>
              </form>
            </div>
          </section>

          <section className="lg:col-span-4 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#38BDF8]">
              <Compass className="w-5 h-5" />
              <h3 className="font-display text-base font-bold text-white">Kiosk Telemetry</h3>
            </div>

            {activeKiosk ? (
              <div className="p-4 rounded-2xl bg-[#05070B] border border-[#222938] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">{activeKiosk.name}</span>
                  <span
                    className="px-2 py-0.5 rounded-full text-[11px] font-mono font-bold"
                    style={{
                      backgroundColor: `${activeKiosk.color}22`,
                      color: activeKiosk.color,
                    }}
                  >
                    {activeKiosk.badge}
                  </span>
                </div>
                <p className="text-xs text-[#CBD5E1] leading-relaxed">
                  {activeKiosk.summary(state, breakdown)}
                </p>
              </div>
            ) : (
              <div className="p-4 rounded-2xl bg-[#05070B] border border-[#222938] text-xs text-[#8B95A7]">
                Walk near any glowing kiosk in Halo Reserve Plaza to inspect your live account data.
              </div>
            )}

            <div className="space-y-2">
              <div className="text-[11px] font-semibold text-[#8B95A7] uppercase tracking-wider">
                Quick Warp Stations
              </div>
              {WORLD_KIOSKS.map((k) => {
                const visited = visitedIds.includes(k.id);
                return (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => teleportToKiosk(k)}
                    className="w-full p-3 rounded-xl bg-[#05070B] hover:bg-[#161B26] border border-[#222938] flex items-center justify-between text-left transition-colors"
                  >
                    <span className="text-xs font-semibold text-white">{k.name}</span>
                    <span
                      className={`text-[11px] font-mono ${
                        visited ? 'text-[#22C55E]' : 'text-[#8B95A7]'
                      }`}
                    >
                      {visited ? 'Visited' : 'Visit'}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
