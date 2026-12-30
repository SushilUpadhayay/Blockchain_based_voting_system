# Blockchain-Based Multi-Election Voting System: Master Schema Reference

This document serves as the **master reference** for generating UML/PlantUML schema diagrams, Entity-Relationship (ER) diagrams, relationship maps, authentication flow diagrams, and database technical report content. All descriptions, field names, cardinalities, and business constraints reflect the active production backend implementation.

---

## 1. System Overview

The **Blockchain-Based Multi-Election Voting System** uses a hybrid architecture balancing on-chain transparency with off-chain privacy and scalability:

* **On-Chain Layer (`Voting.sol`)**: Serves as the immutable single source of truth for election metadata, candidate registries, authorized voter whitelists (`registeredVoters`), cast ballot records, and official vote tallies.
* **Off-Chain Layer (MongoDB via Mongoose)**: Manages User Personally Identifiable Information (PII), multi-election lifecycle metadata, pre-uploaded voter rosters, registration verifier invitations, document OCR extraction records, and transient authentication state (OTPs, rate limits, web3 nonces).

---

## 2. Core Entities

The system architecture comprises **11 key entities** (top-level collections and structured subdocuments):

1. **`User`**: Primary entity representing registered voters, system superadmins, and registration verifiers.
2. **`Election`**: Central metadata record tracking election configuration, scheduling, and admin/verifier bindings.
3. **`Candidate`**: Off-chain supplementary metadata (party affiliation, photo path) linked to on-chain candidate IDs.
4. **`VoterRoster`**: Pre-uploaded official voter whitelist for an election, used for identity classification and invite token redemption.
5. **`VerifierInvite`**: Secure invitation records issued by SuperAdmins to onboard election registration verifiers.
6. **`ElectionRegistration`**: Embedded subdocument in `User.elections[]` tracking per-election voter enrollment and on-chain synchronization status.
7. **`AdminRole`**: Embedded subdocument in `User.adminRoles[]` storing election-scoped administrative or verification privileges.
8. **`OcrData`**: Embedded subdocument in `User.ocrData` holding structured identity fields extracted from citizenship document scans.
9. **`Otp`**: Dedicated TTL collection for persistent, purpose-scoped one-time passcodes.
10. **`OtpRateLimit`** *(Model: `OtpLimit`)*: Dedicated collection tracking OTP request velocity and lockout timestamps per email and purpose.
11. **`Nonce`**: Dedicated TTL collection storing ephemeral challenge messages for Web3 cryptographic wallet authentication.

---

## 3. Field Summary

### 3.1 `User` (`backend/src/models/User.js`)
* `_id`: `ObjectId` — System primary key.
* `email`: `String` *(required, unique, lowercase)* — User primary login credential.
* `password`: `String` *(select: false)* — Bcrypt-hashed password string.
* `name`: `String` *(required)* — User full display name.
* `phone`: `String` — Contact phone number.
* `citizenshipNumber`: `String` *(unique, sparse)* — National citizenship identifier.
* `employeeId`: `String` *(sparse)* — Institution/Organization ID number.
* `dob`: `String` — Date of birth formatted string.
* `gender`: `String` *(enum: `['male', 'female', 'other', null]`)* — User gender selection.
* `organizationName`: `String` — Institutional affiliation displayed on admin and verifier badges.
* `walletAddress`: `String` *(unique, sparse, lowercase)* — Bound Ethereum wallet address (required for voter accounts).
* `role`: `String` *(enum: `['user', 'admin', 'verifier']`, default: `'user'`)* — Global fallback role indicator.
* `documentFrontPath`: `String` — File system path to uploaded citizenship card front image.
* `documentBackPath`: `String` — File system path to uploaded citizenship card back image.
* `ocrData`: `OcrData` — Embedded document extraction results.
* `elections`: `Array<ElectionRegistration>` — Embedded subdocuments tracking per-election voter status.
* `adminRoles`: `Array<AdminRole>` — Embedded subdocuments tracking per-election admin/verifier access permissions.

### 3.2 `Election` (`backend/src/models/Election.js`)
* `_id`: `ObjectId` — System primary key.
* `electionId`: `Number` *(required, unique)* — Sequential numerical ID matching the smart contract election ID.
* `title`: `String` *(required)* — Public election title.
* `description`: `String` — Detailed election scope and description.
* `superAdmin`: `String` *(required, lowercase)* — Wallet address of the election administrator.
* `verifiers`: `Array<String>` *(lowercase)* — List of approved verifier wallet addresses.
* `registrationPeriod`: `Object` — Contains `startDate` (`Date`) and `endDate` (`Date`).
* `votingPeriod`: `Object` — Contains `startDate` (`Date`) and `endDate` (`Date`).
* `status`: `String` *(enum: `['draft', 'registration_open', 'voting_active', 'ended']`, default: `'draft'`)* — Lifecycle state.

### 3.3 `Candidate` (`backend/src/models/Candidate.js`)
* `_id`: `ObjectId` — System primary key.
* `electionId`: `Number` *(required)* — On-chain target election ID.
* `candidateId`: `Number` *(required)* — On-chain candidate index (sequential starting from 1 per election).
* `party`: `String` *(default: `''`, optional)* — Political party affiliation or team label (empty string = independent).
* `photoPath`: `String` *(default: `null`, optional)* — Relative storage path for candidate display photograph (`/uploads/candidates/...`).
* *Constraints*: Unique compound index on `{ electionId: 1, candidateId: 1 }`.

### 3.4 `VoterRoster` (`backend/src/models/VoterRoster.js`)
* `_id`: `ObjectId` — System primary key.
* `electionId`: `Number` *(required)* — On-chain target election ID.
* `email`: `String` *(required, lowercase)* — Whitelisted voter email address.
* `fullName`: `String` *(required)* — Expected voter full name from official roster.
* `employeeId`: `String` *(required)* — Expected employee/student identification number.
* `citizenshipNumber`: `String` *(required)* — Expected citizenship number.
* `dateOfBirth`: `String` *(required)* — Expected date of birth (`YYYY-MM-DD`).
* `gender`: `String` *(required)* — Expected gender value.
* `address`: `String` *(default: `''`)* — Optional address record.
* `invitationSent`: `Boolean` *(default: `false`)* — Status flag for invitation dispatch.
* `invitationToken`: `String` *(sparse, unique)* — Secure 16-byte random token sent in registration email.
* `tokenExpiresAt`: `Date` — Expiry timestamp for the registration token.
* `tokenConsumedAt`: `Date` — Timestamp when token was successfully redeemed.
* `registeredUserId`: `ObjectId` *(ref: `'User'`, default: `null`)* — Link to created User account upon registration.
* `walletAddress`: `String` *(lowercase)* — Ethereum wallet address bound during registration.
* `matchResult`: `String` *(enum: `['full_match', 'partial_match', 'manual_review', null]`)* — Automated classification tier.
* `matchDetails`: `Object` — Field-by-field breakdown of comparison results.
* `status`: `String` *(enum: `['pending', 'approved', 'rejected', 'blocked', null]`, default: `'pending'`)* — Verification review decision.
* `rejectionReason`: `String` — Detailed reason if rejected or blocked.
* `failedAttemptCount`: `Number` *(default: `0`)* — Security counter for invalid registration attempts.
* *Constraints*: Unique compound index on `{ electionId: 1, email: 1 }`.

### 3.5 `VerifierInvite` (`backend/src/models/VerifierInvite.js`)
* `_id`: `ObjectId` — System primary key.
* `electionId`: `Number` *(required)* — Target election numerical ID.
* `name`: `String` *(required)* — Invited verifier full name.
* `email`: `String` *(required, lowercase)* — Invited verifier email address.
* `token`: `String` *(required, unique)* — 16-byte hex URL invite token.
* `hashedInviteCode`: `String` *(required)* — SHA-256 hash of 6-digit secret verification code.
* `codeAttempts`: `Number` *(default: `0`)* — Security counter for failed passcode entries.
* `status`: `String` *(enum: `['pending', 'accepted', 'expired', 'revoked']`, default: `'pending'`)* — Invitation lifecycle state.
* `expiresAt`: `Date` — Invitation expiration timestamp.
* *Constraints*: Index on `{ electionId: 1, email: 1 }`.

### 3.6 `ElectionRegistration` (Embedded Subdocument)
* `electionId`: `Number` *(required)* — Target election numerical ID.
* `status`: `String` *(enum: `['pending', 'registered', 'rejected', 'blocked']`, default: `'pending'`)* — Per-election voter enrollment status.
* `rejectionReason`: `String` — Explanation text if rejected or blocked by verifier.
* `approvedBy`: `String` *(lowercase)* — Wallet address of approving verifier.
* `approvedAt`: `Date` — Timestamp of verifier approval.
* `txHash`: `String` — Smart contract transaction hash authorizing voter on-chain.
* `syncHistory`: `Array<{ txHash: String, syncedAt: Date }>` — Log of re-synchronization transactions.

### 3.7 `AdminRole` (Embedded Subdocument)
* `electionId`: `Number` *(required)* — Target election numerical ID.
* `role`: `String` *(enum: `['superadmin', 'verifier']`, required)* — Election-scoped administrative role.
* `assignedAt`: `Date` *(default: `Date.now`)* — Role assignment timestamp.

### 3.8 `OcrData` (Embedded Subdocument)
* `citizenshipNumber`: `String` — Extracted citizenship card number.
* `fullName`: `String` — Extracted full name.
* `gender`: `String` — Extracted gender designation.
* `dateOfBirth`: `Object` — Extracted components (`year`, `month`, `day`).
* `birthDistrict`: `String` — Extracted birth district.
* `birthMunicipality`: `String` — Extracted birth municipality.
* `birthWardNo`: `String` — Extracted birth ward number.
* `permanentDistrict`: `String` — Extracted permanent district.
* `permanentMunicipality`: `String` — Extracted permanent municipality.
* `permanentWardNo`: `String` — Extracted permanent ward number.
* `confidence`: `Number` — Text extraction confidence percentage score.
* `rawText`: `String` — Complete raw OCR string output.
* `extractedAt`: `Date` — Processing timestamp.
* `ocrSuccess`: `Boolean` — Flag indicating successful OCR parsing.
* `ocrError`: `String` — Detailed error message if parsing failed.

### 3.9 `Otp` (`backend/src/models/Otp.js`)
* `_id`: `ObjectId` — System primary key.
* `email`: `String` *(required, lowercase)* — Recipient email address.
* `otp`: `String` *(required)* — SHA-256 hash of 6-digit numeric passcode.
* `purpose`: `String` *(required)* — Purpose identifier string (e.g., `'login'`, `'superadmin_registration'`, `'registration_<electionId>'`, `'verifier_registration_<electionId>'`, `'voting_<electionId>'`).
* `attempts`: `Number` *(default: `0`)* — Security counter for invalid attempts (locks at 5).
* `userData`: `Mixed` — Temporary form state payload held during multi-step registration.
* `expiresAt`: `Date` *(required)* — Expiration timestamp.
* *Constraints*: MongoDB TTL index `{ expiresAt: 1 }, { expireAfterSeconds: 0 }`. Compound index `{ email: 1, purpose: 1 }`.

### 3.10 `OtpRateLimit` *(Model: `OtpLimit` in `backend/src/models/OtpLimit.js`)*
* `_id`: `ObjectId` — System primary key.
* `email`: `String` *(required, lowercase)* — Target email address.
* `purpose`: `String` *(required)* — Scoped OTP purpose.
* `requestTimestamps`: `Array<Date>` — History array of OTP generation request timestamps within active window.
* `lockoutUntil`: `Date` — Cooldown expiration timestamp if velocity limit is exceeded.
* *Constraints*: Compound unique index on `{ email: 1, purpose: 1 }`. TTL index on `{ updatedAt: 1 }` with `expireAfterSeconds: 86400` (24-hour cleanup).

### 3.11 `Nonce` (`backend/src/models/Nonce.js`)
* `_id`: `ObjectId` — System primary key.
* `walletAddress`: `String` *(required, lowercase)* — Ethereum public address requesting authentication.
* `message`: `String` *(required)* — Cryptographic challenge message string to be signed.
* `expiresAt`: `Date` *(required)* — Challenge expiration timestamp (typically 5 minutes).
* *Constraints*: MongoDB TTL index `{ expiresAt: 1 }, { expireAfterSeconds: 0 }`.

---

## 4. Relationships and Cardinalities

```
 +------------------+            1..*           +------------------+
 |     Election     |---------------------------|    Candidate     |
 +------------------+                           +------------------+
          |
          | 1..*                                1..* (via superAdmin / verifiers[])
          |                                     +------------------+
          +-------------------------------------|       User       |
          |                                     +------------------+
          | 1..*                                    |        |
          |                                 0..1    |        | embeds 0..*
          +----------------------------------- (ref)|        +-------------------+
          |                                         v        v                   v
 +------------------+                       +--------------+ +-----------------+ +---------------+
 |  VerifierInvite  |                       | VoterRoster  | |  AdminRole      | | ElectionReg.  |
 +------------------+                       +--------------+ +-----------------+ +---------------+
```

### Detailed Cardinalities:
* **`Election` ── `Candidate`** (`1` to `0..*`): An election contains zero or more candidates. Each candidate entry belongs to exactly one `electionId`.
* **`Election` ── `VoterRoster`** (`1` to `0..*`): An election has one official voter roster consisting of multiple `VoterRoster` entries.
* **`Election` ── `VerifierInvite`** (`1` to `0..*`): An election can have multiple registration verifier invitation records.
* **`User` ── `ElectionRegistration`** (`1` embeds `0..*`): A user account embeds an array (`elections[]`) storing per-election voter enrollment status.
* **`User` ── `AdminRole`** (`1` embeds `0..*`): A user account embeds an array (`adminRoles[]`) mapping per-election superadmin or verifier privileges.
* **`User` ── `OcrData`** (`1` embeds `0..1`): A user account embeds one optional OCR document extraction result (`ocrData`).
* **`User` ── `VoterRoster`** (`0..1` to `0..1`): A registered voter user links to exactly one `VoterRoster` entry via `registeredUserId` and `walletAddress`.
* **`Election` ── `User` (SuperAdmin)** (`1` to `1`): Each election references a single SuperAdmin user via public wallet address (`Election.superAdmin`).
* **`Election` ── `User` (Verifiers)** (`1` to `0..*`): An election references zero or more verifiers via wallet addresses stored in `Election.verifiers[]`.
* **`Otp` / `OtpRateLimit` ── `User` / `VoterRoster`** (`0..*` to `0..1`): Ephemeral authentication records link transiently via `email` and `purpose`.
* **`Nonce` ── `User`** (`0..*` to `0..1`): Ephemeral Web3 challenges link transiently via `walletAddress`.

---

## 5. Embedded vs. Referenced Collections

### 5.1 Embedded Collections (Subdocuments)
MongoDB subdocuments are embedded directly within parent records to guarantee **atomic updates**, eliminate costly table joins, and enforce strict ownership:

* **`User.elections[]` (`ElectionRegistration`)**:
  * *Rationale*: Voter status (`pending`, `registered`, `rejected`, `blocked`) and blockchain transaction hashes are intrinsically tied to the user profile. Embedding enables fast, zero-join authentication and dashboard loading.
* **`User.adminRoles[]` (`AdminRole`)**:
  * *Rationale*: Admin and verifier assignments are scoped per election. Storing them directly inside `User` allows instant permission checks via `user.getElectionRole(electionId)` during API authorization.
* **`User.ocrData` (`OcrData`)**:
  * *Rationale*: Document extraction data belongs exclusively to the submitting user and is never shared across accounts.

### 5.2 Referenced Collections (Top-Level)
Independent collections are created when entities require independent lifecycles, global indexing, or dynamic sharing across multiple system boundaries:

* **`Election`**: Top-level entity managing independent timelines, state transitions, and public listings.
* **`Candidate`**: Top-level entity supporting multi-candidate queries, independent image file management, and automated hardhat state resynchronization via `Candidate.syncWithChain()`.
* **`VoterRoster`**: Top-level entity imported in batch via Excel prior to user account creation. Standalone referencing allows pre-registration whitelisting and status tracking.
* **`VerifierInvite`**: Top-level entity managing independent invitation lifecycle (`pending` ➔ `accepted` / `expired`) before user account registration.
* **`Otp`, `OtpRateLimit`, `Nonce`**: Standalone security support collections using native MongoDB TTL indexes for automated garbage collection.

---

## 6. Authentication Support Collections

```
+-------------------------------------------------------------------------------+
|                       AUTHENTICATION SUPPORT SUBSYSTEM                         |
+-------------------------------------------------------------------------------+
|                                                                               |
|  +-------------------+       +--------------------+       +-----------------+ |
|  |        Otp        |       |    OtpRateLimit    |       |      Nonce      | |
|  +-------------------+       +--------------------+       +-----------------+ |
|  | email             |       | email              |       | walletAddress   | |
|  | otp (SHA-256)     |       | purpose            |       | message         | |
|  | purpose           |       | requestTimestamps  |       | expiresAt (TTL) | |
|  | attempts (Max 5)  |       | lockoutUntil       |       +-----------------+ |
|  | userData (payload)|       +--------------------+                           |
|  | expiresAt (TTL)   |                                                        |
|  +-------------------+                                                        |
+-------------------------------------------------------------------------------+
```

The authentication subsystem is backed by three high-performance, self-cleaning collections:

1. **Persistent OTP Management (`Otp`)**:
   * Replaces volatile in-memory OTP stores, persisting active passcodes across server restarts.
   * Uses SHA-256 hashing for OTP storage.
   * Automatically purged by MongoDB background threads when `expiresAt` is reached (`expireAfterSeconds: 0`).
   * Purpose-scoped (`purpose`) to prevent passcode reuse across different flows (e.g. an OTP generated for voter registration cannot be used for login).

2. **Velocity Rate Limiting (`OtpRateLimit`)**:
   * Prevents SMS/Email gateway abuse and brute-force attacks by tracking request timestamps (`requestTimestamps[]`) per email and purpose.
   * Enforces a cooldown lockout (`lockoutUntil`) when thresholds are breached.
   * Cleansed automatically after 24 hours of inactivity via TTL index on `updatedAt`.

3. **Cryptographic Web3 Challenge (`Nonce`)**:
   * Supports passwordless Metamask authentication via ERC-191 message signatures.
   * Generates a single-use random challenge string (`message`) bound to `walletAddress`.
   * Automatically expires and purges via TTL index on `expiresAt` (5-minute window).

---

## 7. Business Rules

1. **Single Roster Entry per Election**:
   * An email address can exist exactly once per election roster. Enforced by a compound unique index on `{ electionId: 1, email: 1 }`.
2. **Invitation-Token Enforced Voter Onboarding**:
   * Voters cannot self-register arbitrarily. Voter registration requires a valid, non-expired, unconsumed `invitationToken` issued in a roster invite email. Redeeming a token marks `tokenConsumedAt` and links `registeredUserId`.
3. **Strict Account Scoping & Role Separation**:
   * A user account with voter registrations (`elections.length > 0`) is prohibited from receiving admin or verifier privileges.
   * An admin or verifier account (`adminRoles.length > 0`) is prohibited from registering as a voter.
   * An account cannot hold both `superadmin` and `verifier` roles for the exact same `electionId`.
4. **Automated & Verifier-Driven Identity Matching**:
   * Automated verification classifies roster vs user input vs OCR data into three tiers: `full_match`, `partial_match`, or `manual_review`.
   * Approvals require explicit verifier confirmation in the Verifier Dashboard.
5. **Blockchain-First Authorization Guarantee**:
   * On-chain execution is the mandatory pre-condition for voter approval. When a verifier approves a voter, the backend first submits an `authorizeVoter(electionId, voterAddress)` transaction to `Voting.sol`.
   * Only upon receipt of a confirmed blockchain transaction hash (`txHash`) is MongoDB updated (`status: 'registered'`, `approvedBy`, `approvedAt`, `txHash`).

---

## 8. Naming Conventions for UML Diagrams and Reports

To maintain absolute uniformity across generated PlantUML diagrams, ER schemas, and technical report tables, all future prompts must follow these strict standard conventions:

* **Entity Names**: PascalCase (e.g., `User`, `Election`, `Candidate`, `VoterRoster`, `VerifierInvite`, `ElectionRegistration`, `AdminRole`, `OcrData`, `Otp`, `OtpRateLimit`, `Nonce`).
* **Attribute/Field Names**: camelCase (e.g., `electionId`, `walletAddress`, `citizenshipNumber`, `rejectionReason`, `invitationToken`, `tokenExpiresAt`, `txHash`).
* **Datatypes**: Standardized UML types: `String`, `Number`, `Boolean`, `Date`, `ObjectId`, `Array<T>`, `Object`.
* **Relationship Stereotypes & Labels**:
  * Embedded subdocuments: `<<embeds>>`
  * Foreign key / cross-collection references: `<<references>>`
  * Ephemeral security bindings: `<<authenticates>>`
  * Cardinality notation: `1`, `0..1`, `1..*`, `0..*`.

---

## 9. Diagram Generation Notes

When prompting for specific PlantUML or UML schema diagrams, select the appropriate sub-schema entity grouping:

### 9.1 Core Database Schema Diagram
Includes primary business domain entities operating off-chain and on-chain:
* **Entities**: `User`, `Election`, `Candidate`, `VoterRoster`, `ElectionRegistration`, `AdminRole`, `OcrData`.
* **Focus**: Data structure, PII layout, embedded subdocuments, roster matching references, and on-chain transaction bindings (`txHash`).

### 9.2 Supporting Authentication Schema Diagram
Includes security, session management, and verifier onboarding entities:
* **Entities**: `User`, `Otp`, `OtpRateLimit`, `Nonce`, `VerifierInvite`.
* **Focus**: Web3 challenge nonces, purpose-scoped OTP persistence, velocity limits, TTL index mechanisms, and verifier invitation codes.

### 9.3 Overall Relationship Diagram
Master comprehensive architectural diagram detailing the complete system:
* **Entities**: All 11 entities (`User`, `Election`, `Candidate`, `VoterRoster`, `VerifierInvite`, `ElectionRegistration`, `AdminRole`, `OcrData`, `Otp`, `OtpRateLimit`, `Nonce`).
* **Focus**: End-to-end interactions, embedded subdocuments vs top-level collections, cross-collection foreign references, TTL maintenance features, and smart contract integration points.
