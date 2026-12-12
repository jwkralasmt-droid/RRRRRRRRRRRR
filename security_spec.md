# Security Specification — Joker Capital (`joker-capital`)

## 1. Data Invariants
1. A `UserProfile` at `/users/{userId}` can only be read, created, or updated by the authenticated user whose `request.auth.uid == userId`. No user can list `/users`.
2. `UserProfile.uid` and `UserProfile.createdAt` are immutable once created. `createdAt` and `updatedAt` must equal `request.time` on creation, and `updatedAt` must equal `request.time` on update.
3. An `OrderRecord` at `/orders/{orderId}` can only be created when `incoming().userId == request.auth.uid`, `status == 'sent_to_whatsapp'`, `total == subtotal + deliveryFee`, `items.size()` is between 1 and 60, and `customerPhone` matches a valid E.164 phone pattern `^\\+[1-9][0-9]{6,14}$`.
4. List queries on `/orders` strictly require `resource.data.userId == request.auth.uid` (or `isAdmin()`) so no non-admin user can scrape another customer's orders or PII.
5. Once an order reaches `cancelled` or `confirmed`, it is terminal-locked against customer updates; customers may only update `status` to `cancelled` (plus `updatedAt`). Verified admins (`isAdmin()`) may manage order status transitions.
6. Public dynamic catalog `/storefront/public` (`StorefrontConfig`) is readable via `get` only (`allow list: if false;`), contains zero PII, and can ONLY be created or updated by `isAdmin()` with strict schema and `request.time` timestamp validation.
7. Admin passcode verifier `/storefront_admin/security` (`AdminSecurityConfig`) is readable and writable ONLY by `isAdmin()` (`jwkralasmt@gmail.com` with `email_verified == true` or `/admins/{uid}`), preventing unauthenticated or customer users from reading or resetting the Admin Panel passcode.
8. No client-supplied arbitrary extra fields ("shadow fields") are permitted on any write.

## 2. Dirty Dozen Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Profile Read**: Unauthenticated client attempts `get(/users/uid1)`.
2. **Cross-User Profile Read (PII Leak)**: Signed-in `uid2` attempts `get(/users/uid1)`.
3. **User Enumeration**: Signed-in `uid1` attempts `list(/users)`.
4. **Shadow Field Injection on Profile**: `uid1` writes `{ ..., role: 'admin', isVerified: true }` to `/users/uid1`.
5. **Identity Spoofing on Order**: `uid1` creates an order with `userId: 'uid2'`.
6. **Price Tampering on Order**: `uid1` creates an order with `subtotal: 8000, deliveryFee: 2000, total: 100`.
7. **Blanket Order List Scraping**: `uid1` queries `/orders` without `where('userId', '==', uid1)`.
8. **Cross-User Order Read**: `uid2` attempts `get(/orders/orderOwnedByUid1)`.
9. **Terminal State Bypass**: `uid1` updates an order whose `status` is `'cancelled'` back to `'sent_to_whatsapp'`.
10. **Order Total Modification on Update**: `uid1` updates `total` or `items` on an existing order.
11. **Non-Admin Storefront Mutation**: Customer `uid1` attempts to overwrite prices or WhatsApp number in `/storefront/public`.
12. **Unverified Email Admin Spoof & Passcode Tampering**: Unverified email user attempts to read/write `/storefront_admin/security` or `/storefront/public`.
