# Security Specification — VÉRTICE Moda Masculina

## 1. Data Invariants
1. **Strict Admin Gate**: Only `achaachadocontato@gmail.com` with `email_verified == true` or users registered in `/admins/{uid}` may access `/suppliers`, `/productCosts`, `/auditLogs`, or modify `/products`, `/settings`, `/coupons`, or fulfillment states.
2. **Supplier & Margin Isolation**: Supplier links, purchase costs, shipping costs, taxes, and margins live exclusively in `/productCosts/{productId}` (admin-only). Public `/products/{productId}` documents expose only customer-facing specs and conservative delivery windows.
3. **LGPD PII Protection**: `/users/{uid}`, `/users/{uid}/addresses/{addressId}`, and `/orders/{orderId}` restrict reads strictly to `isOwner(uid)` or `isAdmin()`. No blanket `allow list` rules exist.
4. **Payment Integrity**: Customers creating orders in `/orders/{orderId}` are strictly constrained to `paymentStatus == 'pending'` and `status == 'aguardando_pagamento'`. Customers cannot self-approve payments or skip fulfillment steps.
5. **Tracking Non-Enumeration**: `/tracking/{lookupKey}` allows only single-document `get` (keyed by SHA-256 of `orderCode:email`) and denies `list`, exposing zero PII.
6. **Immutable Audit Trail**: `/orders/{orderId}/history/{eventId}` and `/auditLogs/{logId}` forbid `update` and `delete`.
7. **Server-Side Payment Boundaries**: Cora mTLS certificates, private keys, client IDs, and card gateway tokens reside exclusively in backend `process.env`.

## 2. Dirty Dozen Negative Test Payloads
1. Customer attempts to create `/users/{uid}` with `role: "admin"` -> DENIED.
2. Customer attempts to create `/orders/{orderId}` with `paymentStatus: "paid"` -> DENIED.
3. Customer attempts to create `/orders/{orderId}` with `status: "pagamento_aprovado"` -> DENIED.
4. Customer attempts to update `/orders/{orderId}` with `status: "entregue"` or `trackingCode: "BR123"` -> DENIED.
5. Unauthenticated user attempts `list` on `/orders` or `/users` or `/tracking` -> DENIED.
6. Non-admin authenticated user attempts `get` on `/productCosts/{productId}` or `/suppliers/{supplierId}` -> DENIED.
7. Non-admin user attempts `create` on `/products/{productId}` with shadow field `isVerified: true` -> DENIED.
8. User with unverified email matching admin email attempts to read `/auditLogs` -> DENIED.
9. User injects 500-char invalid ID into `/orders/{orderId}` -> DENIED (`isValidId`).
10. Customer attempts to `delete` or `update` `/orders/{orderId}/history/{eventId}` -> DENIED.
11. Customer attempts to create `/orders/{orderId}` with spoofed `customerUid` different from `request.auth.uid` -> DENIED.
12. Customer attempts to create `/reviews/{reviewId}` with `approved: true` -> DENIED.
