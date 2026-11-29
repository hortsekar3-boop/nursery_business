# Security Specification — SUPER GROWER NURSERY Firestore Rules

## 1. Data Invariants

1. **Workspace Isolation (Master Gate & PII Protection)**: Every catalog item (`/users/{userId}/catalog/{itemId}`) and quote/invoice (`/users/{userId}/documents/{docId}`) belongs strictly to an authenticated, email-verified user whose parent workspace document `/users/{userId}` exists. No user may read, list, create, update, or delete another user's profile, catalog items, or customer billing documents.
2. **Identity & Immutability**: `ownerId` (and `uid` on `/users/{userId}`) must always equal `request.auth.uid` and `{userId}`, and `id`, `ownerId`, and `createdAt` are strictly immutable after creation.
3. **Temporal Integrity**: `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on both create and update.
4. **Strict Schema & Volumetric Boundaries**: Every create enforces `keys().hasAll(...) && keys().hasOnly(...)`; every update is wrapped in `isValid[Entity](incoming())` and partitioned into named actions using `incoming().diff(existing()).affectedKeys().hasOnly([...])`. Every string has an explicit `.size()` upper bound, every ID matches `^[a-zA-Z0-9_\-]+$`, and `items` is bounded to `1..50` elements with `items[0] is map`.
5. **Atomic Quote Conversion & Terminal State Locking**: Marking a quotation as `Converted` requires atomically creating the referenced invoice in the same batch (`existsAfter(/databases/$(database)/documents/users/$(userId)/documents/$(incoming().convertedInvoiceId))`). Once a quotation reaches `status == 'Converted'`, it is terminally locked against further updates.
6. **Secure List Queries**: `allow list` rules explicitly enforce `isOwner(userId) && existing().ownerId == request.auth.uid` without using `get()` or `exists()`.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Target Collection | Attack Vector | Expected Result |
|---|-------------------|---------------|-----------------|
| 1 | `/users/victim-uid` | Cross-user profile PII `get` by attacker | `PERMISSION_DENIED` |
| 2 | `/users/attacker-uid` | Unverified email (`email_verified: false`) profile create | `PERMISSION_DENIED` |
| 3 | `/users/attacker-uid` | Shadow field injection (`isAdmin: true`) on user create | `PERMISSION_DENIED` |
| 4 | `/users/attacker-uid/catalog/cat-1` | Orphan catalog write before `/users/attacker-uid` exists | `PERMISSION_DENIED` |
| 5 | `/users/attacker-uid/catalog/bad$id!!` | Path ID poisoning with illegal characters / >128 bytes | `PERMISSION_DENIED` |
| 6 | `/users/attacker-uid/catalog/cat-1` | Invalid GST slab (`gstRate: 28`) or negative rate (`rate: -50`) | `PERMISSION_DENIED` |
| 7 | `/users/attacker-uid/catalog/cat-1` | Spoofed `ownerId: "victim-uid"` or forged `createdAt` timestamp | `PERMISSION_DENIED` |
| 8 | `/users/attacker-uid/documents/doc-1` | Unbounded array DoW (`items` length 51) or non-map element (`items: ["bad"]`) | `PERMISSION_DENIED` |
| 9 | `/users/attacker-uid/documents/doc-1` | Cross-user `list` query on `/users/victim-uid/documents` | `PERMISSION_DENIED` |
| 10 | `/users/attacker-uid/documents/doc-qt-1` | Fake conversion (`status: "Converted"`) without atomic invoice doc (`existsAfter` fails) | `PERMISSION_DENIED` |
| 11 | `/users/attacker-uid/documents/doc-qt-1` | Terminal state bypass — updating a quote whose `existing().status == "Converted"` | `PERMISSION_DENIED` |
| 12 | `/users/attacker-uid/documents/doc-inv-1` | Value poisoning on payment update (`paymentMode: "Crypto"`, or ghost key `discountOverride: 99`) | `PERMISSION_DENIED` |
