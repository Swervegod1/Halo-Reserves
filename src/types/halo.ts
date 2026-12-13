export type WorkspaceTab = 'home' | 'vault' | 'gig' | 'credit' | 'graph' | 'blueprint';

export type AssetClass =
  | 'REAL_ESTATE'
  | '401K_IRA'
  | 'LIFE_INSURANCE'
  | 'VEHICLE'
  | 'IP_ROYALTIES';

export type CurrencyCode = 'HQC' | 'USD' | 'EUR' | 'GBP' | 'JPY' | 'MXN' | 'USDC';

export interface VerifiedCredential {
  id: string;
  title: string;
  issuer: string;
  category: 'DEGREE' | 'CERTIFICATION' | 'LICENSE' | 'MILITARY';
  tierWeight: number; // 0.5 - 1.0
  issuerVerified: boolean;
  liveQuizScore: number; // 0.4 - 1.0
  issuedAtIso: string;
  lastVerifiedAtIso: string;
}

export interface XpTelemetry {
  tenureYears: number;
  earnings90dUsd: number;
  incomeCv: number; // 0.0 steady -> 1.0 erratic
  onTimePayments: number;
  totalPayments: number;
  graphCentrality: number; // 0 - 1
  activeFollowers: number;
  humanAuthenticity: number; // 0 - 1
}

export interface XpBreakdown {
  credentialPts: number; // max 2000
  cashflowSeniorityPts: number; // max 2500
  paymentHistoryPts: number; // max 2500
  rwaCollateralPts: number; // max 1500
  socialReachPts: number; // max 1000
  peerModifier: number; // -500 to +500
  coreTotal: number; // 0 to 9500
  finalXp: number; // 1 to 10000
  avgDecayFactor: number;
  rwaEquityRatio: number;
  tierName: 'Prime Sovereign' | 'Prime Gold' | 'Verified Growth' | 'Core Builder' | 'Starter';
}

export interface GigPlatformStream {
  id: string;
  platform: 'DoorDash' | 'Uber Eats' | 'Amazon Flex' | 'Grubhub' | 'Fiverr' | 'eBay' | 'LinkedIn';
  connected: boolean;
  rating: number;
  completionRate: number; // 0-100
  completedUnits: number;
  unitLabel: string;
  unpaidEarningsCents: number;
  payoutBatchRef: string;
  nextPlatformPayoutIso: string;
}

export interface InstantAdvanceRecord {
  advanceId: string;
  payoutBatchRef: string;
  amountCents: number;
  feeCents: number; // Strictly 0 in Phase 1
  railUsed: 'RTP' | 'SAME_DAY_ACH';
  plaidTransferId: string;
  status: 'DISBURSED' | 'SETTLED';
  xpAtDisbursement: number;
  createdAtIso: string;
  repaymentDateIso: string;
}

export interface RwaVaultItem {
  vaultId: string;
  assetClass: AssetClass;
  label: string;
  custodianOracleRef: string;
  onchainIdentityAddr: string;
  appraisedEquityCents: number; // Kept strictly hidden from counterparties
  encumberedCents: number;
  status: 'ACTIVE' | 'LOCKED';
  updatedAtIso: string;
}

export interface P2PLoanItem {
  loanId: string;
  borrowerHandle: string;
  borrowerXp: number;
  borrowerBadges: string[];
  lenderHandle: string | null;
  principalCents: number;
  aprBps: number; // 0 for friend loans, 850 = 8.50%
  termDays: number;
  solvencyCoveragePct: number;
  repaymentSource: string;
  isFriendLoan: boolean;
  status: 'OPEN' | 'FUNDED' | 'REPAID';
  dueDateIso: string;
  interactionReceiptId?: string;
}

export interface EscrowContract {
  escrowId: string;
  title: string;
  counterpartyHandle: string;
  counterpartyXp: number;
  role: 'BUYER' | 'SELLER';
  amountCents: number;
  releaseOracle: 'DUAL_SIGN' | 'CARRIER_API' | 'AI_ARBITER';
  status: 'FUNDED' | 'RELEASED' | 'DISPUTED';
  interactionReceiptId: string;
  createdAtIso: string;
}

export interface InteractionReceipt {
  receiptId: string;
  counterpartyHandle: string;
  counterpartyXp: number;
  category: 'P2P_LOAN' | 'UNIVERSAL_ESCROW' | 'GLOBAL_FX' | 'GIG_CONTRACT';
  summary: string;
  amountLabel: string; // Obfuscated tier or public escrow terms
  timestampIso: string;
}

export interface PeerEvent {
  eventId: string;
  direction: 'RECEIVED' | 'ISSUED';
  counterpartyHandle: string;
  counterpartyXp: number;
  delta: 1 | -1;
  statement: string;
  interactionReceiptId: string | null;
  clusterDampeningCoeff: number; // 0.200 to 1.000
  effectiveXpDelta: number;
  stakedXpBond: number;
  arbitrationStatus: 'VERIFIED' | 'CHALLENGED' | 'UPHELD' | 'SLASHED';
  arbiterNotes?: string;
  pqcSignatureShort?: string; // Legacy display field, never trusted
  proof?: {
    version: 1;
    mlPublic: string;
    edPublic: string;
    mlSignature: string;
    edSignature: string;
  };
  createdAtIso: string;
}

export interface AgenticSubWallet {
  agentWalletId: string;
  name: string;
  maxSingleTxCents: number;
  dailySpendCapCents: number;
  spentTodayCents: number;
  allowedScopes: string[];
  revoked: boolean;
  pqcKeyFingerprint: string;
}

export interface FxTransferRecord {
  transferId: string;
  recipientHandle: string;
  sourceCurrency: CurrencyCode;
  targetCurrency: CurrencyCode;
  sentAmount: number;
  receivedAmount: number;
  fxRate: number;
  spreadBps: number;
  settlementMs: number;
  receiptId: string;
  createdAtIso: string;
}

export interface ZkSolvencyProof {
  proofId: string;
  claimType: 'LIQUID_FLOOR' | 'RWA_COVERAGE';
  thresholdValue: number; // USD dollars or coverage %
  satisfied: boolean;
  proofSizeKb: number;
  commitmentDigest: string;
  complianceStatus: 'OFAC · FinCEN · MiCA ZK-CLEARED';
  issuedAtIso: string;
}

export interface HaloAppState {
  handle: string;
  displayName: string;
  pqcSuiteLabel: string;
  pqcFingerprint: string;
  liquidBalanceCents: number;
  activeDebtCents: number;
  fboPayDistributionLocked: boolean;
  rtpCapableBank: boolean;
  destinationBankLabel: string;
  telemetry: XpTelemetry;
  credentials: VerifiedCredential[];
  gigStreams: GigPlatformStream[];
  advances: InstantAdvanceRecord[];
  rwaVaults: RwaVaultItem[];
  p2pLoans: P2PLoanItem[];
  yieldPoolAllocatedCents: number;
  escrows: EscrowContract[];
  receipts: InteractionReceipt[];
  peerEvents: PeerEvent[];
  slashedBondsXp: number;
  agenticWallet: AgenticSubWallet;
  fxHistory: FxTransferRecord[];
  solvencyProofs: ZkSolvencyProof[];
}
