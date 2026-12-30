# System Status & Master Implementation Document

> Written in August 2026. Voting and results work differently now: votes are encrypted. See [VOTE_COUNT_SECURITY.md](VOTE_COUNT_SECURITY.md).

**Project Title:** Blockchain-Based Voting System with Tokenized Multi-Tier Verification  
**Repository:** `Blockchain_based_voting_system`  
**Generated Date:** August 8, 2026  
**Document Version:** 2.0 (Master Implementation Reference for Final Report & Thesis)  

---

## 1. Project Overview

### 1.1 Objective
The **Blockchain-Based Voting System** is a multi-tenant, privacy-aware e-voting platform designed to eliminate election fraud, unauthorized voting, and identity manipulation. It combines Ethereum smart contracts for immutable, tamper-proof vote casting with off-chain identity verification and automated roster matching.

### 1.2 Core Pillars
1. **Immutability & Auditability:** Votes are recorded on an Ethereum blockchain (Hardhat EVM), preventing retroactive alterations or duplicate votes.
2. **Strict Single-Roster Integrity:** Each election enforces exactly one official voter roster upload to prevent duplicate imports or voter list manipulation.
3. **Tokenized Multi-Tier Identity Verification:** Voters receive unique, cryptographically secure invitation tokens. Their submitted identity details are automatically classified into verification tiers (**Full Match**, **Partial Match**, or **Manual Review**) against the official roster before authorization.
4. **Role Isolation & Decoupled Privacy:** Personally Identifiable Information (PII) remains off-chain in MongoDB, while only wallet authorizations and anonymized vote tallies are written to the blockchain.

### 1.3 Current Development Stage
The project is in a **feature-complete beta state**. All core workflows—including election setup, single-roster ingestion, unique invitation token dispatch, automated identity classification, verifier decision management, MetaMask wallet signature binding, on-chain ballot casting, and automatic results visualization—are implemented, integrated, and verified end-to-end across the local Hardhat EVM node, Node.js/Express backend, MongoDB database, and React/Vite frontend.

---

## 2. System Architecture & Technology Stack

```
                                  +---------------------------------------+
                                  |         React 19 + Vite + Tailwind    |
                                  |     (Frontend Client - Port 5173)     |
                                  +-------------------+-------------------+
                                                      |
                                          HTTP REST   |   MetaMask (EIP-1193)
                                          (JWT Bearer)|   Direct RPC (Ethers.js v6)
                                                      v
                                  +-------------------+-------------------+
                                  |          Node.js + Express 5          |
                                  |     (Backend Server - Port 5000)      |
                                  +---------+-------------------+---------+
                                            |                   |
                     Mongoose ODM           |                   | Ethers.js v6
                     (MongoDB - Port 27017) |                   | JSON-RPC (Port 8545)
                                            v                   v
                                  +---------+-------+   +-------+---------+
                                  |  MongoDB Store  |   |   Hardhat EVM   |
                                  | (PII, Rosters,  |   | (Voting.sol -   |
                                  | OTPs, Sessions) |   | Chain ID 31337) |
                                  +-----------------+   +-----------------+
```

### 2.1 Layer Responsibilities

#### 1. Frontend Layer (`frontend/src`)
* Built with **React 19**, **Vite**, **Tailwind CSS v4**, and **Lucide React** icons.
* Context API (`AuthContext.jsx`, `VotingContext.jsx`) manages session state, JWT tokens, web3 provider connections, and toast notifications (`react-hot-toast`).
* Directly interacts with MetaMask via **Ethers.js v6** for message signing (`personal_sign`) and contract execution (`vote`, `addCandidate`, `startElection`, `endElection`).

#### 2. Backend Layer (`backend/src`)
* Powered by **Node.js** and **Express 5**.
* Handles user authentication, bcrypt password hashing, 6-digit OTP generation and rate limiting, wallet signature verification, JWT session issuing, Excel roster parsing (`xlsx`), email dispatches (`nodemailer`), and verification matching algorithms.
* Interacts with the blockchain through a dedicated backend signer (`ethers.Wallet`) to perform administrative functions like voter on-chain registration when verifiers approve applicants.

#### 3. Database Layer (MongoDB via Mongoose 9.x)
* Persists off-chain PII, election metadata, voter rosters, candidate metadata, verifier invites, persistent OTP documents, and rate-limit logs.
* Employs TTL (Time-To-Live) indexes on OTPs and Nonces for automated database cleanup.

#### 4. Blockchain Layer (`contracts/artifacts/Voting.sol`)
* Smart contract written in **Solidity 0.8.20** and compiled via **Hardhat 2.22+**.
* Stores multi-election state, authorized voter mapping (`registeredVoters`), voter participation flags (`hasVoted`), candidate records, vote tallies, and verifier roles.
* Contains zero PII—only Ethereum wallet addresses, numerical candidate IDs, and election state flags exist on-chain.

### 2.2 Technology Stack Dependencies

#### Frontend (`frontend/package.json`)
| Dependency | Spec | Purpose |
|---|---:|---|
| `react` | `^19.2.4` | Component UI framework |
| `react-dom` | `^19.2.4` | DOM rendering engine |
| `react-router-dom` | `^7.14.1` | Client-side page routing |
| `ethers` | `^6.16.0` | Web3 provider & contract interaction |
| `axios` | `^1.15.0` | HTTP client for backend REST API |
| `lucide-react` | `^1.8.0` | UI icon set |
| `react-hot-toast` | `^2.6.0` | Toast notifications |
| `tailwindcss` | `^4.2.2` | Utility-first styling framework |
| `@tailwindcss/postcss` | `^4.2.2` | PostCSS plugin for Tailwind |
| `vite` | `^8.0.4` | Fast frontend build server |

#### Backend (`backend/package.json`)
| Dependency | Spec | Purpose |
|---|---:|---|
| `express` | `^5.2.1` | REST API web framework |
| `mongoose` | `^9.4.1` | MongoDB ODM persistence |
| `jsonwebtoken` | `^9.0.3` | JWT bearer token signing & verification |
| `bcryptjs` | `^3.0.3` | Password hashing algorithm |
| `ethers` | `^6.16.0` | Backend blockchain wallet & RPC client |
| `express-validator` | `^7.3.2` | Input validation & sanitization |
| `express-rate-limit` | `^8.5.2` | IP-based request rate limiting |
| `multer` | `^2.1.1` | Multipart file upload middleware |
| `xlsx` | `^0.18.5` | Excel voter roster parsing |
| `nodemailer` | `^8.0.5` | SMTP transactional email sending |
| `sharp` | `^0.35.3` | Server-side image preprocessing |
| `tesseract.js` | `^7.0.0` | OCR identity extraction |
| `cors` | `^2.8.6` | Cross-Origin Resource Sharing |
| `dotenv` | `^17.4.2` | Environment variable management |

#### Blockchain Framework (`hardhat.config.js`)
| Setting | Value | Description |
|---|---|---|
| `hardhat` | `^2.22.0` | EVM compilation & local testing node |
| `@nomicfoundation/hardhat-toolbox` | `^5.0.0` | Ethers & Hardhat integration plugins |
| Solidity Compiler | `0.8.20` | Optimizer enabled (`runs: 200`) |
| Local Network | `http://127.0.0.1:8545` | Chain ID `31337` |

---

## 3. Business Logic & Core Rules

### 3.1 One Official Voter Roster Per Election
To eliminate roster tampering and duplicate list imports, backend endpoint `POST /api/elections/:electionId/roster/upload` checks if any `VoterRoster` documents exist for the target `electionId`.
* If a roster already exists, the server immediately responds with **HTTP 409 (Conflict)**:
  `{ "message": "A voter roster has already been uploaded for this election." }`
* The frontend setup page detects existing rosters (`rosterCount > 0`) and replaces the upload form with a read-only status notice.

### 3.2 Single-Use Unique Voter Invitation Tokens
* When an Election Administrator clicks **"Open Registration"**, the system generates a unique 32-character hexadecimal token (`invitationToken`) for each voter roster record that has not yet received an invite.
* An email is dispatched containing a direct link: `/register?token=<INVITATION_TOKEN>`.
* The token can only be consumed once. Upon successful registration and verification OTP entry, `tokenConsumedAt` is recorded, disabling subsequent uses of that link.

### 3.3 Automated Field Classification Engine
When an invited voter submits their registration form (Full Name, Employee ID, Citizenship Number, Date of Birth, Gender, Address, Wallet Address), the system runs an automated evaluation against the pre-uploaded `VoterRoster` record:

1. **Strong Field:** `citizenshipNumber` (exact string match required).
2. **Supporting Fields:** `fullName`, `employeeId`, `dateOfBirth`, `address`.

#### Classification Logic:
* **Full Match (Auto-Verified Tier):** Strong field matches AND all 4 supporting fields match (5/5 field match). Eligible for single-click bulk approval by verifiers.
* **Partial Match Tier:** Strong field matches AND exactly 3 supporting fields match (4/5 field match; 1 minor discrepancy such as whitespace or date format variation).
* **Manual Review / Mismatch Tier:** Strong field mismatch OR 2+ supporting field mismatches. Requires manual verifier scrutiny.

### 3.4 On-Chain Authorization Before DB Mutation
When a Registration Verifier approves a voter:
1. The system **first executes on-chain authorization** via `registerVoterOnChain(electionId, cleanWallet)`.
2. Only after on-chain transaction confirmation (or idempotent receipt) does MongoDB update `VoterRoster.status = 'approved'` and create/update the `User` account with status `'registered'`.
3. If the blockchain transaction fails, the database mutation is aborted, preventing off-chain/on-chain divergence.

### 3.5 Rejection and Blocking Workflows
* **Reject:** Sets `VoterRoster.status = 'rejected'` with a mandatory rejection reason. The applicant is notified via email and can re-attempt registration if the token is reset.
* **Block:** Sets `VoterRoster.status = 'blocked'` and `User.elections[].status = 'blocked'`. Permanently bars the email and wallet address from participating in the election.

---

## 4. Current Workflow Implementation

```
+-----------------------------------------------------------------------------------+
|                            ELECTION SETUP & LIFECYCLE                             |
+-----------------------------------------------------------------------------------+
|  [Admin] Create Election -> Upload Roster (1x) -> Invite Verifiers -> Open Reg.   |
+-----------------------------------------------------------------------------------+
                                         |
                                         v
+-----------------------------------------------------------------------------------+
|                            VOTER REGISTRATION FLOW                                |
+-----------------------------------------------------------------------------------+
| [Voter] Receive Email Token -> Submit Details & Sign Wallet -> Verify Email OTP   |
+-----------------------------------------------------------------------------------+
                                         |
                                         v
+-----------------------------------------------------------------------------------+
|                            VERIFICATION & APPROVAL                                |
+-----------------------------------------------------------------------------------+
| [Verifier] Review Match Tier -> Inspect Details Modal -> On-Chain Authorize Voter |
+-----------------------------------------------------------------------------------+
                                         |
                                         v
+-----------------------------------------------------------------------------------+
|                              VOTING & RESULTS                                     |
+-----------------------------------------------------------------------------------+
| [Voter] Connect Wallet -> Sign On-Chain Vote -> View Real-Time / Final Results    |
+-----------------------------------------------------------------------------------+
```

### 4.1 Election Administrator Workflow
1. **Create Election (`/elections/create`):** Enter title, description, registration start/end, and voting start/end dates. Validate schedule rules.
2. **Account Creation / Login:** Enter admin credentials (Name, Email, Phone, Organization Name, Password), connect MetaMask, sign wallet challenge, and verify 6-digit OTP.
3. **On-Chain Deployment:** System deploys the election to the blockchain contract via `createElection(title)`.
4. **Import Roster (`/elections/:id/setup`):** Upload official Excel roster (`.xlsx`). System enforces mandatory columns (*Full Name, Email, Employee ID, Citizenship Number, Date of Birth, Gender*) and checks for single-upload restriction.
5. **Invite Verifiers:** Send email invitations to Registration Verifiers with unique verifier invite codes.
6. **Open Registration:** Change election status from `draft` to `registration_open`. System generates unique invitation tokens and dispatches emails to roster voters.
7. **Start Election (`/elections/:id/admin`):** Once registration ends, administrator clicks "Start Election" to set the contract status to active.
8. **End Election & Publish Results:** Administrator closes voting on-chain. Results page automatically renders real-time tally and winner announcement.

### 4.2 Voter Workflow
1. **Receive Invitation:** Voter receives an email containing a unique link (`/register?token=<TOKEN>`).
2. **Access Form:** Voter opens link; frontend fetches token metadata to confirm election title and voter email.
3. **Submit Identity & Wallet:** Voter fills in Full Name, Employee ID, Citizenship Number, Date of Birth, Gender, and Address. Connects MetaMask and signs Web3 challenge nonce.
4. **Verify Email OTP:** Voter enters 6-digit OTP sent to their email to complete submission.
5. **Automated Matching:** System computes matching score against roster entry and assigns match classification (`full_match`, `partial_match`, or `manual_review`).
6. **Wait for Verification:** Voter logs in to `/dashboard` to monitor approval status.
7. **Cast Vote (`/elections/:id/voting`):** Once approved and voting is live, voter connects MetaMask, selects candidate, confirms MetaMask transaction (`vote(electionId, candidateId)`), and receives transaction confirmation.

### 4.3 Verifier Workflow
1. **Accept Invitation (`/verifier/register?token=<TOKEN>`):** Verifier opens link, inputs secret code, enters account details, signs Web3 challenge, and verifies OTP.
2. **Access Dashboard (`/elections/:id/verifier`):** Verifier views the election dashboard.
3. **Registration Tracking Tab:** Verifier inspects 6 summary statistic cards (*Total Roster, Submitted, Not Yet Submitted, Approved, Rejected, Blocked*) and compares *Submitted* vs *Not Yet Submitted* voter lists.
4. **Registration Review Tab:** Verifier views compact, paginated (50 rows/page) applications list with match tier badges.
5. **Inspect Details Modal:** Clicking the **ⓘ Details** button opens a comprehensive modal displaying:
   * Match score progress bar (e.g., 5/5 or 4/5).
   * Side-by-side comparison grid of Roster vs Submitted values.
   * Strong field (`citizenshipNumber`) match status.
   * On-chain wallet address and attempt logs.
6. **Action Application:** Verifier executes **Approve** (triggers on-chain authorization), **Reject** (requires reason), or **Block** (permanently disables account).
7. **Bulk Approve:** On the *Full Match* tab, verifier can execute single-click bulk on-chain authorization for all 100% matching applications.

---

## 5. Exhaustive Database Schema Summary

### 5.1 Schema Evolution Notes
1. **Address Removed from `User` & Made Optional in `VoterRoster`:** `User.address` was removed to simplify user onboarding. In `VoterRoster`, `address` is an optional string with default `''`.
2. **Organization Name Added (`User.organizationName`):** Used for administrators and verifiers to display their institution/organization on public voting footers and verifier cards.
3. **Gender Column Required:** Enforced in `VoterRoster` schema (`required: true`) and validated during Excel parsing. `User.gender` supports `['male', 'female', 'other', null]`.

---

### 5.2 `User` (`backend/src/models/User.js`)

#### Top-level fields:
* `name: { type: String, required: true }` — Display name.
* `phone: { type: String, trim: true }` — Contact phone number.
* `password: { type: String, select: false }` — Bcrypt-hashed password.
* `email: { type: String, required: true, unique: true, lowercase: true, trim: true }` — Unique user email.
* `citizenshipNumber: { type: String, unique: true, sparse: true }` — Unique citizenship number.
* `employeeId: { type: String, trim: true, sparse: true }` — Roster employee or student ID.
* `dob: { type: String }` — Date of birth string.
* `gender: { type: String, enum: ['male', 'female', 'other', null] }` — Gender selection.
* `organizationName: { type: String, trim: true }` — Organization / Institution name for administrators and verifiers.
* `walletAddress: { type: String, required: function() { return this.role === 'user'; }, unique: true, sparse: true }` — Ethereum wallet address.
* `role: { type: String, enum: ['user', 'admin', 'verifier'], default: 'user' }` — System-wide role fallback.
* `documentPath: { type: String, default: 'pending_upload' }` — Backward-compatible document path.
* `documentFrontPath: { type: String }` — Uploaded citizenship front image path.
* `documentBackPath: { type: String }` — Uploaded citizenship back image path.
* `ocrData.citizenshipNumber: { type: String, default: null }` — Extracted OCR citizenship number.
* `ocrData.fullName: { type: String, default: null }` — Extracted OCR full name.
* `ocrData.gender: { type: String, default: null }` — Extracted OCR gender.
* `ocrData.dateOfBirth.year: { type: String, default: null }` — Extracted OCR birth year.
* `ocrData.dateOfBirth.month: { type: String, default: null }` — Extracted OCR birth month.
* `ocrData.dateOfBirth.day: { type: String, default: null }` — Extracted OCR birth day.
* `ocrData.birthDistrict: { type: String, default: null }` — Extracted OCR birth district.
* `ocrData.birthMunicipality: { type: String, default: null }` — Extracted OCR birth municipality.
* `ocrData.birthWardNo: { type: String, default: null }` — Extracted OCR birth ward number.
* `ocrData.permanentDistrict: { type: String, default: null }` — Extracted OCR permanent district.
* `ocrData.permanentMunicipality: { type: String, default: null }` — Extracted OCR permanent municipality.
* `ocrData.permanentWardNo: { type: String, default: null }` — Extracted OCR permanent ward number.
* `ocrData.confidence: { type: Number, default: null }` — OCR extraction confidence score.
* `ocrData.rawText: { type: String, default: null }` — Raw text output from OCR.
* `ocrData.extractedAt: { type: Date, default: Date.now }` — Timestamp of OCR extraction.
* `ocrData.ocrSuccess: { type: Boolean, default: false }` — Boolean flag indicating OCR extraction success.
* `ocrData.ocrError: { type: String, default: null }` — OCR extraction error message if failed.
* `elections: [electionRegistrationSchema]` — Subdocuments array for per-election voter status.
* `adminRoles: [adminRoleSchema]` — Subdocuments array for per-election admin/verifier roles.

#### `User.elections[]` Subdocument (`electionRegistrationSchema`):
* `electionId: { type: Number, required: true }` — Target election ID.
* `status: { type: String, enum: ['pending', 'registered', 'rejected', 'blocked'], default: 'pending' }` — Voter status for election.
* `rejectionReason: { type: String }` — Rejection or block justification.
* `approvedBy: { type: String, lowercase: true, trim: true }` — Wallet address of approving verifier.
* `approvedAt: { type: Date }` — Timestamp of approval.
* `txHash: { type: String }` — Blockchain authorization transaction hash.
* `syncHistory: [{ txHash: { type: String, required: true }, syncedAt: { type: Date, default: Date.now } }]` — History of re-sync transactions.
* `{ timestamps: true }` — Subdocument timestamps (`createdAt`, `updatedAt`).

#### `User.adminRoles[]` Subdocument (`adminRoleSchema`):
* `electionId: { type: Number, required: true }` — Target election ID.
* `role: { type: String, enum: ['superadmin', 'verifier'], required: true }` — Election-scoped role.
* `assignedAt: { type: Date, default: Date.now }` — Assignment timestamp.
* `{ timestamps: true }` — Subdocument timestamps.

#### User Helper Methods:
* `pre('save')`: Pre-save hook that hashes passwords using bcryptjs (10 rounds), skipping strings already matching `/^\$2[aby]\$/`.
* `matchPassword(enteredPassword)`: Compares candidate password against `this.password`.
* `getElectionRole(electionId)`: Returns `'superadmin'`, `'verifier'`, or `null` for a given election.
* `addElectionRole(electionId, role)`: Adds/updates role in `adminRoles[]` and promotes top-level role to `'admin'`.
* `getElectionRegistration(electionId)`: Returns matching subdocument from `elections[]`.
* `setElectionRegistration(electionId, updates)`: Upserts registration entry and appends `syncHistory` if `txHash` is provided.

---

### 5.3 `Election` (`backend/src/models/Election.js`)
* `electionId: { type: Number, required: true, unique: true }` — Numerical election ID.
* `title: { type: String, required: true, trim: true }` — Election title.
* `description: { type: String, default: '', trim: true }` — Election description.
* `superAdmin: { type: String, required: true, lowercase: true, trim: true }` — Wallet address of election administrator.
* `verifiers: [{ type: String, lowercase: true, trim: true }]` — Array of assigned verifier wallet addresses.
* `registrationPeriod.startDate: { type: Date, default: null }` — Registration start timestamp.
* `registrationPeriod.endDate: { type: Date, default: null }` — Registration end timestamp.
* `votingPeriod.startDate: { type: Date, default: null }` — Voting start timestamp.
* `votingPeriod.endDate: { type: Date, default: null }` — Voting end timestamp.
* `status: { type: String, enum: ['draft', 'registration_open', 'voting_active', 'ended'], default: 'draft' }` — Election lifecycle status.
* `inviteToken: { type: String, required: true, unique: true, default: () => crypto.randomBytes(16).toString('hex') }` — Legacy invite token.
* `{ timestamps: true }` — Document timestamps.

---

### 5.4 `Candidate` (`backend/src/models/Candidate.js`)
* `electionId: { type: Number, required: true }` — Target election ID.
* `candidateId: { type: Number, required: true }` — On-chain candidate ID index.
* `party: { type: String, default: '', trim: true }` — Political party or affiliation label.
* `photoPath: { type: String, default: null }` — Relative path to uploaded candidate photo image.
* **Compound Index:** `{ electionId: 1, candidateId: 1 }` (unique constraint).
* **Static Method:** `Candidate.syncWithChain(electionId, onChainIds)` — Purges local metadata for candidates no longer on-chain.

---

### 5.5 `VoterRoster` (`backend/src/models/VoterRoster.js`)
* `electionId: { type: Number, required: true }` — Target election ID.
* `email: { type: String, required: true, lowercase: true, trim: true }` — Expected voter email.
* `fullName: { type: String, required: true, trim: true }` — Roster full name.
* `employeeId: { type: String, required: true, trim: true }` — Roster employee / student ID.
* `citizenshipNumber: { type: String, required: true, trim: true }` — Roster citizenship number.
* `dateOfBirth: { type: String, required: true, trim: true }` — Date of birth formatted as `YYYY-MM-DD`.
* `gender: { type: String, required: true, trim: true }` — Gender value (**Mandatory column**).
* `address: { type: String, required: false, trim: true, default: '' }` — Permanent address (**Optional**).
* `invitationSent: { type: Boolean, default: false }` — True if invitation email has been dispatched.
* `registeredUserId: { type: Schema.Types.ObjectId, ref: 'User', default: null }` — Linked `User` document reference.
* `invitationToken: { type: String, default: undefined }` — Unique per-voter registration invite token.
* `tokenExpiresAt: { type: Date, default: null }` — Expiration date for the invitation token.
* `tokenConsumedAt: { type: Date, default: null }` — Timestamp when token was successfully redeemed.
* `failedAttemptCount: { type: Number, default: 0 }` — Count of failed verification submissions.
* `matchResult: { type: String, enum: ['full_match', 'partial_match', 'manual_review', null], default: null }` — Classification tier.
* `matchDetails: { type: Object, default: null }` — Per-field match evaluation dictionary.
* `status: { type: String, enum: ['pending', 'approved', 'rejected', 'blocked', null], default: 'pending' }` — Verifier decision status.
* `rejectionReason: { type: String, default: null }` — Rejection or block reason text.
* `walletAddress: { type: String, lowercase: true, trim: true, default: null }` — Voter's bound Ethereum wallet address.
* **Indexes:**
  * Compound index: `{ electionId: 1, email: 1 }` (unique constraint ensuring an email is imported once per election).
  * Sparse index: `{ invitationToken: 1 }` (unique constraint on invitation tokens).
* `{ timestamps: true }` — Document timestamps.

---

### 5.6 `VerifierInvite` (`backend/src/models/VerifierInvite.js`)
* `electionId: { type: Number, required: true }` — Target election ID.
* `name: { type: String, required: true, trim: true }` — Invited verifier full name.
* `email: { type: String, required: true, lowercase: true, trim: true }` — Invited verifier email.
* `token: { type: String, required: true, unique: true, default: () => crypto.randomBytes(16).toString('hex') }` — Invite token.
* `hashedInviteCode: { type: String, required: true }` — SHA-256 hash of the 6-digit secret invite code.
* `codeAttempts: { type: Number, default: 0 }` — Counter for failed invite code entries.
* `status: { type: String, enum: ['pending', 'accepted', 'expired', 'revoked'], default: 'pending' }` — Invitation lifecycle status.
* `expiresAt: { type: Date, default: null }` — Expiry timestamp (defaults to registration end date).
* **Compound Index:** `{ electionId: 1, email: 1 }`.
* **Static Helpers:** `VerifierInvite.hashInviteCode(code)`, `VerifierInvite.verifyInviteCode(code, hashed)`.
* `{ timestamps: true }` — Document timestamps.

---

### 5.7 `Otp` (`backend/src/models/Otp.js`)
* `email: { type: String, required: true, lowercase: true, trim: true }` — Target user email.
* `otp: { type: String, required: true }` — SHA-256 hash of the 6-digit OTP string.
* `purpose: { type: String, required: true }` — Scoped purpose (`login`, `superadmin_registration`, `registration_<electionId>`, `verifier_registration_<electionId>`, `voting_<electionId>`).
* `attempts: { type: Number, default: 0 }` — Counter of failed OTP attempts.
* `userData: { type: Schema.Types.Mixed, default: null }` — Temporary context payload for unverified requests.
* `expiresAt: { type: Date, required: true }` — Expiration timestamp.
* **Indexes:**
  * TTL index: `{ expiresAt: 1 }, { expireAfterSeconds: 0 }` (Automated MongoDB document deletion upon expiry).
  * Compound index: `{ email: 1, purpose: 1 }`.

---

### 5.8 `Nonce` (`backend/src/models/Nonce.js`)
* `walletAddress: { type: String, required: true, lowercase: true, trim: true }` — Target wallet address.
* `message: { type: String, required: true }` — Server-generated signable challenge string.
* `expiresAt: { type: Date, required: true }` — Challenge expiration timestamp.
* **Index:** TTL index `{ expiresAt: 1 }, { expireAfterSeconds: 0 }`.

---

### 5.9 `OtpLimit` (`backend/src/models/OtpLimit.js`)
* `email: { type: String, required: true, lowercase: true, trim: true }` — Target email address.
* `purpose: { type: String, required: true }` — Scoped purpose string.
* `requestTimestamps: { type: [Date], default: [] }` — Array of timestamps recording OTP requests within the active window.
* `lockoutUntil: { type: Date, default: null }` — Lockout timestamp prohibiting further OTP requests if rate limit is exceeded.
* **Indexes:**
  * Compound unique index: `{ email: 1, purpose: 1 }`.
  * TTL index: `{ updatedAt: 1 }, { expireAfterSeconds: 86400 }`.

---

## 6. API & Backend Implementation Summary

### 6.1 Route Registry & Middleware Mapping

#### Auth Routes (`/api/auth` mounted in `backend/src/routes/authRoutes.js`)
| Method | Endpoint | Controller Handler | Middleware / Validators | Purpose |
|---|---|---|---|---|
| `GET` | `/api/auth/nonce` | `getWalletNonce` | `nonceLimiter`, `validateNonce` | Generate Web3 signature challenge string. |
| `POST` | `/api/auth/register-init` | `registerInit` | `registrationLimiter`, `validateVoterRegistration` | Validate token, roster, signature, & send voter registration OTP. |
| `POST` | `/api/auth/verify-register-otp` | `verifyRegisterOtp` | `authLimiter`, `validateVerifyOtp` | Verify OTP, create/update `User`, run automated roster matching. |
| `POST` | `/api/auth/login` | `loginUser` | `authLimiter`, `validateLogin` | Generate login challenge & send voter login OTP. |
| `POST` | `/api/auth/admin-login` | `adminLoginInit` | `authLimiter`, `validateAdminLogin` | Authenticate admin/verifier password & send login OTP. |
| `POST` | `/api/auth/verify-otp` | `verifyOtp` | `authLimiter`, `validateVerifyOtp` | Verify login OTP & signature; issue JWT bearer token. |
| `POST` | `/api/auth/register-verifier-init` | `registerVerifierInit` | `authLimiter`, `validateVerifierRegistration` | Validate verifier invite token, code, signature; send OTP. |
| `POST` | `/api/auth/verify-verifier-otp` | `verifyVerifierOtp` | `authLimiter`, `validateVerifyOtp` | Verify verifier OTP, execute on-chain authorization, assign role. |
| `POST` | `/api/auth/register-superadmin-init` | `registerSuperAdminInit` | `authLimiter`, `validateSuperAdminRegistration` | Validate admin info, schedule rules, signature; send OTP. |
| `POST` | `/api/auth/verify-superadmin-otp` | `verifySuperAdminOtp` | `authLimiter`, `validateVerifyOtp` | Verify admin OTP, deploy election on-chain, save `Election`. |
| `POST` | `/api/auth/request-vote-otp` | `requestVoteOTP` | `protect`, `authLimiter` | Generate voting OTP for authenticated voter. |
| `POST` | `/api/auth/verify-vote-otp` | `verifyVoteOTP` | `protect`, `authLimiter` | Confirm voting OTP prior to transaction. |

#### User Routes (`/api/user` mounted in `backend/src/routes/userRoutes.js`)
| Method | Endpoint | Controller Handler | Middleware / Security | Purpose |
|---|---|---|---|---|
| `POST` | `/api/user/upload-document` | `uploadDocument` | `protect`, `uploadCitizenship` | Upload citizenship front/back images, run OCR, store extraction data. |
| `GET` | `/api/user/profile` | `getProfile` | `protect` | Fetch session user data, election schedule, and verifier contacts. |
| `POST` | `/api/user/connect-wallet` | `connectWallet` | `protect` | Disabled by design (returns disabled error message). |

#### Admin & Verifier Routes (`/api/admin` mounted in `backend/src/routes/adminRoutes.js`)
| Method | Endpoint | Controller Handler | Middleware / Security | Purpose |
|---|---|---|---|---|
| `GET` | `/api/admin/elections/:electionId/registrations` | `getRegistrations` | `protect`, `isRegistrationVerifier` | Fetch registrations filtered by tier (`all`, `full_match`, `partial_match`, `manual_review`, `unsubmitted`) with summary count metrics. |
| `POST` | `/api/admin/elections/:electionId/registrations/:voterId/approve` | `approveRegistration` | `protect`, `isRegistrationVerifier` | Authorize voter on-chain and set status `approved`. |
| `POST` | `/api/admin/elections/:electionId/registrations/bulk-approve` | `bulkApproveRegistrations` | `protect`, `isRegistrationVerifier` | Bulk authorize all *Full Match* tier voters on-chain. |
| `POST` | `/api/admin/elections/:electionId/registrations/:voterId/reject` | `rejectRegistration` | `protect`, `isRegistrationVerifier`, `validateRejectUser` | Reject voter registration with mandatory reason. |
| `POST` | `/api/admin/elections/:electionId/registrations/:voterId/block` | `blockRegistration` | `protect`, `isRegistrationVerifier` | Permanently block voter identity and wallet. |

#### Election Routes (`/api/elections` mounted in `backend/src/routes/electionRoutes.js`)
| Method | Endpoint | Controller Handler | Middleware / Security | Purpose |
|---|---|---|---|---|
| `POST` | `/api/elections` | `createElection` | `protect` | Create new election. |
| `GET` | `/api/elections` | `getElections` | Public | List all elections sorted newest first. |
| `GET` | `/api/elections/by-token/:inviteToken` | `getElectionByToken` | Public | Validate voter registration token & return basic election metadata. |
| `GET` | `/api/elections/verifier-invite/:token` | `getVerifierInviteByToken` | Public | Validate verifier invite token & return metadata. |
| `GET` | `/api/elections/:electionId/setup-summary` | `getSetupSummary` | `protect`, `isSuperAdmin` | Return setup checklist state & counts. |
| `GET` | `/api/elections/:electionId` | `getElectionById` | Public / Private | Fetch single election details & on-chain status. |
| `POST` | `/api/elections/:electionId/roster/upload` | `uploadVoterRoster` | `protect`, `isSuperAdmin`, `uploadRosterExcel` | Upload Excel roster (Restricted to 1 upload per election; HTTP 409 on duplicate). |
| `POST` | `/api/elections/:electionId/open-registration` | `openRegistration` | `protect`, `isSuperAdmin` | Open registration & dispatch unique voter invitation emails. |
| `POST` | `/api/elections/:electionId/candidates` | `addCandidate` | `protect`, `isSuperAdmin`, `uploadCandidatePhoto` | Add candidate metadata (photo + party affiliation). |
| `GET` | `/api/elections/:electionId/candidates` | `getCandidates` | Public | Fetch candidates merged with metadata. |
| `POST` | `/api/elections/:electionId/verifiers` | `assignVerifier` | `protect`, `isSuperAdmin` | Issue verifier invite link & secret code. |
| `DELETE` | `/api/elections/:electionId/verifiers/:address` | `removeVerifier` | `protect`, `isSuperAdmin` | Revoke verifier role on-chain & DB. |
| `POST` | `/api/elections/:electionId/start` | `startElection` | `protect`, `isSuperAdmin` | Mark election started on-chain & DB. |
| `POST` | `/api/elections/:electionId/end` | `endElection` | `protect`, `isSuperAdmin` | Mark election ended on-chain & DB. |
| `GET` | `/api/elections/:electionId/results` | `getElectionResults` | Public | Fetch verified election results & winner. |
| `POST` | `/api/elections/:electionId/sync-blockchain` | `syncElectionFromChain` | `protect`, `isRegistrationVerifier` | Reconcile MongoDB state with blockchain. |

---

## 7. Frontend Implementation Summary

### 7.1 Page Architecture
* **`Home.jsx`:** Landing page detailing system security and portal access.
* **`CreateElection.jsx`:** 4-step wizard for Election Administrators (Schedule -> Credentials -> Wallet Sign -> OTP Verify).
* **`ElectionSetup.jsx`:** Setup checklist page (Add Candidates, Single Roster Upload, Invite Verifiers, Open Registration).
* **`AdminDashboard.jsx`:** Administrator management console (Verifier list, Candidate overview, Start/End controls).
* **`VerifierDashboard.jsx` / `V2RegistrationsTab.jsx`:** Scalable verifier control center.
* **`Register.jsx`:** Tokenized voter registration page.
* **`Login.jsx` & `VerifyOtp.jsx`:** Dual-mode voter/admin login flows.
* **`VotingDashboard.jsx`:** Active ballot page with candidate selection, MetaMask transaction triggers, candidate info, and Admin/Verifier support contact footers.
* **`ElectionResults.jsx`:** Real-time and final vote tally dashboard with winner declaration.

### 7.2 Major UX/UI Enhancements
1. **Navbar Removal on Focused Workflow Pages:** Removed the top navigation header on `/setup`, `/admin`, `/verifier`, and `/results` pages to eliminate visual clutter and provide a focused, workspace layout.
2. **Floating Controls Area:** Integrated a fixed bottom-right floating control bar containing the Dark/Light Theme toggle and persistent Logout button (`App.jsx`).
3. **Scalable Verifier Control Table:**
   * Pagination: Displays compact table rows (50 voters per page) to support large rosters (1,500+ voters) without DOM slowdown.
   * **ⓘ Details Modal:** Replaced expanded table rows with an instant modal presenting field-by-field match score, side-by-side roster comparison, and action buttons.
4. **Registration Tracking Section:** Displays 6 summary statistic cards (*Total Roster, Submitted, Not Yet Submitted, Approved, Rejected, Blocked*) with tabbed *Submitted* vs *Not Yet Submitted* views.
5. **Automatic Results Mode:** When an election has ended, navigating to `/elections/:id/voting` automatically renders the Election Results view with final tallies.

---

## 8. Blockchain Implementation Status

### 8.1 Smart Contract: `Voting.sol`
* Written in Solidity `^0.8.20`, compiled with Hardhat optimizer enabled (200 runs).
* Deployed locally on Hardhat EVM (`chainId: 31337`, RPC: `http://127.0.0.1:8545`).

#### Contract Structs & Storage Mappings:
```solidity
struct Candidate {
    uint256 id;
    string name;
    uint256 voteCount;
}

struct Election {
    uint256 id;
    string title;
    address superAdmin;
    bool isActive;
    bool electionStarted;
    uint256 candidateCount;
}

address public immutable admin;
uint256 public electionCount;

mapping(uint256 => Election) public elections;
mapping(uint256 => mapping(uint256 => Candidate)) private candidates;
mapping(uint256 => mapping(address => bool)) public registeredVoters;
mapping(uint256 => mapping(address => bool)) public hasVoted;
mapping(uint256 => mapping(address => bool)) public registrationVerifiers;
```

#### Contract Modifiers:
* `onlyAdmin()` — Requires `msg.sender == admin` (contract deployer).
* `onlySuperAdmin(uint256 electionId)` — Requires `msg.sender == elections[electionId].superAdmin`.
* `onlySuperAdminOrVerifier(uint256 electionId)` — Requires superadmin or authorized verifier address.
* `electionExists(uint256 electionId)` — Validates `electionId >= 1 && electionId <= electionCount`.
* `electionActive(uint256 electionId)` — Requires `elections[electionId].isActive == true`.
* `beforeElection(uint256 electionId)` — Requires `!elections[electionId].electionStarted`.

#### Smart Contract Functions:
| Signature | Visibility / Modifiers | Description |
|---|---|---|
| `constructor()` | `public` | Sets `admin = msg.sender`. |
| `createElection(string title)` | `external` | Initializes new election, sets `superAdmin = msg.sender`, emits `ElectionCreated`. |
| `addCandidate(uint256 electionId, string name)` | `external`, `electionExists`, `onlySuperAdmin`, `beforeElection` | Registers candidate on-chain, emits `CandidateAdded`. |
| `assignRegistrationVerifier(uint256 electionId, address verifier)` | `external`, `electionExists`, `onlySuperAdmin` | Grants verifier authorization, emits `RegistrationVerifierAssigned`. |
| `removeRegistrationVerifier(uint256 electionId, address verifier)` | `external`, `electionExists`, `onlySuperAdmin` | Revokes verifier authorization, emits `RegistrationVerifierRemoved`. |
| `authorizeVoter(uint256 electionId, address voter)` | `external`, `electionExists`, `onlySuperAdminOrVerifier` | Marks voter address authorized to vote, emits `VoterAuthorized`. |
| `startElection(uint256 electionId)` | `external`, `electionExists`, `onlySuperAdmin` | Flips `isActive` & `electionStarted` to true, emits `ElectionStarted`. |
| `endElection(uint256 electionId)` | `external`, `electionExists`, `onlySuperAdmin`, `electionActive` | Flips `isActive` to false, emits `ElectionEnded`. |
| `vote(uint256 electionId, uint256 candidateId)` | `external`, `electionExists`, `electionActive` | Validates voter authorization & non-voted status, increments vote tally, emits `VoteCast`. |
| `getCandidates(uint256 electionId)` | `external view` | Returns array of candidate structs. |
| `getResults(uint256 electionId)` | `external view` | Returns candidate structs with final vote counts. |
| `getWinner(uint256 electionId)` | `external view` | Scans candidate tallies and returns winning candidate name string. |

#### Contract Events:
* `event ElectionCreated(uint256 indexed electionId, string title, address indexed superAdmin)`
* `event CandidateAdded(uint256 indexed electionId, uint256 indexed candidateId, string name)`
* `event VoterAuthorized(uint256 indexed electionId, address indexed voter)`
* `event RegistrationVerifierAssigned(uint256 indexed electionId, address indexed verifier)`
* `event RegistrationVerifierRemoved(uint256 indexed electionId, address indexed verifier)`
* `event ElectionStarted(uint256 indexed electionId, uint256 timestamp)`
* `event ElectionEnded(uint256 indexed electionId, uint256 timestamp)`
* `event VoteCast(uint256 indexed electionId, address indexed voter, uint256 indexed candidateId)`

### 8.2 Contract Assumptions & Limitations
* Local Hardhat node reset clears contract storage; backend static synchronization (`syncWithChain`) handles candidate purging when chain ID counter resets.
* Timestamps for registration and voting are maintained off-chain in MongoDB; smart contract voting state (`isActive`) is controlled explicitly via admin function calls (`startElection`, `endElection`).

---

## 9. Security & Validation Features

1. **Password Hashing:** `bcryptjs` with salt factor 10 and regex double-hashing guard (`/^\$2[aby]\$/`).
2. **JWT Authentication:** 2-hour expiration, signed with mandatory server secret (`JWT_SECRET`). Attached via Axios request interceptors.
3. **Cryptographic Web3 Challenges:** Nonce-based `personal_sign` verification using `ethers.verifyMessage` to prove wallet ownership.
4. **Hashed OTP Storage:** 6-digit OTPs hashed with SHA-256 before storage; automatically deleted upon consumption or expired via MongoDB TTL.
5. **OTP Rate Limiting & Cooldown:** 60-second cooldown after 3 attempts; 30-minute lockout after 5 failed attempts within 15 minutes (`OtpLimit` model).
6. **Unique Invitation Tokens:** Single-use, 32-character hex tokens generated per voter roster entry.
7. **Single-Roster Upload Enforcement:** HTTP 409 Conflict returned if roster upload is attempted more than once per election.
8. **Sanitized Input Validation:** `express-validator` middleware enforcing:
   * **Phone Number:** Exactly 10 digits (`/^\d{10}$/`).
   * **Email Format:** Validated standard email pattern.
   * **Rejection Reason:** Mandatory non-empty string on rejection/block actions.
9. **Strict Schedule Policy:** Enforcement of chronological date progression and minimum 30-minute window durations.
10. **Timezone Normalization:** Date strings normalized using `toISOString()` to avoid client-side timezone offset discrepancies.
11. **Role-Based Access Control (RBAC):** Middleware guards (`protect`, `isSuperAdmin`, `isRegistrationVerifier`) protecting backend routes and React `ProtectedRoute` guarding frontend routes.

---

## 10. Election Scheduling Policy

### 10.1 Mathematical Schedule Constraints
Election creation enforces the following chronological bounds:

$$\text{now} \le \text{registrationStart}$$

$$\text{registrationEnd} - \text{registrationStart} \ge 30 \text{ minutes}$$

$$\text{votingStart} > \text{registrationEnd}$$

$$\text{votingEnd} - \text{votingStart} \ge 30 \text{ minutes}$$

### 10.2 Implementation Highlights
* Validated on frontend (`CreateElection.jsx`) and backend (`validator.js` / `electionController.js`).
* Date strings are converted to `Date` objects and formatted via `toISOString()` to guarantee consistent UTC comparisons across servers and browsers.
* **Informational Schedule Metadata Note:** Voting timestamps defined during setup serve as schedule metadata stored in MongoDB. They do not trigger automated EVM state changes. Transitioning the blockchain contract into active voting state requires the administrator to execute `startElection()` on-chain.

---

## 11. Major Changes From Previous Implementation

| Previous Implementation | Current Implementation | Reason for Change |
|---|---|---|
| **Shared Election Token** | **Unique Per-Voter Token** | Shared tokens allowed arbitrary users with the link to attempt registration. Unique per-voter tokens ensure only pre-approved roster entries receive registration access. |
| **Citizenship Card OCR Verification** | **Token-Based Automated Roster Classification** | OCR extraction of physical cards proved unreliable due to image quality variations. Roster-based multi-tier matching (Full Match / Partial Match / Manual Review) provides deterministic identity verification. |
| **Registration Card / QR Design** | **On-Chain Wallet Authorization & Direct Dashboard** | Removed unnecessary physical QR card generation in favor of direct MetaMask wallet authorization on-chain. |
| **Address Field in `User` Model** | **`organizationName` Field for Admins & Verifiers** | Voter physical address was removed from `User` to reduce PII overhead. `organizationName` was added for administrators to display institutional backing. |
| **"Unsubmitted" List** | **"Registration Tracking" Dashboard** | Transformed simple unsubmitted view into a full tracking dashboard with 6 stat summary cards and *Submitted* vs *Not Yet Submitted* sub-tabs. |
| **Full Voter Details Always Visible** | **Compact Table Rows + Details Modal** | Rendering full field comparisons inline caused severe DOM rendering lag for large rosters (1,500+ voters). Compact rows with a modal pop-up ensure smooth 60fps scrolling. |
| **Multiple Roster Uploads Allowed** | **Strict Single Roster Upload per Election** | Multiple roster uploads created data overwrites and orphan records. Enforcing 1 roster upload (HTTP 409 Conflict on retry) guarantees single-source roster integrity. |
| **Generic Results Navigation** | **Automatic Results View on Ended Elections** | Navigating to `/elections/:id/voting` for an ended election previously showed a blank or disabled form. It now automatically switches to the full Results view. |
| **Top Navbar on All Pages** | **Standalone Workflow Layout + Floating Controls** | Top navbar was removed from `/setup`, `/admin`, `/verifier`, and `/results` pages to provide an uncluttered workflow interface, moving theme toggle & logout to a floating control bar. |
| **Optional Gender Column** | **Mandatory Gender Column in Excel Upload** | `Gender` is now required in roster uploads to complete identity verification metadata. Uploads missing a Gender column are rejected immediately. |

---

## 12. Current Working Features Checklist

- [x] Multi-step Election Administrator creation wizard
- [x] Election schedule validation (minimum 30-min windows & chronological order)
- [x] MetaMask Web3 signature challenge authentication (`personal_sign`)
- [x] 6-digit OTP email dispatch with SHA-256 hashing & TTL auto-cleanup
- [x] OTP rate limiting, cooldown, and lockout protection
- [x] Single-roster Excel import with mandatory `Gender` column
- [x] One-roster-per-election backend enforcement (HTTP 409 Conflict)
- [x] Unique single-use per-voter invitation token dispatch
- [x] Automated field matching engine (Full Match / Partial Match / Manual Review)
- [x] Scalable verifier dashboard with 6 stat cards & 50-row pagination
- [x] Interactive Voter Details Modal with side-by-side field comparison
- [x] Single-click bulk approval for Full Match tier applications
- [x] On-chain voter authorization prior to MongoDB status mutation
- [x] Mandatory rejection reasons & permanent voter blocking
- [x] Standalone workflow layout with floating Theme & Logout controls
- [x] Real-time MetaMask vote casting on Hardhat EVM (`Voting.sol`)
- [x] Verified election results display with automatic results mode on ended elections
- [x] Public Admin & Verifier contact footers on voting dashboard
- [ ] Production smart contract deployment (Sepolia/Amoy testnet)
- [ ] Multi-factor SMS authentication backup

---

## 13. Known Limitations & Future Improvements

1. **Local Testnet Execution:** Currently configured for local Hardhat EVM (`http://127.0.0.1:8545`). Deployment to Ethereum testnets (e.g., Sepolia or Polygon Amoy) requires updating `RPC_URL` and configuring gas price strategies.
2. **Email Delivery Dependency:** Relies on Nodemailer SMTP transport. In production, integration with dedicated transactional email providers (SendGrid, AWS SES) is recommended.
3. **Off-Chain Schedule vs On-Chain State:** Smart contract voting state is manually toggled by administrator calls (`startElection`, `endElection`). Automating state transitions via Chainlink Automation or keeper bots would remove manual intervention.
4. **Audit Logging:** System actions (approval, rejection, block) are recorded on user/roster documents. A dedicated immutable audit log collection could be added for compliance auditing.
5. **Multi-Factor Authentication (MFA):** Current 2FA uses Email OTP + Web3 Wallet signature. Adding TOTP authenticator apps (Google Authenticator) would add an extra security layer for administrators.

---

## 14. Deployment & Development Environment

### 14.1 Runtime Requirements
* **Node.js:** `v20.x` or `v22.x`
* **MongoDB:** `v7.0+` or `v8.0+` (Local instance or MongoDB Atlas)
* **Hardhat:** `v2.22+` (Node.js EVM simulator)
* **Browser:** Chrome / Firefox / Brave with **MetaMask Extension** installed

### 14.2 Local Service Ports
* **Frontend Dev Server:** `http://localhost:5173` (Vite)
* **Backend API Server:** `http://localhost:5000` (Express)
* **Hardhat Ethereum Node:** `http://127.0.0.1:8545` (Chain ID `31337`)
* **MongoDB Store:** `mongodb://127.0.0.1:27017/blockchain_voting`

### 14.3 Configuration & Environment Variables (`backend/.env`)

| Variable Name | Example / Default Value | Purpose |
|---|---|---|
| `PORT` | `5000` | Port for Express API server backend. |
| `MONGO_URI` | `mongodb://127.0.0.1:27017/blockchain_voting` | Connection string for MongoDB. |
| `JWT_SECRET` | `your_super_secret_jwt_key_here` | Secret key used to sign & verify JWT tokens. |
| `RPC_URL` | `http://127.0.0.1:8545` | JSON-RPC provider URL for Hardhat local testnet. |
| `PRIVATE_KEY` | `0xac09...` | Private key of deployer / backend admin signer wallet. |
| `CONTRACT_ADDRESS` | `0x5FbDB2315678afecb367f032d93F642f64180aa3` | Deployed address of `Voting.sol` smart contract. |
| `SMTP_HOST` | `smtp.gmail.com` | SMTP host server for sending emails. |
| `SMTP_PORT` | `587` | SMTP server port (usually 587 for TLS). |
| `SMTP_USER` | `your_email@gmail.com` | Username for SMTP email authentication. |
| `SMTP_PASS` | `your_app_password` | App password or credential for SMTP authentication. |
| `SMTP_SECURE` | `false` | Enable SSL/TLS encryption for SMTP. |
| `FRONTEND_URL` | `http://localhost:5173` | Base URL of frontend application for invitation links. |

---

## 15. Final Project Status Summary

### 15.1 Implementation Completion Metrics

```
+-----------------------------------------------------------------------+
|  LAYER                       COMPLETION %    STATUS                   |
+-----------------------------------------------------------------------+
|  Frontend UI & Dashboards       95%          STABLE                   |
|  Backend REST API & Logic       95%          STABLE                   |
|  Database Schema & ODM          100%         STABLE                   |
|  Verification Engine            100%         STABLE                   |
|  Smart Contract (Voting.sol)    90%          STABLE (Local EVM)       |
+-----------------------------------------------------------------------+
```

### 15.2 Summary Statement
The **Blockchain-Based Voting System** successfully bridges off-chain identity management with on-chain cryptographic voting. By enforcing single-roster ingestion, unique invitation tokens, automated multi-tier field matching, on-chain authorization ordering, and an optimized verifier user interface, the system achieves a high standard of security, performance, and user experience suitable for academic evaluation and final thesis defense.
