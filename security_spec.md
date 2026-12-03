# Security Specification & Payload-First TDD

## 1. Data Invariants
1. **Owner-Only Isolation**: Every document under `/users/{userId}` and its subcollections (`/telemetry/keys`, `/telemetry/transitions`, `/sessions/{sessionId}`) is readable and writable exclusively by the verified authenticated user whose `request.auth.uid == userId` and `data.uid == request.auth.uid`.
2. **No User Enumeration & No PII Storage**: Root `/users` list queries are denied (`allow list: if false;`), and no email, phone, or physical address is written to Firestore.
3. **Parent Integrity (Master Gate)**: Subcollection documents (`telemetry/*`, `sessions/*`) cannot be created or updated unless the parent `/users/{userId}` document already exists.
4. **Immutable Ownership & Temporal Integrity**: `uid` and `createdAt` cannot be modified after creation; `createdAt` must equal `request.time` on creation, and `updatedAt` must equal `request.time` on update.
5. **Bounded Types & Strict Keys**: Every string has explicit `.size()` bounds, numeric counters are non-negative, maps are bounded (`records.size() <= 128` for keys, `<= 2500` for transitions), arrays are bounded (`<= 20`) with element type checks, and shadow/ghost fields are rejected via `hasOnly()`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Read/Write**: `auth: null` attempting `get` or `set` on `/users/u1` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: `auth: { uid: "u1", token: { email_verified: false } }` writing `/users/u1` -> `PERMISSION_DENIED`.
3. **Cross-User Profile Hijack**: `auth: { uid: "u2", token: { email_verified: true } }` reading or writing `/users/u1` -> `PERMISSION_DENIED`.
4. **UID Spoofing on Create**: `auth: { uid: "u1", token: { email_verified: true } }` writing `/users/u1` with `{ uid: "u2", ... }` -> `PERMISSION_DENIED`.
5. **Shadow / Ghost Field Injection**: Adding `{ isAdmin: true }` or `{ role: "super" }` to `UserProfile` on create or update -> `PERMISSION_DENIED`.
6. **Path ID Poisoning**: Attempting `create` at `/users/u1/sessions/invalid..id!with$chars` or >128 chars -> `PERMISSION_DENIED`.
7. **Orphaned Subcollection Write**: Creating `/users/u1/sessions/s1` when `/users/u1` does not exist -> `PERMISSION_DENIED`.
8. **Client Timestamp Tampering**: Creating `/users/u1/sessions/s1` with a backdated `createdAt` instead of `request.time` -> `PERMISSION_DENIED`.
9. **Immutable Field Mutation**: Updating `createdAt` or `uid` on `/users/u1` -> `PERMISSION_DENIED`.
10. **Value Poisoning / Resource Exhaustion**: Writing `text` > 1000 chars or `displayName` > 120 chars or negative `totalCharsTyped: -50` -> `PERMISSION_DENIED`.
11. **Unbounded Array Attack**: Writing `targetKeys` with 25 items or non-string element `[123]` in `DrillSession` -> `PERMISSION_DENIED`.
12. **Root Collection Scraping**: Executing `list` query against `/users` -> `PERMISSION_DENIED`.
