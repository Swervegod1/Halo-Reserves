import React from 'react';
import {
  LayoutDashboard,
  Lock,
  Zap,
  Landmark,
  Users,
  BarChart3,
  Eye,
  RotateCcw,
} from 'lucide-react';
import type {
  EscrowContract,
  FxTransferRecord,
  HaloAppState,
  InstantAdvanceRecord,
  P2PLoanItem,
  PeerEvent,
  RwaVaultItem,
  VerifiedCredential,
  WorkspaceTab,
  ZkSolvencyProof,
} from './types/halo';
import { createInitialHaloState } from './data/seedState';
import { ARBITRATION_STAKE_XP, computeXpBreakdown } from './engine/haloEngine';
import { HomeDashboardView } from './components/HomeDashboardView';
import { HiddenVaultView } from './components/HiddenVaultView';
import { GigPayView } from './components/GigPayView';
import { CreditRwaView } from './components/CreditRwaView';
import { restoreRatings } from './engine/ratings';
import { PeerGraphView } from './components/PeerGraphView';
import { BlueprintView } from './components/BlueprintView';
import { PublicHandleModal } from './components/PublicHandleModal';
import { KnowledgeCheckModal } from './components/KnowledgeCheckModal';

const STORAGE_KEY = 'halo_reserve_os_state_v1';
const LOGO_SRC = '/assets/aistudio/file_000000009e8481f5a3003d3d97be107d_34486df1.png';

const NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  shortLabel: string;
  title: string;
  subtitle: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'home',
    label: 'Home',
    shortLabel: 'Home',
    title: 'Welcome back, Chase',
    subtitle: 'Explore post-quantum banking and a community rating system.',
    icon: LayoutDashboard,
  },
  {
    id: 'vault',
    label: 'Card & Send',
    shortLabel: 'Send',
    title: 'Private Vault & Global Send',
    subtitle: 'Unlock your hidden balance, send money worldwide in 1 second, or prove funds privately',
    icon: Lock,
  },
  {
    id: 'gig',
    label: 'Cash Out $0',
    shortLabel: 'Cash Out',
    title: 'Instant $0 Gig Cashout',
    subtitle: 'Get 100% of your DoorDash, Uber Eats, Flex, and eBay earnings in 8 seconds for free',
    icon: Zap,
  },
  {
    id: 'credit',
    label: 'Borrow & Earn',
    shortLabel: 'Loans',
    title: 'Borrow, Lend & Backed Assets',
    subtitle: '0% friend loans, 10.4% yield pools, private asset credit lines, and simulated escrow',
    icon: Landmark,
  },
  {
    id: 'graph',
    label: 'Ratings',
    shortLabel: 'Ratings',
    title: 'Peer ratings & disputes',
    subtitle: 'Explore how peer feedback changes your Halo XP.',
    icon: Users,
  },
  {
    id: 'blueprint',
    label: 'Investor Deck',
    shortLabel: 'Model',
    title: 'Business Model & Quantum Tech',
    subtitle: '5-year valuation simulator, growth wedge, and post-quantum security blueprint',
    icon: BarChart3,
  },
];

function loadSavedState(): HaloAppState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialHaloState();
    const parsed = JSON.parse(raw) as HaloAppState;
    if (!parsed || typeof parsed.handle !== 'string' || !Array.isArray(parsed.credentials)) {
      return createInitialHaloState();
    }
    const accepted = restoreRatings(parsed.handle, parsed.peerEvents, createInitialHaloState().peerEvents);
    if (accepted.length !== parsed.peerEvents.length) {
      // Retain legacy unsigned entries for inspection, outside the score.
      window.localStorage.setItem(STORAGE_KEY + '_before_rating_check', raw);
      parsed.peerEvents = accepted;
    }
    return parsed;
  } catch {
    return createInitialHaloState();
  }
}

export default function App() {
  const [state, setState] = React.useState<HaloAppState>(() => loadSavedState());
  const [activeTab, setActiveTab] = React.useState<WorkspaceTab>('home');
  const [publicModalOpen, setPublicModalOpen] = React.useState(false);
  const [quizModalOpen, setQuizModalOpen] = React.useState(false);
  const [logoError, setLogoError] = React.useState(false);

  React.useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota issues in private browsing
    }
  }, [state]);

  const breakdown = React.useMemo(
    () =>
      computeXpBreakdown({
        credentials: state.credentials,
        telemetry: state.telemetry,
        rwaVaults: state.rwaVaults,
        activeDebtCents: state.activeDebtCents,
        peerEvents: state.peerEvents,
        slashedBondsXp: state.slashedBondsXp,
      }),
    [state],
  );

  const currentNav = NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];
  React.useEffect(() => { window.scrollTo(0, 0); }, [activeTab]);

  const handleCompleteKnowledgeCheck = (credential: VerifiedCredential) => {
    setState((prev) => ({
      ...prev,
      credentials: [credential, ...prev.credentials],
    }));
  };

  const handleRefreshDecay = (credId: string) => {
    const nowIso = new Date().toISOString();
    setState((prev) => ({
      ...prev,
      credentials: prev.credentials.map((c) =>
        c.id === credId ? { ...c, lastVerifiedAtIso: nowIso } : c,
      ),
    }));
  };

  const handleSendGlobalFx = (record: FxTransferRecord, debitUsdCents: number) => {
    setState((prev) => ({
      ...prev,
      liquidBalanceCents: Math.max(0, prev.liquidBalanceCents - debitUsdCents),
      fxHistory: [record, ...prev.fxHistory],
      receipts: [
        {
          receiptId: record.receiptId,
          counterpartyHandle: record.recipientHandle,
          counterpartyXp: 8240,
          category: 'GLOBAL_FX',
          summary: `Atomic ${record.sourceCurrency} → ${record.targetCurrency} settlement`,
          amountLabel: `Settled in ${record.settlementMs}ms`,
          timestampIso: record.createdAtIso,
        },
        ...prev.receipts,
      ],
    }));
  };

  const handleMintSolvencyProof = (proof: ZkSolvencyProof) => {
    setState((prev) => ({
      ...prev,
      solvencyProofs: [proof, ...prev.solvencyProofs],
    }));
  };

  const handleExecuteAdvance = (record: InstantAdvanceRecord) => {
    setState((prev) => ({
      ...prev,
      liquidBalanceCents: prev.liquidBalanceCents + record.amountCents,
      advances: [record, ...prev.advances],
      telemetry: {
        ...prev.telemetry,
        onTimePayments: prev.telemetry.onTimePayments + 1,
        totalPayments: prev.telemetry.totalPayments + 1,
      },
    }));
  };

  const handleTogglePlatformConnection = (platformId: string) => {
    setState((prev) => ({
      ...prev,
      gigStreams: prev.gigStreams.map((s) =>
        s.id === platformId
          ? {
              ...s,
              connected: !s.connected,
              unpaidEarningsCents: !s.connected && s.unpaidEarningsCents === 0 ? 6450 : s.unpaidEarningsCents,
            }
          : s,
      ),
    }));
  };

  const handleFundLoan = (loanId: string) => {
    setState((prev) => {
      const target = prev.p2pLoans.find((l) => l.loanId === loanId);
      if (!target || target.status !== 'OPEN') return prev;
      const receiptId = `RCPT-LN-${loanId.slice(-4)}-${Math.random()
        .toString(16)
        .slice(2, 6)
        .toUpperCase()}`;
      return {
        ...prev,
        liquidBalanceCents: Math.max(0, prev.liquidBalanceCents - target.principalCents),
        p2pLoans: prev.p2pLoans.map((l) =>
          l.loanId === loanId
            ? { ...l, status: 'FUNDED', lenderHandle: prev.handle, interactionReceiptId: receiptId }
            : l,
        ),
        receipts: [
          {
            receiptId,
            counterpartyHandle: target.borrowerHandle,
            counterpartyXp: target.borrowerXp,
            category: 'P2P_LOAN',
            summary: `Funded ${target.termDays}-day P2P loan at ${(target.aprBps / 100).toFixed(2)}% APR`,
            amountLabel: 'ZK-Verified Loan',
            timestampIso: new Date().toISOString(),
          },
          ...prev.receipts,
        ],
      };
    });
  };

  const handlePostLoanRequest = (loan: P2PLoanItem) => {
    setState((prev) => ({
      ...prev,
      p2pLoans: [loan, ...prev.p2pLoans],
    }));
  };

  const handleAllocateYieldPool = (amountCents: number) => {
    setState((prev) => ({
      ...prev,
      liquidBalanceCents: Math.max(0, prev.liquidBalanceCents - amountCents),
      yieldPoolAllocatedCents: prev.yieldPoolAllocatedCents + amountCents,
    }));
  };

  const handleAddRwaVault = (vault: RwaVaultItem) => {
    setState((prev) => ({
      ...prev,
      rwaVaults: [vault, ...prev.rwaVaults],
    }));
  };

  const handleCreateEscrow = (escrow: EscrowContract) => {
    setState((prev) => ({
      ...prev,
      liquidBalanceCents: Math.max(0, prev.liquidBalanceCents - escrow.amountCents),
      escrows: [escrow, ...prev.escrows],
      receipts: [
        {
          receiptId: escrow.interactionReceiptId,
          counterpartyHandle: escrow.counterpartyHandle,
          counterpartyXp: escrow.counterpartyXp,
          category: 'UNIVERSAL_ESCROW',
          summary: escrow.title,
          amountLabel: 'Escrow Locked',
          timestampIso: escrow.createdAtIso,
        },
        ...prev.receipts,
      ],
    }));
  };

  const handleReleaseEscrow = (escrowId: string) => {
    setState((prev) => ({
      ...prev,
      escrows: prev.escrows.map((e) =>
        e.escrowId === escrowId ? { ...e, status: 'RELEASED' } : e,
      ),
    }));
  };

  const handleUpdateAgentWallet = (patch: Partial<HaloAppState['agenticWallet']>) => {
    setState((prev) => ({
      ...prev,
      agenticWallet: { ...prev.agenticWallet, ...patch },
    }));
  };

  const handleAddPeerEvent = (event: PeerEvent) => {
    setState((prev) => ({
      ...prev,
      peerEvents: [event, ...prev.peerEvents],
    }));
  };

  const handleChallengeStrike = (eventId: string, evidence: string) => {
    setState((prev) => ({
      ...prev,
      peerEvents: prev.peerEvents.map((e) =>
        e.eventId === eventId
          ? {
              ...e,
              arbitrationStatus: 'CHALLENGED',
              stakedXpBond: ARBITRATION_STAKE_XP,
              arbiterNotes: evidence,
            }
          : e,
      ),
    }));
  };

  const handleResolveArbitration = (
    eventId: string,
    verdict: 'UPHELD' | 'SLASHED',
    arbiterNotes: string,
  ) => {
    setState((prev) => ({
      ...prev,
      slashedBondsXp:
        verdict === 'UPHELD' ? prev.slashedBondsXp + ARBITRATION_STAKE_XP : prev.slashedBondsXp,
      peerEvents: prev.peerEvents.map((e) =>
        e.eventId === eventId
          ? {
              ...e,
              arbitrationStatus: verdict,
              arbiterNotes,
            }
          : e,
      ),
    }));
  };

  const handleResetDemo = () => {
    const fresh = createInitialHaloState();
    setState(fresh);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="min-h-screen bg-[#05070B] text-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Desktop Left Sidebar (248px) */}
      <aside className="hidden lg:flex lg:flex-col lg:w-[248px] lg:shrink-0 border-r border-[#1B202C] bg-[#0B0E14] sticky top-0 h-screen">
        {/* Brand Identity Zone */}
        <div className="px-5 py-5 border-b border-[#1B202C] flex items-center gap-3">
          {!logoError ? (
            <img
              src={LOGO_SRC}
              alt="Halo Reserve monogram logo"
              referrerPolicy="no-referrer"
              onError={() => setLogoError(true)}
              className="w-11 h-11 object-contain rounded-xl bg-[#05070B] p-1 border border-[#E5C07B]/25 shrink-0"
            />
          ) : (
            <div className="w-11 h-11 rounded-xl bg-[#05070B] border border-[#E5C07B]/40 flex items-center justify-center font-display font-bold text-[#E5C07B] shrink-0">
              HR
            </div>
          )}
          <div className="min-w-0">
            <div className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap">
              Halo Reserve
            </div>
            <div className="text-xs font-mono text-[#E5C07B] truncate">
              {breakdown.finalXp.toLocaleString()} XP · {state.handle}
            </div>
          </div>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Primary Halo Reserve Workspaces" className="flex-1 p-3 space-y-1.5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`w-full min-h-[46px] px-4 py-2.5 rounded-2xl flex items-center gap-3 text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#0052FF]/15 text-white'
                    : 'text-[#8B95A7] hover:text-white hover:bg-white/[0.04]'
                }`}
              >
                <Icon
                  className={`w-[18px] h-[18px] shrink-0 ${
                    active ? 'text-[#38BDF8]' : 'text-[#8B95A7]'
                  }`}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Quiet Sidebar Footer */}
        <div className="p-4 border-t border-[#1B202C] space-y-2.5">
          <div className="text-[11px] text-[#8B95A7]">
            Post-quantum demo
          </div>
          <button
            type="button"
            onClick={handleResetDemo}
            className="w-full min-h-[38px] px-3 py-1.5 rounded-full bg-[#161B26] hover:bg-[#222938] text-xs font-medium text-[#8B95A7] hover:text-white inline-flex items-center justify-center gap-2 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Demo
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Clean Single Row */}
        <header className="sticky top-0 z-30 h-16 px-4 sm:px-6 lg:px-8 border-b border-[#1B202C] bg-[#05070B]/90 backdrop-blur-xl flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            {/* Compact Mobile Logo */}
            <div className="lg:hidden flex items-center shrink-0">
              {!logoError ? (
                <img
                  src={LOGO_SRC}
                  alt="Halo Reserve"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoError(true)}
                  className="w-8 h-8 object-contain rounded-lg bg-[#0E1117] p-0.5 border border-[#E5C07B]/25"
                />
              ) : (
                <span className="font-display font-bold text-[#E5C07B] text-sm">HR</span>
              )}
            </div>
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold text-white truncate">
                {currentNav.title}
              </h1>
              <p className="hidden sm:block text-xs text-[#8B95A7] truncate">
                {currentNav.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => setPublicModalOpen(true)}
              className="min-h-[40px] px-4 py-2 rounded-full bg-white hover:bg-white/90 text-[#05070B] text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Public Card</span>
            </button>
          </div>
        </header>

        {/* Active Workspace Viewport */}
        <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 py-6 lg:py-8 pb-24 lg:pb-12">
          <p className="mb-5 border-l-2 border-cyan-400 pl-3 text-sm text-slate-300">
            Halo Reserves · Banking simulation only. Use fictional data. Balances and ratings are stored locally. No real loans or transfers.
          </p>
          {activeTab === 'home' && (
            <HomeDashboardView
              state={state}
              breakdown={breakdown}
              onNavigate={setActiveTab}
              onOpenPublicCard={() => setPublicModalOpen(true)}
              onOpenKnowledgeCheck={() => setQuizModalOpen(true)}
              onRefreshDecay={handleRefreshDecay}
            />
          )}

          {activeTab === 'vault' && (
            <HiddenVaultView
              state={state}
              breakdown={breakdown}
              onSendGlobalFx={handleSendGlobalFx}
              onMintSolvencyProof={handleMintSolvencyProof}
            />
          )}

          {activeTab === 'gig' && (
            <GigPayView
              state={state}
              breakdown={breakdown}
              onToggleFboLock={() =>
                setState((prev) => ({
                  ...prev,
                  fboPayDistributionLocked: !prev.fboPayDistributionLocked,
                }))
              }
              onToggleRtpRail={() =>
                setState((prev) => ({
                  ...prev,
                  rtpCapableBank: !prev.rtpCapableBank,
                }))
              }
              onTogglePlatformConnection={handleTogglePlatformConnection}
              onExecuteAdvance={handleExecuteAdvance}
            />
          )}

          {activeTab === 'credit' && (
            <CreditRwaView
              state={state}
              breakdown={breakdown}
              onFundLoan={handleFundLoan}
              onPostLoanRequest={handlePostLoanRequest}
              onAllocateYieldPool={handleAllocateYieldPool}
              onAddRwaVault={handleAddRwaVault}
              onCreateEscrow={handleCreateEscrow}
              onReleaseEscrow={handleReleaseEscrow}
              onUpdateAgentWallet={handleUpdateAgentWallet}
            />
          )}

          {activeTab === 'graph' && (
            <PeerGraphView
              state={state}
              breakdown={breakdown}
              onAddPeerEvent={handleAddPeerEvent}
              onChallengeStrike={handleChallengeStrike}
              onResolveArbitration={handleResolveArbitration}
            />
          )}

          {activeTab === 'blueprint' && <BlueprintView />}
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (Thumb Zone, Compact <= 60px) */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[62px] bg-[#0B0E14]/95 backdrop-blur-xl border-t border-[#1B202C] grid grid-cols-6 items-center px-1"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`min-h-[48px] flex flex-col items-center justify-center gap-0.5 rounded-xl transition-colors ${
                active ? 'text-[#38BDF8]' : 'text-[#8B95A7]'
              }`}
            >
              <Icon className="w-[18px] h-[18px]" />
              <span className="text-[10px] font-semibold whitespace-nowrap">{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <PublicHandleModal
        open={publicModalOpen}
        onClose={() => setPublicModalOpen(false)}
        state={state}
        breakdown={breakdown}
      />

      <KnowledgeCheckModal
        open={quizModalOpen}
        onClose={() => setQuizModalOpen(false)}
        onComplete={(cred) => handleCompleteKnowledgeCheck(cred)}
      />
    </div>
  );
}
