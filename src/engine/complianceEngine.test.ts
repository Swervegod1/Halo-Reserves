import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeFcraDeadlineIso,
  computeTilaDisclosure,
  createSignedLegalAgreement,
  isWithinRegECancelWindow,
  runComplianceScreening,
  validateKycSubmission,
} from './complianceEngine.ts';

test('TILA / Reg Z calculator enforces state usury caps and computes exact finance charge', () => {
  // California consumer P2P cap is 10.00%
  const blocked = computeTilaDisclosure({
    principalCents: 100_000, // $1,000
    aprBps: 1400, // 14.00%
    termDays: 90,
    stateCode: 'CA',
  });
  assert.equal(blocked.compliant, false);
  assert.equal(blocked.maxAllowedAprPct, 10.0);
  assert.ok(blocked.violations.some((v) => v.includes('California')));

  // Compliant loan in CA at 8.50% for 90 days
  const ok = computeTilaDisclosure({
    principalCents: 100_000,
    aprBps: 850,
    termDays: 90,
    stateCode: 'CA',
  });
  assert.equal(ok.compliant, true);
  assert.equal(ok.violations.length, 0);
  // $1,000 * 0.085 * (90/365) = $20.96 -> 2096 cents
  assert.equal(ok.financeChargeCents, 2096);
  assert.equal(ok.totalOfPaymentsCents, 102_096);
});

test('Friend-to-Friend mode caps APR at 5% and emits IRC § 7872 notice above $10,000', () => {
  const highFriend = computeTilaDisclosure({
    principalCents: 1_200_000, // $12,000
    aprBps: 0,
    termDays: 180,
    stateCode: 'VA',
    isFriendLoan: true,
  });
  assert.equal(highFriend.compliant, true);
  assert.equal(highFriend.financeChargeCents, 0);
  assert.ok(highFriend.irsAfrNotice?.includes('IRC § 7872'));

  const illegalFriend = computeTilaDisclosure({
    principalCents: 50_000,
    aprBps: 650,
    termDays: 60,
    stateCode: 'FL',
    isFriendLoan: true,
  });
  assert.equal(illegalFriend.compliant, false);
  assert.equal(illegalFriend.maxAllowedAprPct, 5.0);
});

test('BSA/AML & OFAC screening blocks sanctioned handles, flags Travel Rule ($3k) and CTR ($10k)', () => {
  const sanctioned = runComplianceScreening({
    counterpartyHandle: '@ofac_sanctioned_actor',
    amountUsd: 100,
    sourceCurrency: 'USD',
    targetCurrency: 'EUR',
    kycVerified: true,
  });
  assert.equal(sanctioned.cleared, false);
  assert.equal(sanctioned.riskTier, 'BLOCKED_SANCTIONS');

  const unverifiedHigh = runComplianceScreening({
    counterpartyHandle: '@elena_madrid',
    amountUsd: 800,
    sourceCurrency: 'USD',
    targetCurrency: 'EUR',
    kycVerified: false,
  });
  assert.equal(unverifiedHigh.cleared, false);

  const ctrTransfer = runComplianceScreening({
    counterpartyHandle: '@elena_madrid',
    amountUsd: 10_500,
    sourceCurrency: 'USD',
    targetCurrency: 'EUR',
    kycVerified: true,
  });
  assert.equal(ctrTransfer.cleared, true);
  assert.equal(ctrTransfer.travelRuleRequired, true);
  assert.equal(ctrTransfer.ctrRequired, true);
  assert.equal(ctrTransfer.regEProtectionApplies, true);
});

test('CIP / KYC validation enforces 18+ age check, 4-digit TIN, state residency, and E-SIGN consent', () => {
  const minor = validateKycSubmission({
    legalFullName: 'Alex Mercer',
    dateOfBirthIso: '2012-05-01',
    stateCode: 'VA',
    ssnLast4: '1234',
    esignAccepted: true,
    termsAccepted: true,
    privacyAccepted: true,
    nonSanctionedAttested: true,
    now: new Date('2026-12-15T00:00:00Z'),
  });
  assert.equal(minor.valid, false);
  assert.ok(minor.errors.some((e) => e.includes('18 years old')));

  const valid = validateKycSubmission({
    legalFullName: 'Chase Stemple',
    dateOfBirthIso: '1994-06-15',
    stateCode: 'VA',
    ssnLast4: '4821',
    esignAccepted: true,
    termsAccepted: true,
    privacyAccepted: true,
    nonSanctionedAttested: true,
    now: new Date('2026-12-15T00:00:00Z'),
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.errors.length, 0);
  assert.equal(valid.ageYears, 32);
});

test('E-SIGN agreement signing produces ML-DSA-87 + Ed25519 signature, Reg E window, and FCRA 30-day deadline', () => {
  const doc = createSignedLegalAgreement({
    category: 'TILA_PROMISSORY_NOTE',
    title: 'Electronic P2P Promissory Note',
    signerName: 'Chase W. Stemple',
    signerHandle: '@swervegod',
    jurisdictionState: 'VA',
    summary: '$1,000 at 6.50% APR for 90 days',
    clauses: ['Principal: $1,000.00', 'APR: 6.50%', 'Total of Payments: $1,016.03'],
  });
  assert.ok(doc.agreementId.startsWith('LEG-TILA-'));
  assert.ok(doc.documentHash.startsWith('0x'));
  assert.ok(doc.pqcSignaturePreview.startsWith('mldsa87+ed25519:'));
  assert.ok(doc.bodyText.includes('FDIC PART 328'));

  const now = new Date('2026-12-15T12:00:00Z');
  assert.equal(isWithinRegECancelWindow('2026-12-15T11:45:00Z', now), true);
  assert.equal(isWithinRegECancelWindow('2026-12-15T11:20:00Z', now), false);

  const deadline = computeFcraDeadlineIso(now);
  assert.equal(deadline, '2027-01-14T12:00:00.000Z');
});
