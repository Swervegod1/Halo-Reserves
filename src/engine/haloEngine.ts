import type {
  CurrencyCode,
  GigPlatformStream,
  InstantAdvanceRecord,
  PeerEvent,
  RwaVaultItem,
  SocialPlatformAccount,
  VerifiedCredential,
  XpBreakdown,
  XpTelemetry,
  ZkSolvencyProof,
} from '../types/halo.ts';
import { computeCommitmentDigest } from './pqcVault.ts';

export const CREDENTIAL_DECAY_LAMBDA = 0.05;
export const MVP_MAX_ADVANCE_CENTS = 150_000; // $1,500 hard cap
export const MVP_MIN_ADVANCE_CENTS = 2_000; // $20 minimum
export const ARBITRATION_STAKE_XP = 50;

export interface SocialPlatformMetrics {
  connectedCount: number;
  totalFollowers: number;
  weightedAuthenticity: number; // 0 - 1
  platformDiversityBonus: number; // 0 - 0.18
  avgEngagementPct: number;
  socialReachPts: number; // 0 - 1000
}

export function computeSocialPlatformMetrics(
  socialAccounts: SocialPlatformAccount[],
  baseGraphCentrality = 0.84,
): SocialPlatformMetrics {
  const connected = socialAccounts.filter((a) => a.connected);
  if (connected.length === 0) {
    return {
      connectedCount: 0,
      totalFollowers: 0,
      weightedAuthenticity: 0,
      platformDiversityBonus: 0,
      avgEngagementPct: 0,
      socialReachPts: 0,
    };
  }

  const totalFollowers = connected.reduce((sum, a) => sum + Math.max(0, a.followers), 0);
  const weightSum = connected.reduce((sum, a) => sum + Math.max(50, a.followers), 0);
  const weightedAuthenticityPct =
    connected.reduce(
      (sum, a) => sum + Math.max(50, a.followers) * Math.min(100, Math.max(0, a.humanAuthenticityPct)),
      0,
    ) / Math.max(1, weightSum);
  const weightedAuthenticity = Math.round((weightedAuthenticityPct / 100) * 1000) / 1000;
  const avgEngagementPct =
    Math.round(
      (connected.reduce((sum, a) => sum + Math.max(0, a.engagementRatePct), 0) / connected.length) *
        10,
    ) / 10;

  // Connecting more distinct verified platforms raises cross-network Sybil resistance
  const platformDiversityBonus = Math.min(0.18, connected.length * 0.03);
  const verifiedBoost = connected.filter((a) => a.verifiedBadge).length * 0.025;
  const effectiveCentrality = Math.min(
    1.0,
    baseGraphCentrality * 0.72 + platformDiversityBonus + verifiedBoost,
  );
  const reachTerm = Math.tanh(Math.log10(Math.max(0, totalFollowers) + 1) / 5.0);
  const sSoc = (0.6 * effectiveCentrality + 0.4 * reachTerm) * weightedAuthenticity;

  return {
    connectedCount: connected.length,
    totalFollowers,
    weightedAuthenticity,
    platformDiversityBonus,
    avgEngagementPct,
    socialReachPts: Math.min(1000, Math.max(0, Math.round(1000 * sSoc))),
  };
}

export function simulateSocialScoreProjection(params: {
  currentBreakdown: XpBreakdown;
  socialAccounts: SocialPlatformAccount[];
  baseGraphCentrality: number;
  extraPlatforms: number;
  extraFollowers: number;
  extraIndependentVouches: number;
  extraCloseCircleVouches: number;
  clearActiveStrikes: number;
}): {
  projectedSocialReachPts: number;
  projectedPeerModifier: number;
  projectedFinalXp: number;
  deltaXp: number;
  projectedTier: XpBreakdown['tierName'];
} {
  const currentSocial = computeSocialPlatformMetrics(
    params.socialAccounts,
    params.baseGraphCentrality,
  );
  const syntheticAccounts: SocialPlatformAccount[] = [
    ...params.socialAccounts,
    ...Array.from({ length: Math.max(0, params.extraPlatforms) }, (_, idx) => ({
      id: `sim-${idx}`,
      platform: 'LinkedIn' as const,
      username: `@sim_${idx}`,
      connected: true,
      followers: Math.round(Math.max(250, params.extraFollowers / Math.max(1, params.extraPlatforms))),
      engagementRatePct: 4.5,
      humanAuthenticityPct: 97,
      accountAgeYears: 4,
      verifiedBadge: true,
      lastAuditedIso: new Date().toISOString(),
    })),
  ];

  // If extraFollowers > 0 and extraPlatforms === 0, add followers to first connected account
  if (params.extraPlatforms === 0 && params.extraFollowers > 0 && syntheticAccounts.length > 0) {
    const firstConnectedIdx = syntheticAccounts.findIndex((a) => a.connected);
    if (firstConnectedIdx >= 0) {
      syntheticAccounts[firstConnectedIdx] = {
        ...syntheticAccounts[firstConnectedIdx],
        followers: syntheticAccounts[firstConnectedIdx].followers + params.extraFollowers,
      };
    }
  }

  const nextSocial = computeSocialPlatformMetrics(syntheticAccounts, params.baseGraphCentrality);
  const socialDelta = nextSocial.socialReachPts - currentSocial.socialReachPts;

  // Independent vouches contribute ~36 XP each; close circle ~10 XP each; clearing a strike ~44 XP
  const peerBoostDelta =
    Math.max(0, params.extraIndependentVouches) * 36 +
    Math.max(0, params.extraCloseCircleVouches) * 10 +
    Math.max(0, params.clearActiveStrikes) * 44;

  const projectedPeerModifier = Math.min(
    500,
    Math.max(-500, params.currentBreakdown.peerModifier + peerBoostDelta),
  );
  const actualPeerDelta = projectedPeerModifier - params.currentBreakdown.peerModifier;
  const projectedFinalXp = Math.max(
    1,
    Math.min(10_000, params.currentBreakdown.finalXp + socialDelta + actualPeerDelta),
  );

  return {
    projectedSocialReachPts: nextSocial.socialReachPts,
    projectedPeerModifier,
    projectedFinalXp,
    deltaXp: projectedFinalXp - params.currentBreakdown.finalXp,
    projectedTier: classifyXpTier(projectedFinalXp),
  };
}

export function computeCosineSimilarity(a: number[], b: number[]): number {
  const len = Math.min(a.length, b.length);
  if (len === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < len; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  if (denom === 0) return 0;
  return Math.round((dot / denom) * 10000) / 10000;
}

export function computeCredentialScore(
  credentials: VerifiedCredential[],
  now: Date = new Date(),
): { credentialPts: number; avgDecayFactor: number } {
  const verified = credentials.filter((c) => c.issuerVerified);
  if (verified.length === 0) {
    return { credentialPts: 0, avgDecayFactor: 1.0 };
  }

  let weightedSum = 0;
  const decayFactors: number[] = [];

  for (const cred of verified) {
    const refMs = Date.parse(cred.lastVerifiedAtIso || cred.issuedAtIso);
    const deltaYears = Math.max(0, (now.getTime() - refMs) / (365.25 * 86400 * 1000));
    const decay = Math.exp(-CREDENTIAL_DECAY_LAMBDA * deltaYears);
    decayFactors.push(decay);
    weightedSum += cred.tierWeight * cred.liveQuizScore * decay;
  }

  const sCred = Math.min(1.0, weightedSum / 3.0);
  const avgDecayFactor =
    Math.round((decayFactors.reduce((acc, v) => acc + v, 0) / decayFactors.length) * 1000) / 1000;

  return {
    credentialPts: Math.min(2000, Math.max(0, Math.round(2000 * sCred))),
    avgDecayFactor,
  };
}

export function computeRwaCoverageRatio(
  rwaVaults: RwaVaultItem[],
  activeDebtCents: number,
): number {
  const netEquityCents = rwaVaults.reduce(
    (sum, item) => sum + Math.max(0, item.appraisedEquityCents - item.encumberedCents),
    0,
  );
  if (netEquityCents <= 0) return 0;
  // Benchmark denominator when user has no active debt so pledged equity still contributes smoothly
  const effectiveDenominator = Math.max(activeDebtCents, 2_500_000); // $25k baseline credit capacity
  return Math.round((netEquityCents / effectiveDenominator) * 1000) / 1000;
}

/**
 * Jaccard Graph-Cluster Dampening:
 * gamma(u, j) = 1 / (1 + 4 * Jaccard(N(u), N(j)))
 */
export function computeJaccardDampening(
  targetNeighbors: string[],
  issuerNeighbors: string[],
): number {
  const targetSet = new Set(targetNeighbors);
  const issuerSet = new Set(issuerNeighbors);
  const unionSet = new Set([...targetSet, ...issuerSet]);

  if (unionSet.size === 0) return 1.0;

  let shared = 0;
  for (const neighbor of targetSet) {
    if (issuerSet.has(neighbor)) shared += 1;
  }

  const jaccard = shared / unionSet.size;
  return Math.round((1 / (1 + 4 * jaccard)) * 1000) / 1000;
}

export function computeEffectiveEndorsementDelta(
  issuerXp: number,
  dampeningCoeff: number,
): number {
  return Math.round(1.0 * (issuerXp / 10000) * dampeningCoeff * 100) / 100;
}

export function computeEffectiveStrikeDelta(issuerXp: number): number {
  return -Math.round((0.5 + issuerXp / 10000) * 100) / 100;
}

export function computePeerModifier(
  peerEvents: PeerEvent[],
  slashedBondsXp: number,
): number {
  let posPts = 0;
  let negPts = 0;

  for (const event of peerEvents) {
    if (event.direction !== 'RECEIVED') continue;
    if (event.delta === 1 && event.arbitrationStatus === 'VERIFIED') {
      posPts += (event.counterpartyXp / 10000) * event.clusterDampeningCoeff;
    } else if (
      event.delta === -1 &&
      event.interactionReceiptId &&
      (event.arbitrationStatus === 'VERIFIED' || event.arbitrationStatus === 'UPHELD')
    ) {
      negPts += 0.5 + event.counterpartyXp / 10000;
    }
  }

  // Scale single-unit verified peer trust events gently while honoring strict [-500, +500] bounds
  const rawModifier = Math.floor((posPts - negPts) * 40 - slashedBondsXp);
  return Math.min(500, Math.max(-500, rawModifier));
}

export function classifyXpTier(xp: number): XpBreakdown['tierName'] {
  if (xp >= 9200) return 'Prime Sovereign';
  if (xp >= 8500) return 'Prime Gold';
  if (xp >= 6500) return 'Verified Growth';
  if (xp >= 4000) return 'Core Builder';
  return 'Starter';
}

export function computeXpBreakdown(params: {
  credentials: VerifiedCredential[];
  telemetry: XpTelemetry;
  socialAccounts?: SocialPlatformAccount[];
  rwaVaults: RwaVaultItem[];
  activeDebtCents: number;
  peerEvents: PeerEvent[];
  slashedBondsXp: number;
  now?: Date;
}): XpBreakdown {
  const { credentialPts, avgDecayFactor } = computeCredentialScore(
    params.credentials,
    params.now ?? new Date(),
  );

  // Pillar 2: Employment Seniority & Gig Cashflow Velocity (max 2,500)
  const tenureTerm = 1.0 - Math.exp(-0.25 * Math.max(0, params.telemetry.tenureYears));
  const velocityTerm =
    params.telemetry.earnings90dUsd / (params.telemetry.earnings90dUsd + 15_000);
  const stabilityPenalty = Math.max(0.2, 1.0 - 0.4 * Math.max(0, params.telemetry.incomeCv));
  const sWork = 0.5 * tenureTerm + 0.5 * velocityTerm * stabilityPenalty;
  const cashflowSeniorityPts = Math.min(2500, Math.max(0, Math.round(2500 * sWork)));

  // Pillar 3: Payment & Repayment History (max 2,500)
  let sPay = 0;
  if (params.telemetry.totalPayments > 0) {
    const onTimeRatio = Math.min(
      1,
      Math.max(0, params.telemetry.onTimePayments / params.telemetry.totalPayments),
    );
    const maturity = 1.0 - Math.exp(-0.08 * params.telemetry.totalPayments);
    sPay = onTimeRatio * onTimeRatio * maturity;
  }
  const paymentHistoryPts = Math.min(2500, Math.max(0, Math.round(2500 * sPay)));

  // Pillar 4: Zero-Knowledge RWA Collateral Coverage (max 1,500)
  const rwaEquityRatio = computeRwaCoverageRatio(params.rwaVaults, params.activeDebtCents);
  const sRwa = 1.0 - Math.exp(-0.6 * Math.max(0, rwaEquityRatio));
  const rwaCollateralPts = Math.min(1500, Math.max(0, Math.round(1500 * sRwa)));

  // Pillar 5: Social Graph & Bot-Filtered Authenticity (max 1,000)
  let socialReachPts: number;
  if (params.socialAccounts && params.socialAccounts.length > 0) {
    socialReachPts = computeSocialPlatformMetrics(
      params.socialAccounts,
      params.telemetry.graphCentrality,
    ).socialReachPts;
  } else {
    const reachTerm = Math.tanh(Math.log10(Math.max(0, params.telemetry.activeFollowers) + 1) / 5.0);
    const sSoc =
      (0.6 * Math.min(1, Math.max(0, params.telemetry.graphCentrality)) + 0.4 * reachTerm) *
      Math.min(1, Math.max(0, params.telemetry.humanAuthenticity));
    socialReachPts = Math.min(1000, Math.max(0, Math.round(1000 * sSoc)));
  }

  const coreTotal =
    credentialPts +
    cashflowSeniorityPts +
    paymentHistoryPts +
    rwaCollateralPts +
    socialReachPts;

  const peerModifier = computePeerModifier(params.peerEvents, params.slashedBondsXp);
  const finalXp = Math.max(1, Math.min(10_000, coreTotal + peerModifier));

  return {
    credentialPts,
    cashflowSeniorityPts,
    paymentHistoryPts,
    rwaCollateralPts,
    socialReachPts,
    peerModifier,
    coreTotal,
    finalXp,
    avgDecayFactor,
    rwaEquityRatio,
    tierName: classifyXpTier(finalXp),
  };
}

export function xpTierCapAndLtv(xpScore: number): { tierCapCents: number; ltvRatio: number } {
  if (xpScore >= 8500) return { tierCapCents: 150_000, ltvRatio: 1.0 };
  if (xpScore >= 6500) return { tierCapCents: 75_000, ltvRatio: 0.9 };
  if (xpScore >= 4000) return { tierCapCents: 35_000, ltvRatio: 0.8 };
  if (xpScore >= 2000) return { tierCapCents: 15_000, ltvRatio: 0.7 };
  return { tierCapCents: 0, ltvRatio: 0.0 };
}

export interface UnderwritingDecision {
  approved: boolean;
  maxEligibleCents: number;
  unpaidTotalCents: number;
  ltvRatio: number;
  tierCapCents: number;
  activeBatchRef: string | null;
  declineReason:
    | null
    | 'PAY_DISTRIBUTION_NOT_LOCKED_TO_HALO_FBO'
    | 'XP_SCORE_BELOW_THRESHOLD'
    | 'NO_VERIFIED_UNPAID_EARNINGS'
    | 'BATCH_ALREADY_ADVANCED'
    | 'BELOW_MINIMUM_AMOUNT'
    | 'REQUEST_EXCEEDS_ELIGIBLE_LIMIT';
}

export function evaluateInstantAdvance(params: {
  xpScore: number;
  fboPayDistributionLocked: boolean;
  gigStreams: GigPlatformStream[];
  existingAdvances: InstantAdvanceRecord[];
  requestedCents: number;
}): UnderwritingDecision {
  const connectedStreams = params.gigStreams.filter(
    (s) => s.connected && s.unpaidEarningsCents > 0,
  );
  const unpaidTotalCents = connectedStreams.reduce((sum, s) => sum + s.unpaidEarningsCents, 0);
  const activeBatchRef = connectedStreams[0]?.payoutBatchRef ?? null;
  const { tierCapCents, ltvRatio } = xpTierCapAndLtv(params.xpScore);

  const maxEligibleCents = Math.min(
    Math.floor(unpaidTotalCents * ltvRatio),
    tierCapCents,
    MVP_MAX_ADVANCE_CENTS,
  );

  if (!params.fboPayDistributionLocked) {
    return {
      approved: false,
      maxEligibleCents: 0,
      unpaidTotalCents,
      ltvRatio,
      tierCapCents,
      activeBatchRef,
      declineReason: 'PAY_DISTRIBUTION_NOT_LOCKED_TO_HALO_FBO',
    };
  }

  if (tierCapCents === 0) {
    return {
      approved: false,
      maxEligibleCents: 0,
      unpaidTotalCents,
      ltvRatio,
      tierCapCents,
      activeBatchRef,
      declineReason: 'XP_SCORE_BELOW_THRESHOLD',
    };
  }

  if (!activeBatchRef || unpaidTotalCents <= 0) {
    return {
      approved: false,
      maxEligibleCents: 0,
      unpaidTotalCents,
      ltvRatio,
      tierCapCents,
      activeBatchRef,
      declineReason: 'NO_VERIFIED_UNPAID_EARNINGS',
    };
  }

  const batchAlreadyOpen = params.existingAdvances.some(
    (adv) => adv.payoutBatchRef === activeBatchRef && adv.status === 'DISBURSED',
  );
  if (batchAlreadyOpen) {
    return {
      approved: false,
      maxEligibleCents: 0,
      unpaidTotalCents,
      ltvRatio,
      tierCapCents,
      activeBatchRef,
      declineReason: 'BATCH_ALREADY_ADVANCED',
    };
  }

  if (params.requestedCents < MVP_MIN_ADVANCE_CENTS) {
    return {
      approved: false,
      maxEligibleCents,
      unpaidTotalCents,
      ltvRatio,
      tierCapCents,
      activeBatchRef,
      declineReason: 'BELOW_MINIMUM_AMOUNT',
    };
  }

  if (params.requestedCents > maxEligibleCents) {
    return {
      approved: false,
      maxEligibleCents,
      unpaidTotalCents,
      ltvRatio,
      tierCapCents,
      activeBatchRef,
      declineReason: 'REQUEST_EXCEEDS_ELIGIBLE_LIMIT',
    };
  }

  return {
    approved: true,
    maxEligibleCents,
    unpaidTotalCents,
    ltvRatio,
    tierCapCents,
    activeBatchRef,
    declineReason: null,
  };
}

// Mid-market FX rates per 1 USD (late-2026 benchmark)
const USD_PER_UNIT: Record<CurrencyCode, number> = {
  USD: 1.0,
  HQC: 1.0, // Native Halo Credit pegged 1:1 to multi-sovereign USD basket
  USDC: 1.0,
  EUR: 1.085,
  GBP: 1.275,
  JPY: 0.0067,
  MXN: 0.056,
};

export interface FxQuote {
  sourceCurrency: CurrencyCode;
  targetCurrency: CurrencyCode;
  sourceAmount: number;
  targetAmount: number;
  midMarketRate: number;
  effectiveRate: number;
  spreadBps: number;
  feeUsdEquivalent: number;
  estimatedSettlementMs: number;
}

export function quoteAtomicFx(
  sourceCurrency: CurrencyCode,
  targetCurrency: CurrencyCode,
  sourceAmount: number,
): FxQuote {
  const safeAmount = Math.max(0, sourceAmount);
  const midMarketRate = USD_PER_UNIT[sourceCurrency] / USD_PER_UNIT[targetCurrency];
  const spreadBps = sourceCurrency === targetCurrency ? 0 : 15; // 0.15% atomic liquidity spread
  const effectiveRate = midMarketRate * (1 - spreadBps / 10_000);
  const targetAmount = Math.round(safeAmount * effectiveRate * 100) / 100;
  const usdEquivalent = safeAmount * USD_PER_UNIT[sourceCurrency];
  const feeUsdEquivalent = Math.round(usdEquivalent * (spreadBps / 10_000) * 100) / 100;

  return {
    sourceCurrency,
    targetCurrency,
    sourceAmount: safeAmount,
    targetAmount,
    midMarketRate: Math.round(midMarketRate * 10000) / 10000,
    effectiveRate: Math.round(effectiveRate * 10000) / 10000,
    spreadBps,
    feeUsdEquivalent,
    estimatedSettlementMs: sourceCurrency === targetCurrency ? 240 : 620,
  };
}

export function evaluateZkSolvency(params: {
  handle: string;
  claimType: 'LIQUID_FLOOR' | 'RWA_COVERAGE';
  thresholdValue: number;
  liquidBalanceCents: number;
  rwaEquityRatio: number;
}): ZkSolvencyProof {
  const actualValue =
    params.claimType === 'LIQUID_FLOOR'
      ? params.liquidBalanceCents / 100
      : Math.round(params.rwaEquityRatio * 100);

  const satisfied = actualValue >= params.thresholdValue;
  const nowIso = new Date().toISOString();
  const digest = computeCommitmentDigest([
    params.handle,
    params.claimType,
    String(params.thresholdValue),
    String(satisfied),
    nowIso,
  ]);

  return {
    proofId: `ZKP-${digest.slice(2, 10).toUpperCase()}`,
    claimType: params.claimType,
    thresholdValue: params.thresholdValue,
    satisfied,
    proofSizeKb: 74.2, // LaBRADOR lattice succinct proof (<100KB)
    commitmentDigest: digest,
    complianceStatus: 'OFAC · FinCEN · MiCA ZK-CLEARED',
    issuedAtIso: nowIso,
  };
}

export interface YearProjection {
  year: number;
  phase: string;
  activeUsers: number;
  blendedCac: number;
  tpvBillions: number;
  p2pVolumeBillions: number;
  b2bQueriesMillions: number;
  grossRevenueMillions: number;
  grossMarginPct: number;
  ebitdaMillions: number;
  impliedValuationBillions: number;
}

export function projectFiveYearValuation(
  userScaleMultiplier = 1.0,
  valuationMultiple = 14,
): YearProjection[] {
  const base: Array<Omit<YearProjection, 'impliedValuationBillions'>> = [
    {
      year: 1,
      phase: 'Gig Wedge',
      activeUsers: 400_000,
      blendedCac: 14,
      tpvBillions: 2.4,
      p2pVolumeBillions: 0.15,
      b2bQueriesMillions: 1.2,
      grossRevenueMillions: 10.4,
      grossMarginPct: 76,
      ebitdaMillions: -4.2,
    },
    {
      year: 2,
      phase: 'P2P + Escrow',
      activeUsers: 2_100_000,
      blendedCac: 18,
      tpvBillions: 16.8,
      p2pVolumeBillions: 1.4,
      b2bQueriesMillions: 18,
      grossRevenueMillions: 99.5,
      grossMarginPct: 82,
      ebitdaMillions: 24.5,
    },
    {
      year: 3,
      phase: 'RWA + FX',
      activeUsers: 7_500_000,
      blendedCac: 21,
      tpvBillions: 74.0,
      p2pVolumeBillions: 6.8,
      b2bQueriesMillions: 95,
      grossRevenueMillions: 462.0,
      grossMarginPct: 86,
      ebitdaMillions: 198.0,
    },
    {
      year: 4,
      phase: 'Merchant + B2B',
      activeUsers: 20_000_000,
      blendedCac: 24,
      tpvBillions: 225.0,
      p2pVolumeBillions: 22.5,
      b2bQueriesMillions: 340,
      grossRevenueMillions: 1470.0,
      grossMarginPct: 89,
      ebitdaMillions: 765.0,
    },
    {
      year: 5,
      phase: 'Global Scale',
      activeUsers: 48_000_000,
      blendedCac: 26,
      tpvBillions: 580.0,
      p2pVolumeBillions: 58.0,
      b2bQueriesMillions: 920,
      grossRevenueMillions: 3750.0,
      grossMarginPct: 91,
      ebitdaMillions: 2210.0,
    },
  ];

  const m = Math.max(0.4, Math.min(2.0, userScaleMultiplier));
  return base.map((row) => {
    const rev = Math.round(row.grossRevenueMillions * m * 10) / 10;
    const ebitda =
      row.ebitdaMillions < 0
        ? Math.round(row.ebitdaMillions * 10) / 10
        : Math.round(row.ebitdaMillions * m * 10) / 10;
    return {
      ...row,
      activeUsers: Math.round(row.activeUsers * m),
      tpvBillions: Math.round(row.tpvBillions * m * 10) / 10,
      p2pVolumeBillions: Math.round(row.p2pVolumeBillions * m * 100) / 100,
      b2bQueriesMillions: Math.round(row.b2bQueriesMillions * m * 10) / 10,
      grossRevenueMillions: rev,
      ebitdaMillions: ebitda,
      impliedValuationBillions: Math.round(((rev * valuationMultiple) / 1000) * 100) / 100,
    };
  });
}

export function formatUsd(cents: number): string {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}
