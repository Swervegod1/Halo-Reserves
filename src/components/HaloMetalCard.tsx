import React from 'react';
import { Eye, EyeOff, Wifi, Fingerprint } from 'lucide-react';
import type { HaloAppState, XpBreakdown } from '../types/halo';
import { formatUsd } from '../engine/haloEngine';
import {
  decryptVaultState,
  encryptVaultState,
  generateHybridVaultIdentity,
  type HiddenVaultPayload,
} from '../engine/pqcVault';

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
      <svg className="hr-engraving" viewBox="0 0 500 300" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
        <defs>
          <linearGradient id="alloy" x1="0" y1="0" x2="1" y2="1">
            <stop stopColor="#3d6183"/><stop offset=".28" stopColor="#e4ffff"/>
            <stop offset=".45" stopColor="#547999"/><stop offset=".65" stopColor={isGoldTier ? '#ffd792' : '#71eaff'}/>
            <stop offset=".89" stopColor="#eefcff"/><stop offset="1" stopColor="#52759d"/>
          </linearGradient>
        </defs>
        <g transform="translate(401 136) rotate(-36)" fill="none" stroke="url(#alloy)" strokeWidth=".8">
          {Array.from({length: 104}, (_, i) => {
            const t = i / 103
            return <ellipse key={i} rx={116 + 53*t} ry={55 + 42*t}
              transform={`rotate(${t*47 - 24}) translate(${23*Math.sin(5*t)} ${20*Math.cos(5*t)})`} />
          })}
        </g>
      </svg>
      <div className="hr-lock" style={{width: revealed ? `${100 * secondsLeft / REVEAL_SECONDS}%` : '0%'}}/>
      <div className="hr-face">
        <div className="hr-line">
          <div className="hr-brand"><i aria-hidden="true"/>HALO RESERVE</div>
          <Wifi size={21} className="rotate-90" aria-hidden="true"/>
        </div>
        <div>
          <button type="button" onClick={handleToggleReveal} disabled={isDecrypting}
            aria-label={revealed ? 'Hide private balance' : 'Reveal private balance'} className="hr-reveal">
            {isDecrypting ? <Fingerprint size={17}/> : revealed ? <EyeOff size={17}/> : <Eye size={17}/>}
            {isDecrypting ? 'Unlocking…' : revealed ? `Hide balance · ${secondsLeft}s` : 'Reveal balance'}
          </button>
          <div className="hr-balance" data-testid="card-balance-readout">
            {revealed ? formatUsd(revealed.availableBalanceCents) : '••••  ••••'}
          </div>
          {revealed && <small>{formatUsd(revealed.rwaEquityEstimateCents)} in private assets</small>}
        </div>
        <div className="hr-line hr-signature">
          <span>{state.handle}</span><span>{isGoldTier ? 'PRIME GOLD' : 'OBSIDIAN'}</span>
        </div>
      </div>
    </div>
  );
};
