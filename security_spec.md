# Security Specification — Cadence Project Management

## 1. Data Invariants

1. **Identity & PII Isolation**:
   - Public profiles (`users/{userId}`) never contain email addresses, phone numbers, or personal PII.
   - Private account metadata (`users/{userId}/private/{docId}`) is readable and writable exclusively by the owning verified user (`request.auth.uid == userId`).
   - Users cannot forge another user's `uid`, `ownerId`, `createdBy`, or `authorId`.
2. **Project Membership Master Gate**:
   - Every project subcollection (`sprints`, `tasks`, `subtasks`, `comments`, `invites`) derives authorization from the authoritative `/projects/{projectId}/members/{request.auth.uid}` document.
   - Removing a member document synchronously revokes read and write access across the project and all nested subcollections.
   - Self-promotion (`viewer` -> `owner`/`admin`) is strictly blocked; only `owner` or `admin` can change member roles, and `owner` role cannot be usurped.
3. **Relational & Temporal Integrity**:
   - `createdAt` and `updatedAt` timestamps must equal `request.time`.
   - `projectId`, `taskId`, `ownerId`, `createdBy`, and `authorId` are immutable after creation.
   - Tasks, sprints, subtasks, and comments cannot exist as orphans without a valid parent document.
   - Once a Sprint reaches terminal state `completed`, updates are locked except by `owner`/`admin` reopening or archiving via explicit rules.
4. **Payload Boundaries & Anti-Ghost-Field Enforcement**:
   - All creates validate exact required and allowed keys (`hasAll` + `hasOnly`).
   - All updates validate exact `affectedKeys().hasOnly(...)` per action branch and invoke `isValid[Entity](incoming())`.
   - All strings have strict `.size()` caps; `labels` array is bounded (`<= 6`) with element-type verification.
5. **Query Security**:
   - No blanket `allow list: if isSignedIn();` rules exist. List queries require membership on the parent project or `resource.data.ownerId == request.auth.uid` / `userId == request.auth.uid`.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Shadow Field Injection on Task Create**: Task payload includes `{ ..., isAdminApproved: true }` (ghost key). Must fail `keys().hasOnly(...)`.
2. **Identity Spoofing on Task Create**: `createdBy` set to victim UID (`"victim_uid"`) while authenticated as `"attacker_uid"`. Must fail `incoming().createdBy == request.auth.uid`.
3. **Unverified Email Write**: Authenticated token with `email_verified: false` attempts to create a project. Must fail `isVerifiedSignedIn()`.
4. **PII Leak Attempt**: User B attempts `get` on `/users/userA/private/info`. Must fail `request.auth.uid == userId`.
5. **Path ID Poisoning**: Creating `/projects/bad$id!with*invalidchars` or a 200-char ID. Must fail `isValidId(projectId)`.
6. **Privilege Escalation on Member Doc**: A `member` attempts to update `/projects/{id}/members/{myUid}` to `{ role: "owner" }`. Must fail tiered role check.
7. **Orphaned Task Write**: Creating a task in `/projects/nonexistent/tasks/task1` without membership. Must fail Master Gate `isProjectMember`.
8. **Timestamp Forgery**: Setting `createdAt` to a client-supplied past timestamp (`2020-01-01`). Must fail `incoming().createdAt == request.time`.
9. **Immutable Field Tampering**: Updating a task's `createdBy` or `issueKey` or `projectId`. Must fail `incoming().createdBy == existing().createdBy` and `affectedKeys().hasOnly(...)`.
10. **Denial-of-Wallet Oversized String**: Sending a 50,000-character task `title` or `description`. Must fail `.size()` check.
11. **Array Type Poisoning on Task Labels**: Sending `labels: [12345]` or an array of 20 tags. Must fail `labels.size() <= 6` and `labels[0] is string`.
12. **Blanket List Query Scraping**: Non-member queries `collection('projects')` without `ownerId == uid`, or queries `/projects/{id}/tasks` without membership. Must fail `allow list`.
