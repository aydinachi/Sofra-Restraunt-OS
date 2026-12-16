# Security Specification & Threat Model — Restoran Bosna RMS

## 1. Data Invariants
1. **RBAC Role Integrity**: A user registering their profile in `/users/{userId}` can only self-assign `role == 'customer'`. Only a verified Owner (`aydinachi@gmail.com` or an existing `owner` user document) can promote or reassign staff roles (`waiter`, `chef`, `owner`, `accountant`).
2. **PII Isolation**: `/users/{userId}` documents contain `email` and `displayName` and are readable only by the document owner (`request.auth.uid == userId`) or verified `owner`/`waiter` staff (for order attribution), never via unauthenticated or cross-customer list queries.
3. **Order Ownership & Lifecycle Integrity**: Customers can create `/orders/{orderId}` only with `customerId == request.auth.uid`, initial `status == 'new'`, and server timestamp `createdAt == request.time`. Customers cannot skip states to `'ready'`, `'served'`, or `'completed'` and cannot mark their own cash payments as `'completed'`.
4. **Terminal State Locking**: Once an order reaches `'completed'` or `'cancelled'`, non-owner actors cannot modify it.
5. **Financial Ledger Immutability**: `/transactions/{transactionId}` records cannot be deleted by anyone and cannot be created or altered by customers for cash payments; Accountants have strictly read-only access to `/transactions`, `/orders`, and `/reports` (they can generate `/reports` snapshots, never modify orders, menu, or kitchen states).
6. **Temporal Integrity**: Every document `createdAt` and `updatedAt` field must strictly match `request.time`.
7. **ID & Payload Bounds**: Every document path ID is validated against `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), and all strings and arrays have explicit upper bounds.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Self-Promotion to Owner**: `CREATE /users/attacker` with `{ role: "owner", ... }` by non-admin user -> `PERMISSION_DENIED`.
2. **Ghost Field Injection (Shadow Update)**: `CREATE /orders/ord_1` with valid fields + `{ isFreeBypass: true }` -> `PERMISSION_DENIED`.
3. **Cross-Customer Order Spoofing**: `CREATE /orders/ord_2` with `customerId: "victim_uid"` while authenticated as `"attacker_uid"` -> `PERMISSION_DENIED`.
4. **State Shortcutting by Customer**: `UPDATE /orders/ord_1` by customer changing `status` from `"new"` to `"completed"` -> `PERMISSION_DENIED`.
5. **Unverified Email Spoofing**: Request with `request.auth.token.email == "aydinachi@gmail.com"` and `email_verified: false` attempting admin write -> `PERMISSION_DENIED`.
6. **Terminal Order Tampering**: `UPDATE /orders/ord_done` (already `status: "completed"`) by waiter modifying `totalBam` -> `PERMISSION_DENIED`.
7. **Accountant Privilege Escalation**: `UPDATE /menuItems/item_1` or `UPDATE /orders/ord_1` by user with `role: "accountant"` -> `PERMISSION_DENIED`.
8. **Customer Deleting Transactions**: `DELETE /transactions/tx_1` by customer or waiter -> `PERMISSION_DENIED`.
9. **Resource Poisoning via Oversized ID**: `CREATE /orders/AAAA...(200 chars)` -> `PERMISSION_DENIED` via `isValidId()`.
10. **Client-Forged Timestamp**: `CREATE /orders/ord_3` with `createdAt: "2020-01-01T00:00:00Z"` instead of `request.time` -> `PERMISSION_DENIED`.
11. **PII Blanket Scraping**: `LIST /users` by regular customer -> `PERMISSION_DENIED`.
12. **Unbounded Array Flood**: `CREATE /orders/ord_4` with `items` array containing 50+ items -> `PERMISSION_DENIED`.
