# Security Specification — Cisteks Studio Analysis

## 1. Data Invariants
1. **Strict Ownership**: A user can only read, list, create, update, or delete `/users/{userId}`, `/users/{userId}/reviews/{reviewId}`, and `/users/{userId}/workspace/{workspaceId}` when `request.auth != null`, `request.auth.token.email_verified == true`, and `request.auth.uid == userId`.
2. **Master Gate Integrity**: A review, workspace, or community post cannot be created unless `/users/{userId}` exists.
3. **Immutable Identity & Timestamps**: `uid`, `ownerId`, `authorUid`, `id`, and `createdAt` are immutable after creation; `createdAt` and `updatedAt` must equal `request.time`.
4. **Bounded Resource Sizes**: All strings have explicit `.size()` caps, IDs match `^[a-zA-Z0-9_\-]+$`, and all arrays (`sessions`, `sections`, `positives`, `negatives`, `tabs`) are strictly bounded.
5. **Zero PII Leakage**: `allow list` on `/users` is strictly `false`; `allow get` is strictly owner-only. `/communityReviews/{postId}` and `/workProfiles/{profileId}` store zero emails/PII and only allow `get`/`list` when `isPublished == true` / `isPublic == true`.
6. **Canonical Work Profile Integrity**: `/workProfiles/{profileId}` requires `isVerifiedUser()`, valid `profileId`, existing `/users/{uid}`, immutable `id`, `workKey`, `createdByUid`, `createdAt`, and strict size caps on `title`, `coverImage`, and `summary`.

## 2. The "Dirty Dozen" Adversarial Payloads
1. Unauthenticated read/write to `/users/uid1/reviews/rev_1`.
2. Authenticated user with `email_verified: false` attempting to create `/users/uid1` or `/workProfiles/wp_test`.
3. Cross-user read (`uid2` reading `/users/uid1/reviews/rev_1`).
4. Cross-user list (`uid2` listing `/users/uid1/reviews`).
5. Identity spoofing on create (`uid1` creating `/users/uid1/reviews/rev_1` with `ownerId: "uid2"`, or `/workProfiles/wp_1` with `createdByUid: "uid2"`).
6. Shadow field injection (`isAdmin: true` in `/users/uid1`, `/communityReviews/post_1`, or `/workProfiles/wp_1`).
7. ID poisoning (`reviewId` or `profileId` of 500 chars or containing invalid characters `/../`).
8. Timestamp spoofing (`createdAt` or `updatedAt` set to a client-chosen past date instead of `request.time`).
9. Mutating immutable `ownerId`, `createdByUid`, `workKey`, or `createdAt` on update.
10. Unbounded array/string DoS (`verdictText` > 50,000 chars, `summary` > 1,500 chars, or `positives` > 100 items).
11. Invalid enum value (`category: "Comic"` or `generationMode: "hack"`).
12. Orphaned subcollection or profile write before parent `/users/{userId}` document exists.
