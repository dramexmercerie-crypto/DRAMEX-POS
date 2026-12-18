# Security Specification — Caisse Mercerie POS

## 1. Data Invariants

1. **Strict Ownership & Tenant Isolation**: Every shop document (`/shops/{shopId}`) has `shopId == request.auth.uid` and `ownerId == request.auth.uid`. All subcollection documents (`transactions`, `categories`, `paymentMethods`) must belong to an existing parent shop and carry `ownerId == request.auth.uid`.
2. **Verified Identity**: All reads and writes require `request.auth != null` and `request.auth.token.email_verified == true`.
3. **Immutability**: `ownerId` and `createdAt` cannot be modified after creation.
4. **Server Temporal Integrity**: `createdAt` must equal `request.time` on creation; `updatedAt` must equal `request.time` on creation and update.
5. **Financial Type Integrity**:
   - `Transaction.type` is strictly one of `'sale' | 'expense' | 'purchase' | 'transfer'`.
   - `Transaction.amount` is strictly a positive finite number (`> 0 && <= 1000000000`).
   - `Transaction.paymentChannel` is strictly `'cash' | 'digital'`.
   - `Transaction.transferDirection` is `'none'` unless `type == 'transfer'`, in which case it is `'digital_to_cash'` or `'cash_to_digital'`.
   - `Transaction.dateStr` matches `^[0-9]{4}-[0-9]{2}-[0-9]{2}$`.
6. **Strict Schema & Bounds**: Every document enforces `keys().hasAll(...)` and `keys().hasOnly(...)` on create, `diff().affectedKeys().hasOnly(...)` on update, and `.size()` limits on all strings and IDs.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Identity Spoofing on Shop Creation**: User A (`uidA`) creates `/shops/uidB` with `ownerId: "uidB"`. -> **DENIED**
2. **Unverified Email Write**: Authenticated user with `email_verified: false` creates a transaction. -> **DENIED**
3. **Ghost / Shadow Field Injection**: Authenticated owner sends `{ ...validTransaction, isAdmin: true }`. -> **DENIED**
4. **Negative or Zero Amount Fraud**: Owner creates a `sale` or `expense` with `amount: -5000` or `amount: 0`. -> **DENIED**
5. **Client Timestamp Forgery**: Owner creates a transaction with a backdated `createdAt` instead of `request.time`. -> **DENIED**
6. **Immutable `createdAt` Tampering**: Owner updates a transaction and tries to alter `createdAt` or `ownerId`. -> **DENIED**
7. **Orphaned Subcollection Write**: Owner writes to `/shops/uidA/transactions/tx1` before `/shops/uidA` exists. -> **DENIED**
8. **ID Poisoning / Oversized Document ID**: Owner attempts to write `/shops/uidA/transactions/<200-char-invalid-id!@#>` -> **DENIED**
9. **Oversized String Exhaustion (Denial of Wallet)**: Owner sends a 5,000-char `description` string. -> **DENIED**
10. **Invalid Transfer Direction**: Owner creates a `sale` with `transferDirection: "digital_to_cash"` or a `transfer` with `transferDirection: "none"`. -> **DENIED**
11. **Cross-Tenant List Scraping**: User B queries `collection(db, 'shops/uidA/transactions')`. -> **DENIED**
12. **Blanket Shop Listing**: Any user attempts `getDocs(collection(db, 'shops'))`. -> **DENIED**
