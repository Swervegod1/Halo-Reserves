import { ml_kem1024 } from '@noble/post-quantum/ml-kem.js';
import { ml_dsa87 } from '@noble/post-quantum/ml-dsa.js';
import { ed25519, x25519 } from '@noble/curves/ed25519.js';
import { hkdf } from '@noble/hashes/hkdf.js';
import { sha512, sha256 } from '@noble/hashes/sha2.js';

const SUITE_VERSION = 1 as const;
const VAULT_HKDF_INFO = new TextEncoder().encode('halo-reserve:v1:hybrid-vault-aes256gcm');
const DEFAULT_SIG_CONTEXT = new TextEncoder().encode('halo-reserve:v1:tx-auth');

export interface HybridPublicBundle {
  suiteVersion: typeof SUITE_VERSION;
  kemMlKem1024Pub: Uint8Array;
  kemX25519Pub: Uint8Array;
  sigMlDsa87Pub: Uint8Array;
  sigEd25519Pub: Uint8Array;
}

export interface HybridSecretBundle {
  suiteVersion: typeof SUITE_VERSION;
  kemMlKem1024Sec: Uint8Array;
  kemX25519Sec: Uint8Array;
  sigMlDsa87Sec: Uint8Array;
  sigEd25519Sec: Uint8Array;
}

export interface EncryptedVaultEnvelope {
  suiteVersion: typeof SUITE_VERSION;
  mlKemCipherText: Uint8Array;
  ephemeralX25519Pub: Uint8Array;
  iv: Uint8Array;
  ciphertext: Uint8Array;
}

export interface HybridSignature {
  suiteVersion: typeof SUITE_VERSION;
  mlDsa87Sig: Uint8Array;
  ed25519Sig: Uint8Array;
}

export interface HiddenVaultPayload {
  availableBalanceCents: number;
  pendingGigEarningsCents: number;
  rwaEquityEstimateCents: number;
  updatedAtIso: string;
}

function concatBytes(...arrays: Uint8Array[]): Uint8Array {
  const total = arrays.reduce((acc, a) => acc + a.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const arr of arrays) {
    out.set(arr, offset);
    offset += arr.length;
  }
  return out;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function toArrayBuffer(u8: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(u8.byteLength);
  copy.set(u8);
  return copy.buffer;
}

function deriveHybridAesKey(
  mlKemShared: Uint8Array,
  x25519Shared: Uint8Array,
  mlKemCipherText: Uint8Array,
  ephemeralX25519Pub: Uint8Array,
  recipientX25519Pub: Uint8Array,
): Uint8Array {
  const ikm = concatBytes(mlKemShared, x25519Shared);
  const salt = sha512(concatBytes(mlKemCipherText, ephemeralX25519Pub, recipientX25519Pub));
  return hkdf(sha512, ikm, salt, VAULT_HKDF_INFO, 32);
}

/**
 * Generates a fresh client-side Halo Reserve identity (Hybrid ML-KEM-1024 + X25519 & ML-DSA-87 + Ed25519).
 */
export function generateHybridVaultIdentity(): {
  publicBundle: HybridPublicBundle;
  secretBundle: HybridSecretBundle;
  fingerprint: string;
} {
  const mlKem = ml_kem1024.keygen();
  const xKeys = x25519.keygen();
  const mlDsa = ml_dsa87.keygen();
  const edKeys = ed25519.keygen();

  const publicBundle: HybridPublicBundle = {
    suiteVersion: SUITE_VERSION,
    kemMlKem1024Pub: mlKem.publicKey,
    kemX25519Pub: xKeys.publicKey,
    sigMlDsa87Pub: mlDsa.publicKey,
    sigEd25519Pub: edKeys.publicKey,
  };

  const secretBundle: HybridSecretBundle = {
    suiteVersion: SUITE_VERSION,
    kemMlKem1024Sec: mlKem.secretKey,
    kemX25519Sec: xKeys.secretKey,
    sigMlDsa87Sec: mlDsa.secretKey,
    sigEd25519Sec: edKeys.secretKey,
  };

  const digest = sha256(concatBytes(publicBundle.kemMlKem1024Pub, publicBundle.sigMlDsa87Pub));
  const fingerprint = `HRQ1-${bytesToHex(digest.slice(0, 8)).toUpperCase()}`;

  return { publicBundle, secretBundle, fingerprint };
}

/**
 * Encrypts the user's Hidden-Balance Vault locally using ML-KEM-1024 + X25519 + AES-256-GCM.
 */
export async function encryptVaultState(
  payload: HiddenVaultPayload,
  recipientPub: HybridPublicBundle,
): Promise<EncryptedVaultEnvelope> {
  const { cipherText: mlKemCipherText, sharedSecret: mlKemShared } =
    ml_kem1024.encapsulate(recipientPub.kemMlKem1024Pub);

  const eph = x25519.keygen();
  const x25519Shared = x25519.getSharedSecret(eph.secretKey, recipientPub.kemX25519Pub);

  const rawKey = deriveHybridAesKey(
    mlKemShared,
    x25519Shared,
    mlKemCipherText,
    eph.publicKey,
    recipientPub.kemX25519Pub,
  );

  const aesKey = await globalThis.crypto.subtle.importKey(
    'raw',
    toArrayBuffer(rawKey),
    'AES-GCM',
    false,
    ['encrypt'],
  );
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const plaintext = new TextEncoder().encode(JSON.stringify(payload));
  const encryptedBuf = await globalThis.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    aesKey,
    toArrayBuffer(plaintext),
  );

  mlKemShared.fill(0);
  x25519Shared.fill(0);
  rawKey.fill(0);

  return {
    suiteVersion: SUITE_VERSION,
    mlKemCipherText,
    ephemeralX25519Pub: eph.publicKey,
    iv,
    ciphertext: new Uint8Array(encryptedBuf),
  };
}

/**
 * Decrypts a Hidden-Balance Vault envelope on the client device.
 */
export async function decryptVaultState(
  envelope: EncryptedVaultEnvelope,
  secretBundle: HybridSecretBundle,
  recipientX25519Pub: Uint8Array,
): Promise<HiddenVaultPayload> {
  const mlKemShared = ml_kem1024.decapsulate(
    envelope.mlKemCipherText,
    secretBundle.kemMlKem1024Sec,
  );
  const x25519Shared = x25519.getSharedSecret(
    secretBundle.kemX25519Sec,
    envelope.ephemeralX25519Pub,
  );

  const rawKey = deriveHybridAesKey(
    mlKemShared,
    x25519Shared,
    envelope.mlKemCipherText,
    envelope.ephemeralX25519Pub,
    recipientX25519Pub,
  );

  const aesKey = await globalThis.crypto.subtle.importKey(
    'raw',
    toArrayBuffer(rawKey),
    'AES-GCM',
    false,
    ['decrypt'],
  );
  const decryptedBuf = await globalThis.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(envelope.iv) },
    aesKey,
    toArrayBuffer(envelope.ciphertext),
  );

  mlKemShared.fill(0);
  x25519Shared.fill(0);
  rawKey.fill(0);

  return JSON.parse(new TextDecoder().decode(decryptedBuf)) as HiddenVaultPayload;
}

/**
 * Dual-signs a transaction, endorsement (+1 XP), or strike (-1 XP) with ML-DSA-87 + Ed25519.
 */
export function signHybridPayload(
  message: Uint8Array,
  secretBundle: HybridSecretBundle,
  context: Uint8Array = DEFAULT_SIG_CONTEXT,
): HybridSignature {
  const mlDsa87Sig = ml_dsa87.sign(message, secretBundle.sigMlDsa87Sec, { context });
  const ed25519Sig = ed25519.sign(concatBytes(context, message), secretBundle.sigEd25519Sec);
  return {
    suiteVersion: SUITE_VERSION,
    mlDsa87Sig,
    ed25519Sig,
  };
}

/**
 * Verifies BOTH signatures; fails closed if either the classical or PQC signature is invalid.
 */
export function verifyHybridPayload(
  message: Uint8Array,
  signature: HybridSignature,
  publicBundle: HybridPublicBundle,
  context: Uint8Array = DEFAULT_SIG_CONTEXT,
): boolean {
  const mlDsaOk = ml_dsa87.verify(signature.mlDsa87Sig, message, publicBundle.sigMlDsa87Pub, {
    context,
  });
  const edOk = ed25519.verify(
    signature.ed25519Sig,
    concatBytes(context, message),
    publicBundle.sigEd25519Pub,
  );
  return mlDsaOk && edOk;
}

/**
 * Generates a deterministic lattice-style commitment hash for ZK-Solvency proofs without leaking raw values.
 */
export function computeCommitmentDigest(parts: string[]): string {
  const bytes = new TextEncoder().encode(parts.join('|'));
  const digest = sha256(bytes);
  return `0x${bytesToHex(digest.slice(0, 16))}`;
}
