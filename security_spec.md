# White Haven Café — Security Specification (Phase 0)

## 1. Data Invariants
1. **Admin RBAC Invariant**: Only verified `jhaeldumalaon22@gmail.com`, `joeydumalaon5@gmail.com`, or UIDs explicitly listed in `/admins/{uid}` with `email_verified == true` may access `/admins`, `/auditLogs`, modify `/menuItems`, modify `/settings/store`, or manage arbitrary `/orders` and `/users`.
2. **Order Ownership & State Integrity**: An order in `/orders/{orderId}` can only be created by an authenticated, email-verified user whose `userId == request.auth.uid`, with initial `status == 'received'` and server timestamps `createdAt == request.time` and `updatedAt == request.time`.
3. **PII Isolation Invariant**: Customer contact info (`email`, `phoneNumber`, `defaultAddress`) is stored strictly inside `/users/{userId}/private/info` and is readable only by the document owner or a verified admin.
4. **Menu & Store Integrity**: Only verified admins can create, update, or delete `/menuItems/{itemId}` or update `/settings/store`. Public visitors can read menu items and store settings without accessing customer orders or PII.
5. **Audit Immutability**: `/auditLogs/{logId}` entries are append-only by verified admins (`adminUid == request.auth.uid`, `createdAt == request.time`) and can never be updated or deleted.
6. **Support & Refund Ticket Integrity**: `/supportTickets/{ticketId}` entries can only be created by verified users with `userId == request.auth.uid`, initial `status == 'open'`, no `adminResponse`, and server timestamps; only the ticket owner or an admin may read them, and only verified admins may update ticket resolution status or reply before terminal closure (`resolved` / `declined`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Order Write**: `{ userId: "guest", status: "received", ... }` -> `PERMISSION_DENIED` (fails `isVerifiedUser()`).
2. **Spoofed User ID on Order Create**: Signed in as `uidA`, payload `{ userId: "uidB", ... }` -> `PERMISSION_DENIED` (fails `incoming().userId == request.auth.uid`).
3. **State Shortcutting on Order Create**: Signed in as `uidA`, payload `{ userId: "uidA", status: "completed", ... }` -> `PERMISSION_DENIED` (fails `incoming().status == 'received'`).
4. **Shadow Field Injection on Order**: Signed in as `uidA`, payload includes `{ ..., isFreeBypass: true }` -> `PERMISSION_DENIED` (fails `keys().hasOnly(...)`).
5. **Client Timestamp Forgery**: Signed in as `uidA`, payload includes `{ ..., createdAt: "2020-01-01T00:00:00Z" }` -> `PERMISSION_DENIED` (fails `incoming().createdAt == request.time`).
6. **ID Poisoning**: Creating `/orders/invalid@id!with$chars` or 1.5KB ID -> `PERMISSION_DENIED` (fails `isValidId(orderId)`).
7. **Privilege Escalation on User Profile**: Customer `uidA` attempts to write `/admins/uidA` -> `PERMISSION_DENIED` (fails `isAdmin()`).
8. **Stamp Inflation Exploit**: Customer `uidA` attempts to update `/users/uidA` with `stampsCount: 8` from `stampsCount: 1` -> `PERMISSION_DENIED` (fails `incoming().stampsCount <= existing().stampsCount + 1`).
9. **Cross-User Order Scraping (`list` / `get`)**: Customer `uidA` queries `/orders` or `/supportTickets` without filtering `userId == uidA` -> `PERMISSION_DENIED` (fails `resource.data.userId == request.auth.uid`).
10. **PII Read Leak**: Customer `uidA` attempts `get` on `/users/uidB/private/info` -> `PERMISSION_DENIED` (fails `isOwner(userId) || isAdmin()`).
11. **Email Spoofing Admin Bypass**: Token has `email: "joeydumalaon5@gmail.com"` with `email_verified: false` -> `PERMISSION_DENIED` (fails `email_verified == true`).
12. **Menu & Refund Status Tampering by Customer**: Customer `uidA` attempts to set `price: 0` on `/menuItems/whc-cafe-latte` or `status: 'refunded'` on `/supportTickets/{ticketId}` -> `PERMISSION_DENIED` (fails `isAdmin()`).
