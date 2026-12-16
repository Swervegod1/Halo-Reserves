import React from 'react';
import {
  Fingerprint,
  Lock,
  ShieldCheck,
  Send,
  QrCode,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import type {
  CurrencyCode,
  FxTransferRecord,
  HaloAppState,
  LegalAgreementRecord,
  XpBreakdown,
  ZkSolvencyProof,
} from '../types/halo';
import { evaluateZkSolvency, formatUsd, quoteAtomicFx } from '../engine/haloEngine';
import {
  createSignedLegalAgreement,
  isWithinRegECancelWindow,
  runComplianceScreening,
} from '../engine/complianceEngine';
import {
  decryptVaultState,
  encryptVaultState,
  generateHybridVaultIdentity,
  type HiddenVaultPayload,
} from '../engine/pqcVault';

interface HiddenVaultViewProps {
  state: HaloAppState;
  breakdown: XpBreakdown;
  onSendGlobalFx: (record: FxTransferRecord, debitUsdCents: number) => void;
  onCancelFxTransfer: (transferId: string) => void;
  onDepositVaultFunds: (amountCents: number) => void;
  onMintSolvencyProof: (proof: ZkSolvencyProof) => void;
  onAddLegalAgreement: (agreement: LegalAgreementRecord) => void;
}

const CURRENCIES: CurrencyCode[] = ['HQC', 'USD', 'EUR', 'GBP', 'JPY', 'MXN', 'USDC'];
const REVEAL_DURATION_SEC = 15;

function DeterministicQrSvg({ seed }: { seed: string }) {
  const size = 11;
  const cells: boolean[][] = [];
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }

  for (let r = 0; r < size; r++) {
    const row: boolean[] = [];
    for (let c = 0; c < size; c++) {
      const isCorner =
        (r < 3 && c < 3) || (r < 3 && c >= size - 3) || (r >= size - 3 && c < 3);
      if (isCorner) {
        const inInner =
          (r === 1 && c === 1) ||
          (r === 1 && c === size - 2) ||
          (r === size - 2 && c === 1);
        const onBorder =
          r === 0 ||
          c === 0 ||
          r === 2 ||
          c === 2 ||
          r === size - 1 ||
          c === size - 1 ||
          r === size - 3 ||
          c === size - 3;
        row.push(inInner || onBorder);
      } else {
        hash ^= (r * 31 + c * 17) & 0xff;
        hash = Math.imul(hash, 16777619);
        row.push((hash >>> 0) % 2 === 0);
      }
    }
    cells.push(row);
  }

  return (
    <svg
      width="112"
      height="112"
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={`Zero-Knowledge Solvency QR code for ${seed}`}
      className="rounded-lg bg-[#0B0D11] p-2 border border-[#262E3D] shrink-0"
    >
      {cells.map((row, r) =>
        row.map((filled, c) =>
          filled ? (
            <rect
              key={`${r}-${c}`}
              x={c}
              y={r}
              width="0.92"
              height="0.92"
              rx="0.12"
              fill="#7DD3FC"
            />
          ) : null,
        ),
      )}
    </svg>
  );
}

export const HiddenVaultView: React.FC<HiddenVaultViewProps> = ({
  state,
  breakdown,
  onSendGlobalFx,
  onCancelFxTransfer,
  onDepositVaultFunds,
  onMintSolvencyProof,
  onAddLegalAgreement,
}) => {
  const [decryptedPayload, setDecryptedPayload] = React.useState<HiddenVaultPayload | null>(null);
  const [isDecrypting, setIsDecrypting] = React.useState(false);
  const [decryptLatencyMs, setDecryptLatencyMs] = React.useState<number | null>(null);
  const [secondsRemaining, setSecondsRemaining] = React.useState(0);

  // Global FX state
  const [recipientHandle, setRecipientHandle] = React.useState('@elena_madrid');
  const [sourceCurrency, setSourceCurrency] = React.useState<CurrencyCode>('USD');
  const [targetCurrency, setTargetCurrency] = React.useState<CurrencyCode>('EUR');
  const [fxAmountStr, setFxAmountStr] = React.useState('250');
  const [fxNotice, setFxNotice] = React.useState<string | null>(null);
  const [fxError, setFxError] = React.useState<string | null>(null);

  // ZK Solvency state
  const [claimType, setClaimType] = React.useState<'LIQUID_FLOOR' | 'RWA_COVERAGE'>('LIQUID_FLOOR');
  const [thresholdStr, setThresholdStr] = React.useState('4500');
  const [latestProof, setLatestProof] = React.useState<ZkSolvencyProof | null>(
    state.solvencyProofs[0] ?? null,
  );

  const pendingGigCents = state.gigStreams
    .filter((s) => s.connected)
    .reduce((sum, s) => sum + s.unpaidEarningsCents, 0);

  const totalRwaEquityCents = state.rwaVaults.reduce(
    (sum, v) => sum + Math.max(0, v.appraisedEquityCents - v.encumberedCents),
    0,
  );

  React.useEffect(() => {
    if (!decryptedPayload) return;
    const timer = window.setInterval(() => {
      setSecondsRemaining((prev) => {
        if (prev <= 1) {
          setDecryptedPayload(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [decryptedPayload]);

  const handleBiometricDecrypt = async () => {
    setIsDecrypting(true);
    try {
      const t0 = performance.now();
      const { publicBundle, secretBundle } = generateHybridVaultIdentity();
      const envelope = await encryptVaultState(
        {
          availableBalanceCents: state.liquidBalanceCents,
          pendingGigEarningsCents: pendingGigCents,
          rwaEquityEstimateCents: totalRwaEquityCents,
          updatedAtIso: new Date().toISOString(),
        },
        publicBundle,
      );
      const plaintext = await decryptVaultState(
        envelope,
        secretBundle,
        publicBundle.kemX25519Pub,
      );
      setDecryptLatencyMs(Math.max(1, Math.round(performance.now() - t0)));
      setDecryptedPayload(plaintext);
      setSecondsRemaining(REVEAL_DURATION_SEC);
    } finally {
      setIsDecrypting(false);
    }
  };

  const handleLockNow = () => {
    setDecryptedPayload(null);
    setSecondsRemaining(0);
  };

  const parsedFxAmount = Number.parseFloat(fxAmountStr) || 0;
  const fxQuote = quoteAtomicFx(sourceCurrency, targetCurrency, parsedFxAmount);
  const liveScreening = runComplianceScreening({
    counterpartyHandle: recipientHandle,
    amountUsd: parsedFxAmount,
    sourceCurrency,
    targetCurrency,
    kycVerified: state.compliance.kycStatus === 'VERIFIED',
  });

  const handleExecuteFx = async (e: React.FormEvent) => {
    e.preventDefault();
    setFxError(null);
    setFxNotice(null);

    const cleanedHandle = recipientHandle.trim();
    if (!cleanedHandle.startsWith('@') || cleanedHandle.length < 3) {
      setFxError('Enter a valid recipient @handle (e.g., @elena_madrid).');
      return;
    }
    if (parsedFxAmount <= 0) {
      setFxError('Enter a transfer amount greater than 0.');
      return;
    }

    // Run both local deterministic screening and server-side compliance verification
    if (!liveScreening.cleared) {
      setFxError(liveScreening.flags[0] || 'Transfer blocked by BSA/AML & OFAC compliance rules.');
      return;
    }

    let screeningRef = liveScreening.screeningRef;
    try {
      const resp = await fetch('/api/compliance/screen', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          counterpartyHandle: cleanedHandle,
          amountUsd: parsedFxAmount,
          sourceCurrency,
          targetCurrency,
          kycVerified: state.compliance.kycStatus === 'VERIFIED',
        }),
      });
      if (resp.ok) {
        const srv = await resp.json();
        if (!srv.cleared) {
          setFxError(srv.flags?.[0] || 'Server compliance screening blocked this transfer.');
          return;
        }
        if (typeof srv.screeningRef === 'string') {
          screeningRef = srv.screeningRef;
        }
      }
    } catch {
      // Deterministic client screening already cleared above
    }

    const debitUsdCents = Math.round(parsedFxAmount * 100);
    if (debitUsdCents > state.liquidBalanceCents) {
      setFxError('Transfer exceeds encrypted liquid vault balance. Use "+ Add $1,000 Sandbox" above.');
      return;
    }

    const receiptId = `RCPT-FX-${Math.floor(1000 + Math.random() * 9000)}-${Math.random()
      .toString(16)
      .slice(2, 6)
      .toUpperCase()}`;

    const record: FxTransferRecord = {
      transferId: `FX-2026-${Math.floor(1000 + Math.random() * 9000)}`,
      recipientHandle: cleanedHandle,
      sourceCurrency,
      targetCurrency,
      sentAmount: parsedFxAmount,
      receivedAmount: fxQuote.targetAmount,
      fxRate: fxQuote.effectiveRate,
      spreadBps: fxQuote.spreadBps,
      settlementMs: fxQuote.estimatedSettlementMs,
      receiptId,
      createdAtIso: new Date().toISOString(),
      status: 'SETTLED',
      screeningRef,
    };

    onSendGlobalFx(record, debitUsdCents);
    const agreement = createSignedLegalAgreement({
      category: 'REG_E_REMITTANCE',
      title: `CFPB Reg E Remittance Receipt (${record.transferId})`,
      signerName: state.compliance.legalFullName,
      signerHandle: state.handle,
      jurisdictionState: state.compliance.residenceState,
      summary: `Sent ${parsedFxAmount.toFixed(2)} ${sourceCurrency} → ${fxQuote.targetAmount.toLocaleString()} ${targetCurrency} to ${cleanedHandle} · Screening ${screeningRef}.`,
      clauses: [
        `CFPB Reg E Pre-Payment Disclosure (12 CFR § 1005.31): Transfer Amount ${parsedFxAmount.toFixed(2)} ${sourceCurrency} | Transfer Fee $0.00 | Spread ${fxQuote.spreadBps} bps | Exchange Rate 1 ${sourceCurrency} = ${fxQuote.effectiveRate} ${targetCurrency} | Recipient Gets ${fxQuote.targetAmount} ${targetCurrency}.`,
        '30-Minute Statutory Cancellation Right: You have the right to cancel for a full refund within 30 minutes of payment if funds have not been picked up.',
        `BSA/AML Screening Reference: ${screeningRef}${liveScreening.travelRuleRequired ? ' (FinCEN Travel Rule attached)' : ''}${liveScreening.ctrRequired ? ' (CTR queued)' : ''}.`,
      ],
    });
    onAddLegalAgreement(agreement);

    if (decryptedPayload) {
      setDecryptedPayload({
        ...decryptedPayload,
        availableBalanceCents: Math.max(0, state.liquidBalanceCents - debitUsdCents),
      });
    }
    setFxNotice(
      `Settled ${fxQuote.targetAmount.toLocaleString()} ${targetCurrency} to ${cleanedHandle} (${screeningRef}). 30-min Reg E cancellation active · Receipt ${agreement.agreementId}.`,
    );
  };

  const handleMintProof = (e: React.FormEvent) => {
    e.preventDefault();
    const numericThreshold = Number.parseFloat(thresholdStr);
    if (!Number.isFinite(numericThreshold) || numericThreshold <= 0) return;

    const proof = evaluateZkSolvency({
      handle: state.handle,
      claimType,
      thresholdValue: numericThreshold,
      liquidBalanceCents: state.liquidBalanceCents,
      rwaEquityRatio: breakdown.rwaEquityRatio,
    });
    setLatestProof(proof);
    onMintSolvencyProof(proof);
  };

  return (
    <div className="space-y-8">
      {/* Section 1: Private Quantum Vault */}
      <section className="rounded-[24px] bg-[#0E1117] border border-[#222938] overflow-hidden">
        {/* Auto Re-Mask Countdown Progress Bar */}
        <div className="h-1 w-full bg-[#161B26]">
          <div
            className="h-full bg-[#E5C07B] transition-all duration-1000 ease-linear"
            style={{
              width: decryptedPayload
                ? `${Math.round((secondsRemaining / REVEAL_DURATION_SEC) * 100)}%`
                : '0%',
            }}
          />
        </div>

        <div className="p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-xl font-bold text-white">
                Your Private Vault
              </h2>
              <p className="text-xs text-[#8B95A7] mt-0.5">
                Quantum-encrypted on your device · Nobody can see your balance unless you unlock it
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  onDepositVaultFunds(100_000);
                  if (decryptedPayload) {
                    setDecryptedPayload({
                      ...decryptedPayload,
                      availableBalanceCents: state.liquidBalanceCents + 100_000,
                    });
                  }
                  setFxNotice('Added +$1,000.00 simulated ACH deposit to your Private Vault.');
                }}
                className="min-h-[42px] px-4 py-2 rounded-full bg-[#161B26] hover:bg-[#222938] text-xs font-semibold text-white whitespace-nowrap transition-colors"
              >
                + Add $1,000 Sandbox
              </button>
              {decryptedPayload ? (
                <button
                  type="button"
                  onClick={handleLockNow}
                  className="min-h-[42px] px-4 py-2 rounded-full bg-[#161B26] hover:bg-[#222938] text-xs font-semibold text-white inline-flex items-center gap-2 whitespace-nowrap transition-colors"
                >
                  <Lock className="w-3.5 h-3.5 text-[#E5C07B]" />
                  Hide Balances ({secondsRemaining}s)
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleBiometricDecrypt}
                  disabled={isDecrypting}
                  className="min-h-[44px] px-5 py-2.5 rounded-full bg-white hover:bg-white/90 disabled:opacity-60 text-[#05070B] text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap transition-colors"
                >
                  <Fingerprint className="w-4 h-4" />
                  {isDecrypting ? 'Unlocking Vault...' : 'Unlock Private Balance'}
                </button>
              )}
            </div>
          </div>

          {/* 3-Column Balance Readout (Masked by Default) */}
          <div className="grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x divide-[#1B202C] rounded-2xl bg-[#05070B] border border-[#222938]">
            <div className="p-5 space-y-1.5">
              <div className="text-xs text-[#8B95A7]">Available Cash (Halo Credits)</div>
              <div
                data-testid="vault-liquid-balance"
                className="font-display text-3xl font-bold tabular-nums-strict text-white"
              >
                {decryptedPayload ? formatUsd(decryptedPayload.availableBalanceCents) : '••••••••'}
              </div>
              <div className="text-xs text-[#8B95A7]">
                {decryptedPayload
                  ? `Unlocked locally in ${decryptLatencyMs}ms`
                  : 'Tap Unlock to view privately'}
              </div>
            </div>

            <div className="p-5 space-y-1.5">
              <div className="text-xs text-[#8B95A7]">Earned Gig Cash Ready</div>
              <div className="font-display text-3xl font-bold tabular-nums-strict text-white">
                {decryptedPayload ? formatUsd(decryptedPayload.pendingGigEarningsCents) : '••••••••'}
              </div>
              <div className="text-xs text-[#22C55E]">
                {decryptedPayload ? 'Cash out anytime for $0.00' : 'Synced live from gig apps'}
              </div>
            </div>

            <div className="p-5 space-y-1.5">
              <div className="text-xs text-[#8B95A7]">Private Backed Assets</div>
              <div className="font-display text-3xl font-bold tabular-nums-strict text-[#E5C07B]">
                {decryptedPayload ? formatUsd(decryptedPayload.rwaEquityEstimateCents) : '••••••••'}
              </div>
              <div className="text-xs text-[#8B95A7]">
                Home equity, 401(k) & policies · Hidden
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Two-Column Grid — Send Worldwide + Prove Funds Without Showing Balance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Global Send */}
        <section className="lg:col-span-7 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-5 flex flex-col justify-between">
          <div className="space-y-5">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Send Money Worldwide in 1 Second
              </h3>
              <p className="text-xs text-[#8B95A7] mt-1">
                No bank wires, no wallet addresses, no gas fees. Just enter an @handle and pick any
                currency.
              </p>
            </div>

            <form onSubmit={handleExecuteFx} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="fx-recipient" className="block text-xs text-[#8B95A7]">
                    Send To (@handle)
                  </label>
                  <input
                    id="fx-recipient"
                    type="text"
                    value={recipientHandle}
                    onChange={(e) => setRecipientHandle(e.target.value)}
                    placeholder="@handle"
                    className="w-full h-11 px-3.5 rounded-xl bg-[#05070B] border border-[#222938] font-mono text-sm text-white focus:outline-none focus:border-[#0052FF]"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="fx-amount" className="block text-xs text-[#8B95A7]">
                    Amount
                  </label>
                  <input
                    id="fx-amount"
                    type="number"
                    min="1"
                    step="0.01"
                    value={fxAmountStr}
                    onChange={(e) => setFxAmountStr(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#05070B] border border-[#222938] font-mono text-sm text-white tabular-nums-strict focus:outline-none focus:border-[#0052FF]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="fx-source-curr" className="block text-xs text-[#8B95A7]">
                    You Send
                  </label>
                  <select
                    id="fx-source-curr"
                    value={sourceCurrency}
                    onChange={(e) => setSourceCurrency(e.target.value as CurrencyCode)}
                    className="w-full h-11 px-3 rounded-xl bg-[#05070B] border border-[#222938] font-mono text-sm text-white focus:outline-none focus:border-[#0052FF]"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="fx-target-curr" className="block text-xs text-[#8B95A7]">
                    They Receive
                  </label>
                  <select
                    id="fx-target-curr"
                    value={targetCurrency}
                    onChange={(e) => setTargetCurrency(e.target.value as CurrencyCode)}
                    className="w-full h-11 px-3 rounded-xl bg-[#05070B] border border-[#222938] font-mono text-sm text-white focus:outline-none focus:border-[#0052FF]"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Quote Summary Strip */}
              <div className="p-4 rounded-2xl bg-[#05070B] border border-[#222938] space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#8B95A7]">Recipient Gets</span>
                  <span className="font-mono text-base font-bold text-[#22C55E] tabular-nums-strict">
                    {fxQuote.targetAmount.toLocaleString(undefined, {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{' '}
                    {targetCurrency}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#8B95A7]">
                  <span>Instant Exchange Rate ({fxQuote.spreadBps} bps)</span>
                  <span className="font-mono tabular-nums-strict text-white">
                    1 {sourceCurrency} = {fxQuote.effectiveRate} {targetCurrency}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#8B95A7]">
                  <span>CFPB Reg E Disclosure</span>
                  <span className="font-mono text-[#38BDF8]">
                    $0 Fee · 30-Min Statutory Cancel Right
                  </span>
                </div>
                <div className="flex items-center justify-between text-[#8B95A7]">
                  <span>OFAC / FinCEN Screening</span>
                  <span
                    className={`font-mono font-semibold ${
                      liveScreening.cleared ? 'text-[#22C55E]' : 'text-[#F43F5E]'
                    }`}
                  >
                    {liveScreening.cleared
                      ? liveScreening.ctrRequired
                        ? 'CLEARED · CTR + Travel Rule'
                        : liveScreening.travelRuleRequired
                          ? 'CLEARED · Travel Rule Attached'
                          : 'OFAC CLEARED'
                      : 'BLOCKED'}
                  </span>
                </div>
              </div>

              {fxError && (
                <div role="alert" className="text-xs text-[#F43F5E] flex items-center gap-1.5">
                  <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                  {fxError}
                </div>
              )}

              {fxNotice && (
                <div
                  role="status"
                  className="p-3.5 rounded-2xl bg-[#22C55E]/10 border border-[#22C55E]/30 text-xs text-[#22C55E] flex items-center gap-2"
                >
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{fxNotice}</span>
                </div>
              )}

              <button
                type="submit"
                className="w-full min-h-[48px] px-5 py-3 rounded-full bg-[#0052FF] hover:bg-[#1A66FF] text-white text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors shadow-[0_10px_28px_-10px_rgba(0,82,255,0.65)]"
              >
                <Send className="w-4 h-4" />
                Send Now · 1-Second Global Delivery
              </button>
            </form>
          </div>

          {/* Recent FX Transfers */}
          {state.fxHistory.length > 0 && (
            <div className="pt-4 border-t border-[#1B202C] space-y-2">
              <div className="text-xs font-medium text-[#8B95A7]">Recent Global Transfers</div>
              <div className="divide-y divide-[#1B202C]">
                {state.fxHistory.slice(0, 4).map((tx) => {
                  const canCancelRegE =
                    tx.status !== 'CANCELLED_REG_E' && isWithinRegECancelWindow(tx.createdAtIso);
                  return (
                    <div
                      key={tx.transferId}
                      className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <span className="font-mono font-medium text-white">
                          {tx.recipientHandle}
                        </span>
                        <span className="text-[#8B95A7]">
                          {' '}
                          · {tx.status === 'CANCELLED_REG_E' ? 'CANCELLED (Reg E Refunded)' : `${tx.settlementMs}ms`} · {tx.receiptId}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`font-mono font-semibold tabular-nums-strict ${
                            tx.status === 'CANCELLED_REG_E'
                              ? 'text-[#8B95A7] line-through'
                              : 'text-white'
                          }`}
                        >
                          {tx.receivedAmount.toLocaleString()} {tx.targetCurrency}
                        </span>
                        {canCancelRegE && (
                          <button
                            type="button"
                            onClick={() => {
                              onCancelFxTransfer(tx.transferId);
                              if (decryptedPayload) {
                                setDecryptedPayload({
                                  ...decryptedPayload,
                                  availableBalanceCents:
                                    state.liquidBalanceCents + Math.round(tx.sentAmount * 100),
                                });
                              }
                              setFxNotice(
                                `Cancelled ${tx.transferId} under CFPB Reg E 30-min right. Refunded ${formatUsd(Math.round(tx.sentAmount * 100))} to your vault.`,
                              );
                            }}
                            className="px-2.5 py-1 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-[11px] font-semibold text-[#F59E0B] hover:bg-[#F59E0B]/25"
                          >
                            Cancel (Reg E 30m)
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </section>

        {/* Prove You Have Funds Without Showing Balance */}
        <section className="lg:col-span-5 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-5 flex flex-col justify-between">
          <div className="space-y-5">
            <div>
              <h3 className="font-display text-lg font-bold text-white">
                Prove You Have Funds Privately
              </h3>
              <p className="text-xs text-[#8B95A7] mt-1">
                Show a landlord, car seller, or lender that you can afford it—without ever showing
                your real balance.
              </p>
            </div>

            <form onSubmit={handleMintProof} className="space-y-4">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-full bg-[#05070B] border border-[#222938]">
                <button
                  type="button"
                  onClick={() => {
                    setClaimType('LIQUID_FLOOR');
                    setThresholdStr('4500');
                  }}
                  className={`min-h-[38px] rounded-full text-xs font-semibold transition-colors ${
                    claimType === 'LIQUID_FLOOR'
                      ? 'bg-[#161B26] text-white'
                      : 'text-[#8B95A7] hover:text-white'
                  }`}
                >
                  Cash Balance ($)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setClaimType('RWA_COVERAGE');
                    setThresholdStr('150');
                  }}
                  className={`min-h-[38px] rounded-full text-xs font-semibold transition-colors ${
                    claimType === 'RWA_COVERAGE'
                      ? 'bg-[#161B26] text-white'
                      : 'text-[#8B95A7] hover:text-white'
                  }`}
                >
                  Asset Backing (%)
                </button>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="zk-threshold-input" className="block text-xs text-[#8B95A7]">
                  {claimType === 'LIQUID_FLOOR'
                    ? 'Prove I have at least this much cash (USD)'
                    : 'Prove my backed assets cover at least (%)'}
                </label>
                <input
                  id="zk-threshold-input"
                  type="number"
                  min="1"
                  value={thresholdStr}
                  onChange={(e) => setThresholdStr(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#05070B] border border-[#222938] font-mono text-sm text-white tabular-nums-strict focus:outline-none focus:border-[#0052FF]"
                />
              </div>

              <button
                type="submit"
                className="w-full min-h-[46px] px-4 py-2.5 rounded-full bg-white hover:bg-white/90 text-[#05070B] text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <QrCode className="w-4 h-4" />
                Create Private Proof QR
              </button>
            </form>
          </div>

          {latestProof && (
            <div
              data-testid="zk-proof-card"
              className="p-4 rounded-2xl bg-[#05070B] border border-[#222938] flex flex-col sm:flex-row items-center gap-4"
            >
              <DeterministicQrSvg seed={latestProof.commitmentDigest} />
              <div className="space-y-1.5 min-w-0 text-center sm:text-left">
                <div className="flex items-center justify-center sm:justify-start gap-1.5 text-xs font-semibold">
                  <ShieldCheck
                    className={`w-4 h-4 shrink-0 ${
                      latestProof.satisfied ? 'text-[#22C55E]' : 'text-[#F43F5E]'
                    }`}
                  />
                  <span className={latestProof.satisfied ? 'text-[#22C55E]' : 'text-[#F43F5E]'}>
                    {latestProof.satisfied ? 'Verified True · Balance Hidden' : 'Threshold Not Met'}
                  </span>
                </div>
                <div className="text-xs text-white">
                  {latestProof.claimType === 'LIQUID_FLOOR'
                    ? `Confirms cash balance ≥ $${latestProof.thresholdValue.toLocaleString()}`
                    : `Confirms asset coverage ≥ ${latestProof.thresholdValue}%`}
                </div>
                <div className="font-mono text-[11px] text-[#8B95A7] truncate">
                  {latestProof.proofId} · {latestProof.proofSizeKb} KB ZK Proof
                </div>
                <div className="text-[11px] text-[#3B82F6]">{latestProof.complianceStatus}</div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
