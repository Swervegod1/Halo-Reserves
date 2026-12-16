import React from 'react';
import {
  LayoutDashboard,
  Lock,
  Zap,
  Landmark,
  Users,
  Palette,
  Sparkles,
  BarChart3,
  Scale,
  Eye,
  RotateCcw,
  LogOut,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type {
  AppThemePreset,
  BankFormRecord,
  DriveVaultRecord,
  EscrowContract,
  FcraDisputeRecord,
  FxTransferRecord,
  HaloAppState,
  InstantAdvanceRecord,
  LegalAgreementRecord,
  LegalComplianceProfile,
  P2PLoanItem,
  PeerEvent,
  RwaVaultItem,
  SocialPlatformAccount,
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
import { PeerGraphView } from './components/PeerGraphView';
import { LegalComplianceView } from './components/LegalComplianceView';
import { BlueprintView } from './components/BlueprintView';
import { WorkspaceStudioView, BUILTIN_THEMES } from './components/WorkspaceStudioView';
import { AiHubView } from './components/AiHubView';
import { PublicHandleModal } from './components/PublicHandleModal';
import { KnowledgeCheckModal } from './components/KnowledgeCheckModal';
import {
  HaloAdvisorDrawer,
  HaloAdvisorFloatingButton,
} from './components/HaloAdvisorDrawer';
import {
  getCachedWorkspaceToken,
  loadBankFormsFromFirestore,
  loadDesignThemesFromFirestore,
  loadDriveVaultItemsFromFirestore,
  saveBankFormToFirestore,
  saveDesignThemeToFirestore,
  saveDriveVaultItemToFirestore,
  saveLegalAgreementToFirestore,
  saveSocialProfileToFirestore,
  signInWithGoogleWorkspace,
  signOutGoogleWorkspace,
  subscribeToAuth,
  syncHaloAccountToFirestore,
  testFirestoreConnection,
} from './lib/firebase';

const STORAGE_KEY = 'halo_reserve_os_state_v2';
const LOGO_SRC = '/assets/aistudio/file_000000009e8481f5a3003d3d97be107d_34486df1.png';

const NAV_ITEMS: Array<{
  id: WorkspaceTab;
  label: string;
  shortLabel: string;
  title: string;
  subtitle: string;
  icon: React.FC<{ className?: string; style?: React.CSSProperties }>;
}> = [
  {
    id: 'home',
    label: 'Home',
    shortLabel: 'Home',
    title: 'Welcome back, Chase',
    subtitle: 'Your balance stays hidden. Only your XP Social Score is public.',
    icon: LayoutDashboard,
  },
  {
    id: 'graph',
    label: 'Social Score',
    shortLabel: 'Social',
    title: 'Halo Social Score (1–10,000 XP)',
    subtitle: 'Linked social networks, What-If Simulator, +1 vouches, AI Trust Judge & Smart Peer Match',
    icon: Users,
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
    subtitle: '0% friend loans, 10.4% yield pools, private asset credit lines, and scam-proof escrow',
    icon: Landmark,
  },
  {
    id: 'legal',
    label: 'Legal & KYC',
    shortLabel: 'Legal',
    title: 'Legal, Compliance & E-SIGN Vault',
    subtitle: 'FDIC Part 328 disclosure, CIP/KYC, TILA state usury caps, FCRA/ECOA rights & signed contracts',
    icon: Scale,
  },
  {
    id: 'studio',
    label: 'Studio & Drive',
    shortLabel: 'Studio',
    title: 'Design Studio, Drive & Google Forms',
    subtitle: 'Live themes, Google Picker vault, editable layered SVG cards, and Google Forms bank workflows',
    icon: Palette,
  },
  {
    id: 'ai',
    label: 'AI & World',
    shortLabel: 'AI Hub',
    title: 'AI Intelligence & Playable Halo World',
    subtitle: 'Analyze PDF/DOCX/XLSX credentials, run autonomous Deep Research, and explore Halo Plaza',
    icon: Sparkles,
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
  const fresh = createInitialHaloState();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return fresh;
    const parsed = JSON.parse(raw) as Partial<HaloAppState>;
    if (!parsed || typeof parsed.handle !== 'string' || !Array.isArray(parsed.credentials)) {
      return fresh;
    }
    return {
      ...fresh,
      ...parsed,
      socialAccounts:
        Array.isArray(parsed.socialAccounts) && parsed.socialAccounts.length > 0
          ? parsed.socialAccounts
          : fresh.socialAccounts,
      compliance: parsed.compliance ? { ...fresh.compliance, ...parsed.compliance } : fresh.compliance,
      legalAgreements:
        Array.isArray(parsed.legalAgreements) && parsed.legalAgreements.length > 0
          ? parsed.legalAgreements
          : fresh.legalAgreements,
      fcraDisputes: Array.isArray(parsed.fcraDisputes) ? parsed.fcraDisputes : fresh.fcraDisputes,
      activeThemeId: parsed.activeThemeId || fresh.activeThemeId,
      layoutDensity: parsed.layoutDensity || fresh.layoutDensity,
    };
  } catch {
    return fresh;
  }
}

export default function App() {
  const [state, setState] = React.useState<HaloAppState>(() => loadSavedState());
  const [activeTab, setActiveTab] = React.useState<WorkspaceTab>('home');
  const [publicModalOpen, setPublicModalOpen] = React.useState(false);
  const [quizModalOpen, setQuizModalOpen] = React.useState(false);
  const [advisorOpen, setAdvisorOpen] = React.useState(false);
  const [logoError, setLogoError] = React.useState(false);

  // Firebase Auth + Workspace State
  const [user, setUser] = React.useState<User | null>(null);
  const [workspaceToken, setWorkspaceToken] = React.useState<string | null>(null);
  const [authError, setAuthError] = React.useState<string | null>(null);
  const [savedThemes, setSavedThemes] = React.useState<AppThemePreset[]>([]);
  const [bankForms, setBankForms] = React.useState<BankFormRecord[]>([]);
  const [driveItems, setDriveItems] = React.useState<DriveVaultRecord[]>([]);

  React.useEffect(() => {
    void testFirestoreConnection();
    const unsub = subscribeToAuth((nextUser) => {
      setUser(nextUser);
      setWorkspaceToken(getCachedWorkspaceToken());
    });
    return unsub;
  }, []);

  // Load owner Firestore subcollections after sign-in
  React.useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const [themes, forms, items] = await Promise.all([
          loadDesignThemesFromFirestore(user),
          loadBankFormsFromFirestore(user),
          loadDriveVaultItemsFromFirestore(user),
        ]);
        if (!cancelled) {
          setSavedThemes(themes);
          setBankForms(forms);
          setDriveItems(items);
        }
      } catch {
        // First-time user profile may not exist yet; synced below
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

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
        socialAccounts: state.socialAccounts,
        rwaVaults: state.rwaVaults,
        activeDebtCents: state.activeDebtCents,
        peerEvents: state.peerEvents,
        slashedBondsXp: state.slashedBondsXp,
      }),
    [state],
  );

  // Sync owner account snapshot cleanly to Firestore when signed in
  React.useEffect(() => {
    if (!user) return;
    const timer = window.setTimeout(() => {
      syncHaloAccountToFirestore(user, state, breakdown).catch(() => undefined);
    }, 900);
    return () => window.clearTimeout(timer);
  }, [user, state, breakdown]);

  const activeTheme = React.useMemo(() => {
    const all = [...BUILTIN_THEMES, ...savedThemes];
    return all.find((t) => t.id === state.activeThemeId) ?? BUILTIN_THEMES[0];
  }, [savedThemes, state.activeThemeId]);

  const currentNav = NAV_ITEMS.find((item) => item.id === activeTab) ?? NAV_ITEMS[0];

  const handleSignInGoogle = async () => {
    setAuthError(null);
    try {
      const { user: signedInUser, accessToken } = await signInWithGoogleWorkspace();
      setUser(signedInUser);
      setWorkspaceToken(accessToken);
      await syncHaloAccountToFirestore(signedInUser, state, breakdown);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In was cancelled.');
    }
  };

  const handleSignOut = async () => {
    await signOutGoogleWorkspace();
    setUser(null);
    setWorkspaceToken(null);
  };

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
              unpaidEarningsCents:
                !s.connected && s.unpaidEarningsCents === 0 ? 6450 : s.unpaidEarningsCents,
            }
          : s,
      ),
    }));
  };

  const handleToggleSocialAccount = (accountId: string) => {
    setState((prev) => {
      const updated = prev.socialAccounts.map((a) =>
        a.id === accountId ? { ...a, connected: !a.connected } : a,
      );
      const changed = updated.find((a) => a.id === accountId);
      if (user && changed) {
        saveSocialProfileToFirestore(user, changed).catch(() => undefined);
      }
      return { ...prev, socialAccounts: updated };
    });
  };

  const handleUpdateSocialAccount = (
    accountId: string,
    patch: Partial<SocialPlatformAccount>,
  ) => {
    setState((prev) => {
      const updated = prev.socialAccounts.map((a) =>
        a.id === accountId ? { ...a, ...patch } : a,
      );
      const changed = updated.find((a) => a.id === accountId);
      if (user && changed) {
        saveSocialProfileToFirestore(user, changed).catch(() => undefined);
      }
      return { ...prev, socialAccounts: updated };
    });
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

  const handleCancelFxTransfer = (transferId: string) => {
    setState((prev) => {
      const target = prev.fxHistory.find((t) => t.transferId === transferId);
      if (!target || target.status === 'CANCELLED_REG_E') return prev;
      const refundCents = Math.round(target.sentAmount * 100);
      return {
        ...prev,
        liquidBalanceCents: prev.liquidBalanceCents + refundCents,
        fxHistory: prev.fxHistory.map((t) =>
          t.transferId === transferId ? { ...t, status: 'CANCELLED_REG_E' } : t,
        ),
      };
    });
  };

  const handleDepositVaultFunds = (amountCents: number) => {
    if (amountCents <= 0) return;
    setState((prev) => ({
      ...prev,
      liquidBalanceCents: prev.liquidBalanceCents + amountCents,
    }));
  };

  const handleSettleAndSyncNextShift = () => {
    const nextBatchRef = `ARG-BATCH-2026-W${Math.floor(50 + Math.random() * 45)}`;
    setState((prev) => ({
      ...prev,
      advances: prev.advances.map((a) =>
        a.status === 'DISBURSED' ? { ...a, status: 'SETTLED' } : a,
      ),
      gigStreams: prev.gigStreams.map((s) =>
        s.connected
          ? {
              ...s,
              payoutBatchRef: nextBatchRef,
              unpaidEarningsCents: Math.max(7_500, Math.round(s.unpaidEarningsCents * 0.92) || 9_800),
            }
          : { ...s, payoutBatchRef: nextBatchRef },
      ),
    }));
  };

  const handleRepayLoan = (loanId: string) => {
    setState((prev) => {
      const target = prev.p2pLoans.find((l) => l.loanId === loanId);
      if (!target || target.status !== 'FUNDED') return prev;
      const interestCents = Math.round(
        target.principalCents * (target.aprBps / 10000) * (target.termDays / 365),
      );
      const payoutCents = target.principalCents + interestCents;
      const isLender = target.lenderHandle === prev.handle;
      return {
        ...prev,
        liquidBalanceCents: isLender
          ? prev.liquidBalanceCents + payoutCents
          : Math.max(0, prev.liquidBalanceCents - payoutCents),
        p2pLoans: prev.p2pLoans.map((l) =>
          l.loanId === loanId ? { ...l, status: 'REPAID' } : l,
        ),
        telemetry: {
          ...prev.telemetry,
          onTimePayments: prev.telemetry.onTimePayments + 1,
          totalPayments: prev.telemetry.totalPayments + 1,
        },
      };
    });
  };

  const handleWithdrawYieldPool = (amountCents: number) => {
    setState((prev) => {
      const actual = Math.min(prev.yieldPoolAllocatedCents, Math.max(0, amountCents));
      if (actual <= 0) return prev;
      return {
        ...prev,
        yieldPoolAllocatedCents: prev.yieldPoolAllocatedCents - actual,
        liquidBalanceCents: prev.liquidBalanceCents + actual,
      };
    });
  };

  const handleRemoveRwaVault = (vaultId: string) => {
    setState((prev) => ({
      ...prev,
      rwaVaults: prev.rwaVaults.filter((v) => !(v.vaultId === vaultId && v.encumberedCents === 0)),
    }));
  };

  const handleDisputeEscrow = (escrowId: string) => {
    setState((prev) => ({
      ...prev,
      escrows: prev.escrows.map((e) =>
        e.escrowId === escrowId && e.status === 'FUNDED' ? { ...e, status: 'DISPUTED' } : e,
      ),
    }));
  };

  const handleRefundEscrow = (escrowId: string) => {
    setState((prev) => {
      const target = prev.escrows.find((e) => e.escrowId === escrowId);
      if (!target || (target.status !== 'FUNDED' && target.status !== 'DISPUTED')) return prev;
      return {
        ...prev,
        liquidBalanceCents: prev.liquidBalanceCents + target.amountCents,
        escrows: prev.escrows.map((e) =>
          e.escrowId === escrowId ? { ...e, status: 'REFUNDED' } : e,
        ),
      };
    });
  };

  const handleUpdateCompliance = (patch: Partial<LegalComplianceProfile>) => {
    setState((prev) => ({
      ...prev,
      compliance: { ...prev.compliance, ...patch },
    }));
  };

  const handleAddLegalAgreement = (agreement: LegalAgreementRecord) => {
    setState((prev) => ({
      ...prev,
      legalAgreements: [agreement, ...prev.legalAgreements],
    }));
    if (user) {
      saveLegalAgreementToFirestore(user, agreement).catch(() => undefined);
    }
  };

  const handleAddFcraDispute = (dispute: FcraDisputeRecord) => {
    setState((prev) => ({
      ...prev,
      fcraDisputes: [dispute, ...prev.fcraDisputes],
    }));
  };

  const handleResolveFcraDispute = (caseId: string) => {
    setState((prev) => ({
      ...prev,
      fcraDisputes: prev.fcraDisputes.map((d) =>
        d.caseId === caseId ? { ...d, status: 'RESOLVED' } : d,
      ),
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

  const handleSelectTheme = (theme: AppThemePreset) => {
    setState((prev) => ({
      ...prev,
      activeThemeId: theme.id,
      layoutDensity: theme.layoutDensity,
    }));
  };

  const handleSaveCustomTheme = async (theme: AppThemePreset) => {
    setSavedThemes((prev) => [theme, ...prev]);
    if (user) {
      await saveDesignThemeToFirestore(user, theme).catch(() => undefined);
    }
  };

  const handleAddBankForm = async (form: BankFormRecord) => {
    setBankForms((prev) => [form, ...prev]);
    if (user) {
      await saveBankFormToFirestore(user, form).catch(() => undefined);
    }
  };

  const handleUpdateBankFormCount = async (formId: string, count: number) => {
    let updatedForm: BankFormRecord | undefined;
    setBankForms((prev) =>
      prev.map((f) => {
        if (f.formId === formId) {
          updatedForm = { ...f, responseCount: count };
          return updatedForm;
        }
        return f;
      }),
    );
    if (user && updatedForm) {
      await saveBankFormToFirestore(user, updatedForm).catch(() => undefined);
    }
  };

  const handleAddDriveItem = async (item: DriveVaultRecord) => {
    setDriveItems((prev) => [item, ...prev.filter((d) => d.driveFileId !== item.driveFileId)]);
    if (user) {
      await saveDriveVaultItemToFirestore(user, item).catch(() => undefined);
    }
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

  const densityPadding =
    state.layoutDensity === 'compact'
      ? 'py-4 lg:py-5'
      : state.layoutDensity === 'minimal'
        ? 'py-8 lg:py-10'
        : 'py-6 lg:py-8';

  const mobileNavItems = NAV_ITEMS.slice(0, 6);

  return (
    <div
      className="min-h-screen text-[#F8FAFC] flex flex-col lg:flex-row transition-colors"
      style={{ backgroundColor: activeTheme.canvasHex }}
    >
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
        <nav
          aria-label="Primary Halo Reserve Workspaces"
          className="flex-1 p-3 space-y-1 overflow-y-auto"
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
                className={`w-full min-h-[44px] px-4 py-2 rounded-2xl flex items-center gap-3 text-sm font-semibold transition-colors whitespace-nowrap ${
                  active
                    ? 'text-white'
                    : 'text-[#8B95A7] hover:text-white hover:bg-white/[0.04]'
                }`}
                style={active ? { backgroundColor: `${activeTheme.accentHex}26` } : undefined}
              >
                <Icon
                  className="w-[18px] h-[18px] shrink-0"
                  style={{ color: active ? activeTheme.secondaryHex : '#8B95A7' }}
                />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Sidebar Account & Reset Footer */}
        <div className="p-4 border-t border-[#1B202C] space-y-2.5">
          {user ? (
            <div className="flex items-center justify-between gap-2 px-3 py-2 rounded-2xl bg-[#121722] border border-[#222938]">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white truncate">
                  {user.displayName || 'Google Member'}
                </div>
                <div className="text-[10px] text-[#8B95A7] truncate">{user.email}</div>
              </div>
              <button
                type="button"
                aria-label="Sign out"
                onClick={handleSignOut}
                className="w-8 h-8 rounded-full hover:bg-white/10 text-[#8B95A7] hover:text-white flex items-center justify-center shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleSignInGoogle}
              className="w-full min-h-[40px] px-3 py-2 rounded-full bg-white hover:bg-white/90 text-[#1F1F1F] text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                />
              </svg>
              Sign in with Google
            </button>
          )}
          <button
            type="button"
            onClick={handleResetDemo}
            className="w-full min-h-[36px] px-3 py-1.5 rounded-full bg-[#161B26] hover:bg-[#222938] text-xs font-medium text-[#8B95A7] hover:text-white inline-flex items-center justify-center gap-2 transition-colors"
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
                <span className="sm:hidden">{currentNav.label}</span>
                <span className="hidden sm:inline">{currentNav.title}</span>
              </h1>
              <p className="hidden sm:block text-xs text-[#8B95A7] truncate">
                {currentNav.subtitle}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab('ai')}
              className="inline-flex min-h-[40px] px-3 sm:px-3.5 py-2 rounded-full bg-[#161B26] hover:bg-[#222938] border border-[#222938] text-white text-xs font-semibold items-center gap-1.5 whitespace-nowrap transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#38BDF8]" />
              <span className="sm:hidden">AI</span>
              <span className="hidden sm:inline">AI & World</span>
            </button>
            <button
              type="button"
              onClick={() => setPublicModalOpen(true)}
              className="min-h-[40px] px-3.5 sm:px-4 py-2 rounded-full bg-white hover:bg-white/90 text-[#05070B] text-xs font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>Public Card</span>
            </button>
          </div>
        </header>

        {authError && (
          <div className="max-w-[1200px] w-full mx-auto px-4 sm:px-6 lg:px-8 pt-4">
            <div
              role="alert"
              className="p-3 rounded-2xl bg-[#F43F5E]/10 border border-[#F43F5E]/30 text-xs text-[#F43F5E] flex items-center justify-between gap-2"
            >
              <span>{authError}</span>
              <button
                type="button"
                onClick={() => setAuthError(null)}
                className="text-white/80 hover:text-white font-semibold"
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        {/* Active Workspace Viewport */}
        <main
          className={`flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 lg:px-8 ${densityPadding} pb-24 lg:pb-12`}
        >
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
              onCancelFxTransfer={handleCancelFxTransfer}
              onDepositVaultFunds={handleDepositVaultFunds}
              onMintSolvencyProof={handleMintSolvencyProof}
              onAddLegalAgreement={handleAddLegalAgreement}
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
              onSettleAndSyncNextShift={handleSettleAndSyncNextShift}
              onAddLegalAgreement={handleAddLegalAgreement}
            />
          )}

          {activeTab === 'credit' && (
            <CreditRwaView
              state={state}
              breakdown={breakdown}
              onFundLoan={handleFundLoan}
              onRepayLoan={handleRepayLoan}
              onPostLoanRequest={handlePostLoanRequest}
              onAllocateYieldPool={handleAllocateYieldPool}
              onWithdrawYieldPool={handleWithdrawYieldPool}
              onAddRwaVault={handleAddRwaVault}
              onRemoveRwaVault={handleRemoveRwaVault}
              onCreateEscrow={handleCreateEscrow}
              onReleaseEscrow={handleReleaseEscrow}
              onDisputeEscrow={handleDisputeEscrow}
              onRefundEscrow={handleRefundEscrow}
              onUpdateAgentWallet={handleUpdateAgentWallet}
              onAddLegalAgreement={handleAddLegalAgreement}
            />
          )}

          {activeTab === 'graph' && (
            <PeerGraphView
              state={state}
              breakdown={breakdown}
              onAddPeerEvent={handleAddPeerEvent}
              onChallengeStrike={handleChallengeStrike}
              onResolveArbitration={handleResolveArbitration}
              onToggleSocialAccount={handleToggleSocialAccount}
              onUpdateSocialAccount={handleUpdateSocialAccount}
            />
          )}

          {activeTab === 'legal' && (
            <LegalComplianceView
              state={state}
              breakdown={breakdown}
              onUpdateCompliance={handleUpdateCompliance}
              onAddLegalAgreement={handleAddLegalAgreement}
              onAddFcraDispute={handleAddFcraDispute}
              onResolveFcraDispute={handleResolveFcraDispute}
            />
          )}

          {activeTab === 'studio' && (
            <WorkspaceStudioView
              state={state}
              breakdown={breakdown}
              user={user}
              workspaceToken={workspaceToken}
              savedThemes={savedThemes}
              activeTheme={activeTheme}
              bankForms={bankForms}
              driveItems={driveItems}
              onSignInGoogle={handleSignInGoogle}
              onSelectTheme={handleSelectTheme}
              onSaveCustomTheme={handleSaveCustomTheme}
              onChangeDensity={(density) =>
                setState((prev) => ({ ...prev, layoutDensity: density }))
              }
              onAddBankForm={handleAddBankForm}
              onUpdateBankFormCount={handleUpdateBankFormCount}
              onAddDriveItem={handleAddDriveItem}
            />
          )}

          {activeTab === 'ai' && <AiHubView state={state} breakdown={breakdown} />}

          {activeTab === 'blueprint' && <BlueprintView />}

          {/* Persistent FDIC Part 328 Non-Bank Fintech Compliance Footer */}
          <footer className="mt-10 pt-5 pb-6 sm:pb-4 sm:pr-44 border-t border-[#1B202C] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-[11px] text-[#8B95A7]">
            <p className="leading-relaxed">
              Halo Reserve Technologies, Inc. is a financial technology platform,{' '}
              <strong className="text-[#C7D0DF]">not an FDIC-insured bank</strong>. Banking &
              payment rails in production require licensed sponsor bank partners. Interactive
              compliance sandbox active ({state.compliance.residenceState} usury rules · E-SIGN ·
              TILA · Reg E · FCRA/ECOA).
            </p>
            <button
              type="button"
              onClick={() => setActiveTab('legal')}
              className="text-[#E5C07B] hover:text-white font-semibold whitespace-nowrap self-start sm:self-auto shrink-0"
            >
              Legal & KYC Center →
            </button>
          </footer>
        </main>
      </div>

      {/* Mobile Bottom Tab Bar (Thumb Zone, Compact <= 62px) */}
      <nav
        aria-label="Mobile Bottom Navigation"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-40 h-[62px] bg-[#0B0E14]/95 backdrop-blur-xl border-t border-[#1B202C] grid grid-cols-6 items-center px-1"
      >
        {mobileNavItems.map((item) => {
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

      {/* Floating Multi-Turn Halo AI Advisor Chatbot */}
      <HaloAdvisorFloatingButton onClick={() => setAdvisorOpen(true)} />
      <HaloAdvisorDrawer
        open={advisorOpen}
        onClose={() => setAdvisorOpen(false)}
        state={state}
        breakdown={breakdown}
      />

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
