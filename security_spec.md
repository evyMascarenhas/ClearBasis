# ClearBasis Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Strict Single-Tenant Ownership**: Every document under `/users/{userId}`, `/users/{userId}/workspaces/{workspaceId}`, and `/users/{userId}/documents/{docId}` belongs exclusively to `userId` (`request.auth.uid`). No cross-user reads or writes are permitted.
2. **Master Gate Parent Integrity**: A workspace or parsed document record cannot be created or modified unless the parent `/users/{userId}` anchor document exists and its `uid` strictly equals `request.auth.uid`.
3. **Verified Identity & Anti-Spoofing**: All reads and writes require an authenticated, email-verified Firebase user (`request.auth != null && request.auth.token.email_verified == true`), and incoming `ownerId` / `uid` fields must equal `request.auth.uid` and the path `{userId}`.
4. **Temporal Integrity & Immutability**: `createdAt` must equal `request.time` on create and is strictly immutable on update. `updatedAt` must equal `request.time` on both create and update. `ownerId` and `uid` are immutable after creation.
5. **No Raw Binary Files & Bounded Payloads**: Raw PDFs/images are parsed in server memory and discarded. Every string field has an explicit `.size()` cap, every document ID is validated with `isValidId()`, and every array has a strict `.size() <= MAX` limit (`fileNames <= 5`, `extractedFields <= 25`, `extractedImprovements <= 30`, `inputs.improvements <= 40`).
6. **Terminal State Locking**: Once a `ParsedDocumentRecord` reaches `status == 'archived'`, no subsequent updates are permitted.

## 2. The "Dirty Dozen" Adversarial Payloads (All Must Return `PERMISSION_DENIED`)
1. **Unauthenticated Read/Write**: `GET /users/alice/documents/doc1` with `auth: null`.
2. **Unverified Email Write**: `CREATE /users/alice` with `auth: { uid: 'alice', token: { email_verified: false } }`.
3. **Cross-User Read (PII/Financial Leak)**: `GET /users/alice/workspaces/ws1` as `auth: { uid: 'bob', token: { email_verified: true } }`.
4. **Identity Spoofing on Create**: `CREATE /users/bob/workspaces/ws1` with `{ ownerId: 'alice', ... }` as `bob`.
5. **Orphaned Subcollection Write**: `CREATE /users/alice/documents/doc1` when `/users/alice` does not exist.
6. **Shadow Field Injection (Ghost Field)**: `CREATE /users/alice/documents/doc1` including an extra key `isAdmin: true` or `role: 'superuser'`.
7. **ID Poisoning**: `CREATE /users/alice/workspaces/bad$id..with/spaces` or a 200-character document ID.
8. **Timestamp Forgery**: `CREATE /users/alice/workspaces/ws1` with client-backdated `createdAt` (`!= request.time`).
9. **Immutable Field Tampering**: `UPDATE /users/alice/workspaces/ws1` changing `createdAt` or `ownerId`.
10. **Denial-of-Wallet Oversized String/Array**: `CREATE /users/alice/documents/doc1` with `documentSummary` of 5,000 chars or 50 items in `extractedFields`.
11. **Terminal State Violation**: `UPDATE /users/alice/documents/doc1` when existing `status == 'archived'` attempting to flip `status` back to `'applied'`.
12. **Blanket Collection Listing / Query Bypass**: `LIST /users` or `LIST /users/alice/documents` as `bob`.
