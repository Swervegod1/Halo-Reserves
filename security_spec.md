# Halo Reserve Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Owner Isolation (PII & Financial Vault)**: All documents under `/users/{userId}` and its subcollections (`accounts`, `designThemes`, `bankForms`, `driveVaultItems`) are strictly readable and writable only by the authenticated, email-verified user whose `request.auth.uid == userId`.
2. **Master Gate Enforcement**: No subcollection document (`accounts`, `designThemes`, `bankForms`, `driveVaultItems`) can be created or updated unless the parent `/users/{userId}` document exists.
3. **Zero Shadow Fields & Strict Schemas**: Every `create` enforces exact required keys (`hasAll`) and allowed keys (`hasOnly`). Every `update` invokes `isValid[Entity](incoming())` first and explicitly allowlists mutated keys with `affectedKeys().hasOnly(...)`.
4. **Immutable Ownership & Temporal Integrity**: `uid`, `ownerId`, and `createdAt` can never change after creation; `createdAt == request.time` on create and `updatedAt == request.time` on create/update.
5. **Terminal State Locking**: Once a `BankFormLink` reaches `status == 'ARCHIVED'`, no subsequent updates are permitted.
6. **Path ID Hardening**: Every single-document path variable (`userId`, `accountId`, `themeId`, `formDocId`, `itemId`) must pass `isValidId()` (`^[a-zA-Z0-9_\-]+$`, `<= 128` chars) to block ID poisoning.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Profile Read**: Anonymous client attempts `GET /users/user_a`.
2. **Cross-Tenant PII Read**: Authenticated `user_b` attempts `GET /users/user_a`.
3. **Unverified Email Write**: Authenticated `user_a` with `email_verified: false` attempts `CREATE /users/user_a`.
4. **Identity Spoofing on Create**: `user_a` creates `/users/user_a/designThemes/t1` with `ownerId: "user_b"`.
5. **Shadow Ghost Field Injection**: `user_a` updates `/users/user_a` adding `"isAdmin": true`.
6. **Immutable `createdAt` Tampering**: `user_a` updates `/users/user_a` changing `createdAt`.
7. **Forged Client Timestamp**: `user_a` creates `/users/user_a/accounts/primary` with `createdAt: 2020-01-01T00:00:00Z` instead of `request.time`.
8. **ID Poisoning Attack**: `user_a` writes `/users/user_a/designThemes/<200-char-junk-id>`.
9. **Value Poisoning on Hex Color**: `user_a` writes `DesignTheme` with `accentHex: "javascript:alert(1)"`.
10. **Terminal State Violation**: `user_a` updates a `BankFormLink` whose existing `status` is `'ARCHIVED'` back to `'ACTIVE'`.
11. **Orphaned Subcollection Write**: `user_a` creates `/users/user_a/bankForms/f1` before `/users/user_a` exists (Master Gate violation).
12. **Blanket List Query Scraping**: `user_b` runs `LIST /users/user_a/accounts` attempting to enumerate another user's balances.
