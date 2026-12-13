import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialHaloState } from '../data/seedState';
import { signRating, verifyRating, restoreRatings } from './ratings';

const { handle, peerEvents } = createInitialHaloState();
const rating = { ...peerEvents[0], eventId: 'rating-test' };

test('hybrid rating survives storage and binds the account and rating', () => {
  const event = signRating(handle, rating);
  assert.ok(verifyRating(handle, JSON.parse(JSON.stringify(event))));
  assert.equal(verifyRating('@another', event), false);
  for (const edit of [{ statement: 'changed' }, { counterpartyXp: 1 },
    { interactionReceiptId: null }, { delta: -1 as const }, { eventId: 'copy' }]) {
    assert.equal(verifyRating(handle, { ...event, ...edit }), false);
  }
  for (const key of ['mlSignature', 'edSignature', 'edPublic', 'mlPublic'] as const) {
    const proof = { ...event.proof! };
    const original = proof[key];
    proof[key] = (original[0] === 'A' ? 'B' : 'A') + original.slice(1);
    assert.equal(verifyRating(handle, { ...event, proof }), false);
  }
});

test('reloading excludes replays, forged samples and unsigned custom events', () => {
  const signed = signRating(handle, rating);
  const changed = { ...peerEvents[0], counterpartyXp: 1 };
  assert.deepEqual(restoreRatings(handle, [rating, changed, signed, signed, ...peerEvents], peerEvents),
    [signed, ...peerEvents]);
});
