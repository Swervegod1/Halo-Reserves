import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeCredentialScore,
  computeJaccardDampening,
  computePeerModifier,
  computeXpBreakdown,
  evaluateInstantAdvance,
  evaluateZkSolvency,
  quoteAtomicFx,
} from './haloEngine';
import {
  decryptVaultState,
  encryptVaultState,
  generateHybridVaultIdentity,
  signHybridPayload,
  verifyHybridPayload,
} from './pqcVault';
import { createInitialHaloState } from '../data/seedState';

test('Jaccard graph-cluster dampening neutralizes friend rings while preserving independent vouches', () => {
  const independent = computeJaccardDampening(['@alice', '@bob'], ['@zara', '@liam']);
  assert.equal(independent, 1.0);

  const fullRingOverlap = computeJaccardDampening(
    ['@alice', '@bob', '@carol'],
    ['@alice', '@bob', '@carol'],
  );
  assert.equal(fullRingOverlap, 0.2);

  const partialOverlap = computeJaccardDampening(['@alice', '@bob'], ['@bob', '@carol']);
  // shared=1, union=3 => jaccard=1/3 => 1 / (1 + 4/3) = 3/7 = 0.429
  assert.equal(partialOverlap, 0.429);
});

test('XP Engine computes deterministic 1-10,000 breakdown and enforces credential time decay', () => {
  const now = new Date('2026-12-05T00:00:00Z');
  const fresh = computeCredentialScore(
    [
      {
        id: 'c1',
        title: 'Azure AI Engineer',
        issuer: 'Microsoft',
        category: 'CERTIFICATION',
        tierWeight: 0.75,
        issuerVerified: true,
        liveQuizScore: 1.0,
        issuedAtIso: '2026-11-01T00:00:00Z',
        lastVerifiedAtIso: '2026-12-05T00:00:00Z',
      },
    ],
    now,
  );
  const stale = computeCredentialScore(
    [
      {
        id: 'c1',
        title: 'Azure AI Engineer',
        issuer: 'Microsoft',
        category: 'CERTIFICATION',
        tierWeight: 0.75,
        issuerVerified: true,
        liveQuizScore: 1.0,
        issuedAtIso: '2020-12-05T00:00:00Z',
        lastVerifiedAtIso: '2020-12-05T00:00:00Z',
      },
    ],
    now,
  );

  assert.ok(fresh.credentialPts > stale.credentialPts);
  assert.ok(stale.avgDecayFactor < 0.8);

  const seed = createInitialHaloState();
  const xp = computeXpBreakdown({
    credentials: seed.credentials,
    telemetry: seed.telemetry,
    rwaVaults: seed.rwaVaults,
    activeDebtCents: seed.activeDebtCents,
    peerEvents: seed.peerEvents,
    slashedBondsXp: seed.slashedBondsXp,
    now,
  });

  assert.ok(xp.finalXp >= 7500 && xp.finalXp <= 9500, `Expected high-trust seed XP, got ${xp.finalXp}`);
  assert.equal(xp.finalXp, Math.max(1, Math.min(10000, xp.coreTotal + xp.peerModifier)));
});

test('Peer modifier ignores receipt-less -1 strikes and enforces [-500, +500] bounds', () => {
  const modWithoutReceipt = computePeerModifier(
    [
      {
        eventId: 'e-bad',
        direction: 'RECEIVED',
        counterpartyHandle: '@troll',
        counterpartyXp: 9000,
        delta: -1,
        statement: 'Unverified attack',
        interactionReceiptId: null,
        clusterDampeningCoeff: 1.0,
        effectiveXpDelta: -1.4,
        stakedXpBond: 0,
        arbitrationStatus: 'VERIFIED',
        pqcSignatureShort: '0x00',
        createdAtIso: '2026-12-01T00:00:00Z',
      },
    ],
    0,
  );
  assert.equal(modWithoutReceipt, 0);

  const clampedFloor = computePeerModifier([], 999);
  assert.equal(clampedFloor, -500);
});

test('Instant Advance Underwriter enforces FBO lock, LTV cap, and duplicate-batch lock', () => {
  const seed = createInitialHaloState();

  const blockedByFbo = evaluateInstantAdvance({
    xpScore: 8420,
    fboPayDistributionLocked: false,
    gigStreams: seed.gigStreams,
    existingAdvances: [],
    requestedCents: 15000,
  });
  assert.equal(blockedByFbo.approved, false);
  assert.equal(blockedByFbo.declineReason, 'PAY_DISTRIBUTION_NOT_LOCKED_TO_HALO_FBO');

  const approved = evaluateInstantAdvance({
    xpScore: 8420,
    fboPayDistributionLocked: true,
    gigStreams: seed.gigStreams,
    existingAdvances: [],
    requestedCents: 20000,
  });
  assert.equal(approved.approved, true);
  assert.equal(approved.ltvRatio, 0.9);
  assert.ok(approved.maxEligibleCents >= 20000);

  const duplicateBlocked = evaluateInstantAdvance({
    xpScore: 8420,
    fboPayDistributionLocked: true,
    gigStreams: seed.gigStreams,
    existingAdvances: [
      {
        advanceId: 'adv-1',
        payoutBatchRef: approved.activeBatchRef!,
        amountCents: 20000,
        feeCents: 0,
        railUsed: 'RTP',
        plaidTransferId: 'pld_1',
        status: 'DISBURSED',
        xpAtDisbursement: 8420,
        createdAtIso: '2026-12-05T00:00:00Z',
        repaymentDateIso: '2026-12-09T00:00:00Z',
      },
    ],
    requestedCents: 10000,
  });
  assert.equal(duplicateBlocked.approved, false);
  assert.equal(duplicateBlocked.declineReason, 'BATCH_ALREADY_ADVANCED');
});

test('Atomic FX Router quotes 15 bps cross-currency conversion and ZK Solvency proves thresholds privately', () => {
  const fx = quoteAtomicFx('USD', 'EUR', 1000);
  assert.equal(fx.spreadBps, 15);
  assert.ok(fx.targetAmount > 900 && fx.targetAmount < 930);

  const proofPass = evaluateZkSolvency({
    handle: '@swervegod',
    claimType: 'LIQUID_FLOOR',
    thresholdValue: 5000,
    liquidBalanceCents: 1248500,
    rwaEquityRatio: 2.4,
  });
  assert.equal(proofPass.satisfied, true);
  assert.ok(proofPass.proofSizeKb < 100);

  const proofFail = evaluateZkSolvency({
    handle: '@swervegod',
    claimType: 'LIQUID_FLOOR',
    thresholdValue: 50000,
    liquidBalanceCents: 1248500,
    rwaEquityRatio: 2.4,
  });
  assert.equal(proofFail.satisfied, false);
});

test('Hybrid Post-Quantum Vault (ML-KEM-1024 + X25519 + ML-DSA-87 + Ed25519) encrypts, decrypts, and dual-signs', async () => {
  const { publicBundle, secretBundle, fingerprint } = generateHybridVaultIdentity();
  assert.ok(fingerprint.startsWith('HRQ1-'));
  assert.equal(publicBundle.kemMlKem1024Pub.length, 1568);
  assert.equal(publicBundle.sigMlDsa87Pub.length, 2592);

  const payload = {
    availableBalanceCents: 1248550,
    pendingGigEarningsCents: 31240,
    rwaEquityEstimateCents: 19200000,
    updatedAtIso: '2026-12-05T22:30:00Z',
  };

  const envelope = await encryptVaultState(payload, publicBundle);
  const decrypted = await decryptVaultState(envelope, secretBundle, publicBundle.kemX25519Pub);
  assert.deepEqual(decrypted, payload);

  const message = new TextEncoder().encode('+1 XP verified testimonial');
  const sig = signHybridPayload(message, secretBundle);
  assert.equal(verifyHybridPayload(message, sig, publicBundle), true);

  const tampered = new TextEncoder().encode('+1 XP tampered testimonial');
  assert.equal(verifyHybridPayload(tampered, sig, publicBundle), false);
});

import {
  computeCosineSimilarity,
  computeSocialPlatformMetrics,
  simulateSocialScoreProjection,
} from './haloEngine';

test('Connected social platforms dynamically drive Social Reach XP and authenticity weighting', () => {
  const seed = createInitialHaloState();
  const baseMetrics = computeSocialPlatformMetrics(seed.socialAccounts, seed.telemetry.graphCentrality);
  assert.equal(baseMetrics.connectedCount, 4);
  assert.ok(baseMetrics.socialReachPts > 600 && baseMetrics.socialReachPts <= 1000);

  // Connecting Instagram and TikTok should strictly increase socialReachPts
  const allConnected = seed.socialAccounts.map((a) => ({ ...a, connected: true }));
  const upgradedMetrics = computeSocialPlatformMetrics(allConnected, seed.telemetry.graphCentrality);
  assert.equal(upgradedMetrics.connectedCount, 6);
  assert.ok(upgradedMetrics.socialReachPts > baseMetrics.socialReachPts);

  const emptyMetrics = computeSocialPlatformMetrics([], seed.telemetry.graphCentrality);
  assert.equal(emptyMetrics.socialReachPts, 0);
});

test('Social Score What-If Simulator projects positive XP gain when adding platforms and independent vouches', () => {
  const seed = createInitialHaloState();
  const current = computeXpBreakdown({
    credentials: seed.credentials,
    telemetry: seed.telemetry,
    socialAccounts: seed.socialAccounts,
    rwaVaults: seed.rwaVaults,
    activeDebtCents: seed.activeDebtCents,
    peerEvents: seed.peerEvents,
    slashedBondsXp: seed.slashedBondsXp,
  });

  const sim = simulateSocialScoreProjection({
    currentBreakdown: current,
    socialAccounts: seed.socialAccounts,
    baseGraphCentrality: seed.telemetry.graphCentrality,
    extraPlatforms: 2,
    extraFollowers: 5000,
    extraIndependentVouches: 2,
    extraCloseCircleVouches: 0,
    clearActiveStrikes: 1,
  });

  assert.ok(sim.projectedFinalXp > current.finalXp);
  assert.ok(sim.deltaXp > 50);
  assert.ok(sim.projectedSocialReachPts >= current.socialReachPts);
});

test('Cosine similarity accurately ranks identical, orthogonal, and opposite embedding vectors', () => {
  assert.equal(computeCosineSimilarity([1, 0, 0], [1, 0, 0]), 1);
  assert.equal(computeCosineSimilarity([1, 0, 0], [0, 1, 0]), 0);
  assert.equal(computeCosineSimilarity([1, 0, 0], [-1, 0, 0]), -1);
  assert.equal(computeCosineSimilarity([], []), 0);
});

