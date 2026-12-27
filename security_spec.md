# LOFI QUEST Admin Section — Security Specification

## 1. Data Invariants
1. **Default Deny**: Every document path not explicitly allowed is denied for both reads and writes.
2. **Public Catalog vs. Protected Administration**: Game configuration (`gameConfig/site`), `cosmetics`, `kioskItems`, `levels`, `events`, `communityLinks`, `leaderboard`, and `hiddenScores` are non-PII live game content readable by all players. Only verified admins may create, update, or delete them.
3. **Email Verification Gate**: Admin privileges require `request.auth != null && request.auth.token.email_verified == true`. Unverified emails matching an admin address are always denied.
4. **PII Isolation**: `/admins/{emailLower}` is NEVER publicly readable or listable. A signed-in user may `get` only their own document (`request.auth.token.email.lower() == emailLower`), while full listing and management require `isAdmin()`.
5. **Strict Key & Size Enforcement**: Every create enforces exact `hasAll` and `hasOnly` keys; every update invokes the `isValid*` helper AND `affectedKeys().hasOnly(...)`; every string checks `.size()`; every bounded array checks `.size() <= MAX` and first-element type.
6. **Immutable Metadata & Server Timestamps**: `id`/`itemId`/`scoreId`/`createdAt`/`addedAt`/`addedBy` cannot be altered on update. All `createdAt`/`updatedAt`/`addedAt` fields must equal `request.time`.
7. **Protected Bootstrap Admin**: `sammyayodele19@gmail.com` cannot be locked out of admin access even if `/admins` has no entry for it.

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated Write**: Anonymous write to `/gameConfig/site` with valid schema.
2. **Non-Admin Verified User Write**: Signed-in player `evil@example.com` attempting to update `/cosmetics/classic-explorer`.
3. **Email Spoofing (Unverified Admin Email)**: Token with `email: "sammyayodele19@gmail.com"` and `email_verified: false` writing `/gameConfig/site`.
4. **Shadow Field Injection (Ghost Field)**: Admin creating `/events/evt-1` with an extra key `isSystem: true`.
5. **Oversized String Poisoning**: Admin writing `/gameConfig/site` with `announcementBanner` > 240 characters.
6. **ID Poisoning**: Admin writing `/cosmetics/../../bad$id` (fails `isValidId`).
7. **Invalid Color Injection**: Admin writing `/cosmetics/new-skin` with `scarfColor: "javascript:alert(1)"` (fails hex regex).
8. **Type Poisoning on Update**: Admin updating `/levels/frostpeak-1` with `rewardCoins: "lots"` instead of a number.
9. **Timestamp Forgery**: Admin writing `/events/evt-2` with client-provided past timestamp instead of `request.time`.
10. **Immutable Field Tampering**: Admin updating `/cosmetics/crimson-ranger` trying to overwrite `createdAt` or `id`.
11. **PII Blanket Read on Admins**: Non-admin signed-in user calling `list` on `/admins` or `get` on `/admins/sammyayodele19@gmail.com`.
12. **Self-Privilege Escalation**: Non-admin user creating `/admins/attacker@example.com` with their own verified email.
