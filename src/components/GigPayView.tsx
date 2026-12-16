import React from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Link2,
  Zap,
} from 'lucide-react';
import type {
  HaloAppState,
  InstantAdvanceRecord,
  LegalAgreementRecord,
  XpBreakdown,
} from '../types/halo';
import { evaluateInstantAdvance, formatUsd } from '../engine/haloEngine';
import { createSignedLegalAgreement } from '../engine/complianceEngine';

interface GigPayViewProps {
  state: HaloAppState;
  breakdown: XpBreakdown;
  onToggleFboLock: () => void;
  onToggleRtpRail: () => void;
  onTogglePlatformConnection: (platformId: string) => void;
  onExecuteAdvance: (record: InstantAdvanceRecord) => void;
  onSettleAndSyncNextShift: () => void;
  onAddLegalAgreement: (agreement: LegalAgreementRecord) => void;
}

export const GigPayView: React.FC<GigPayViewProps> = ({
  state,
  breakdown,
  onToggleFboLock,
  onToggleRtpRail,
  onTogglePlatformConnection,
  onExecuteAdvance,
  onSettleAndSyncNextShift,
  onAddLegalAgreement,
}) => {
  const baselineEval = evaluateInstantAdvance({
    xpScore: breakdown.finalXp,
    fboPayDistributionLocked: state.fboPayDistributionLocked,
    gigStreams: state.gigStreams,
    existingAdvances: state.advances,
    requestedCents: 2000,
  });

  const maxEligibleCents = baselineEval.maxEligibleCents;
  const [requestedCents, setRequestedCents] = React.useState<number>(
    maxEligibleCents > 0 ? maxEligibleCents : 0,
  );
  const [slideProgress, setSlideProgress] = React.useState(0);
  const [latestReceipt, setLatestReceipt] = React.useState<InstantAdvanceRecord | null>(null);

  React.useEffect(() => {
    setRequestedCents((prev) => {
      if (maxEligibleCents <= 0) return 0;
      if (prev <= 0 || prev > maxEligibleCents) return maxEligibleCents;
      return prev;
    });
  }, [maxEligibleCents]);

  const liveDecision = evaluateInstantAdvance({
    xpScore: breakdown.finalXp,
    fboPayDistributionLocked: state.fboPayDistributionLocked,
    gigStreams: state.gigStreams,
    existingAdvances: state.advances,
    requestedCents,
  });

  const triggerDisbursement = () => {
    if (!liveDecision.approved || !liveDecision.activeBatchRef) return;
    const nowIso = new Date().toISOString();
    const record: InstantAdvanceRecord = {
      advanceId: `ADV-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      payoutBatchRef: liveDecision.activeBatchRef,
      amountCents: requestedCents,
      feeCents: 0,
      railUsed: state.rtpCapableBank ? 'RTP' : 'SAME_DAY_ACH',
      plaidTransferId: `pld_xfer_${Math.random().toString(16).slice(2, 12)}`,
      status: 'DISBURSED',
      xpAtDisbursement: breakdown.finalXp,
      createdAtIso: nowIso,
      repaymentDateIso:
        state.gigStreams.find((s) => s.connected)?.nextPlatformPayoutIso ?? '2026-12-08T14:00:00Z',
    };
    onExecuteAdvance(record);
    const ewaAgreement = createSignedLegalAgreement({
      category: 'EWA_NON_RECOURSE',
      title: `Non-Recourse Earned Wage Access Receipt (${record.advanceId})`,
      signerName: state.compliance.legalFullName,
      signerHandle: state.handle,
      jurisdictionState: state.compliance.residenceState,
      summary: `Disbursed ${formatUsd(record.amountCents)} at $0.00 fee (0% APR) via ${record.railUsed}. Strictly non-recourse.`,
      clauses: [
        `CFPB Earned Wage Access Safe Harbor: Disbursed ${formatUsd(record.amountCents)} | Mandatory Fee: $0.00 | APR: 0.00% | Rail: ${record.railUsed}.`,
        'Strictly Non-Recourse: Halo Reserve waives any right to pursue debt collection, credit bureau negative reporting, or legal suit if the linked gig platform batch falls short.',
        'Voluntary & Revocable: User may unlink direct deposit routing at any time with zero penalty.',
      ],
    });
    onAddLegalAgreement(ewaAgreement);
    setLatestReceipt(record);
    setSlideProgress(0);
  };

  const handleSliderChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = Number(e.target.value);
    setSlideProgress(val);
    if (val >= 96 && liveDecision.approved) {
      triggerDisbursement();
    }
  };

  const setPercentage = (pct: number) => {
    if (maxEligibleCents <= 0) return;
    const computed = Math.max(2000, Math.round((maxEligibleCents * pct) / 100) * 100);
    setRequestedCents(Math.min(maxEligibleCents, computed));
  };

  const platformBrandColor: Record<string, string> = {
    DoorDash: '#FF3008',
    'Uber Eats': '#06C167',
    'Amazon Flex': '#FF9900',
    eBay: '#3665F3',
    Fiverr: '#1DBF73',
    Grubhub: '#F63440',
  };

  return (
    <div className="space-y-8">
      {/* Top Row: Ready to Cash Out + Simple Direct-Deposit Toggle */}
      <section className="rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 sm:p-7 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-[#222938] pb-5">
          <div>
            <div className="text-xs font-medium text-[#22C55E]">
              Earned & Ready Across Your Apps · $0.00 Cashout Fee
            </div>
            <div className="mt-1 flex items-baseline gap-3">
              <span
                data-testid="gig-unpaid-total"
                className="font-display text-4xl sm:text-5xl font-bold tabular-nums-strict text-white"
              >
                {formatUsd(baselineEval.unpaidTotalCents)}
              </span>
              <span className="text-xs text-[#8B95A7]">
                Arrives in ~8 sec
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onToggleFboLock}
              className={`min-h-[42px] px-4 py-2 rounded-full border text-xs font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap ${
                state.fboPayDistributionLocked
                  ? 'bg-[#22C55E]/15 border-[#22C55E]/35 text-[#22C55E]'
                  : 'bg-[#F59E0B]/15 border-[#F59E0B]/35 text-[#F59E0B]'
              }`}
            >
              {state.fboPayDistributionLocked ? (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  Direct Deposit Linked · $0 Fee Active
                </>
              ) : (
                <>
                  <AlertTriangle className="w-4 h-4" />
                  Link Direct Deposit to Unlock $0 Fee
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onToggleRtpRail}
              className="min-h-[42px] px-4 py-2 rounded-full bg-[#161B26] hover:bg-[#222938] text-xs font-medium text-[#F8FAFC] transition-colors whitespace-nowrap"
            >
              Speed: {state.rtpCapableBank ? 'Instant (RTP/FedNow)' : 'Same-Day ACH'}
            </button>
          </div>
        </div>

        {/* Connected Gig & Marketplace Streams */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {state.gigStreams.map((stream) => (
            <div
              key={stream.id}
              className="p-4 rounded-2xl bg-[#05070B] border border-[#222938] flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-8 h-8 rounded-full flex items-center justify-center font-display text-xs font-bold text-white shrink-0"
                    style={{ backgroundColor: platformBrandColor[stream.platform] ?? '#0052FF' }}
                  >
                    {stream.platform.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-white truncate">
                      {stream.platform}
                    </div>
                    <div className="text-[11px] text-[#8B95A7] font-mono tabular-nums-strict">
                      {stream.rating.toFixed(2)}★ · {stream.completedUnits.toLocaleString()}{' '}
                      {stream.unitLabel}
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onTogglePlatformConnection(stream.id)}
                  className={`min-h-[32px] px-3 py-1 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 transition-colors shrink-0 ${
                    stream.connected
                      ? 'bg-[#22C55E]/15 text-[#22C55E]'
                      : 'bg-white text-[#05070B] hover:bg-white/90'
                  }`}
                >
                  <Link2 className="w-3 h-3" />
                  {stream.connected ? 'Linked' : 'Connect'}
                </button>
              </div>

              <div className="flex items-baseline justify-between pt-2 border-t border-[#1B202C]">
                <span className="text-xs text-[#8B95A7]">Ready now</span>
                <span className="font-mono text-base font-bold text-white tabular-nums-strict">
                  {stream.connected ? formatUsd(stream.unpaidEarningsCents) : '—'}
                </span>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Main Split: Cashout Slider & Big Blue CTA + Past Payouts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 sm:p-7 space-y-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Choose Cashout Amount
              </h3>
              <p className="text-xs text-[#8B95A7] mt-1">
                Your {breakdown.finalXp.toLocaleString()} XP score unlocks{' '}
                {Math.round(baselineEval.ltvRatio * 100)}% instant access (up to{' '}
                {formatUsd(baselineEval.tierCapCents)})
              </p>
            </div>
            <div className="text-right font-mono">
              <div className="text-xs text-[#8B95A7]">Available Now</div>
              <div className="text-lg font-bold text-[#38BDF8] tabular-nums-strict">
                {formatUsd(maxEligibleCents)}
              </div>
            </div>
          </div>

          {!state.fboPayDistributionLocked && (
            <div
              role="alert"
              className="p-4 rounded-2xl bg-[#F59E0B]/10 border border-[#F59E0B]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            >
              <div className="flex items-start gap-2.5 text-xs text-[#F59E0B]">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Switch your gig direct deposit to Halo Reserve so payouts settle automatically and
                  your instant cashouts stay $0.00 forever.
                </span>
              </div>
              <button
                type="button"
                onClick={onToggleFboLock}
                className="min-h-[40px] px-4 py-2 rounded-full bg-[#F59E0B] text-[#05070B] text-xs font-bold whitespace-nowrap shrink-0"
              >
                Link Direct Deposit
              </button>
            </div>
          )}

          {liveDecision.declineReason === 'BATCH_ALREADY_ADVANCED' && (
            <div
              role="status"
              className="p-4 rounded-2xl bg-[#22C55E]/10 border border-[#22C55E]/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#22C55E]"
            >
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  You already cashed out this shift batch for $0.00! Settle this batch to simulate
                  platform deposit and unlock your next shift earnings.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onSettleAndSyncNextShift();
                  setLatestReceipt(null);
                }}
                className="min-h-[38px] px-4 py-1.5 rounded-full bg-[#22C55E] text-[#05070B] font-bold whitespace-nowrap shrink-0"
              >
                Settle Batch & Sync Next Shift
              </button>
            </div>
          )}

          {/* Amount Slider + Quick Chips */}
          <div className="space-y-4">
            <div className="flex items-baseline justify-between">
              <label htmlFor="advance-amount-range" className="text-xs text-[#8B95A7]">
                Amount to send to your bank
              </label>
              <span className="font-display text-4xl font-bold tabular-nums-strict text-white">
                {formatUsd(requestedCents)}
              </span>
            </div>

            <input
              id="advance-amount-range"
              type="range"
              min={maxEligibleCents >= 2000 ? 2000 : 0}
              max={Math.max(2000, maxEligibleCents)}
              step={100}
              disabled={!liveDecision.approved && maxEligibleCents === 0}
              value={requestedCents}
              onChange={(e) => setRequestedCents(Number(e.target.value))}
              className="w-full accent-[#0052FF] cursor-pointer"
            />

            <div className="grid grid-cols-3 gap-2">
              {[
                { label: '25%', pct: 0.25 },
                { label: '50%', pct: 0.5 },
                { label: 'Max Free', pct: 1.0 },
              ].map((btn) => (
                <button
                  key={btn.label}
                  type="button"
                  disabled={maxEligibleCents < 2000}
                  onClick={() => setPercentage(btn.pct)}
                  className="min-h-[40px] rounded-full bg-[#161B26] hover:bg-[#222938] disabled:opacity-40 text-xs font-semibold text-white transition-colors"
                >
                  {btn.label}
                </button>
              ))}
            </div>
          </div>

          {/* 3-Row Fee Transparency Ledger */}
          <div className="rounded-2xl bg-[#05070B] border border-[#222938] divide-y divide-[#1B202C] text-sm">
            <div className="px-4 py-3 flex items-center justify-between">
              <span className="text-[#8B95A7]">You Receive</span>
              <span className="font-mono font-bold text-white tabular-nums-strict">
                {formatUsd(requestedCents)}
              </span>
            </div>
            <div className="px-4 py-3 flex items-center justify-between">
              <span className="text-[#8B95A7]">Instant Cashout Fee</span>
              <div className="flex items-center gap-2 font-mono tabular-nums-strict">
                <span className="text-xs text-[#8B95A7] line-through">$1.99</span>
                <span className="font-bold text-[#22C55E]">$0.00</span>
              </div>
            </div>
            <div className="px-4 py-3 flex items-center justify-between">
              <span className="text-[#8B95A7]">Destination ({state.destinationBankLabel})</span>
              <span
                className={`text-xs font-semibold ${
                  state.rtpCapableBank ? 'text-[#22C55E]' : 'text-[#F59E0B]'
                }`}
              >
                {state.rtpCapableBank ? 'Instant (~8 sec)' : 'Same-Day ACH'}
              </span>
            </div>
            <div className="px-4 py-3 flex items-center justify-between">
              <span className="text-[#8B95A7]">Legal Structure (CFPB EWA)</span>
              <span className="text-xs font-semibold text-[#38BDF8]">
                0% APR · Strictly Non-Recourse
              </span>
            </div>
          </div>

          {/* Intentional Friction Control: Slide-to-Confirm + Big Coinbase Blue Button */}
          <div className="space-y-3 pt-1">
            <div className="relative rounded-2xl bg-[#05070B] border border-[#222938] p-2.5">
              <label htmlFor="slide-to-send-track" className="sr-only">
                Slide to send {formatUsd(requestedCents)} instantly
              </label>
              <div className="flex items-center justify-between px-2 py-1 text-xs text-[#8B95A7]">
                <span>Slide right to cash out instantly</span>
                <span className="font-mono text-[#38BDF8] tabular-nums-strict">
                  {slideProgress}%
                </span>
              </div>
              <input
                id="slide-to-send-track"
                type="range"
                min={0}
                max={100}
                value={slideProgress}
                disabled={!liveDecision.approved}
                onChange={handleSliderChange}
                className="w-full h-8 accent-[#22C55E] cursor-grab disabled:opacity-40"
              />
            </div>

            <button
              type="button"
              disabled={!liveDecision.approved}
              onClick={triggerDisbursement}
              className="w-full min-h-[52px] px-5 py-3 rounded-full bg-[#0052FF] hover:bg-[#1964FF] disabled:opacity-40 disabled:cursor-not-allowed text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <Zap className="w-4 h-4" />
              {liveDecision.declineReason === 'BATCH_ALREADY_ADVANCED'
                ? 'Already Cashed Out · Settling Automatically'
                : !state.fboPayDistributionLocked
                  ? 'Link Direct Deposit to Unlock $0 Cashout'
                  : `Cash Out ${formatUsd(requestedCents)} Free Now`}
              {liveDecision.approved && <ArrowRight className="w-4 h-4" />}
            </button>
          </div>
        </section>

        {/* Settlement Receipt & Advance Ledger */}
        <section className="lg:col-span-5 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-5">
          <div>
            <h3 className="font-display text-base font-bold text-white">
              Recent Instant Payouts
            </h3>
            <p className="text-xs text-[#8B95A7] mt-1">
              Auto-repaid when your gig apps deposit—zero late fees, zero interest
            </p>
          </div>

          {latestReceipt && (
            <div
              data-testid="advance-settlement-receipt"
              className="p-4 rounded-xl bg-[#4ADE80]/10 border border-[#4ADE80]/30 space-y-2"
            >
              <div className="flex items-center gap-2 text-sm font-semibold text-[#4ADE80]">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                Instant Advance Disbursed
              </div>
              <div className="text-xs text-[#F4F6FA] font-mono tabular-nums-strict">
                {formatUsd(latestReceipt.amountCents)} · Fee $0.00 · {latestReceipt.railUsed}
              </div>
              <div className="text-[11px] text-[#9AA4B2] font-mono">
                Transfer ID: {latestReceipt.plaidTransferId}
              </div>
            </div>
          )}

          <div className="divide-y divide-[#262E3D] border-t border-[#262E3D]">
            {state.advances.map((adv) => (
              <div key={adv.advanceId} className="py-3.5 space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-mono font-semibold text-[#F4F6FA] tabular-nums-strict">
                    {formatUsd(adv.amountCents)}
                  </span>
                  <span
                    className={`text-xs font-medium ${
                      adv.status === 'DISBURSED' ? 'text-[#7DD3FC]' : 'text-[#4ADE80]'
                    }`}
                  >
                    {adv.status === 'DISBURSED' ? 'Active · Auto-Settles' : 'Settled'}
                  </span>
                </div>
                <div className="text-xs text-[#9AA4B2] font-mono">
                  {adv.plaidTransferId} · {adv.railUsed} · Fee $0.00
                </div>
                <div className="text-[11px] text-[#9AA4B2]">
                  Batch {adv.payoutBatchRef} · XP at origination{' '}
                  {adv.xpAtDisbursement.toLocaleString()}
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
