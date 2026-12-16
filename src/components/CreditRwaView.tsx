import React from 'react';
import {
  Landmark,
  ShieldCheck,
  Bot,
  Plus,
  CheckCircle2,
  Scale,
  Power,
} from 'lucide-react';
import type {
  AssetClass,
  EscrowContract,
  HaloAppState,
  LegalAgreementRecord,
  P2PLoanItem,
  RwaVaultItem,
  XpBreakdown,
} from '../types/halo';
import { formatUsd } from '../engine/haloEngine';
import { computeTilaDisclosure, createSignedLegalAgreement } from '../engine/complianceEngine';

interface CreditRwaViewProps {
  state: HaloAppState;
  breakdown: XpBreakdown;
  onFundLoan: (loanId: string) => void;
  onRepayLoan: (loanId: string) => void;
  onPostLoanRequest: (loan: P2PLoanItem) => void;
  onAllocateYieldPool: (amountCents: number) => void;
  onWithdrawYieldPool: (amountCents: number) => void;
  onAddRwaVault: (vault: RwaVaultItem) => void;
  onRemoveRwaVault: (vaultId: string) => void;
  onCreateEscrow: (escrow: EscrowContract) => void;
  onReleaseEscrow: (escrowId: string) => void;
  onDisputeEscrow: (escrowId: string) => void;
  onRefundEscrow: (escrowId: string) => void;
  onUpdateAgentWallet: (patch: Partial<HaloAppState['agenticWallet']>) => void;
  onAddLegalAgreement: (agreement: LegalAgreementRecord) => void;
}

type CreditSubTab = 'p2p' | 'rwa' | 'escrow';

const ASSET_CLASS_LABELS: Record<AssetClass, string> = {
  REAL_ESTATE: 'Real Estate Equity',
  '401K_IRA': '401(k) / IRA / TSP',
  LIFE_INSURANCE: 'Whole / Term Life Cash Value',
  VEHICLE: 'Vehicle Title Equity',
  IP_ROYALTIES: 'IP & Contract Receivables',
};

export const CreditRwaView: React.FC<CreditRwaViewProps> = ({
  state,
  breakdown,
  onFundLoan,
  onRepayLoan,
  onPostLoanRequest,
  onAllocateYieldPool,
  onWithdrawYieldPool,
  onAddRwaVault,
  onRemoveRwaVault,
  onCreateEscrow,
  onReleaseEscrow,
  onDisputeEscrow,
  onRefundEscrow,
  onUpdateAgentWallet,
  onAddLegalAgreement,
}) => {
  const [subTab, setSubTab] = React.useState<CreditSubTab>('p2p');
  const [loanFilter, setLoanFilter] = React.useState<'ALL' | 'OPEN' | 'FRIENDS' | 'MY_PORTFOLIO'>(
    'ALL',
  );
  const [statusBanner, setStatusBanner] = React.useState<string | null>(null);

  // Post Loan Form
  const [showLoanForm, setShowLoanForm] = React.useState(false);
  const [loanAmountUsd, setLoanAmountUsd] = React.useState('1000');
  const [loanAprPct, setLoanAprPct] = React.useState('6.5');
  const [loanTermDays, setLoanTermDays] = React.useState('90');
  const [loanFriendOnly, setLoanFriendOnly] = React.useState(false);

  // Pledge RWA Form
  const [assetClass, setAssetClass] = React.useState<AssetClass>('LIFE_INSURANCE');
  const [assetLabel, setAssetLabel] = React.useState('');
  const [assetEquityUsd, setAssetEquityUsd] = React.useState('35000');

  // New Escrow Form
  const [escrowTitle, setEscrowTitle] = React.useState('');
  const [escrowHandle, setEscrowHandle] = React.useState('@alex_contractor');
  const [escrowAmountUsd, setEscrowAmountUsd] = React.useState('600');

  const filteredLoans = state.p2pLoans.filter((loan) => {
    if (loanFilter === 'OPEN') return loan.status === 'OPEN';
    if (loanFilter === 'FRIENDS') return loan.isFriendLoan;
    if (loanFilter === 'MY_PORTFOLIO')
      return loan.lenderHandle === state.handle || loan.borrowerHandle === state.handle;
    return true;
  });

  const [agentTestNotice, setAgentTestNotice] = React.useState<string | null>(null);

  const liveTila = computeTilaDisclosure({
    principalCents: Math.round((Number.parseFloat(loanAmountUsd) || 0) * 100),
    aprBps: Math.round((Number.parseFloat(loanAprPct) || 0) * 100),
    termDays: Math.round(Number.parseInt(loanTermDays, 10) || 60),
    stateCode: state.compliance.residenceState,
    isFriendLoan: loanFriendOnly,
    isActiveDutyMilitary: state.compliance.isActiveDutyMilitary,
  });

  const handleSubmitLoanRequest = (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveTila.compliant) return;
    const principalCents = liveTila.amountFinancedCents;
    const aprBps = Math.round(liveTila.requestedAprPct * 100);
    const termDays = liveTila.termDays;

    const newLoan: P2PLoanItem = {
      loanId: `LOAN-${Math.floor(1000 + Math.random() * 9000)}`,
      borrowerHandle: state.handle,
      borrowerXp: breakdown.finalXp,
      borrowerBadges: [
        `${breakdown.tierName}`,
        `${Math.round(breakdown.rwaEquityRatio * 100)}% ZK-RWA`,
        `${liveTila.stateCode} TILA Verified`,
      ],
      lenderHandle: null,
      principalCents,
      aprBps,
      termDays,
      solvencyCoveragePct: Math.max(150, Math.round(breakdown.rwaEquityRatio * 100)),
      repaymentSource: 'Auto-routed Halo Work-to-Wallet batch',
      isFriendLoan: loanFriendOnly,
      status: 'OPEN',
      dueDateIso: liveTila.dueDateIso,
    };

    onPostLoanRequest(newLoan);
    const note = createSignedLegalAgreement({
      category: 'TILA_PROMISSORY_NOTE',
      title: `P2P Loan Request & TILA Disclosure (${newLoan.loanId})`,
      signerName: state.compliance.legalFullName,
      signerHandle: state.handle,
      jurisdictionState: liveTila.stateCode,
      summary: `${formatUsd(principalCents)} at ${liveTila.requestedAprPct.toFixed(2)}% APR (${termDays}d) · Total of Payments ${formatUsd(liveTila.totalOfPaymentsCents)}.`,
      clauses: [
        `TILA Disclosure: APR ${liveTila.requestedAprPct.toFixed(2)}% | Finance Charge ${formatUsd(liveTila.financeChargeCents)} | Amount Financed ${formatUsd(principalCents)} | Total of Payments ${formatUsd(liveTila.totalOfPaymentsCents)}.`,
        `State Usury Compliance: Verified under ${liveTila.stateName} ceiling of ${liveTila.maxAllowedAprPct.toFixed(2)}% (${liveTila.statuteRef}).`,
        'Prepayment Privilege: Borrower may prepay at any time with $0.00 penalty.',
      ],
    });
    onAddLegalAgreement(note);
    setShowLoanForm(false);
    setStatusBanner(
      `Posted compliant ${formatUsd(principalCents)} loan at ${liveTila.requestedAprPct.toFixed(2)}% APR (${liveTila.stateCode} cap verified) · Signed TILA Note ${note.agreementId}.`,
    );
  };

  const handlePledgeRwa = (e: React.FormEvent) => {
    e.preventDefault();
    const equityCents = Math.round((Number.parseFloat(assetEquityUsd) || 0) * 100);
    if (!assetLabel.trim() || equityCents <= 0) return;

    const vault: RwaVaultItem = {
      vaultId: `RWA-${assetClass.slice(0, 3)}-${Math.floor(1000 + Math.random() * 9000)}`,
      assetClass,
      label: assetLabel.trim(),
      custodianOracleRef: `ORACLE-VER-${Math.floor(100000 + Math.random() * 900000)}`,
      onchainIdentityAddr: `erc3643:0x${Math.random().toString(16).slice(2, 6)}...${Math.random()
        .toString(16)
        .slice(2, 6)}`,
      appraisedEquityCents: equityCents,
      encumberedCents: 0,
      status: 'ACTIVE',
      updatedAtIso: new Date().toISOString(),
    };

    onAddRwaVault(vault);
    setAssetLabel('');
    setStatusBanner(
      `ERC-3643 collateral vault ${vault.vaultId} minted privately. ZK-RWA pillar and XP Score recalculated.`,
    );
  };

  const handleSubmitEscrow = (e: React.FormEvent) => {
    e.preventDefault();
    const amountCents = Math.round((Number.parseFloat(escrowAmountUsd) || 0) * 100);
    if (!escrowTitle.trim() || !escrowHandle.trim().startsWith('@') || amountCents <= 0) return;

    const idNum = Math.floor(1000 + Math.random() * 9000);
    const escrow: EscrowContract = {
      escrowId: `ESC-${idNum}`,
      title: escrowTitle.trim(),
      counterpartyHandle: escrowHandle.trim(),
      counterpartyXp: 8_120,
      role: 'BUYER',
      amountCents,
      releaseOracle: 'DUAL_SIGN',
      status: 'FUNDED',
      interactionReceiptId: `RCPT-ES-${idNum}-${Math.random().toString(16).slice(2, 6).toUpperCase()}`,
      createdAtIso: new Date().toISOString(),
    };
    onCreateEscrow(escrow);
    setEscrowTitle('');
    setStatusBanner(
      `Universal Escrow ${escrow.escrowId} funded (${formatUsd(amountCents)}). Receipt ${escrow.interactionReceiptId} bound for -1 XP protection.`,
    );
  };

  return (
    <div className="space-y-6">
      {/* Segmented Sub-Navigation */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div
          role="tablist"
          aria-label="Borrow, Earn, and Backed Assets Workspaces"
          className="inline-flex flex-wrap items-center gap-1 p-1 rounded-2xl sm:rounded-full bg-[#0E1117] border border-[#222938]"
        >
          {[
            { id: 'p2p' as const, label: 'Peer Loans & Yield' },
            { id: 'rwa' as const, label: 'Backed Assets' },
            { id: 'escrow' as const, label: 'Safe Escrow & AI' },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={subTab === tab.id}
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[40px] px-4 py-2 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors ${
                subTab === tab.id
                  ? 'bg-[#0052FF] text-white'
                  : 'text-[#8B95A7] hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="text-xs text-[#8B95A7] font-mono tabular-nums-strict">
          Asset Backing:{' '}
          <span className="text-[#E5C07B] font-semibold">
            {Math.round(breakdown.rwaEquityRatio * 100)}%
          </span>{' '}
          · Earning Pool:{' '}
          <span className="text-[#22C55E] font-semibold">
            {formatUsd(state.yieldPoolAllocatedCents)}
          </span>
        </div>
      </div>

      {statusBanner && (
        <div
          role="status"
          className="p-3.5 rounded-2xl bg-[#22C55E]/10 border border-[#22C55E]/30 text-xs text-[#22C55E] flex items-center gap-2"
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{statusBanner}</span>
        </div>
      )}

      {/* TAB 1: PEER LOANS & YIELD */}
      {subTab === 'p2p' && (
        <div className="space-y-6">
          {/* Auto-Earn Yield Pool Banner */}
          <section className="rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-[#E5C07B]">
                Auto-Earn Prime Pool · Top 8,500+ XP Members Only
              </div>
              <h2 className="font-display text-xl font-bold text-white">
                Target 10.4% Illustrative Return Lending to Verified Members
              </h2>
              <p className="text-xs text-[#8B95A7]">
                Your active allocation:{' '}
                <strong className="font-mono text-white">
                  {formatUsd(state.yieldPoolAllocatedCents)}
                </strong>{' '}
                · Risk Notice: P2P lending is not FDIC insured and involves risk of principal loss.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <button
                type="button"
                disabled={state.liquidBalanceCents < 50_000}
                onClick={() => {
                  onAllocateYieldPool(50_000);
                  setStatusBanner('Allocated +$500.00 into the Prime 8,500+ XP P2P Credit Pool.');
                }}
                className="min-h-[44px] px-4 py-2 rounded-full bg-[#0052FF] hover:bg-[#1A66FF] disabled:opacity-40 text-white text-xs font-bold whitespace-nowrap transition-colors"
              >
                + Deposit $500
              </button>
              <button
                type="button"
                disabled={state.yieldPoolAllocatedCents < 50_000}
                onClick={() => {
                  onWithdrawYieldPool(50_000);
                  setStatusBanner('Withdrew $500.00 back to your liquid Private Vault.');
                }}
                className="min-h-[44px] px-4 py-2 rounded-full bg-[#161B26] hover:bg-[#222938] disabled:opacity-40 text-white text-xs font-semibold whitespace-nowrap transition-colors"
              >
                Withdraw $500
              </button>
              <button
                type="button"
                onClick={() => setShowLoanForm((v) => !v)}
                className="min-h-[44px] px-4 py-2 rounded-full bg-white hover:bg-white/90 text-[#05070B] text-xs font-bold whitespace-nowrap transition-colors"
              >
                {showLoanForm ? 'Close Form' : 'Request a Loan'}
              </button>
            </div>
          </section>

          {showLoanForm && (
            <form
              onSubmit={handleSubmitLoanRequest}
              className="rounded-[24px] bg-[#0E1117] border border-[#0052FF]/50 p-6 space-y-4"
            >
              <h3 className="font-display text-base font-bold text-white">
                Request a Private Peer Loan (Your Balance Stays Hidden)
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="loan-amt" className="block text-xs text-[#8B95A7]">
                    Amount Needed (USD)
                  </label>
                  <input
                    id="loan-amt"
                    type="number"
                    min="100"
                    max="25000"
                    value={loanAmountUsd}
                    onChange={(e) => setLoanAmountUsd(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#05070B] border border-[#222938] font-mono text-sm text-white focus:outline-none focus:border-[#0052FF]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="loan-apr" className="block text-xs text-[#8B95A7]">
                    Interest Rate You Offer (%)
                  </label>
                  <input
                    id="loan-apr"
                    type="number"
                    min="0"
                    max="18"
                    step="0.25"
                    value={loanAprPct}
                    onChange={(e) => setLoanAprPct(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#05070B] border border-[#222938] font-mono text-sm text-white focus:outline-none focus:border-[#0052FF]"
                  />
                </div>
                <div className="space-y-1.5">
                  <label htmlFor="loan-term" className="block text-xs text-[#8B95A7]">
                    Payback Window (Days)
                  </label>
                  <input
                    id="loan-term"
                    type="number"
                    min="15"
                    max="365"
                    value={loanTermDays}
                    onChange={(e) => setLoanTermDays(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl bg-[#05070B] border border-[#222938] font-mono text-sm text-white focus:outline-none focus:border-[#0052FF]"
                  />
                </div>
              </div>
              {/* Live Federal TILA / Reg Z Truth-in-Lending Box */}
              <div className="rounded-2xl bg-[#05070B] border border-[#222938] p-4 space-y-3">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-white uppercase tracking-wide">
                    Federal TILA / Reg Z Box · {liveTila.stateName} Cap ({liveTila.maxAllowedAprPct.toFixed(2)}%)
                  </span>
                  <span
                    className={`font-mono font-bold ${
                      liveTila.compliant ? 'text-[#22C55E]' : 'text-[#F43F5E]'
                    }`}
                  >
                    {liveTila.compliant ? 'COMPLIANT' : 'EXCEEDS CAP'}
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs font-mono">
                  <div>
                    <div className="text-[10px] text-[#8B95A7]">APR</div>
                    <div className="font-bold text-white">{liveTila.requestedAprPct.toFixed(2)}%</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#8B95A7]">Finance Charge</div>
                    <div className="font-bold text-[#E5C07B]">{formatUsd(liveTila.financeChargeCents)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#8B95A7]">Amount Financed</div>
                    <div className="font-bold text-white">{formatUsd(liveTila.amountFinancedCents)}</div>
                  </div>
                  <div>
                    <div className="text-[10px] text-[#8B95A7]">Total of Payments</div>
                    <div className="font-bold text-[#22C55E]">{formatUsd(liveTila.totalOfPaymentsCents)}</div>
                  </div>
                </div>
                {!liveTila.compliant && (
                  <div role="alert" className="text-xs text-[#F43F5E]">
                    {liveTila.violations[0]}
                  </div>
                )}
                {liveTila.irsAfrNotice && (
                  <div className="text-xs text-[#F59E0B]">{liveTila.irsAfrNotice}</div>
                )}
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <label className="inline-flex items-center gap-2 text-xs text-[#8B95A7] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={loanFriendOnly}
                    onChange={(e) => {
                      setLoanFriendOnly(e.target.checked);
                      if (e.target.checked) setLoanAprPct('0');
                    }}
                    className="rounded accent-[#0052FF]"
                  />
                  Friend-to-Friend Mode (0%–5% Friendly Rate Cap)
                </label>
                <button
                  type="submit"
                  disabled={!liveTila.compliant}
                  className="min-h-[44px] px-6 py-2.5 rounded-full bg-[#0052FF] hover:bg-[#1A66FF] disabled:opacity-40 disabled:cursor-not-allowed text-white text-xs font-bold transition-colors"
                >
                  Sign TILA Note & Post Loan
                </button>
              </div>
            </form>
          )}

          {/* Filter Strip + Loan Cards */}
          <div className="flex items-center gap-2 flex-wrap">
            {(
              [
                ['ALL', 'All Listings'],
                ['OPEN', 'Ready to Fund'],
                ['FRIENDS', 'Friend Rates (0–5%)'],
                ['MY_PORTFOLIO', 'My Loans'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setLoanFilter(key)}
                className={`min-h-[38px] px-4 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                  loanFilter === key
                    ? 'bg-[#161B26] text-white border border-[#2A3245]'
                    : 'text-[#8B95A7] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="rounded-[24px] bg-[#0E1117] border border-[#222938] divide-y divide-[#1B202C]">
            {filteredLoans.map((loan) => (
              <div
                key={loan.loanId}
                className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-mono font-bold text-white">{loan.borrowerHandle}</span>
                    <span
                      className={`font-mono text-xs font-bold tabular-nums-strict ${
                        loan.borrowerXp >= 8500 ? 'text-[#E5C07B]' : 'text-[#3B82F6]'
                      }`}
                    >
                      {loan.borrowerXp.toLocaleString()} XP
                    </span>
                    <span className="text-xs text-[#8B95A7]">
                      · {loan.isFriendLoan ? 'Friend Loan' : 'Verified Member'} ·{' '}
                      {loan.solvencyCoveragePct}% Asset Backed
                    </span>
                  </div>
                  <div className="text-xs text-[#8B95A7]">{loan.borrowerBadges.join(' · ')}</div>
                  <div className="text-xs text-[#8B95A7]">{loan.repaymentSource}</div>
                </div>

                <div className="flex items-center justify-between lg:justify-end gap-6 shrink-0">
                  <div className="text-right font-mono tabular-nums-strict">
                    <div className="font-display text-lg font-bold text-white">
                      {formatUsd(loan.principalCents)}
                    </div>
                    <div className="text-xs font-semibold text-[#22C55E]">
                      {(loan.aprBps / 100).toFixed(2)}% APR · {loan.termDays}d
                    </div>
                  </div>

                  {loan.status === 'OPEN' && loan.borrowerHandle !== state.handle ? (
                    <button
                      type="button"
                      disabled={state.liquidBalanceCents < loan.principalCents}
                      onClick={() => {
                        onFundLoan(loan.loanId);
                        const tila = computeTilaDisclosure({
                          principalCents: loan.principalCents,
                          aprBps: loan.aprBps,
                          termDays: loan.termDays,
                          stateCode: state.compliance.residenceState,
                          isFriendLoan: loan.isFriendLoan,
                        });
                        const note = createSignedLegalAgreement({
                          category: 'TILA_PROMISSORY_NOTE',
                          title: `Funded P2P Promissory Note (${loan.loanId})`,
                          signerName: state.compliance.legalFullName,
                          signerHandle: state.handle,
                          jurisdictionState: state.compliance.residenceState,
                          summary: `Funded ${loan.borrowerHandle} for ${formatUsd(loan.principalCents)} at ${(loan.aprBps / 100).toFixed(2)}% APR · Total due ${formatUsd(tila.totalOfPaymentsCents)}.`,
                          clauses: [
                            `Lender: ${state.handle} | Borrower: ${loan.borrowerHandle} | Principal: ${formatUsd(loan.principalCents)}.`,
                            `TILA Finance Charge: ${formatUsd(tila.financeChargeCents)} | Total of Payments: ${formatUsd(tila.totalOfPaymentsCents)} (${loan.termDays} days).`,
                            'Prepayment allowed at any time with $0.00 penalty.',
                          ],
                        });
                        onAddLegalAgreement(note);
                        setStatusBanner(
                          `Funded ${loan.borrowerHandle} (${formatUsd(loan.principalCents)}). Signed Promissory Note ${note.agreementId} stored in Legal Vault.`,
                        );
                      }}
                      className="min-h-[42px] px-5 py-2 rounded-full bg-[#0052FF] hover:bg-[#1A66FF] disabled:opacity-40 text-white text-xs font-bold whitespace-nowrap transition-colors"
                    >
                      Fund & Sign Note
                    </button>
                  ) : loan.status === 'FUNDED' ? (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onRepayLoan(loan.loanId);
                          setStatusBanner(
                            `Loan ${loan.loanId} settled in full! Principal + earned interest credited and On-Time Payment XP incremented.`,
                          );
                        }}
                        className="min-h-[38px] px-4 py-1.5 rounded-full bg-[#22C55E]/15 border border-[#22C55E]/35 text-xs font-semibold text-[#22C55E] hover:bg-[#22C55E]/25 whitespace-nowrap transition-colors"
                      >
                        Settle / Repay
                      </button>
                    </div>
                  ) : (
                    <span className="text-xs font-mono text-[#22C55E] whitespace-nowrap">
                      {loan.status === 'REPAID'
                        ? 'Repaid · Paid in Full'
                        : loan.borrowerHandle === state.handle
                          ? 'Your Request (Open)'
                          : loan.status}
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 2: BACKED ASSETS VAULT */}
      {subTab === 'rwa' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <section className="lg:col-span-7 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Your Private Backed Assets
              </h2>
              <p className="text-xs text-[#8B95A7] mt-1">
                Link home equity, 401(k)s, or life insurance to boost your Trust Score and unlock
                lower rates—without selling them or showing exact dollar values.
              </p>
            </div>

            <div className="divide-y divide-[#1B202C] border-t border-[#1B202C]">
              {state.rwaVaults.map((vault) => (
                <div key={vault.vaultId} className="py-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Landmark className="w-4 h-4 text-[#E5C07B] shrink-0" />
                      <span className="text-sm font-semibold text-white truncate">
                        {vault.label}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-xs font-mono font-semibold text-[#22C55E]">
                        {vault.status}
                      </span>
                      {vault.encumberedCents === 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            onRemoveRwaVault(vault.vaultId);
                            setStatusBanner(`Unlinked unencumbered asset ${vault.vaultId}.`);
                          }}
                          className="text-[11px] text-[#8B95A7] hover:text-[#F43F5E] font-medium"
                        >
                          Unlink
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="text-xs text-[#8B95A7] font-mono">
                    {ASSET_CLASS_LABELS[vault.assetClass]} · {vault.custodianOracleRef}
                  </div>
                  <div className="text-xs text-[#3B82F6]">
                    Dollar Value: Hidden Privately ·{' '}
                    {vault.encumberedCents > 0
                      ? 'Active Lien Attached (Protected)'
                      : 'Unencumbered · Free to Unlink'}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="lg:col-span-5 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-4">
            <div>
              <h3 className="font-display text-lg font-bold text-white">Link a New Asset</h3>
              <p className="text-xs text-[#8B95A7] mt-1">
                Instantly boosts your Trust Score and lowers your borrowing rate.
              </p>
            </div>

            <form onSubmit={handlePledgeRwa} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="rwa-asset-class" className="block text-xs text-[#8B95A7]">
                  Asset Type
                </label>
                <select
                  id="rwa-asset-class"
                  value={assetClass}
                  onChange={(e) => setAssetClass(e.target.value as AssetClass)}
                  className="w-full h-11 px-3 rounded-xl bg-[#05070B] border border-[#222938] text-sm text-white focus:outline-none focus:border-[#0052FF]"
                >
                  {Object.entries(ASSET_CLASS_LABELS).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="rwa-label" className="block text-xs text-[#8B95A7]">
                  Property or Policy Name
                </label>
                <input
                  id="rwa-label"
                  type="text"
                  required
                  value={assetLabel}
                  onChange={(e) => setAssetLabel(e.target.value)}
                  placeholder="e.g., Whole Life Policy #88412"
                  className="w-full h-11 px-3.5 rounded-xl bg-[#05070B] border border-[#222938] text-sm text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="rwa-equity" className="block text-xs text-[#8B95A7]">
                  Estimated Equity (USD · Stored Hidden)
                </label>
                <input
                  id="rwa-equity"
                  type="number"
                  min="1000"
                  step="500"
                  value={assetEquityUsd}
                  onChange={(e) => setAssetEquityUsd(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl bg-[#05070B] border border-[#222938] font-mono text-sm text-white tabular-nums-strict focus:outline-none focus:border-[#0052FF]"
                />
              </div>

              <button
                type="submit"
                className="w-full min-h-[46px] px-4 py-2.5 rounded-full bg-[#E5C07B] hover:bg-[#ecd097] text-[#05070B] text-sm font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Plus className="w-4 h-4" />
                Link Asset Privately
              </button>
            </form>
          </section>
        </div>
      )}

      {/* TAB 3: SAFE ESCROW & AI AUTO-PILOT */}
      {subTab === 'escrow' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Universal Scam-Proof Escrow */}
          <section className="lg:col-span-7 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-5">
            <div>
              <h2 className="font-display text-lg font-bold text-white">
                Scam-Proof Deal Escrow
              </h2>
              <p className="text-xs text-[#8B95A7] mt-1">
                Buying a car, hiring a contractor, or doing an online deal? Lock funds safely until
                both sides confirm delivery.
              </p>
            </div>

            <div className="divide-y divide-[#1B202C] border-t border-b border-[#1B202C]">
              {state.escrows.map((esc) => (
                <div
                  key={esc.escrowId}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="text-sm font-semibold text-white">{esc.title}</div>
                    <div className="text-xs text-[#8B95A7] font-mono">
                      {esc.counterpartyHandle} ({esc.counterpartyXp.toLocaleString()} XP) ·{' '}
                      {esc.interactionReceiptId}
                    </div>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    <span className="font-mono text-sm font-bold text-white tabular-nums-strict">
                      {formatUsd(esc.amountCents)}
                    </span>
                    {esc.status === 'FUNDED' ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            onReleaseEscrow(esc.escrowId);
                            setStatusBanner(
                              `Escrow ${esc.escrowId} released cleanly to ${esc.counterpartyHandle}.`,
                            );
                          }}
                          className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-[#22C55E]/15 border border-[#22C55E]/30 text-xs font-semibold text-[#22C55E] hover:bg-[#22C55E]/25 transition-colors"
                        >
                          Release
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onDisputeEscrow(esc.escrowId);
                            setStatusBanner(
                              `Escrow ${esc.escrowId} frozen for arbitration. Receipt ${esc.interactionReceiptId} ready.`,
                            );
                          }}
                          className="min-h-[36px] px-3 py-1.5 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-xs font-semibold text-[#F59E0B] hover:bg-[#F59E0B]/25 transition-colors"
                        >
                          Dispute
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            onRefundEscrow(esc.escrowId);
                            setStatusBanner(
                              `Escrow ${esc.escrowId} cancelled and ${formatUsd(esc.amountCents)} refunded to your vault.`,
                            );
                          }}
                          className="min-h-[36px] px-3 py-1.5 rounded-full bg-[#161B26] hover:bg-[#222938] text-xs font-semibold text-[#8B95A7] hover:text-white transition-colors"
                        >
                          Refund
                        </button>
                      </div>
                    ) : esc.status === 'DISPUTED' ? (
                      <button
                        type="button"
                        onClick={() => {
                          onRefundEscrow(esc.escrowId);
                          setStatusBanner(
                            `Disputed escrow ${esc.escrowId} resolved with buyer refund (${formatUsd(esc.amountCents)}).`,
                          );
                        }}
                        className="min-h-[36px] px-3.5 py-1.5 rounded-full bg-[#F59E0B]/15 border border-[#F59E0B]/30 text-xs font-semibold text-[#F59E0B]"
                      >
                        Disputed · Resolve Refund
                      </button>
                    ) : (
                      <span className="text-xs font-semibold text-[#22C55E] inline-flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        {esc.status === 'REFUNDED' ? 'Refunded' : 'Released'}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleSubmitEscrow} className="space-y-3 pt-1">
              <div className="text-xs font-semibold text-white">Start a Protected Deal</div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  required
                  aria-label="Escrow deal description"
                  value={escrowTitle}
                  onChange={(e) => setEscrowTitle(e.target.value)}
                  placeholder="What are you buying or hiring for?"
                  className="sm:col-span-2 h-11 px-3.5 rounded-xl bg-[#05070B] border border-[#222938] text-sm text-white focus:outline-none focus:border-[#0052FF]"
                />
                <input
                  type="number"
                  min="10"
                  aria-label="Escrow amount in USD"
                  value={escrowAmountUsd}
                  onChange={(e) => setEscrowAmountUsd(e.target.value)}
                  className="h-11 px-3.5 rounded-xl bg-[#05070B] border border-[#222938] font-mono text-sm text-white focus:outline-none focus:border-[#0052FF]"
                />
              </div>
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  required
                  aria-label="Escrow counterparty handle"
                  value={escrowHandle}
                  onChange={(e) => setEscrowHandle(e.target.value)}
                  placeholder="@seller_or_contractor"
                  className="flex-1 h-11 px-3.5 rounded-xl bg-[#05070B] border border-[#222938] font-mono text-sm text-white focus:outline-none focus:border-[#0052FF]"
                />
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2.5 rounded-full bg-[#0052FF] hover:bg-[#1A66FF] text-white text-xs font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
                >
                  <Scale className="w-4 h-4" />
                  Lock Safe Escrow (0.5%)
                </button>
              </div>
            </form>
          </section>

          {/* AI Auto-Pilot Sub-Wallet */}
          <section className="lg:col-span-5 rounded-[24px] bg-[#0E1117] border border-[#222938] p-6 space-y-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Bot className="w-4 h-4 text-[#3B82F6]" />
                  <h3 className="font-display text-lg font-bold text-white">
                    Smart Auto-Pilot Limits
                  </h3>
                </div>
                <p className="text-xs text-[#8B95A7] mt-1">
                  Set strict spending caps for automated yield, bill negotiation, and shift payout
                  routing.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onUpdateAgentWallet({ revoked: !state.agenticWallet.revoked })}
                className={`min-h-[38px] px-3.5 py-1.5 rounded-full border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 ${
                  state.agenticWallet.revoked
                    ? 'bg-[#F43F5E]/15 border-[#F43F5E]/30 text-[#F43F5E]'
                    : 'bg-[#22C55E]/15 border-[#22C55E]/30 text-[#22C55E]'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                {state.agenticWallet.revoked ? 'Paused' : 'Active'}
              </button>
            </div>

            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-[#05070B] border border-[#222938] space-y-2 text-xs">
                <div className="flex justify-between">
                  <span className="text-[#8B95A7]">Quantum Key ID</span>
                  <span className="font-mono text-white">
                    {state.agenticWallet.pqcKeyFingerprint}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-[#8B95A7]">Used Today</span>
                  <span className="font-mono text-white tabular-nums-strict">
                    {formatUsd(state.agenticWallet.spentTodayCents)} /{' '}
                    {formatUsd(state.agenticWallet.dailySpendCapCents)}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex justify-between text-xs">
                  <label htmlFor="agent-single-cap" className="text-[#8B95A7]">
                    Max Per-Transaction Cap
                  </label>
                  <span className="font-mono font-semibold text-white tabular-nums-strict">
                    {formatUsd(state.agenticWallet.maxSingleTxCents)}
                  </span>
                </div>
                <input
                  id="agent-single-cap"
                  type="range"
                  min={5000}
                  max={100000}
                  step={5000}
                  value={state.agenticWallet.maxSingleTxCents}
                  onChange={(e) =>
                    onUpdateAgentWallet({ maxSingleTxCents: Number(e.target.value) })
                  }
                  className="w-full accent-[#0052FF]"
                />
              </div>

              <div className="space-y-2">
                <div className="text-xs text-[#8B95A7]">Allowed Smart Actions</div>
                <div className="space-y-2">
                  {(
                    [
                      ['P2P_YIELD_REBALANCE', 'Auto-Rebalance Lending Yield'],
                      ['GIG_SHIFT_OPTIMIZER', 'Auto-Route Gig Shift Payouts'],
                      ['BILL_NEGOTIATION', 'Lower Recurring Bills'],
                    ] as const
                  ).map(([scope, label]) => {
                    const enabled = state.agenticWallet.allowedScopes.includes(scope);
                    return (
                      <label
                        key={scope}
                        className="flex items-center justify-between p-3.5 rounded-xl bg-[#05070B] border border-[#222938] text-xs cursor-pointer"
                      >
                        <span className="font-medium text-white">{label}</span>
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...state.agenticWallet.allowedScopes, scope]
                              : state.agenticWallet.allowedScopes.filter((s) => s !== scope);
                            onUpdateAgentWallet({ allowedScopes: next });
                          }}
                          className="accent-[#0052FF]"
                        />
                      </label>
                    );
                  })}
                </div>
              </div>

              <div className="pt-2 border-t border-[#1B202C] space-y-2">
                <button
                  type="button"
                  onClick={() => {
                    const testAmountCents = 7_500;
                    if (state.agenticWallet.revoked) {
                      setAgentTestNotice('Blocked: Smart Auto-Pilot is paused by your kill-switch.');
                      return;
                    }
                    if (testAmountCents > state.agenticWallet.maxSingleTxCents) {
                      setAgentTestNotice('Blocked: Exceeds your per-transaction limit.');
                      return;
                    }
                    if (
                      state.agenticWallet.spentTodayCents + testAmountCents >
                      state.agenticWallet.dailySpendCapCents
                    ) {
                      setAgentTestNotice('Blocked: Would exceed your $1,000 daily Auto-Pilot cap.');
                      return;
                    }
                    onUpdateAgentWallet({
                      spentTodayCents: state.agenticWallet.spentTodayCents + testAmountCents,
                    });
                    setAgentTestNotice(
                      `Policy Passed: Executed $75.00 sandbox rebalance under quantum key ${state.agenticWallet.pqcKeyFingerprint}.`,
                    );
                  }}
                  className="w-full min-h-[42px] px-4 py-2 rounded-full bg-[#161B26] hover:bg-[#222938] text-white text-xs font-semibold transition-colors"
                >
                  Test Policy Guardrail ($75 Rebalance)
                </button>
                {agentTestNotice && (
                  <div
                    role="status"
                    className="p-3 rounded-xl bg-[#05070B] border border-[#222938] text-xs text-[#38BDF8]"
                  >
                    {agentTestNotice}
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
