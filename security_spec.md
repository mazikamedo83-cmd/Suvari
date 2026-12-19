# SUVARI — Security Specification & Production Hardening Status

## 1. Access Control & RBAC
- Owner email: `medomazika388@gmail.com` (requires `email_verified == true`).
- Delegated administrators stored in `/admins/{uid}` with `active == true` and `role` in `['super_admin', 'manager', 'staff']`.
- Only `super_admin` (or owner) may create, modify, or delete admin accounts.
- Ordinary admins cannot promote themselves or modify/disable the owner account.
- Public users have zero access to `/productPrivate`, `/orders`, `/customers`, `/inquiries`, `/admins`, `/auditLogs`, or `/media`.

## 2. Public vs Private Product Separation (Enforced)
- `/products/{productId}` — public catalog only (`sellingPrice`, `compareAtPrice`, `available`, `lowStock`, `variants[].available`, images, descriptions, 3D metadata).
  - `firestore.rules` strictly enforces `hasOnly` and forbids `costPrice`, `stockQuantity`, `soldCount`, `internalNotes`, `supplierInfo`, `variantStocks`, `profitMargin`, `margin`, and `variants[].stock`.
- `/productPrivate/{productId}` — strictly `allow read, write: if isAdmin();` (`costPrice`, `stockQuantity`, `soldCount`, `internalNotes`, `supplierInfo`, `variantStocks`).
- Public `CartItem` contains zero `costPrice` and zero internal stock counts.

## 3. Order Creation & Integrity
- Storefront checkout no longer submits client-calculated `subtotalEgp`, `discountEgp`, `shippingFeeEgp`, `totalEgp`, `costPrice`, or `costTotalEgp`.
- `placeCustomerOrder()` re-reads authoritative product prices, shipping zone fee, store free-shipping threshold, and active promotion dates before computing totals via `calculateAuthoritativeOrder()`.
- `firestore.rules` enforces exact math (`totalEgp == subtotalEgp - discountEgp + shippingFeeEgp`), forbids `costTotalEgp` and `items[].costPrice` on client creates, requires `status == 'pending'`, requires `statusHistory[0].actor == 'customer'`, and locks terminal states (`delivered`, `cancelled`) unless `isSuperAdmin()`.
- **Platform boundary (Starter Tier)**: The current Firebase project (`gen-lang-client-0591526624`) is a Google-hosted Starter Tier project without user-managed IAM or Cloud Functions deployment. Authoritative server-side order creation with Firestore transactions and atomic stock decrement requires upgrading the project to a standard GCP/Firebase project with Cloud Functions.

## 4. Order Tracking Privacy
- `/orderTracking/{orderNumber}` stores only `orderNumber`, `verificationHash` (salted SHA-256 of `orderNumber:phoneLast4`), governorate names, ETA, `status`, `itemCount`, and sanitized public `statusHistory` entries (`status`, `noteAr`, `noteEn`, `at`).
- Removed from public tracking: `phoneLast4` plaintext, `customerInitials`, `totalEgp`, customer name/phone/email/address, internal order notes, and admin `actor` emails.
- `allow list: if false;` prevents enumeration.
- Client-side lookup enforces `constantTimeEqualHex()` and `trackingRateLimiter` (5 failed attempts per 15-minute window).
- **Platform boundary (Starter Tier)**: Server-verified lookup (where even the hashed status record is never sent directly from Firestore) and true IP-based rate limiting require upgrading the project to run a Cloud Functions / backend endpoint.

## 5. Audit Log Integrity
- `/auditLogs/{logId}` requires `actorUid == request.auth.uid`, `actorEmail == request.auth.token.email`, and `createdAt == request.time`.
- `allow update, delete: if false;` enforces append-only immutability.
- **Platform boundary**: Moving audit log writes exclusively to server-side Cloud Functions requires upgrading from Starter Tier.

## 6. Storage Security (`storage.rules`)
- Default deny across all paths.
- Only `/suvari-media/{slot}/{fileName}` with allowlisted slots (`product`, `hero`, `banner`, `logo`, `category`) and safe image filenames (`.jpg`, `.jpeg`, `.png`, `.webp`, no `..` traversal) are permitted.
- Uploads/deletes restricted to verified active admins (`email_verified == true` + owner or active `/admins/{uid}`).
- MIME restricted to `image/(jpeg|png|webp)` and max size `5 MB` (`5 * 1024 * 1024`).
- Note: Deploy `storage.rules` via Firebase CLI (`firebase deploy --only storage`) or Firebase Console Storage Rules editor.
