import { ml_dsa87 } from '@noble/post-quantum/ml-dsa.js';
import { ed25519 } from '@noble/curves/ed25519.js';
import type { PeerEvent } from '../types/halo';

function payload(handle: string, e: PeerEvent) {
  return new TextEncoder().encode(JSON.stringify([
    'halo-reserves/peer-rating/v1', handle, e.eventId, e.direction,
    e.counterpartyHandle, e.counterpartyXp, e.delta, e.statement,
    e.interactionReceiptId, e.clusterDampeningCoeff, e.effectiveXpDelta,
    e.createdAtIso, e.arbitrationStatus, e.stakedXpBond, e.arbiterNotes ?? null,
  ]));
}

const encode = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes));
const decode = (s: string) => Uint8Array.from(atob(s), c => c.charCodeAt(0));

// Self-contained local proofs establish integrity only. No peer identity registry exists.
export function verifyRating(handle: string, event: PeerEvent): boolean {
  try {
    const p = event.proof;
    if (!p || p.version !== 1) return false;
    const bytes = payload(handle, event);
    return ml_dsa87.verify(decode(p.mlSignature), bytes, decode(p.mlPublic)) &&
      ed25519.verify(decode(p.edSignature), bytes, decode(p.edPublic), { zip215: false });
  } catch {
    return false;
  }
}

export function signRating(handle: string, event: PeerEvent): PeerEvent {
  const bytes = payload(handle, event);
  const ml = ml_dsa87.keygen();
  const ed = ed25519.keygen();
  try {
    const signed: PeerEvent = {
      ...event,
      proof: {
        version: 1,
        mlPublic: encode(ml.publicKey), edPublic: encode(ed.publicKey),
        mlSignature: encode(ml_dsa87.sign(bytes, ml.secretKey)),
        edSignature: encode(ed25519.sign(bytes, ed.secretKey)),
      },
    };
    if (!verifyRating(handle, signed)) throw new Error('Invalid rating proof');
    return signed;
  } finally {
    ml.secretKey.fill(0);
    ed.secretKey.fill(0);
  }
}

export function restoreRatings(handle: string, events: PeerEvent[], samples: PeerEvent[]) {
  const seen = new Set<string>();
  return events.filter(event => {
    if (!event || seen.has(event.eventId)) return false;
    // Only the built-in examples may be unsigned. Their dispute state can change.
    const sample = samples.find(s => s.eventId === event.eventId);
    if (sample) {
      const original = { ...event, arbitrationStatus: sample.arbitrationStatus,
        stakedXpBond: sample.stakedXpBond, arbiterNotes: sample.arbiterNotes };
      if (event.proof || encode(payload(handle, original)) !== encode(payload(handle, sample))) return false;
    } else if (!verifyRating(handle, event)) return false;
    seen.add(event.eventId);
    return true;
  });
}
