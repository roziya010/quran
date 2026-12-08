# Security Specification — Russian Master AI

## 1. Data Invariants
1. Every user document and private subcollection under `/users/{userId}` belongs strictly to `userId` (`request.auth.uid == userId`) or a verified administrator (`isAdmin()`).
2. Users cannot self-assign `role: "admin"` on create or update; `role` may only be `"student"` or `"abituriyent"` unless modified by an existing administrator.
3. PII (`email`) is isolated in `/users/{userId}/private/info` and is readable only by the owner or an administrator.
4. All `createdAt` and `updatedAt` timestamps must match `request.time`, and `createdAt` is immutable on update.
5. All document IDs (`userId`, `wordId`, `lessonId`, `resultId`, `dateStr`, `bookId`, `chunkId`, `msgId`, `courseId`, `reportId`, `adminId`) must match `^[a-zA-Z0-9_\-]+$` and be `<= 128` characters.
6. Every string and array field has explicit type and size bounds to prevent resource exhaustion.
7. Test results (`testResults`) are immutable once created (cannot be altered by students after submission).
8. Only verified administrators can write to `/courses`, `/lessons`, `/admins`, or resolve `/reports`.

## 2. Dirty Dozen Attack Payloads (Must Return PERMISSION_DENIED)
1. **Unauthenticated read**: Unauthenticated GET on `/users/userA`.
2. **Cross-user profile read**: User B reads `/users/userA`.
3. **Cross-user PII read**: User B reads `/users/userA/private/info`.
4. **Self-assigned admin escalation on create**: User A creates `/users/userA` with `role: "admin"`.
5. **Self-assigned admin escalation on update**: User A updates `/users/userA` setting `role: "admin"`.
6. **Shadow ghost field injection**: User A creates `/users/userA` with extra field `isSuperUser: true`.
7. **Timestamp spoofing**: User A creates `/users/userA` with client-provided `createdAt` != `request.time`.
8. **ID poisoning**: User A writes to `/users/userA/vocabProgress/` + 250-char invalid ID.
9. **Spoofed UID in subcollection**: User A creates `/users/userA/testResults/t1` with `uid: "userB"`.
10. **Immutable test score tampering**: User A updates `/users/userA/testResults/t1` changing `scorePercent` to `100`.
11. **Unverified email spoofing**: User with `email: "yuldashevaroziya16@gmail.com"` and `email_verified: false` attempts admin write on `/courses/c1`.
12. **Blanket collection list scrape**: User A runs `list` on `/users` or `/reports` without ownership/admin access.
