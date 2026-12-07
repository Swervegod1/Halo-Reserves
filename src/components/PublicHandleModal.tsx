import React from 'react';
import { ShieldCheck, X, Copy, Check, Lock } from 'lucide-react';
import type { HaloAppState, XpBreakdown } from '../types/halo';
import { HaloXpRing } from './HaloXpRing';

interface PublicHandleModalProps {
  open: boolean;
  onClose: () => void;
  state: HaloAppState;
  breakdown: XpBreakdown;
}

export const PublicHandleModal: React.FC<PublicHandleModalProps> = ({
  open,
  onClose,
  state,
  breakdown,
}) => {
  const [copied, setCopied] = React.useState(false);

  if (!open) return null;

  const publicUrl = `https://haloreserve.app/${state.handle}`;
  const positiveVouches = state.peerEvents.filter(
    (e) => e.direction === 'RECEIVED' && e.delta === 1 && e.arbitrationStatus === 'VERIFIED',
  );

  const handleCopy = () => {
    navigator.clipboard?.writeText(publicUrl).catch(() => undefined);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="public-handle-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4"
    >
      <div className="w-full max-w-lg rounded-[28px] bg-[#0E1117] border border-[#222938] overflow-hidden shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#1B202C]">
          <div>
            <h2 id="public-handle-modal-title" className="font-display text-lg font-bold text-white">
              Your Public Trust Card
            </h2>
            <p className="text-xs text-[#8B95A7] mt-0.5">
              What landlords, lenders, and friends see—zero balances ever shown
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close public profile preview"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full text-[#8B95A7] hover:text-white hover:bg-[#161B26] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-6 max-h-[75vh] overflow-y-auto">
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <HaloXpRing breakdown={breakdown} size={172} weeklyDelta={35} />
            <div className="flex-1 text-center sm:text-left space-y-2">
              <div className="font-mono text-lg font-bold text-white">{state.handle}</div>
              <div className="text-sm text-[#8B95A7]">{state.displayName}</div>
              <div className="text-xs text-[#8B95A7] leading-relaxed">
                {Math.round(
                  (state.telemetry.onTimePayments / Math.max(1, state.telemetry.totalPayments)) *
                    1000,
                ) / 10}
                % On-Time · {state.telemetry.tenureYears.toFixed(1)}-Yr Job History · Verified
                Income · {Math.round(breakdown.rwaEquityRatio * 100)}% Asset Backed
              </div>
              <div className="pt-2 flex items-center justify-center sm:justify-start gap-2 text-xs text-[#3B82F6]">
                <Lock className="w-3.5 h-3.5 shrink-0" />
                <span>Cash balances and net worth strictly hidden</span>
              </div>
            </div>
          </div>

          {/* Explicit Zero-Balance Guarantee Row */}
          <div className="flex items-center justify-between py-3.5 px-4 rounded-2xl bg-[#05070B] border border-[#222938]">
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-[#22C55E] shrink-0" />
              <span className="text-xs font-medium text-white">Cash & Net Worth</span>
            </div>
            <span className="font-mono text-xs text-[#8B95A7] tracking-widest">
              HIDDEN · PRIVATE ONLY
            </span>
          </div>

          {/* Public Signed Testimonials */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs text-[#8B95A7]">
              <span>Verified +1 XP Vouches ({positiveVouches.length})</span>
              <span className="font-mono">Quantum-Signed</span>
            </div>
            <div className="divide-y divide-[#1B202C] border-t border-b border-[#1B202C]">
              {positiveVouches.slice(0, 3).map((v) => (
                <div key={v.eventId} className="py-3 space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-mono font-semibold text-white">
                      {v.counterpartyHandle}{' '}
                      <span className="text-[#8B95A7] font-normal">
                        · {v.counterpartyXp.toLocaleString()} XP
                      </span>
                    </span>
                    <span className="text-[#22C55E] font-mono font-semibold tabular-nums-strict">
                      +{v.effectiveXpDelta.toFixed(2)} XP
                    </span>
                  </div>
                  <p className="text-xs text-[#8B95A7] leading-relaxed">“{v.statement}”</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between gap-3 px-6 py-4 border-t border-[#1B202C] bg-[#05070B]">
          <span className="font-mono text-xs text-[#8B95A7] truncate">{publicUrl}</span>
          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[42px] px-5 py-2 rounded-full bg-[#0052FF] hover:bg-[#1A66FF] text-xs font-bold text-white inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Link Copied' : 'Copy Public Card Link'}
          </button>
        </div>
      </div>
    </div>
  );
};
