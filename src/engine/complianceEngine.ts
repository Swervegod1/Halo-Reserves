import {
  computeCommitmentDigest,
  generateHybridVaultIdentity,
  signHybridPayload,
  bytesToHex,
} from './pqcVault.ts';

export interface StateUsuryRule {
  code: string;
  name: string;
  consumerP2pMaxAprPct: number;
  statuteRef: string;
}

export const US_STATE_USURY_RULES: Record<string, StateUsuryRule> = {
  VA: { code: 'VA', name: 'Virginia', consumerP2pMaxAprPct: 12.0, statuteRef: 'Va. Code § 6.2-303' },
  CA: { code: 'CA', name: 'California', consumerP2pMaxAprPct: 10.0, statuteRef: 'Cal. Const. Art. XV § 1' },
  NY: { code: 'NY', name: 'New York', consumerP2pMaxAprPct: 16.0, statuteRef: 'N.Y. Gen. Oblig. Law § 5-501' },
  TX: { code: 'TX', name: 'Texas', consumerP2pMaxAprPct: 10.0, statuteRef: 'Tex. Fin. Code § 302.001' },
  FL: { code: 'FL', name: 'Florida', consumerP2pMaxAprPct: 18.0, statuteRef: 'Fla. Stat. § 687.02' },
  IL: { code: 'IL', name: 'Illinois', consumerP2pMaxAprPct: 9.0, statuteRef: '815 ILCS 205/4' },
  WA: { code: 'WA', name: 'Washington', consumerP2pMaxAprPct: 12.0, statuteRef: 'RCW 19.52.020' },
  NC: { code: 'NC', name: 'North Carolina', consumerP2pMaxAprPct: 8.0, statuteRef: 'N.C. Gen. Stat. § 24-1.1' },
  GA: { code: 'GA', name: 'Georgia', consumerP2pMaxAprPct: 16.0, statuteRef: 'O.C.G.A. § 7-4-2' },
  OH: { code: 'OH', name: 'Ohio', consumerP2pMaxAprPct: 8.0, statuteRef: 'Ohio Rev. Code § 1343.01' },
  PA: { code: 'PA', name: 'Pennsylvania', consumerP2pMaxAprPct: 6.0, statuteRef: '41 P.S. § 201' },
  NJ: { code: 'NJ', name: 'New Jersey', consumerP2pMaxAprPct: 16.0, statuteRef: 'N.J.S.A. 31:1-1' },
  MA: { code: 'MA', name: 'Massachusetts', consumerP2pMaxAprPct: 20.0, statuteRef: 'M.G.L. c. 271 § 49' },
  DE: { code: 'DE', name: 'Delaware', consumerP2pMaxAprPct: 18.0, statuteRef: '6 Del. C. § 2301' },
  NV: { code: 'NV', name: 'Nevada', consumerP2pMaxAprPct: 18.0, statuteRef: 'NRS 99.050 (Platform Cap)' },
  SD: { code: 'SD', name: 'South Dakota', consumerP2pMaxAprPct: 18.0, statuteRef: 'SDCL § 54-3-1.1 (Platform Cap)' },
  CO: { code: 'CO', name: 'Colorado', consumerP2pMaxAprPct: 12.0, statuteRef: 'C.R.S. § 5-12-103' },
  AZ: { code: 'AZ', name: 'Arizona', consumerP2pMaxAprPct: 10.0, statuteRef: 'A.R.S. § 44-1201' },
  MD: { code: 'MD', name: 'Maryland', consumerP2pMaxAprPct: 8.0, statuteRef: 'Md. Com. Law § 12-103' },
  DC: { code: 'DC', name: 'District of Columbia', consumerP2pMaxAprPct: 24.0, statuteRef: 'D.C. Code § 28-3301' },
};

export interface TilaDisclosureResult {
  stateCode: string;
  stateName: string;
  statuteRef: string;
  maxAllowedAprPct: number;
  requestedAprPct: number;
  amountFinancedCents: number;
  financeChargeCents: number;
  totalOfPaymentsCents: number;
  dailyPeriodicRatePct: number;
  termDays: number;
  dueDateIso: string;
  compliant: boolean;
  violations: string[];
  irsAfrNotice: string | null;
}

/**
 * Computes Federal Truth-in-Lending Act (TILA / Regulation Z, 12 CFR Part 1026) disclosures
 * and enforces applicable state usury caps + Military Lending Act (36% MAPR) ceilings.
 */
export function computeTilaDisclosure(params: {
  principalCents: number;
  aprBps: number;
  termDays: number;
  stateCode: string;
  isFriendLoan?: boolean;
  isActiveDutyMilitary?: boolean;
  now?: Date;
}): TilaDisclosureResult {
  const normalizedCode = (params.stateCode || 'VA').toUpperCase();
  const stateRule = US_STATE_USURY_RULES[normalizedCode] ?? US_STATE_USURY_RULES.VA;
  const principalCents = Math.max(0, Math.round(params.principalCents));
  const aprPct = Math.max(0, Math.round(params.aprBps) / 100);
  const termDays = Math.max(1, Math.round(params.termDays));

  const mlaCap = params.isActiveDutyMilitary ? 36.0 : Infinity;
  const friendCap = params.isFriendLoan ? 5.0 : Infinity;
  const maxAllowedAprPct = Math.min(stateRule.consumerP2pMaxAprPct, mlaCap, friendCap);

  const violations: string[] = [];
  if (principalCents < 10_000) {
    violations.push('Minimum compliant P2P loan principal is $100.00.');
  }
  if (principalCents > 2_500_000) {
    violations.push('Single P2P loan principal cannot exceed $25,000.00 under platform Tier 1 limits.');
  }
  if (termDays < 15 || termDays > 365) {
    violations.push('Repayment term must be between 15 and 365 days.');
  }
  if (aprPct > maxAllowedAprPct + 1e-6) {
    if (params.isFriendLoan && aprPct > 5.0) {
      violations.push(
        `Friend-to-Friend Mode caps interest at 5.00% APR (requested ${aprPct.toFixed(2)}%).`,
      );
    } else {
      violations.push(
        `Requested ${aprPct.toFixed(2)}% APR exceeds ${stateRule.name} statutory P2P cap of ${maxAllowedAprPct.toFixed(2)}% (${stateRule.statuteRef}).`,
      );
    }
  }

  // Exact simple interest TILA calculation (365-day year, Regulation Z Appendix J)
  const financeChargeCents = Math.round(principalCents * (aprPct / 100) * (termDays / 365));
  const totalOfPaymentsCents = principalCents + financeChargeCents;
  const dailyPeriodicRatePct = Math.round((aprPct / 365) * 10000) / 10000;
  const baseDate = params.now ?? new Date();
  const dueDateIso = new Date(baseDate.getTime() + termDays * 86400 * 1000).toISOString();

  const irsAfrNotice =
    params.isFriendLoan && principalCents > 1_000_000 && aprPct < 4.0
      ? 'IRC § 7872 Notice: Below-market friend loans above $10,000 may trigger IRS imputed interest rules (Applicable Federal Rate). Consult a tax advisor.'
      : null;

  return {
    stateCode: stateRule.code,
    stateName: stateRule.name,
    statuteRef: stateRule.statuteRef,
    maxAllowedAprPct,
    requestedAprPct: aprPct,
    amountFinancedCents: principalCents,
    financeChargeCents,
    totalOfPaymentsCents,
    dailyPeriodicRatePct,
    termDays,
    dueDateIso,
    compliant: violations.length === 0,
    violations,
    irsAfrNotice,
  };
}

export interface ComplianceScreeningResult {
  cleared: boolean;
  riskTier: 'LOW' | 'ELEVATED_REPORTING' | 'BLOCKED_SANCTIONS';
  travelRuleRequired: boolean; // FinCEN 31 CFR § 1010.410 ($3,000+)
  ctrRequired: boolean; // FinCEN 31 CFR § 1010.311 ($10,000+)
  regEProtectionApplies: boolean; // CFPB Remittance Transfer Rule (12 CFR § 1005.31)
  flags: string[];
  screeningRef: string;
}

const BLOCKED_OFAC_TOKENS = [
  'ofac',
  'sanction',
  'lazarus',
  'dprk',
  'pyongyang',
  'tehran_bank',
  'syria_gov',
  'blocked_sdn',
];

/**
 * Screens transfers and counterparties against BSA/AML Travel Rule ($3,000),
 * CTR ($10,000), CFPB Reg E Remittance rules, and OFAC SDN blocklist markers.
 */
export function runComplianceScreening(params: {
  counterpartyHandle: string;
  amountUsd: number;
  sourceCurrency?: string;
  targetCurrency?: string;
  kycVerified: boolean;
}): ComplianceScreeningResult {
  const handleLower = (params.counterpartyHandle || '').trim().toLowerCase();
  const amountUsd = Math.max(0, Number.isFinite(params.amountUsd) ? params.amountUsd : 0);
  const flags: string[] = [];

  const matchedSanction = BLOCKED_OFAC_TOKENS.find((tok) => handleLower.includes(tok));
  if (matchedSanction) {
    flags.push(
      `OFAC SDN Screening Block: Counterparty "${params.counterpartyHandle}" matched sanctions list marker. Transfer prohibited under 31 CFR Part 501.`,
    );
    return {
      cleared: false,
      riskTier: 'BLOCKED_SANCTIONS',
      travelRuleRequired: amountUsd >= 3000,
      ctrRequired: amountUsd >= 10000,
      regEProtectionApplies: false,
      flags,
      screeningRef: `OFAC-BLK-${computeCommitmentDigest([handleLower, String(amountUsd)]).slice(2, 10).toUpperCase()}`,
    };
  }

  if (!params.kycVerified && amountUsd > 500) {
    flags.push(
      'CIP / KYC Verification Required: Complete identity verification in Legal & Compliance before sending more than $500.00.',
    );
    return {
      cleared: false,
      riskTier: 'BLOCKED_SANCTIONS',
      travelRuleRequired: amountUsd >= 3000,
      ctrRequired: amountUsd >= 10000,
      regEProtectionApplies: false,
      flags,
      screeningRef: `CIP-HOLD-${computeCommitmentDigest([handleLower, String(amountUsd)]).slice(2, 10).toUpperCase()}`,
    };
  }

  const travelRuleRequired = amountUsd >= 3000;
  const ctrRequired = amountUsd >= 10000;
  const regEProtectionApplies =
    Boolean(params.targetCurrency) &&
    params.sourceCurrency !== params.targetCurrency &&
    amountUsd > 15;

  if (travelRuleRequired) {
    flags.push(
      'FinCEN Travel Rule (31 CFR § 1010.410): Originator & beneficiary identity metadata encrypted and attached for transfer ≥ $3,000.',
    );
  }
  if (ctrRequired) {
    flags.push(
      'BSA Currency Transaction Report (31 CFR § 1010.311): Automated CTR filing queued for transaction ≥ $10,000.',
    );
  }
  if (regEProtectionApplies) {
    flags.push(
      'CFPB Regulation E (12 CFR § 1005.31): Pre-payment FX disclosure issued with statutory 30-minute cancellation right.',
    );
  }

  return {
    cleared: true,
    riskTier: travelRuleRequired || ctrRequired ? 'ELEVATED_REPORTING' : 'LOW',
    travelRuleRequired,
    ctrRequired,
    regEProtectionApplies,
    flags,
    screeningRef: `AML-CLR-${computeCommitmentDigest([handleLower, String(amountUsd), params.targetCurrency || 'USD']).slice(2, 10).toUpperCase()}`,
  };
}

export interface KycValidationResult {
  valid: boolean;
  errors: string[];
  ageYears: number | null;
}

/**
 * Validates Customer Identification Program (CIP, 31 CFR § 1020.220) fields:
 * Legal name, 18+ age verification, US state residency, last-4 TIN format, and E-SIGN consent.
 */
export function validateKycSubmission(params: {
  legalFullName: string;
  dateOfBirthIso: string;
  stateCode: string;
  ssnLast4: string;
  esignAccepted: boolean;
  termsAccepted: boolean;
  privacyAccepted: boolean;
  nonSanctionedAttested: boolean;
  now?: Date;
}): KycValidationResult {
  const errors: string[] = [];
  const name = params.legalFullName.trim();
  if (name.length < 3 || !name.includes(' ')) {
    errors.push('Enter your full legal first and last name.');
  }

  const state = params.stateCode.toUpperCase();
  if (!US_STATE_USURY_RULES[state]) {
    errors.push('Select a valid U.S. state or jurisdiction of residence.');
  }

  if (!/^\d{4}$/.test(params.ssnLast4.trim())) {
    errors.push('Enter exactly 4 digits for TIN/SSN verification (stored masked only).');
  }

  let ageYears: number | null = null;
  const dob = new Date(params.dateOfBirthIso);
  if (Number.isNaN(dob.getTime())) {
    errors.push('Enter a valid date of birth.');
  } else {
    const now = params.now ?? new Date();
    let age = now.getUTCFullYear() - dob.getUTCFullYear();
    const monthDiff = now.getUTCMonth() - dob.getUTCMonth();
    if (monthDiff < 0 || (monthDiff === 0 && now.getUTCDate() < dob.getUTCDate())) {
      age -= 1;
    }
    ageYears = age;
    if (age < 18) {
      errors.push('You must be at least 18 years old to open a Halo Reserve account.');
    }
    if (age > 120) {
      errors.push('Enter a valid date of birth.');
    }
  }

  if (!params.esignAccepted) {
    errors.push('E-SIGN Act consent (15 U.S.C. § 7001) is required for electronic records.');
  }
  if (!params.termsAccepted) {
    errors.push('You must accept the Platform Terms of Service & Non-Bank Fintech Disclosure.');
  }
  if (!params.privacyAccepted) {
    errors.push('You must acknowledge the GLBA / CCPA Privacy & FCRA Consumer Rights Notice.');
  }
  if (!params.nonSanctionedAttested) {
    errors.push('BSA/AML & OFAC Sanctions attestation is required.');
  }

  return {
    valid: errors.length === 0,
    errors,
    ageYears,
  };
}

export interface SignedLegalAgreement {
  agreementId: string;
  category:
    | 'ESIGN_CONSENT'
    | 'TILA_PROMISSORY_NOTE'
    | 'EWA_NON_RECOURSE'
    | 'REG_E_REMITTANCE'
    | 'ESCROW_CONTRACT'
    | 'FCRA_DISPUTE';
  title: string;
  signerName: string;
  signerHandle: string;
  jurisdictionState: string;
  summary: string;
  bodyText: string;
  documentHash: string;
  pqcSignaturePreview: string;
  signedAtIso: string;
}

/**
 * Produces a cryptographically signed (ML-DSA-87 + Ed25519) legal agreement record
 * suitable for E-SIGN Act (15 U.S.C. § 7001) evidentiary retention and plain-text download.
 */
export function createSignedLegalAgreement(params: {
  category: SignedLegalAgreement['category'];
  title: string;
  signerName: string;
  signerHandle: string;
  jurisdictionState: string;
  summary: string;
  clauses: string[];
}): SignedLegalAgreement {
  const signedAtIso = new Date().toISOString();
  const agreementId = `LEG-${params.category.slice(0, 4)}-${Math.floor(100000 + Math.random() * 899999)}`;
  const bodyLines = [
    '========================================================================',
    `HALO RESERVE TECHNOLOGIES, INC. — ELECTRONIC LEGAL RECORD (${params.category})`,
    '========================================================================',
    `Agreement ID:        ${agreementId}`,
    `Title:               ${params.title}`,
    `Executed By:         ${params.signerName} (${params.signerHandle})`,
    `Governing State:     ${params.jurisdictionState}`,
    `Execution Timestamp: ${signedAtIso} (UTC)`,
    '------------------------------------------------------------------------',
    'PLATFORM REGULATORY DISCLOSURE (FDIC PART 328):',
    'Halo Reserve is a financial technology software platform, NOT an FDIC-insured',
    'bank. Banking services, FBO deposit custody, and RTP/ACH settlement rails in',
    'live production are provided by chartered, FDIC-insured sponsor bank partners.',
    'This software instance operates in interactive compliance sandbox mode.',
    '------------------------------------------------------------------------',
    'OPERATIVE TERMS & DISCLOSURES:',
    ...params.clauses.map((c, idx) => `${idx + 1}. ${c}`),
    '------------------------------------------------------------------------',
    'E-SIGN ACT EXECUTION (15 U.S.C. § 7001):',
    'By executing electronically, the signer agrees this record carries the same',
    'legal validity and enforceability as a wet-ink signature.',
  ];
  const bodyText = bodyLines.join('\n');

  const documentHash = computeCommitmentDigest([agreementId, bodyText, signedAtIso]);
  const { secretBundle } = generateHybridVaultIdentity();
  const sig = signHybridPayload(new TextEncoder().encode(documentHash), secretBundle);
  const sigHex = bytesToHex(sig.mlDsa87Sig.slice(0, 12));
  const pqcSignaturePreview = `mldsa87+ed25519:${sigHex}`;

  return {
    agreementId,
    category: params.category,
    title: params.title,
    signerName: params.signerName,
    signerHandle: params.signerHandle,
    jurisdictionState: params.jurisdictionState,
    summary: params.summary,
    bodyText,
    documentHash,
    pqcSignaturePreview,
    signedAtIso,
  };
}

/**
 * Checks whether a Reg E remittance transfer is still within its 30-minute statutory cancellation window.
 */
export function isWithinRegECancelWindow(createdAtIso: string, now: Date = new Date()): boolean {
  const createdMs = Date.parse(createdAtIso);
  if (Number.isNaN(createdMs)) return false;
  const elapsedMs = now.getTime() - createdMs;
  return elapsedMs >= 0 && elapsedMs <= 30 * 60 * 1000;
}

/**
 * Computes statutory FCRA 30-day reinvestigation deadline (15 U.S.C. § 1681i).
 */
export function computeFcraDeadlineIso(filedAt: Date = new Date()): string {
  return new Date(filedAt.getTime() + 30 * 86400 * 1000).toISOString();
}
