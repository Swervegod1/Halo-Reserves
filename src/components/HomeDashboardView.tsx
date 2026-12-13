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
  const strokeAccent = isGoldTier ? '#E5C07B' : '#8BE6FA';

  const quickActions = [
    {
      label: 'Cash Out',
      icon: Zap,
      onClick: () => onNavigate('gig'),
    },
    {
      label: 'Send',
      icon: Send,
      onClick: () => onNavigate('vault'),
    },
    {
      label: 'Borrow',
      icon: TrendingUp,
      onClick: () => onNavigate('credit'),
    },
    {
      label: 'Vouch',
      icon: UserPlus,
      onClick: () => onNavigate('graph'),
    },
  ];

  const simplePillars = [
    {
      label: 'Skills & Degrees',
      score: breakdown.credentialPts,
      max: 2000,
      hint: `${state.credentials.length} verified · Take a 3-min check to boost`,
      actionLabel: 'Boost',
      onAction: onOpenKnowledgeCheck,
    },
    {
      label: 'Work & Gig Income',
      score: breakdown.cashflowSeniorityPts,
      max: 2500,
      hint: `${state.telemetry.tenureYears.toFixed(1)} yrs work history + live gig apps`,
      actionLabel: 'Sync',
      onAction: () => onNavigate('gig'),
    },
    {
      label: 'On-Time Payments',
      score: breakdown.paymentHistoryPts,
      max: 2500,
      hint: `${state.telemetry.onTimePayments} of ${state.telemetry.totalPayments} payments on time`,
      actionLabel: 'Loans',
      onAction: () => onNavigate('credit'),
    },
    {
      label: 'Private assets',
      score: breakdown.rwaCollateralPts,
      max: 1500,
      hint: `${state.rwaVaults.length} private assets linked (home, 401k, life policy)`,
      actionLabel: 'Add',
      onAction: () => onNavigate('credit'),
    },
    {
      label: 'Friends & Clients',
      score: Math.max(0, breakdown.socialReachPts + breakdown.peerModifier),
      max: 1500,
      hint: `Social reach + ${breakdown.peerModifier >= 0 ? `+${breakdown.peerModifier}` : breakdown.peerModifier} XP peer vouches`,
      actionLabel: 'Vouch',
      onAction: () => onNavigate('graph'),
    },
  ];

  const local = ['localhost', '127.0.0.1'].includes(window.location.hostname);
  const vouches = state.peerEvents.filter(e => e.delta === 1).slice(0, 2);
  const hasActivity = state.advances.length + state.fxHistory.length + vouches.length > 0;

  return (
    <div className="hr-home">
      <div className="hr-line hr-intro">
        <h2>{state.displayName.split(' ')[0]}’s account</h2>
        {local && <a href="http://127.0.0.1:4782/" target="_blank" rel="noopener noreferrer">
          Polarity <ArrowUpRight size={16}/>
        </a>}
      </div>
      <div className="hr-grid">
        <section aria-label="Private card">
          <HaloMetalCard state={state} breakdown={breakdown}/>
          <div className="hr-actions">
            {quickActions.map(({label,icon: Icon,onClick}) => (
              <button key={label} onClick={onClick}><Icon size={18}/>{label}</button>
            ))}
          </div>
        </section>
        <section className="hr-score">
          <div className="hr-line">
            <h3>Trust score</h3>
            <div className="hr-ranges" aria-label="Illustrative history range">
              {(['1W','1M','3M','1Y'] as const).map(range => (
                <button key={range} aria-pressed={range === chartRange}
                  onClick={() => setChartRange(range)}>{range}</button>
              ))}
            </div>
          </div>
          <div className="hr-total">{breakdown.finalXp.toLocaleString()} <small>/ 10,000 XP</small></div>
          <div className="hr-change"><TrendingUp size={15}/> +{series.delta.toLocaleString()} XP · {series.label}</div>
          <svg viewBox="0 0 536 148" className="hr-plot" preserveAspectRatio="none" role="img"
            aria-label={`Illustrative score history from ${series.points[0]} to ${breakdown.finalXp} XP`}>
            <defs>
              <linearGradient id="lineFill" x2="0" y2="1">
                <stop stopColor={strokeAccent} stopOpacity=".24"/>
                <stop offset="1" stopColor={strokeAccent} stopOpacity="0"/>
              </linearGradient>
            </defs>
            {[26,76,126].map(y=><path key={y} d={`M0 ${y}h536`} stroke="#33404c" strokeDasharray="3 6"/>)}
            <path d={areaPath} fill="url(#lineFill)"/>
            <path d={linePath} fill="none" stroke={strokeAccent} strokeWidth="2.4" strokeLinejoin="round" vectorEffect="non-scaling-stroke"/>
            <circle cx={svgW} cy={coords[coords.length-1].y} r="10" fill={strokeAccent} opacity=".16"/>
            <circle cx={svgW} cy={coords[coords.length-1].y} r="4" fill={strokeAccent}/>
          </svg>
          <div className="hr-line hr-meta"><span>Illustrative history</span>
            <span>{isGoldTier ? 'Prime Gold' : pointsToGold.toLocaleString()+' XP to Gold'}</span>
          </div>
          <div className="hr-line hr-rule">
            <button onClick={onOpenKnowledgeCheck}><Award size={16}/>Knowledge check</button>
            <button onClick={onOpenPublicCard}>Public card <ArrowUpRight size={15}/></button>
          </div>
        </section>
      </div>
      <section className="hr-payout">
        <div><small>Gig earnings</small>
          <strong>{batchAlreadyAdvanced ? 'Payout sent' : formatUsd(unpaidTotalCents)}</strong>
        </div>
        <span>{connectedStreams.length} connected platforms</span>
        <button onClick={() => onNavigate('gig')}>{batchAlreadyAdvanced ? 'View payouts' : 'Review earnings'} <ChevronRight size={16}/></button>
      </section>
      <div className="hr-grid">
        <section>
          <h3>Score breakdown</h3>
          {simplePillars.map(row => (
            <button key={row.label} className="hr-factor" onClick={row.onAction} title={row.hint}>
              <span>{row.label}</span>
              <meter min={0} max={row.max} value={row.score} aria-label={row.label}/>
              <span>{row.score.toLocaleString()}</span><ChevronRight size={15}/>
            </button>
          ))}
        </section>
        <section>
          <h3>Recent activity</h3>
          {!hasActivity && <p className="hr-empty">Your payouts, transfers and vouches will appear here.</p>}
          {state.advances.slice(0,2).map(a => (
            <div className="hr-entry" key={a.advanceId}><Zap size={17}/> Gig payout <span>+{formatUsd(a.amountCents)}</span></div>
          ))}
          {state.fxHistory.slice(0,2).map(tx => (
            <div className="hr-entry" key={tx.transferId}><Send size={17}/> To {tx.recipientHandle}
              <span>{tx.receivedAmount.toLocaleString()} {tx.targetCurrency}</span></div>
          ))}
          {vouches.map(e => (
            <div className="hr-entry" key={e.eventId} title={e.statement}><UserPlus size={17}/> {e.counterpartyHandle}
              <span>+{e.effectiveXpDelta.toFixed(2)} XP</span></div>
          ))}
          <button className="hr-model" onClick={()=>onNavigate('blueprint')}><ShieldCheck size={16}/>How Halo works <ArrowUpRight size={15}/></button>
        </section>
      </div>
    </div>
  );
};
