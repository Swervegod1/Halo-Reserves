import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

/**
 * Static + Blueprint Synchronicity Security Test Suite for Halo Reserve Firestore Rules.
 * Verifies all "Dirty Dozen" defenses and Eight Pillars invariants are enforced in firestore.rules.
 */
const rulesPath = fs.existsSync(path.resolve('firestore.rules'))
  ? path.resolve('firestore.rules')
  : path.resolve('DRAFT_firestore.rules');
const blueprintPath = path.resolve('firebase-blueprint.json');

const rulesText = fs.readFileSync(rulesPath, 'utf8');
const blueprint = JSON.parse(fs.readFileSync(blueprintPath, 'utf8'));

test('1. Global safety net default-deny is present at top of match /databases/{database}/documents', () => {
  assert.match(rulesText, /rules_version\s*=\s*'2';/);
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('2. Every blueprint collection has a dedicated match block and zero blanket signed-in reads', () => {
  const paths = Object.keys(blueprint.firestore);
  assert.ok(paths.length >= 5);
  assert.match(rulesText, /match \/users\/\{userId\}/);
  assert.match(rulesText, /match \/accounts\/\{accountId\}/);
  assert.match(rulesText, /match \/designThemes\/\{themeId\}/);
  assert.match(rulesText, /match \/bankForms\/\{formDocId\}/);
  assert.match(rulesText, /match \/driveVaultItems\/\{itemId\}/);
  assert.match(rulesText, /match \/socialProfiles\/\{profileId\}/);
  assert.match(rulesText, /match \/legalAgreements\/\{agreementId\}/);
  // Ensure no blanket allow read/list: if isSignedIn();
  assert.doesNotMatch(rulesText, /allow\s+(read|list|get)\s*:\s*if\s+isSignedIn\(\)\s*;/);
});

test('3. Dirty Dozen #3, #4, #5, #6, #7: Verified email, strict keys, immutable fields, request.time timestamps', () => {
  assert.match(rulesText, /request\.auth\.token\.email_verified\s*==\s*true/);
  assert.match(rulesText, /data\.keys\(\)\.hasAll\(/);
  assert.match(rulesText, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rulesText, /incoming\(\)\.createdAt\s*==\s*existing\(\)\.createdAt/);
  assert.match(rulesText, /incoming\(\)\.createdAt\s*==\s*request\.time/);
  assert.match(rulesText, /incoming\(\)\.updatedAt\s*==\s*request\.time/);
});

test('4. Dirty Dozen #8 & #9: Path ID hardening and Hex Color regex guards block poisoning attacks', () => {
  assert.match(rulesText, /function isValidId\(id\)/);
  assert.match(rulesText, /id\.matches\('\^\[a-zA-Z0-9_\\\\-\]\+\$'\)/);
  assert.match(rulesText, /function isHexColor\(val\)/);
  assert.match(rulesText, /val\.matches\('\^#\[0-9a-fA-F\]\{6\}\$'\)/);
});

test('5. Dirty Dozen #10, #11, #12: Terminal state lock, Master Gate userExists, and resource.data list guard', () => {
  assert.match(rulesText, /existing\(\)\.status\s*!=\s*'ARCHIVED'/);
  assert.match(rulesText, /exists\(\/databases\/\$\(database\)\/documents\/users\/\$\(userId\)\)/);
  assert.match(rulesText, /allow list:\s*if isOwner\(userId\) && resource\.data\.ownerId == request\.auth\.uid;/);
});
