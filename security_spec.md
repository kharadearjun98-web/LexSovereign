# Security Specification: LexSovereign Legal AI Platform

## 1. Data Invariants
1. **Separate Client & Lawyer Entries**: Client profiles live strictly in `/clients/{clientId}` and Verified Lawyer directory entries live strictly in `/lawyers/{lawyerId}`.
2. **Lawyer Verification Gate**: No user may create a `/lawyers/{lawyerId}` entry unless `verificationStatus == 'verified'`, a server-issued `verificationToken` (min length 16) is present, and `barNumber` matches strict alphanumeric bar enrollment syntax. Unverified or rejected users cannot create an entry.
3. **PII Isolation**: Client emails live in `/clients/{clientId}` (readable only by owner or admin). Lawyer chambers emails and verification audit details live in `/lawyers/{lawyerId}/private/credentials` (readable only by owner or admin), keeping `/lawyers/{lawyerId}` free of private PII.
4. **Master Gate for Hearings**: A `/cases/{caseId}/hearings/{hearingId}` document cannot exist without a valid parent `/cases/{caseId}` owned by or assigned to the authenticated user.
5. **Global Consistency on Consultations**: A `/consultations/{consultationId}` document cannot be created unless the referenced `lawyerId` exists in `/lawyers/{lawyerId}`.
6. **Temporal & Identity Integrity**: All `createdAt` and `updatedAt` timestamps must equal `request.time`, owner IDs are immutable after creation, and terminal statuses (`settled`, `closed`, `declined`, `completed`) cannot be mutated by non-admins.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified Lawyer Entry Spoof**: Writing to `/lawyers/{uid}` with `verificationStatus: "pending"` or missing `verificationToken` -> `PERMISSION_DENIED`.
2. **Identity Spoofing on Client Create**: Creating `/clients/{otherUid}` with `uid: otherUid` while authenticated as `attackerUid` -> `PERMISSION_DENIED`.
3. **Shadow Field Injection on Lawyer Update**: Updating `/lawyers/{uid}` with extra field `isSuperAdmin: true` -> `PERMISSION_DENIED`.
4. **PII Cross-Read on Clients**: User A calling `get` or `list` on `/clients/{userB}` -> `PERMISSION_DENIED`.
5. **PII Cross-Read on Lawyer Private Credentials**: User A reading `/lawyers/{lawyerB}/private/credentials` -> `PERMISSION_DENIED`.
6. **Blanket List Scraping on Cases**: User A querying `/cases` without matching `ownerId` or `assignedLawyerId` -> `PERMISSION_DENIED`.
7. **Orphaned Hearing Creation**: Creating `/cases/nonExistentCase/hearings/h1` -> `PERMISSION_DENIED`.
8. **Orphaned Consultation to Unverified Non-Lawyer**: Creating `/consultations/c1` referencing a `lawyerId` not present in `/lawyers` -> `PERMISSION_DENIED`.
9. **Resource Poisoning via Oversized ID**: Creating `/cases/{1500_char_id}` -> `PERMISSION_DENIED`.
10. **Client-Forged Timestamp**: Creating `/cases/c1` with `createdAt` backdated instead of `request.time` -> `PERMISSION_DENIED`.
11. **Terminal State Bypass**: Updating a `/cases/c1` whose `status` is `'closed'` back to `'active_litigation'` as non-admin -> `PERMISSION_DENIED`.
12. **Consultation Status Hijack by Client**: Client updating `/consultations/c1` to `status: "accepted"` -> `PERMISSION_DENIED`.
