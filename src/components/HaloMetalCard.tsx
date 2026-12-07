import React from 'react';
import { Eye, EyeOff, Wifi, ShieldCheck, Fingerprint } from 'lucide-react';
import type { HaloAppState, XpBreakdown } from '../types/halo';
import { formatUsd } from '../engine/haloEngine';
import {
  decryptVaultState,
  encryptVaultState,
  generateHybridVaultIdentity,
  type HiddenVaultPayload,
} from '../engine/pqcVault';

const LOGO_SRC = '/assets/aistudio/file_000000009e8481f5a3003d3d97be107d_34486df1.png';
const REVEAL_SECONDS = 15;

interface HaloMetalCardProps {
  state: HaloAppState;
  breakdown: XpBreakdown;
  onBalanceRevealed?: (payload: HiddenVaultPayload) => void;
}

export const HaloMetalCard: React.FC<HaloMetalCardProps> = ({
  state,
  breakdown,
  onBalanceRevealed,
}) => {
  const [revealed, setRevealed] = React.useState<HiddenVaultPayload | null>(null);
  const [isDecrypting, setIsDecrypting] = React.useState(false);
  const [secondsLeft, setSecondsLeft] = React.useState(0);
  const [logoError, setLogoError] = React.useState(false);

  const isGoldTier = breakdown.finalXp >= 8500;
  const pendingGigCents = state.gigStreams
    .filter((s) => s.connected)
    .reduce((sum, s) => sum + s.unpaidEarningsCents, 0);
  const rwaEquityCents = state.rwaVaults.reduce(
    (sum, v) => sum + Math.max(0, v.appraisedEquityCents - v.encumberedCents),
    0,
  );

  React.useEffect(() => {
    if (!revealed) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRevealed(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [revealed]);

  // Keep revealed figure fresh if user transfers or cashes out while card is unlocked
  React.useEffect(() => {
    if (revealed) {
      setRevealed((prev) =>
        prev
          ? {
              ...prev,
              availableBalanceCents: state.liquidBalanceCents,
              pendingGigEarningsCents: pendingGigCents,
              rwaEquityEstimateCents: rwaEquityCents,
            }
          : null,
      );
    }
  }, [state.liquidBalanceCents, pendingGigCents, rwaEquityCents]);

  const handleToggleReveal = async () => {
    if (revealed) {
      setRevealed(null);
      setSecondsLeft(0);
      return;
    }
    setIsDecrypting(true);
    try {
      const { publicBundle, secretBundle } = generateHybridVaultIdentity();
      const envelope = await encryptVaultState(
        {
          availableBalanceCents: state.liquidBalanceCents,
          pendingGigEarningsCents: pendingGigCents,
          rwaEquityEstimateCents: rwaEquityCents,
          updatedAtIso: new Date().toISOString(),
        },
        publicBundle,
      );
      const plaintext = await decryptVaultState(
        envelope,
        secretBundle,
        publicBundle.kemX25519Pub,
      );
      setRevealed(plaintext);
      setSecondsLeft(REVEAL_SECONDS);
      onBalanceRevealed?.(plaintext);
    } finally {
      setIsDecrypting(false);
    }
  };

  return (
    <div
      className={`relative rounded-[24px] border overflow-hidden transition-transform duration-300 ${
        isGoldTier
          ? 'halo-metal-card-gold border-[#E5C07B]/40'
          : 'halo-metal-card border-white/15'
      }`}
    >
      {/* Subtle 2px auto-lock timer bar along very top edge */}
      <div className="h-[2px] w-full bg-white/5">
        <div
          className="h-full bg-[#E5C07B] transition-all duration-1000 ease-linear"
          style={{
            width: revealed ? `${Math.round((secondsLeft / REVEAL_SECONDS) * 100)}%` : '0%',
          }}
        />
      </div>

      <div className="p-6 sm:p-7 flex flex-col justify-between min-h-[238px] gap-6">
        {/* Card Top Row: Gold HR Monogram + Contactless */}
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            {!logoError ? (
              <img
                src={LOGO_SRC}
                alt="Halo Reserve"
                referrerPolicy="no-referrer"
                onError={() => setLogoError(true)}
                className="w-11 h-11 object-contain drop-shadow-[0_2px_10px_rgba(229,192,123,0.35)]"
              />
            ) : (
              <span className="font-display font-bold text-xl text-[#E5C07B]">HR</span>
            )}
            <div>
              <div className="font-display text-sm font-semibold tracking-wide text-[#F8FAFC]">
                HALO RESERVE
              </div>
              <div className="text-[11px] text-[#E5C07B]">
                {isGoldTier ? 'Prime Gold Metal' : 'Quantum Private Card'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 text-[#8B95A7]">
            <ShieldCheck className="w-4 h-4 text-[#E5C07B]" aria-hidden="true" />
            <Wifi className="w-4 h-4 rotate-90" aria-hidden="true" />
          </div>
        </div>

        {/* Center: Hidden / Revealed Balance + Tap Button */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-[#8B95A7]">
              {revealed ? `Private Balance · Auto-locks in ${secondsLeft}s` : 'Private Balance · Hidden from everyone'}
            </span>
            <button
              type="button"
              onClick={handleToggleReveal}
              disabled={isDecrypting}
              className="min-h-[36px] px-3 py-1.5 rounded-full bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-medium text-white inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              {isDecrypting ? (
                <>
                  <Fingerprint className="w-3.5 h-3.5 text-[#E5C07B]" />
                  Unlocking...
                </>
              ) : revealed ? (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  Hide
                </>
              ) : (
                <>
                  <Eye className="w-3.5 h-3.5 text-[#E5C07B]" />
                  Tap to Reveal
                </>
              )}
            </button>
          </div>

          <div
            data-testid="card-balance-readout"
            className="font-display text-[36px] sm:text-[42px] leading-none font-bold tracking-tight text-white tabular-nums-strict"
          >
            {revealed ? formatUsd(revealed.availableBalanceCents) : '••••••••'}
          </div>
        </div>

        {/* Bottom Row: Handle + Public XP Standing */}
        <div className="flex items-end justify-between gap-4 pt-2 border-t border-white/10">
          <div>
            <div className="font-mono text-sm font-medium text-[#F8FAFC]">{state.handle}</div>
            <div className="text-[11px] text-[#8B95A7] mt-0.5">
              {revealed
                ? `+ ${formatUsd(revealed.rwaEquityEstimateCents)} private assets backed`
                : 'Quantum Shield active · Zero balance leaks'}
            </div>
          </div>

          <div className="text-right">
            <div className="text-[11px] text-[#8B95A7]">Public Trust Score</div>
            <div
              className={`font-display text-lg font-bold tabular-nums-strict ${
                isGoldTier ? 'text-[#E5C07B]' : 'text-[#38BDF8]'
              }`}
            >
              {breakdown.finalXp.toLocaleString()} XP
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
