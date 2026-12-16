import React from 'react';
import {
  Zap,
  Send,
  TrendingUp,
  UserPlus,
  ArrowUpRight,
  Award,
  ShieldCheck,
  ChevronRight,
  Sparkles,
} from 'lucide-react';
import type { HaloAppState, WorkspaceTab, XpBreakdown } from '../types/halo';
import { formatUsd } from '../engine/haloEngine';
import { HaloMetalCard } from './HaloMetalCard';

interface HomeDashboardViewProps {
  state: HaloAppState;
  breakdown: XpBreakdown;
  onNavigate: (tab: WorkspaceTab) => void;
  onOpenPublicCard: () => void;
  onOpenKnowledgeCheck: () => void;
  onRefreshDecay: (credId: string) => void;
}

type ChartRange = '1W' | '1M' | '3M' | '1Y';

function buildXpSeries(currentXp: number, range: ChartRange): { points: number[]; delta: number; label: string } {
  const offsets: Record<ChartRange, number[]> = {
    '1W': [-95, -92, -84, -88, -70, -62, -55, -59, -36, -24, -10, 0],
    '1M': [-240, -230, -205, -215, -178, -155, -162, -128, -95, -72, -32, 0],
    '3M': [-620, -595, -540, -560, -475, -410, -430, -320, -245, -180, -75, 0],
    '1Y': [-1480, -1410, -1290, -1330, -1140, -980, -1020, -790, -610, -420, -185, 0],
  };
  const labels: Record<ChartRange, string> = {
    '1W': 'past 7 days',
    '1M': 'past 30 days',
    '3M': 'past 3 months',
    '1Y': 'past year',
  };
  const arr = offsets[range].map((d) => Math.max(1, currentXp + d));
  return {
    points: arr,
    delta: currentXp - arr[0],
    label: labels[range],
  };
}

export const HomeDashboardView: React.FC<HomeDashboardViewProps> = ({
  state,
  breakdown,
  onNavigate,
  onOpenPublicCard,
  onOpenKnowledgeCheck,
}) => {
  const [chartRange, setChartRange] = React.useState<ChartRange>('3M');

  const connectedStreams = state.gigStreams.filter((s) => s.connected);
  const unpaidTotalCents = connectedStreams.reduce((sum, s) => sum + s.unpaidEarningsCents, 0);
  const activeBatchRef = connectedStreams.find((s) => s.unpaidEarningsCents > 0)?.payoutBatchRef;
  const batchAlreadyAdvanced =
    !!activeBatchRef &&
    state.advances.some((a) => a.payoutBatchRef === activeBatchRef && a.status === 'DISBURSED');

  const isGoldTier = breakdown.finalXp >= 8500;
  const pointsToGold = Math.max(0, 8500 - breakdown.finalXp);
  const goldProgressPct = Math.min(100, Math.round((breakdown.finalXp / 8500) * 100));

  const series = buildXpSeries(breakdown.finalXp, chartRange);
  const minVal = Math.min(...series.points) - 60;
  const maxVal = Math.max(...series.points) + 40;
  const svgW = 520;
  const svgH = 148;
  const coords = series.points.map((val, idx) => {
    const x = (idx / (series.points.length - 1)) * svgW;
    const y = svgH - 14 - ((val - minVal) / Math.max(1, maxVal - minVal)) * (svgH - 28);
    return { x, y };
  });
  const linePath = coords.map((pt, i) => `${i === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L ${svgW} ${svgH} L 0 ${svgH} Z`;
  const strokeAccent = isGoldTier ? '#E5C07B' : '#0052FF';

  const quickActions = [
    {
      label: 'Cash Out',
      sub: batchAlreadyAdvanced ? 'Settling' : `${formatUsd(unpaidTotalCents)} ready`,
      icon: Zap,
      primary: true,
      onClick: () => onNavigate('gig'),
    },
    {
      label: 'Send Global',
      sub: 'Instant · 0 gas',
      icon: Send,
      primary: false,
      onClick: () => onNavigate('vault'),
    },
    {
      label: 'Borrow / Earn',
      sub: 'Earn 10.4%',
      icon: TrendingUp,
      primary: false,
      onClick: () => onNavigate('credit'),
    },
    {
      label: 'Get +1 XP',
      sub: 'Vouch link',
      icon: UserPlus,
      primary: false,
      onClick: () => onNavigate('graph'),
    },
  ];

  const simplePillars = [
    {
      label: 'Skills & Degrees',
      score: breakdown.credentialPts,
      max: 2000,
      hint: `${state.credentials.length} verified · Take a 3-min check to boost`,
      color: '#38BDF8',
      actionLabel: 'Boost',
      onAction: onOpenKnowledgeCheck,
    },
    {
      label: 'Work & Gig Income',
      score: breakdown.cashflowSeniorityPts,
      max: 2500,
      hint: `${state.telemetry.tenureYears.toFixed(1)} yrs work history + live gig apps`,
      color: '#0052FF',
      actionLabel: 'Sync',
      onAction: () => onNavigate('gig'),
    },
    {
      label: 'On-Time Payments',
      score: breakdown.paymentHistoryPts,
      max: 2500,
      hint: `${state.telemetry.onTimePayments} of ${state.telemetry.totalPayments} payments on time`,
      color: '#22C55E',
      actionLabel: 'Loans',
      onAction: () => onNavigate('credit'),
    },
    {
      label: 'Backed Assets (Private)',
      score: breakdown.rwaCollateralPts,
      max: 1500,
      hint: `${state.rwaVaults.length} private assets linked (home, 401k, life policy)`,
      color: '#E5C07B',
      actionLabel: 'Add',
      onAction: () => onNavigate('credit'),
    },
    {
      label: 'Social Score & Vouches',
      score: Math.max(0, breakdown.socialReachPts + breakdown.peerModifier),
      max: 1500,
      hint: `${state.socialAccounts.filter((a) => a.connected).length}/${state.socialAccounts.length} social networks verified · ${breakdown.peerModifier >= 0 ? `+${breakdown.peerModifier}` : breakdown.peerModifier} XP vouches`,
      color: '#A78BFA',
      actionLabel: 'Manage',
      onAction: () => onNavigate('graph'),
    },
  ];

  return (
    <div className="space-y-8">
      {/* HERO SPLIT: Left = Metallic Halo Card + 4 Big Action Buttons | Right = Coinbase-Style XP Chart */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Column: Metallic Card + Iconic 4-Button Consumer Action Dock */}
        <div className="lg:col-span-5 flex flex-col justify-between gap-5">
          <HaloMetalCard state={state} breakdown={breakdown} />

          {/* 4 Iconic Quick Actions (Coinbase / Cash App Muscle Memory) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 xl:grid-cols-4 gap-3">
            {quickActions.map((act) => {
              const Icon = act.icon;
              return (
                <button
                  key={act.label}
                  type="button"
                  onClick={act.onClick}
                  className={`min-h-[82px] p-3 rounded-2xl border flex flex-col items-center justify-center text-center gap-1.5 transition-all duration-150 active:scale-[0.98] ${
                    act.primary
                      ? 'bg-[#0052FF] hover:bg-[#1964FF] border-[#0052FF] text-white'
                      : 'bg-[#0E1117] hover:bg-[#161B26] border-[#222938] text-[#F8FAFC]'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-xs font-semibold whitespace-nowrap">{act.label}</span>
                  <span
                    className={`text-[10px] whitespace-nowrap truncate max-w-full ${
                      act.primary ? 'text-white/80' : 'text-[#8B95A7]'
                    }`}
                  >
                    {act.sub}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Column: Coinbase-Style Live Trust Score (XP) Chart & Tier Milestone */}
        <div className="lg:col-span-7 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 sm:p-7 flex flex-col justify-between gap-5">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
            <div>
              <div className="text-xs font-medium text-[#8B95A7]">
                Your Halo Trust Score · Public to Lenders & Landlords
              </div>
              <div className="mt-1 flex items-baseline gap-3 flex-wrap">
                <span
                  data-testid="xp-score-readout"
                  className="font-display text-4xl sm:text-[46px] leading-none font-bold tracking-tight text-white tabular-nums-strict"
                >
                  {breakdown.finalXp.toLocaleString()}
                </span>
                <span className="text-sm font-mono text-[#8B95A7]">/ 10,000 XP</span>
                <span className="text-sm font-semibold text-[#22C55E] tabular-nums-strict">
                  +{series.delta.toLocaleString()} {series.label}
                </span>
              </div>
            </div>

            {/* Interactive Timeframe Tabs (Coinbase style) */}
            <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#05070B] border border-[#222938] self-start">
              {(['1W', '1M', '3M', '1Y'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setChartRange(r)}
                  className={`min-h-[32px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                    chartRange === r
                      ? 'bg-[#161B26] text-white'
                      : 'text-[#8B95A7] hover:text-white'
                  }`}
                >
                  {r}
                </button>
              ))}
            </div>
          </div>

          {/* Smooth Glowing Area Sparkline */}
          <div className="w-full pt-1">
            <svg
              viewBox={`0 0 ${svgW} ${svgH}`}
              role="img"
              aria-label={`Halo XP growth chart reaching ${breakdown.finalXp.toLocaleString()} XP`}
              className="w-full h-[156px] overflow-visible"
            >
              <defs>
                <linearGradient id="xp-area-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={strokeAccent} stopOpacity="0.34" />
                  <stop offset="100%" stopColor={strokeAccent} stopOpacity="0.0" />
                </linearGradient>
              </defs>
              <line
                x1="0"
                x2={svgW}
                y1={svgH - 22}
                y2={svgH - 22}
                stroke="#1B202C"
                strokeDasharray="3 5"
              />
              <path d={areaPath} fill="url(#xp-area-fill)" />
              <path
                d={linePath}
                fill="none"
                stroke={strokeAccent}
                strokeWidth="3.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle
                cx={coords[coords.length - 1].x}
                cy={coords[coords.length - 1].y}
                r="10"
                fill={strokeAccent}
                fillOpacity="0.18"
              />
              <circle
                cx={coords[coords.length - 1].x}
                cy={coords[coords.length - 1].y}
                r="5"
                fill={strokeAccent}
                stroke="#0E1117"
                strokeWidth="2.5"
              />
            </svg>
          </div>

          {/* Gold Tier Progress + Direct Boost Button */}
          <div className="pt-4 border-t border-[#222938] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex-1 space-y-2 min-w-0">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium text-[#F8FAFC] truncate">
                  {isGoldTier
                    ? 'Prime Gold Unlocked · $1,500 Cap'
                    : `${pointsToGold.toLocaleString()} XP to Prime Gold · $1,500 Cap`}
                </span>
                <span className="font-mono font-semibold text-[#E5C07B] tabular-nums-strict shrink-0">
                  {goldProgressPct}%
                </span>
              </div>
              <div className="h-2 w-full rounded-full bg-[#161B26] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-500"
                  style={{
                    width: `${goldProgressPct}%`,
                    backgroundColor: isGoldTier ? '#E5C07B' : '#0052FF',
                  }}
                />
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <button
                type="button"
                onClick={onOpenKnowledgeCheck}
                className="min-h-[42px] px-4 py-2 rounded-full bg-white hover:bg-white/90 text-[#05070B] text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <Award className="w-3.5 h-3.5" />
                Take 3-Min Quiz (+XP)
              </button>
              <button
                type="button"
                onClick={onOpenPublicCard}
                className="min-h-[42px] px-4 py-2 rounded-full bg-[#161B26] hover:bg-[#222938] border border-[#222938] text-xs font-medium text-white whitespace-nowrap transition-colors"
              >
                My Public Card
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* INSTANT $0 GIG CASHOUT SPOTLIGHT STRIP */}
      <section className="rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#22C55E]">
            <Zap className="w-4 h-4" />
            <span>$0.00 Instant Payout · No Waiting 5 Days</span>
          </div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-white">
            {batchAlreadyAdvanced
              ? 'Today’s gig earnings already sent to your bank at $0.00 fee'
              : `${formatUsd(unpaidTotalCents)} earned across your gig apps is ready now`}
          </h2>
          <p className="text-sm text-[#8B95A7]">
            DoorDash · Uber Eats · Amazon Flex · eBay · Fiverr — skip the $1.99 instant-cashout tax
            forever.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('gig')}
          className="min-h-[48px] px-6 py-3 rounded-full bg-[#0052FF] hover:bg-[#1964FF] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          {batchAlreadyAdvanced ? 'View Payout Receipt' : `Cash Out Free Now`}
          <ArrowUpRight className="w-4 h-4" />
        </button>
      </section>

      {/* BOTTOM 2-COLUMN SPLIT: What Drives Your Score + Live Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Simple, Human 5-Part Trust Score Breakdown */}
        <section className="lg:col-span-7 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                How Your Trust Score Is Built
              </h2>
              <p className="text-xs text-[#8B95A7] mt-0.5">
                Higher XP unlocks bigger $0 cashouts, cheaper loans, and instant approvals
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenKnowledgeCheck}
              className="text-xs font-semibold text-[#38BDF8] hover:text-white inline-flex items-center gap-1 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Boost XP
            </button>
          </div>

          <div className="divide-y divide-[#222938]">
            {simplePillars.map((row) => {
              const pct = Math.min(100, Math.round((row.score / row.max) * 100));
              return (
                <div key={row.label} className="py-4 first:pt-1 last:pb-0 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-white">{row.label}</div>
                      <div className="text-xs text-[#8B95A7] truncate">{row.hint}</div>
                    </div>
                    <div className="flex items-center gap-3 shrink-0">
                      <span className="font-mono text-sm font-semibold text-white tabular-nums-strict">
                        {row.score.toLocaleString()}
                        <span className="text-xs text-[#8B95A7]">/{row.max.toLocaleString()}</span>
                      </span>
                      <button
                        type="button"
                        onClick={row.onAction}
                        className="min-h-[34px] px-3 py-1 rounded-full bg-[#161B26] hover:bg-[#222938] text-xs font-medium text-white inline-flex items-center gap-0.5 transition-colors"
                      >
                        {row.actionLabel}
                        <ChevronRight className="w-3.5 h-3.5 text-[#8B95A7]" />
                      </button>
                    </div>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-[#161B26] overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-500"
                      style={{ width: `${pct}%`, backgroundColor: row.color }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Clean Consumer Recent Activity & Verified Perks */}
        <section className="lg:col-span-5 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-bold text-white">Recent Activity</h2>
            <p className="text-xs text-[#8B95A7] mt-0.5">
              Instant payouts, global transfers, and peer vouches
            </p>
          </div>

          <div className="divide-y divide-[#222938]">
            {state.advances.slice(0, 2).map((adv) => (
              <div key={adv.advanceId} className="py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-white truncate">
                    Instant Gig Cashout
                  </div>
                  <div className="text-xs text-[#8B95A7]">
                    {adv.railUsed === 'RTP' ? 'Arrived in ~8s' : 'Same-Day ACH'} · $0.00 fee
                  </div>
                </div>
                <span className="font-mono text-sm font-semibold text-[#22C55E] tabular-nums-strict shrink-0">
                  +{formatUsd(adv.amountCents)}
                </span>
              </div>
            ))}

            {state.fxHistory.slice(0, 2).map((tx) => (
              <div key={tx.transferId} className="py-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-sm font-medium text-white truncate">
                    Sent to {tx.recipientHandle}
                  </div>
                  <div className="text-xs text-[#8B95A7]">
                    Global FX · Settled in {tx.settlementMs}ms
                  </div>
                </div>
                <span className="font-mono text-sm font-semibold text-white tabular-nums-strict shrink-0">
                  {tx.receivedAmount.toLocaleString()} {tx.targetCurrency}
                </span>
              </div>
            ))}

            {state.peerEvents
              .filter((e) => e.delta === 1)
              .slice(0, 2)
              .map((ev) => (
                <div key={ev.eventId} className="py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-white truncate">
                      +1 Vouch from {ev.counterpartyHandle}
                    </div>
                    <div className="text-xs text-[#8B95A7] truncate">“{ev.statement}”</div>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#22C55E] shrink-0">
                    +{ev.effectiveXpDelta.toFixed(2)} XP
                  </span>
                </div>
              ))}
          </div>

          <div className="pt-3 border-t border-[#222938] flex items-center justify-between text-xs text-[#8B95A7]">
            <span className="inline-flex items-center gap-1.5 text-[#E5C07B]">
              <ShieldCheck className="w-4 h-4" />
              Post-Quantum Vault Active
            </span>
            <button
              type="button"
              onClick={() => onNavigate('blueprint')}
              className="text-white hover:text-[#38BDF8] font-medium"
            >
              How it works →
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
