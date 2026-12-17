# SB Chess Security Specification

## 1. Data Invariants
1. Private user documents (`/users/{userId}`) contain PII (`email`) and must only be readable/writable by the verified owner (`request.auth.uid == userId`).
2. Public profiles (`/publicProfiles/{userId}`) never contain PII (`email`) and can only be created or updated by the verified owner (`uid == request.auth.uid`).
3. Saved games (`/users/{userId}/savedGames/{gameId}`) belong strictly to the verified parent user and require parent user document existence.
4. Match records (`/matches/{matchId}`) are immutable once created and can only be created or listed by an authenticated participant (`whiteUid == auth.uid || blackUid == auth.uid`).
5. Tournaments (`/tournaments/{tournamentId}`) enforce terminal state locking once `status == 'completed'`, and participants (`/tournaments/{tournamentId}/participants/{userId}`) enforce parent tournament existence and atomic `playerCount` updates.

## 2. Dirty Dozen Adversarial Payloads
1. Unauthenticated read on `/users/u1` -> PERMISSION_DENIED
2. Non-owner read on `/users/u1` as `u2` -> PERMISSION_DENIED
3. Unverified email write on `/publicProfiles/u1` (`email_verified: false`) -> PERMISSION_DENIED
4. Shadow field injection (`isAdmin: true`) on `/publicProfiles/u1` -> PERMISSION_DENIED
5. Identity spoofing (`uid: 'victim'`) when creating `/publicProfiles/attacker` -> PERMISSION_DENIED
6. Oversized PGN (>30KB) or invalid path ID (`id.size() > 128` or special chars) on `/users/u1/savedGames/bad$id` -> PERMISSION_DENIED
7. Array overflow (>10 tags) on `/users/u1/savedGames/g1` -> PERMISSION_DENIED
8. Client timestamp forgery (`createdAt != request.time`) on `/users/u1/savedGames/g1` -> PERMISSION_DENIED
9. Mutating `ownerId` or `createdAt` during `update` on `/users/u1/savedGames/g1` -> PERMISSION_DENIED
10. Updating an immutable `/matches/m1` record -> PERMISSION_DENIED
11. Modifying a completed tournament (`status == 'completed'`) -> PERMISSION_DENIED
12. Creating a participant without parent tournament existing or spoofing `uid` -> PERMISSION_DENIED
