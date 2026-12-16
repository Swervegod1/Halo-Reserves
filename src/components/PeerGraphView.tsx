import React from 'react';
import {
  Share2,
  Copy,
  Check,
  ShieldAlert,
  ShieldCheck,
  Gavel,
  UserPlus,
  AlertCircle,
  Sparkles,
  Search,
  Sliders,
  Link2,
  CheckCircle2,
  Scale,
  Loader2,
} from 'lucide-react';
import type {
  HaloAppState,
  PeerEvent,
  SocialPlatformAccount,
  XpBreakdown,
} from '../types/halo';
import {
  ARBITRATION_STAKE_XP,
  computeEffectiveEndorsementDelta,
  computeEffectiveStrikeDelta,
  computeJaccardDampening,
  computeSocialPlatformMetrics,
  simulateSocialScoreProjection,
} from '../engine/haloEngine';

interface PeerGraphViewProps {
  state: HaloAppState;
  breakdown: XpBreakdown;
  onAddPeerEvent: (event: PeerEvent) => void;
  onChallengeStrike: (eventId: string, evidence: string) => void;
  onResolveArbitration: (
    eventId: string,
    verdict: 'UPHELD' | 'SLASHED',
    arbiterNotes: string,
  ) => void;
  onToggleSocialAccount: (accountId: string) => void;
  onUpdateSocialAccount: (accountId: string, patch: Partial<SocialPlatformAccount>) => void;
}

const TARGET_NEIGHBORS = ['@kyle_vb', '@marcus_vb', '@tanya_vb', '@devon_builds', '@elena_ebay'];

interface DecisionResult {
  model: string;
  isAuthentic: { probability: number; confidence: number } | null;
  routing: {
    choice: string;
    confidence: number;
    probabilities: Record<string, number>;
  } | null;
  credibility: {
    score: number;
    maxScore: number;
    normalizedPct: number;
    confidence: number;
    legend: Record<string, string>;
    probabilities: Record<string, number>;
  } | null;
}

interface SemanticMatch {
  id: string;
  title: string;
  text: string;
  meta: string;
  similarity: number;
  matchPct: number;
}

export const PeerGraphView: React.FC<PeerGraphViewProps> = ({
  state,
  breakdown,
  onAddPeerEvent,
  onChallengeStrike,
  onResolveArbitration,
  onToggleSocialAccount,
  onUpdateSocialAccount,
}) => {
  const [activeTab, setActiveTab] = React.useState<'social' | 'vouch' | 'disputes' | 'intel'>(
    'social',
  );
  const [copiedLink, setCopiedLink] = React.useState(false);

  // What-If Social Score Simulator state
  const [simExtraPlatforms, setSimExtraPlatforms] = React.useState(1);
  const [simExtraFollowers, setSimExtraFollowers] = React.useState(2500);
  const [simExtraIndVouches, setSimExtraIndVouches] = React.useState(2);
  const [simClearStrikes, setSimClearStrikes] = React.useState(1);

  // Quick add/edit social account audit state
  const [auditingAccountId, setAuditingAccountId] = React.useState<string | null>(null);
  const [socialAuditNote, setSocialAuditNote] = React.useState<string | null>(null);

  // Incoming +1 Vouch form
  const [vouchHandle, setVouchHandle] = React.useState('@sara_architect');
  const [vouchXp, setVouchXp] = React.useState('9120');
  const [vouchRelationship, setVouchRelationship] = React.useState<'independent' | 'close_ring'>(
    'independent',
  );
  const [vouchStatement, setVouchStatement] = React.useState('');

  // Receipt-gated -1 Strike form
  const [selectedReceiptId, setSelectedReceiptId] = React.useState(
    state.receipts[0]?.receiptId ?? '',
  );
  const [strikeStatement, setStrikeStatement] = React.useState('');
  const [strikeError, setStrikeError] = React.useState<string | null>(null);

  // Challenge Modal state
  const [challengingEventId, setChallengingEventId] = React.useState<string | null>(null);
  const [challengeEvidence, setChallengeEvidence] = React.useState('');
  const [arbitratingId, setArbitratingId] = React.useState<string | null>(null);
  const [arbitrationError, setArbitrationError] = React.useState<string | null>(null);

  // Calibrated Decisions API Trust Judge state
  const [decisionInput, setDecisionInput] = React.useState(
    'Worked with @swervegod on a 90-day logistics software contract. Delivered all milestones early, settled $1,450 escrow cleanly with zero disputes.',
  );
  const [decisionEvalType, setDecisionEvalType] = React.useState<'social_vouch' | 'dispute'>(
    'social_vouch',
  );
  const [decisionLoading, setDecisionLoading] = React.useState(false);
  const [decisionError, setDecisionError] = React.useState<string | null>(null);
  const [decisionResult, setDecisionResult] = React.useState<DecisionResult | null>(null);

  // Semantic Peer & Deal Smart Matcher (gemini-embedding-2)
  const [matchQuery, setMatchQuery] = React.useState(
    'High-XP reliable Amazon Flex or eBay seller with verified collateral looking for a 90-day loan',
  );
  const [matchLoading, setMatchLoading] = React.useState(false);
  const [matchError, setMatchError] = React.useState<string | null>(null);
  const [matchResults, setMatchResults] = React.useState<SemanticMatch[]>([]);

  const vouchUrl = `https://haloreserve.app/vouch/${state.handle}`;
  const positiveEvents = state.peerEvents.filter((e) => e.delta === 1);
  const negativeEvents = state.peerEvents.filter((e) => e.delta === -1);

  const socialMetrics = React.useMemo(
    () => computeSocialPlatformMetrics(state.socialAccounts, state.telemetry.graphCentrality),
    [state.socialAccounts, state.telemetry.graphCentrality],
  );

  const simulation = React.useMemo(
    () =>
      simulateSocialScoreProjection({
        currentBreakdown: breakdown,
        socialAccounts: state.socialAccounts,
        baseGraphCentrality: state.telemetry.graphCentrality,
        extraPlatforms: simExtraPlatforms,
        extraFollowers: simExtraFollowers,
        extraIndependentVouches: simExtraIndVouches,
        extraCloseCircleVouches: 0,
        clearActiveStrikes: simClearStrikes,
      }),
    [
      breakdown,
      state.socialAccounts,
      state.telemetry.graphCentrality,
      simExtraPlatforms,
      simExtraFollowers,
      simExtraIndVouches,
      simClearStrikes,
    ],
  );

  const previewIssuerNeighbors =
    vouchRelationship === 'independent'
      ? ['@claire_nyc', '@omar_ldn', '@priya_sf']
      : ['@kyle_vb', '@marcus_vb', '@tanya_vb', '@devon_builds'];

  const previewDampening = computeJaccardDampening(TARGET_NEIGHBORS, previewIssuerNeighbors);
  const previewIssuerXpNum = Math.max(100, Math.min(10000, Number.parseInt(vouchXp, 10) || 7500));
  const previewEffectiveDelta = computeEffectiveEndorsementDelta(
    previewIssuerXpNum,
    previewDampening,
  );

  const handleCopyVouchLink = () => {
    navigator.clipboard?.writeText(vouchUrl).catch(() => undefined);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleAuditSocialAccount = async (account: SocialPlatformAccount) => {
    setAuditingAccountId(account.id);
    setSocialAuditNote(null);
    try {
      const resp = await fetch('/api/ai/decide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          evalType: 'social_vouch',
          inputText: `Social Account Audit: Platform=${account.platform}, Handle=${account.username}, Followers=${account.followers}, EngagementRate=${account.engagementRatePct}%, AccountAge=${account.accountAgeYears} years, VerifiedBadge=${account.verifiedBadge ? 'Yes' : 'No'}. Evaluate human authenticity and bot risk.`,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || `Decisions API returned ${resp.status}`);
      }
      const probPct = data.isAuthentic
        ? Math.round(data.isAuthentic.probability * 100)
        : account.humanAuthenticityPct;
      onUpdateSocialAccount(account.id, {
        humanAuthenticityPct: Math.max(50, Math.min(99, probPct)),
        lastAuditedIso: new Date().toISOString(),
      });
      setSocialAuditNote(
        `${account.platform} (${account.username}) calibrated by gemini-decision-1: ${probPct}% human authenticity · Routing: ${data.routing?.choice?.replace(/_/g, ' ') || 'verified'}.`,
      );
    } catch (err) {
      setSocialAuditNote(
        err instanceof Error ? err.message : 'Unable to reach Decisions API right now.',
      );
    } finally {
      setAuditingAccountId(null);
    }
  };

  const handleRecordVouch = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = vouchHandle.trim();
    if (!cleaned.startsWith('@') || vouchStatement.trim().length < 10) return;

    const event: PeerEvent = {
      eventId: `EVT-${Math.floor(1000 + Math.random() * 9000)}`,
      direction: 'RECEIVED',
      counterpartyHandle: cleaned,
      counterpartyXp: previewIssuerXpNum,
      delta: 1,
      statement: vouchStatement.trim(),
      interactionReceiptId: null,
      clusterDampeningCoeff: previewDampening,
      effectiveXpDelta: previewEffectiveDelta,
      stakedXpBond: 0,
      arbitrationStatus: 'VERIFIED',
      pqcSignatureShort: `mldsa87:${Math.random().toString(16).slice(2, 6)}...${Math.random()
        .toString(16)
        .slice(2, 6)}`,
      createdAtIso: new Date().toISOString(),
    };
    onAddPeerEvent(event);
    setVouchStatement('');
  };

  const handleFileStrike = (e: React.FormEvent) => {
    e.preventDefault();
    setStrikeError(null);
    const receipt = state.receipts.find((r) => r.receiptId === selectedReceiptId);
    if (!receipt) {
      setStrikeError('A verified Interaction Receipt is mandatory to file a -1 XP strike.');
      return;
    }
    if (strikeStatement.trim().length < 15) {
      setStrikeError('Provide a factual dispute summary (at least 15 characters).');
      return;
    }
    const alreadyFiled = state.peerEvents.some(
      (ev) => ev.delta === -1 && ev.interactionReceiptId === receipt.receiptId,
    );
    if (alreadyFiled) {
      setStrikeError('A -1 XP strike has already been filed for this interaction receipt.');
      return;
    }

    const event: PeerEvent = {
      eventId: `EVT-${Math.floor(1000 + Math.random() * 9000)}`,
      direction: 'ISSUED',
      counterpartyHandle: receipt.counterpartyHandle,
      counterpartyXp: receipt.counterpartyXp,
      delta: -1,
      statement: strikeStatement.trim(),
      interactionReceiptId: receipt.receiptId,
      clusterDampeningCoeff: 1.0,
      effectiveXpDelta: computeEffectiveStrikeDelta(breakdown.finalXp),
      stakedXpBond: 0,
      arbitrationStatus: 'VERIFIED',
      pqcSignatureShort: `mldsa87:${Math.random().toString(16).slice(2, 6)}...${Math.random()
        .toString(16)
        .slice(2, 6)}`,
      createdAtIso: new Date().toISOString(),
    };
    onAddPeerEvent(event);
    setStrikeStatement('');
  };

  const handleSubmitChallenge = (e: React.FormEvent) => {
    e.preventDefault();
    if (!challengingEventId || challengeEvidence.trim().length < 10) return;
    onChallengeStrike(challengingEventId, challengeEvidence.trim());
    setChallengingEventId(null);
    setChallengeEvidence('');
  };

  const runLiveAiArbitration = async (event: PeerEvent) => {
    setArbitratingId(event.eventId);
    setArbitrationError(null);
    const receipt = state.receipts.find((r) => r.receiptId === event.interactionReceiptId);
    try {
      const resp = await fetch('/api/ai/arbitrate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          receiptSummary: receipt?.summary ?? event.interactionReceiptId,
          strikeStatement: event.statement,
          challengerEvidence:
            event.arbiterNotes ||
            'GPS timestamp logs and severe-weather carrier delay alert confirm handoff was communicated 20 minutes prior.',
          counterpartyHandle: event.counterpartyHandle,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || `Arbitration Oracle returned ${resp.status}`);
      }
      onResolveArbitration(event.eventId, data.verdict, data.arbiterNotes);
    } catch (err) {
      setArbitrationError(
        err instanceof Error ? err.message : 'Unable to reach Live AI Arbitration Oracle.',
      );
    } finally {
      setArbitratingId(null);
    }
  };

  const handleRunDecisionJudge = async (e: React.FormEvent) => {
    e.preventDefault();
    setDecisionLoading(true);
    setDecisionError(null);
    try {
      const resp = await fetch('/api/ai/decide', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inputText: decisionInput,
          evalType: decisionEvalType,
        }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || `Decisions API returned ${resp.status}`);
      }
      setDecisionResult(data);
    } catch (err) {
      setDecisionError(err instanceof Error ? err.message : 'Decisions API call failed.');
    } finally {
      setDecisionLoading(false);
    }
  };

  const handleRunSmartMatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setMatchLoading(true);
    setMatchError(null);
    try {
      const candidates = [
        ...state.p2pLoans.map((l) => ({
          id: l.loanId,
          title: `${l.borrowerHandle} · ${(l.aprBps / 100).toFixed(2)}% APR P2P Loan`,
          text: `${l.borrowerXp} XP. ${l.borrowerBadges.join(', ')}. Repayment: ${l.repaymentSource}. Solvency coverage ${l.solvencyCoveragePct}%.`,
          meta: `${l.borrowerXp.toLocaleString()} XP · ${l.status}`,
        })),
        ...state.peerEvents
          .filter((ev) => ev.delta === 1)
          .map((ev) => ({
            id: ev.eventId,
            title: `${ev.counterpartyHandle} · Verified Peer Vouch`,
            text: `${ev.counterpartyXp} XP. "${ev.statement}"`,
            meta: `${ev.counterpartyXp.toLocaleString()} XP · +1 Vouch`,
          })),
        ...state.escrows.map((es) => ({
          id: es.escrowId,
          title: `${es.counterpartyHandle} · ${es.title}`,
          text: `Escrow counterparty with ${es.counterpartyXp} XP, release oracle ${es.releaseOracle}, status ${es.status}.`,
          meta: `${es.counterpartyXp.toLocaleString()} XP · Escrow`,
        })),
      ];

      const resp = await fetch('/api/ai/embed-match', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: matchQuery, candidates }),
      });
      const data = await resp.json();
      if (!resp.ok) {
        throw new Error(data.error || `Semantic Matcher returned ${resp.status}`);
      }
      setMatchResults(Array.isArray(data.matches) ? data.matches.slice(0, 6) : []);
    } catch (err) {
      setMatchError(err instanceof Error ? err.message : 'Semantic matching failed.');
    } finally {
      setMatchLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Social Score Live Hero Strip */}
      <section className="rounded-[24px] bg-[#0E1117] border border-[#222938] p-5 grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div>
          <div className="text-[11px] text-[#8B95A7]">Total Social & Trust XP</div>
          <div className="font-mono text-2xl font-bold text-white tabular-nums-strict mt-0.5">
            {breakdown.finalXp.toLocaleString()}{' '}
            <span className="text-xs font-normal text-[#E5C07B]">/ 10,000</span>
          </div>
          <div className="text-[11px] text-[#38BDF8] font-semibold mt-0.5">{breakdown.tierName}</div>
        </div>

        <div>
          <div className="text-[11px] text-[#8B95A7]">Social Reach Pillar</div>
          <div className="font-mono text-2xl font-bold text-white tabular-nums-strict mt-0.5">
            {breakdown.socialReachPts}{' '}
            <span className="text-xs font-normal text-[#8B95A7]">/ 1,000</span>
          </div>
          <div className="text-[11px] text-[#22C55E] mt-0.5">
            {socialMetrics.connectedCount}/{state.socialAccounts.length} networks linked
          </div>
        </div>

        <div>
          <div className="text-[11px] text-[#8B95A7]">Bot-Filtered Authenticity</div>
          <div className="font-mono text-2xl font-bold text-white tabular-nums-strict mt-0.5">
            {Math.round(socialMetrics.weightedAuthenticity * 100)}%
          </div>
          <div className="text-[11px] text-[#8B95A7] mt-0.5">
            {socialMetrics.totalFollowers.toLocaleString()} verified audience
          </div>
        </div>

        <div>
          <div className="text-[11px] text-[#8B95A7]">Net Community Boost</div>
          <div
            className={`font-mono text-2xl font-bold tabular-nums-strict mt-0.5 ${
              breakdown.peerModifier >= 0 ? 'text-[#22C55E]' : 'text-[#F43F5E]'
            }`}
          >
            {breakdown.peerModifier >= 0 ? `+${breakdown.peerModifier}` : breakdown.peerModifier} XP
          </div>
          <div className="text-[11px] text-[#8B95A7] mt-0.5">
            {positiveEvents.length} vouches · {negativeEvents.length} disputes (±500 cap)
          </div>
        </div>
      </section>

      {/* Four-Tab Segmented Control */}
      <div
        role="tablist"
        aria-label="Social Score Command Center Tabs"
        className="inline-flex flex-wrap items-center gap-1 p-1.5 sm:p-1 rounded-2xl sm:rounded-full bg-[#0E1117] border border-[#222938]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'social'}
          onClick={() => setActiveTab('social')}
          className={`min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
            activeTab === 'social' ? 'bg-[#0052FF] text-white' : 'text-[#8B95A7] hover:text-white'
          }`}
        >
          Social Accounts & Simulator
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'vouch'}
          onClick={() => setActiveTab('vouch')}
          className={`min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
            activeTab === 'vouch'
              ? 'bg-[#22C55E] text-[#05070B]'
              : 'text-[#8B95A7] hover:text-white'
          }`}
        >
          Vouches (+1 XP) · {positiveEvents.length}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'disputes'}
          onClick={() => setActiveTab('disputes')}
          className={`min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
            activeTab === 'disputes' ? 'bg-[#F43F5E] text-white' : 'text-[#8B95A7] hover:text-white'
          }`}
        >
          Disputes (-1 XP) · {negativeEvents.length}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'intel'}
          onClick={() => setActiveTab('intel')}
          className={`min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
            activeTab === 'intel' ? 'bg-[#0052FF] text-white' : 'text-[#8B95A7] hover:text-white'
          }`}
        >
          AI Trust Judge & Smart Match
        </button>
      </div>

      {/* TAB 1: CONNECTED SOCIAL ACCOUNTS & WHAT-IF SIMULATOR */}
      {activeTab === 'social' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Connected Social Accounts Manager */}
          <section className="lg:col-span-7 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Connected Social Platforms
                </h2>
                <p className="text-xs text-[#8B95A7] mt-1">
                  Link your real social profiles to prove cross-network identity and raise your Social Reach score up to 1,000 XP. Fake bots are automatically filtered out.
                </p>
              </div>
              <Link2 className="w-5 h-5 text-[#38BDF8] shrink-0" />
            </div>

            {socialAuditNote && (
              <div className="p-3.5 rounded-2xl bg-[#0052FF]/10 border border-[#0052FF]/30 text-xs text-white/90">
                {socialAuditNote}
              </div>
            )}

            <div className="space-y-3">
              {state.socialAccounts.map((acct) => (
                <div
                  key={acct.id}
                  className="p-4 rounded-2xl bg-[#05070B] border border-[#222938] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white">{acct.platform}</span>
                      <span className="text-xs font-mono text-[#8B95A7] truncate">
                        {acct.username}
                      </span>
                      {acct.verifiedBadge && (
                        <CheckCircle2 className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono text-[#8B95A7]">
                      <span>{acct.followers.toLocaleString()} followers</span>
                      <span>{acct.engagementRatePct}% engagement</span>
                      <span className="text-[#22C55E]">
                        {acct.humanAuthenticityPct}% human authenticity
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {acct.connected && (
                      <button
                        type="button"
                        disabled={auditingAccountId === acct.id}
                        onClick={() => handleAuditSocialAccount(acct)}
                        className="min-h-[38px] px-3 py-1.5 rounded-full bg-[#161B26] hover:bg-[#222938] text-[11px] font-semibold text-[#38BDF8] inline-flex items-center gap-1.5"
                      >
                        {auditingAccountId === acct.id ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <Scale className="w-3 h-3" />
                        )}
                        AI Bot Check
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onToggleSocialAccount(acct.id)}
                      className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-bold transition-colors ${
                        acct.connected
                          ? 'bg-[#22C55E]/15 border border-[#22C55E]/40 text-[#22C55E] hover:bg-[#22C55E]/25'
                          : 'bg-[#0052FF] hover:bg-[#1A66FF] text-white'
                      }`}
                    >
                      {acct.connected ? 'Connected' : `Connect ${acct.platform}`}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Right: Interactive Social Score What-If Simulator */}
          <section className="lg:col-span-5 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="font-display text-lg font-bold text-white">
                  Social Score What-If Simulator
                </h3>
                <p className="text-xs text-[#8B95A7] mt-1">
                  See exactly how new platforms, followers, and independent vouches unlock Prime Sovereign status.
                </p>
              </div>
              <Sliders className="w-5 h-5 text-[#E5C07B] shrink-0" />
            </div>

            <div className="p-4 rounded-2xl bg-[#05070B] border border-[#222938] flex items-center justify-between gap-4">
              <div>
                <div className="text-[11px] text-[#8B95A7]">Projected Halo XP</div>
                <div className="font-mono text-3xl font-bold text-white tabular-nums-strict">
                  {simulation.projectedFinalXp.toLocaleString()}
                </div>
                <div className="text-xs font-semibold text-[#E5C07B] mt-0.5">
                  {simulation.projectedTier}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px] text-[#8B95A7]">Simulated Gain</div>
                <div className="font-mono text-xl font-bold text-[#22C55E] tabular-nums-strict">
                  +{Math.max(0, simulation.deltaXp)} XP
                </div>
                <div className="text-[11px] font-mono text-[#8B95A7] mt-0.5">
                  Social: {simulation.projectedSocialReachPts}/1,000
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <label htmlFor="sim-platforms" className="text-[#8B95A7]">
                    Link Additional Social Networks
                  </label>
                  <span className="font-mono text-white">+{simExtraPlatforms} platforms</span>
                </div>
                <input
                  id="sim-platforms"
                  type="range"
                  min={0}
                  max={3}
                  value={simExtraPlatforms}
                  onChange={(e) => setSimExtraPlatforms(Number(e.target.value))}
                  className="w-full accent-[#0052FF]"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <label htmlFor="sim-followers" className="text-[#8B95A7]">
                    Grow Authentic Human Audience
                  </label>
                  <span className="font-mono text-white">
                    +{simExtraFollowers.toLocaleString()} followers
                  </span>
                </div>
                <input
                  id="sim-followers"
                  type="range"
                  min={0}
                  max={25000}
                  step={500}
                  value={simExtraFollowers}
                  onChange={(e) => setSimExtraFollowers(Number(e.target.value))}
                  className="w-full accent-[#0052FF]"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <label htmlFor="sim-vouches" className="text-[#8B95A7]">
                    Add Independent Client Vouches (+1 XP)
                  </label>
                  <span className="font-mono text-white">+{simExtraIndVouches} vouches</span>
                </div>
                <input
                  id="sim-vouches"
                  type="range"
                  min={0}
                  max={10}
                  value={simExtraIndVouches}
                  onChange={(e) => setSimExtraIndVouches(Number(e.target.value))}
                  className="w-full accent-[#22C55E]"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs">
                  <label htmlFor="sim-strikes" className="text-[#8B95A7]">
                    Clear Unfair Disputes via Arbitration
                  </label>
                  <span className="font-mono text-white">{simClearStrikes} cleared</span>
                </div>
                <input
                  id="sim-strikes"
                  type="range"
                  min={0}
                  max={2}
                  value={simClearStrikes}
                  onChange={(e) => setSimClearStrikes(Number(e.target.value))}
                  className="w-full accent-[#E5C07B]"
                />
              </div>
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: VOUCHES (+1 XP) */}
      {activeTab === 'vouch' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-6">
            <section className="rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="font-display text-lg font-bold text-white">
                    Get Friends & Clients to Vouch for You (+1 XP)
                  </h2>
                  <p className="text-xs text-[#8B95A7] mt-1">
                    Send your link to people you’ve worked with or paid. Independent clients give full trust weight, while tight friend groups automatically scale down to stop fake farming.
                  </p>
                </div>
                <Share2 className="w-5 h-5 text-[#3B82F6] shrink-0" />
              </div>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                <div className="flex-1 min-h-[46px] px-4 rounded-full bg-[#05070B] border border-[#222938] flex items-center font-mono text-xs text-white truncate">
                  {vouchUrl}
                </div>
                <button
                  type="button"
                  onClick={handleCopyVouchLink}
                  className="min-h-[46px] px-5 py-2.5 rounded-full bg-[#0052FF] hover:bg-[#1A66FF] text-white text-xs font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
                >
                  {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  {copiedLink ? 'Vouch Link Copied' : 'Copy My Vouch Link'}
                </button>
              </div>
            </section>

            <section className="rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-white">
                  Signed Testimonials on Your Profile
                </h3>
                <span className="text-xs text-[#8B95A7]">Quantum-Verified</span>
              </div>

              <div className="divide-y divide-[#1B202C] border-t border-[#1B202C]">
                {positiveEvents.map((ev) => {
                  const isDampened = ev.clusterDampeningCoeff < 0.5;
                  return (
                    <article key={ev.eventId} className="py-4 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-mono font-bold text-white">
                            {ev.counterpartyHandle}
                          </span>
                          <span className="text-[#8B95A7] font-mono tabular-nums-strict">
                            · {ev.counterpartyXp.toLocaleString()} XP
                          </span>
                        </div>
                        <span
                          className={`font-mono font-semibold tabular-nums-strict ${
                            isDampened ? 'text-[#F59E0B]' : 'text-[#22C55E]'
                          }`}
                        >
                          +{ev.effectiveXpDelta.toFixed(2)} XP ·{' '}
                          {isDampened
                            ? `Close Circle · Dampened (${ev.clusterDampeningCoeff.toFixed(2)}x)`
                            : `Independent · Full Weight (${ev.clusterDampeningCoeff.toFixed(2)}x)`}
                        </span>
                      </div>
                      <p className="text-sm text-white/90 leading-relaxed">“{ev.statement}”</p>
                      <div className="text-[11px] font-mono text-[#8B95A7]">
                        Signed {ev.pqcSignatureShort}
                        {ev.interactionReceiptId ? ` · Receipt ${ev.interactionReceiptId}` : ''}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          </div>

          <section className="lg:col-span-5 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-4">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Add a +1 XP Vouch & See Weighting Live
              </h3>
              <p className="text-xs text-[#8B95A7] mt-1">
                Compare an independent client vouch against a tight friend-group vouch.
              </p>
            </div>

            <form onSubmit={handleRecordVouch} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label htmlFor="vouch-handle" className="block text-xs text-[#8B95A7]">
                    Friend or Client @handle
                  </label>
                  <input
                    id="vouch-handle"
                    type="text"
                    required
                    value={vouchHandle}
                    onChange={(e) => setVouchHandle(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#05070B] border border-[#222938] font-mono text-sm text-white focus:outline-none focus:border-[#0052FF]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="vouch-xp" className="block text-xs text-[#8B95A7]">
                    Their XP Score
                  </label>
                  <input
                    id="vouch-xp"
                    type="number"
                    min="100"
                    max="10000"
                    value={vouchXp}
                    onChange={(e) => setVouchXp(e.target.value)}
                    className="w-full h-11 px-3 rounded-xl bg-[#05070B] border border-[#222938] font-mono text-sm text-white tabular-nums-strict focus:outline-none focus:border-[#0052FF]"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <span className="block text-xs text-[#8B95A7]">How Close Is Their Social Circle?</span>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setVouchRelationship('independent')}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                      vouchRelationship === 'independent'
                        ? 'bg-[#22C55E]/15 border-[#22C55E]/40 text-[#22C55E]'
                        : 'bg-[#05070B] border-[#222938] text-[#8B95A7]'
                    }`}
                  >
                    Independent · Full Weight
                  </button>
                  <button
                    type="button"
                    onClick={() => setVouchRelationship('close_ring')}
                    className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                      vouchRelationship === 'close_ring'
                        ? 'bg-[#F59E0B]/15 border-[#F59E0B]/40 text-[#F59E0B]'
                        : 'bg-[#05070B] border-[#222938] text-[#8B95A7]'
                    }`}
                  >
                    Close Circle · Dampened
                  </button>
                </div>
              </div>

              <div className="p-3.5 rounded-2xl bg-[#05070B] border border-[#222938] flex items-center justify-between text-xs font-mono">
                <span className="text-[#8B95A7]">
                  Trust Multiplier: {previewDampening.toFixed(2)}x
                </span>
                <span className="text-[#22C55E] font-bold tabular-nums-strict">
                  Boost: +{previewEffectiveDelta.toFixed(2)} XP
                </span>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="vouch-statement" className="block text-xs text-[#8B95A7]">
                  Public Statement (min 10 chars)
                </label>
                <textarea
                  id="vouch-statement"
                  rows={3}
                  required
                  value={vouchStatement}
                  onChange={(e) => setVouchStatement(e.target.value)}
                  placeholder="Write what made them great to work with or lend to..."
                  className="w-full p-3.5 rounded-xl bg-[#05070B] border border-[#222938] text-sm text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>

              <button
                type="submit"
                className="w-full min-h-[46px] px-4 py-2.5 rounded-full bg-white hover:bg-white/90 text-[#05070B] text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <UserPlus className="w-4 h-4" />
                Sign & Post +1 XP Vouch
              </button>
            </form>
          </section>
        </div>
      )}

      {/* TAB 3: FAIR DISPUTES (-1 XP) */}
      {activeTab === 'disputes' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-7 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Fair Disputes (-1 XP) · Receipt Required
              </h2>
              <p className="text-xs text-[#8B95A7] mt-1">
                Random strangers can never troll your score. Every -1 XP report requires a real transaction receipt, and false reports get fined 50 XP when challenged.
              </p>
            </div>

            {arbitrationError && (
              <div
                role="alert"
                className="p-3.5 rounded-2xl bg-[#F43F5E]/10 border border-[#F43F5E]/30 text-xs text-[#F43F5E] flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{arbitrationError}</span>
              </div>
            )}

            <div className="divide-y divide-[#1B202C] border-t border-[#1B202C]">
              {negativeEvents.map((ev) => (
                <div key={ev.eventId} className="py-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <ShieldAlert className="w-4 h-4 text-[#F43F5E] shrink-0" />
                      <span className="font-mono font-bold text-white">
                        {ev.direction === 'RECEIVED'
                          ? `From ${ev.counterpartyHandle}`
                          : `Filed against ${ev.counterpartyHandle}`}
                      </span>
                      <span className="font-mono text-[#8B95A7]">
                        · Receipt {ev.interactionReceiptId}
                      </span>
                    </div>

                    <span
                      className={`font-mono font-semibold ${
                        ev.arbitrationStatus === 'SLASHED'
                          ? 'text-[#22C55E]'
                          : ev.arbitrationStatus === 'CHALLENGED'
                            ? 'text-[#F59E0B]'
                            : 'text-[#F43F5E]'
                      }`}
                    >
                      {ev.arbitrationStatus === 'SLASHED'
                        ? 'CLEARED · False Report Fined (-50 XP)'
                        : ev.arbitrationStatus === 'UPHELD'
                          ? 'UPHELD · Bond Forfeited (-50 XP)'
                          : ev.arbitrationStatus === 'CHALLENGED'
                            ? `IN REVIEW · ${ev.stakedXpBond} XP Deposit`
                            : 'ACTIVE · -1 XP Report'}
                    </span>
                  </div>

                  <p className="text-sm text-white/90 leading-relaxed">“{ev.statement}”</p>

                  {ev.arbiterNotes && (
                    <div className="p-3.5 rounded-2xl bg-[#05070B] border border-[#222938] text-xs text-[#8B95A7]">
                      <span className="text-[#3B82F6] font-semibold">Evidence / Ruling: </span>
                      {ev.arbiterNotes}
                    </div>
                  )}

                  {ev.direction === 'RECEIVED' && ev.arbitrationStatus === 'VERIFIED' && (
                    <div className="pt-1">
                      {challengingEventId === ev.eventId ? (
                        <form onSubmit={handleSubmitChallenge} className="space-y-3">
                          <label
                            htmlFor={`evidence-${ev.eventId}`}
                            className="block text-xs text-[#F59E0B]"
                          >
                            Put up {ARBITRATION_STAKE_XP} XP Refundable Deposit · Add Your Proof
                          </label>
                          <textarea
                            id={`evidence-${ev.eventId}`}
                            rows={2}
                            required
                            value={challengeEvidence}
                            onChange={(e) => setChallengeEvidence(e.target.value)}
                            placeholder="e.g., GPS logs show severe weather delay message sent 20 minutes before drop-off..."
                            className="w-full p-3 rounded-xl bg-[#05070B] border border-[#F59E0B]/40 text-xs text-white"
                          />
                          <div className="flex items-center gap-2">
                            <button
                              type="submit"
                              className="min-h-[40px] px-4 py-2 rounded-full bg-[#F59E0B] text-[#05070B] text-xs font-bold"
                            >
                              Lock 50 XP & Challenge
                            </button>
                            <button
                              type="button"
                              onClick={() => setChallengingEventId(null)}
                              className="min-h-[40px] px-3 py-2 text-xs text-[#8B95A7] hover:text-white"
                            >
                              Cancel
                            </button>
                          </div>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setChallengingEventId(ev.eventId);
                            setChallengeEvidence('');
                          }}
                          className="min-h-[40px] px-4 py-2 rounded-full bg-[#F59E0B]/15 hover:bg-[#F59E0B]/25 border border-[#F59E0B]/40 text-xs font-semibold text-[#F59E0B] inline-flex items-center gap-2 transition-colors"
                        >
                          <Gavel className="w-3.5 h-3.5" />
                          Challenge Unfair Report (50 XP Bond)
                        </button>
                      )}
                    </div>
                  )}

                  {ev.arbitrationStatus === 'CHALLENGED' && (
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        disabled={arbitratingId === ev.eventId}
                        onClick={() => runLiveAiArbitration(ev)}
                        className="min-h-[40px] px-4 py-2 rounded-full bg-[#0052FF] hover:bg-[#1A66FF] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center gap-2 transition-colors"
                      >
                        <Gavel className="w-3.5 h-3.5" />
                        {arbitratingId === ev.eventId
                          ? 'AI Judge Reviewing Evidence...'
                          : 'Ask AI Judge to Review'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onResolveArbitration(
                            ev.eventId,
                            'SLASHED',
                            'Peer Arbitration Panel verified force-majeure weather logs. Strike voided and issuer bond slashed 50 XP.',
                          )
                        }
                        className="min-h-[40px] px-4 py-2 rounded-full bg-[#161B26] hover:bg-[#222938] border border-[#222938] text-xs font-semibold text-white transition-colors"
                      >
                        Resolve via Peer Panel (Clear Strike)
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </section>

          <section className="lg:col-span-5 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-4">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Report Bad Business (-1 XP)
              </h3>
              <p className="text-xs text-[#8B95A7] mt-1">
                Pick a verified receipt from a real payment, loan, or gig deal to report a breach.
              </p>
            </div>

            <form onSubmit={handleFileStrike} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="receipt-picker" className="block text-xs text-[#8B95A7]">
                  Verified Transaction Receipt (Required)
                </label>
                <select
                  id="receipt-picker"
                  value={selectedReceiptId}
                  onChange={(e) => setSelectedReceiptId(e.target.value)}
                  className="w-full h-11 px-3 rounded-xl bg-[#05070B] border border-[#222938] text-xs font-mono text-white focus:outline-none focus:border-[#F43F5E]"
                >
                  {state.receipts.map((r) => (
                    <option key={r.receiptId} value={r.receiptId}>
                      {r.receiptId} · {r.counterpartyHandle} ({r.category})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="strike-statement" className="block text-xs text-[#8B95A7]">
                  What Happened? (Signed Permanently)
                </label>
                <textarea
                  id="strike-statement"
                  rows={3}
                  value={strikeStatement}
                  onChange={(e) => setStrikeStatement(e.target.value)}
                  placeholder="Describe the missed payment, scam attempt, or broken agreement..."
                  className="w-full p-3.5 rounded-xl bg-[#05070B] border border-[#222938] text-sm text-white focus:outline-none focus:border-[#F43F5E]"
                />
              </div>

              {strikeError && (
                <div role="alert" className="text-xs text-[#F43F5E] flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                  <span>{strikeError}</span>
                </div>
              )}

              <div className="p-3.5 rounded-2xl bg-[#05070B] border border-[#222938] text-[11px] text-[#8B95A7] flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-[#3B82F6] shrink-0 mt-0.5" />
                <span>
                  Filing a false report carries a 50 XP penalty if challenged and proven untrue.
                </span>
              </div>

              <button
                type="submit"
                className="w-full min-h-[46px] px-4 py-2.5 rounded-full bg-[#F43F5E]/15 hover:bg-[#F43F5E]/25 border border-[#F43F5E]/40 text-[#F43F5E] text-sm font-bold transition-colors"
              >
                Submit Receipt-Verified -1 XP Report
              </button>
            </form>
          </section>
        </div>
      )}

      {/* TAB 4: CALIBRATED AI TRUST JUDGE (DECISIONS API) & SMART PEER MATCH (EMBEDDINGS) */}
      {activeTab === 'intel' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Gemini Decisions API Calibrated Scorer */}
          <section className="lg:col-span-6 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Calibrated Social Trust Judge
                </h2>
                <p className="text-xs text-[#8B95A7] mt-1">
                  Powered by <span className="font-mono text-[#38BDF8]">gemini-decision-1</span> — returns calibrated yes/no authenticity probabilities, trust routing, and rubric scoring.
                </p>
              </div>
              <Scale className="w-5 h-5 text-[#38BDF8] shrink-0" />
            </div>

            <form onSubmit={handleRunDecisionJudge} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDecisionEvalType('social_vouch')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold ${
                    decisionEvalType === 'social_vouch'
                      ? 'bg-[#0052FF]/20 border-[#0052FF] text-white'
                      : 'bg-[#05070B] border-[#222938] text-[#8B95A7]'
                  }`}
                >
                  Evaluate +1 Vouch / Social Bio
                </button>
                <button
                  type="button"
                  onClick={() => setDecisionEvalType('dispute')}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-semibold ${
                    decisionEvalType === 'dispute'
                      ? 'bg-[#F43F5E]/20 border-[#F43F5E] text-white'
                      : 'bg-[#05070B] border-[#222938] text-[#8B95A7]'
                  }`}
                >
                  Evaluate -1 Dispute Claim
                </button>
              </div>

              <label htmlFor="decision-text-input" className="block text-xs text-[#8B95A7]">
                Statement or Profile Telemetry to Score
              </label>
              <textarea
                id="decision-text-input"
                rows={3}
                value={decisionInput}
                onChange={(e) => setDecisionInput(e.target.value)}
                className="w-full p-3.5 rounded-xl bg-[#05070B] border border-[#222938] text-xs text-white focus:outline-none focus:border-[#0052FF]"
              />

              {decisionError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-[#F43F5E]/10 border border-[#F43F5E]/30 text-xs text-[#F43F5E] flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{decisionError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={decisionLoading}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-full bg-[#0052FF] hover:bg-[#1A66FF] disabled:opacity-50 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                {decisionLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                {decisionLoading ? 'Running Calibrated Rubric...' : 'Score with Gemini Decision 1'}
              </button>
            </form>

            {decisionResult && (
              <div className="space-y-3 pt-3 border-t border-[#1B202C]">
                <div className="grid grid-cols-2 gap-3">
                  {decisionResult.isAuthentic && (
                    <div className="p-3.5 rounded-2xl bg-[#05070B] border border-[#222938]">
                      <div className="text-[11px] text-[#8B95A7]">Human Authenticity (noul)</div>
                      <div className="font-mono text-xl font-bold text-[#22C55E] mt-0.5">
                        {Math.round(decisionResult.isAuthentic.probability * 100)}%
                      </div>
                      <div className="text-[11px] font-mono text-[#8B95A7]">
                        Confidence {Math.round(decisionResult.isAuthentic.confidence * 100)}%
                      </div>
                    </div>
                  )}

                  {decisionResult.credibility && (
                    <div className="p-3.5 rounded-2xl bg-[#05070B] border border-[#222938]">
                      <div className="text-[11px] text-[#8B95A7]">Credibility Rubric (score)</div>
                      <div className="font-mono text-xl font-bold text-[#38BDF8] mt-0.5">
                        {decisionResult.credibility.score.toFixed(2)} /{' '}
                        {decisionResult.credibility.maxScore}
                      </div>
                      <div className="text-[11px] font-mono text-[#8B95A7]">
                        {decisionResult.credibility.normalizedPct}% signal strength
                      </div>
                    </div>
                  )}
                </div>

                {decisionResult.routing && (
                  <div className="p-3.5 rounded-2xl bg-[#05070B] border border-[#222938] space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#8B95A7]">Recommended Action (choice)</span>
                      <span className="font-mono font-bold text-[#E5C07B] uppercase">
                        {decisionResult.routing.choice.replace(/_/g, ' ')}
                      </span>
                    </div>
                    <div className="text-[11px] font-mono text-[#8B95A7]">
                      Confidence: {Math.round(decisionResult.routing.confidence * 100)}%
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Right: Semantic Smart Peer & Loan Matcher (gemini-embedding-2) */}
          <section className="lg:col-span-6 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-bold text-white">
                  Smart Semantic Peer & Deal Match
                </h2>
                <p className="text-xs text-[#8B95A7] mt-1">
                  Powered by <span className="font-mono text-[#38BDF8]">gemini-embedding-2</span> — finds the closest verified borrowers, peers, and escrows by semantic meaning.
                </p>
              </div>
              <Search className="w-5 h-5 text-[#E5C07B] shrink-0" />
            </div>

            <form onSubmit={handleRunSmartMatch} className="space-y-3">
              <label htmlFor="semantic-match-query" className="block text-xs text-[#8B95A7]">
                Describe the Peer, Borrower, or Partner You Want
              </label>
              <textarea
                id="semantic-match-query"
                rows={2}
                value={matchQuery}
                onChange={(e) => setMatchQuery(e.target.value)}
                className="w-full p-3.5 rounded-xl bg-[#05070B] border border-[#222938] text-xs text-white focus:outline-none focus:border-[#0052FF]"
              />

              {matchError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-[#F43F5E]/10 border border-[#F43F5E]/30 text-xs text-[#F43F5E] flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{matchError}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={matchLoading}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-full bg-white hover:bg-white/90 disabled:opacity-50 text-[#05070B] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                {matchLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Search className="w-4 h-4" />
                )}
                {matchLoading ? 'Embedding & Ranking Network...' : 'Find Best Semantic Matches'}
              </button>
            </form>

            {matchResults.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t border-[#1B202C]">
                {matchResults.map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-2xl bg-[#05070B] border border-[#222938] space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">{item.title}</span>
                      <span className="font-mono text-xs font-bold text-[#22C55E] shrink-0">
                        {item.matchPct}% match
                      </span>
                    </div>
                    <p className="text-[11px] text-[#8B95A7] leading-relaxed">{item.text}</p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
};
