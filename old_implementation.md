# PROJECT_STATUS.md

Generated: 2026-07-31

## 1. System Overview & Architecture

This repository implements a blockchain-based election platform where voters register through an invitation link, prove wallet ownership, verify email OTPs, upload citizenship documents, and wait for a Registration Verifier or Super Admin/Election Administrator to approve them before voting on-chain. The main actors are Voter, Registration Verifier, and Super Admin (called "Election Administrator" in the UI and stored on-chain as `superAdmin` per election).

Layer responsibilities:

- Frontend: React/Vite app in `frontend/src` handles election creation onboarding, voter registration, login, document upload, verifier review, admin setup, ballot UI, and MetaMask contract transactions. Source: `frontend/src/App.jsx`, `frontend/src/context/VotingContext.jsx`.
- Backend: Express API in `backend/src` handles JWT sessions, OTP generation/verification, wallet signature verification, Mongoose persistence, roster parsing, OCR, verifier invites, email sending, and selected blockchain transactions through `ethers`. Source: `backend/src/app.js`, `backend/src/controllers/*.js`, `backend/src/services/*.js`.
- Database: MongoDB via Mongoose stores identity, election metadata, candidate metadata, rosters, OTPs, nonces, verifier invites, and per-election role/registration state. Source: `backend/src/models/*.js`.
- Blockchain: Hardhat Solidity contract `Voting` stores election IDs, election lifecycle flags, candidate names/vote counts, authorized voter wallets, voter participation flags, and per-election verifier roles. Source: `contracts/artifacts/Voting.sol`.

On-chain data is deliberately minimal and audit-oriented: `elections`, `candidates`, `registeredVoters`, `hasVoted`, `registrationVerifiers`, vote counts, and events live in `Voting.sol`. Off-chain data includes PII, uploaded document paths, OCR extraction results, roster data, OTPs, nonces, email invitation state, photos, party labels, and JWT-backed user sessions. This split keeps immutable election/vote state transparent while avoiding storing private identity documents and operational metadata on-chain.

Source files: `contracts/artifacts/Voting.sol`, `backend/src/app.js`, `backend/src/controllers/authController.js`, `backend/src/controllers/electionController.js`, `backend/src/controllers/adminController.js`, `backend/src/models/*.js`, `frontend/src/App.jsx`, `frontend/src/context/VotingContext.jsx`.

## 2. Technology Stack

Package manifests use semver ranges; the "resolved" versions below are from `npm.cmd ls --depth=0` in this workspace, and compiler/network settings are from `hardhat.config.js`.

Frontend (`frontend/package.json`, resolved installed versions):

| Dependency | package.json spec | Resolved |
|---|---:|---:|
| `@tailwindcss/postcss` | `^4.2.2` | `4.2.2` |
| `autoprefixer` | `^10.4.27` | `10.4.27` |
| `axios` | `^1.15.0` | `1.15.0` |
| `ethers` | `^6.16.0` | `6.16.0` |
| `lucide-react` | `^1.8.0` | `1.8.0` |
| `postcss` | `^8.5.9` | `8.5.9` |
| `react` | `^19.2.4` | `19.2.5` |
| `react-dom` | `^19.2.4` | `19.2.5` |
| `react-hot-toast` | `^2.6.0` | `2.6.0` |
| `react-router-dom` | `^7.14.1` | `7.14.1` |
| `tailwindcss` | `^4.2.2` | `4.2.2` |
| `@vitejs/plugin-react` | `^6.0.1` | `6.0.1` |
| `vite` | `^8.0.4` | `8.0.8` |
| `eslint` | `^9.39.4` | `9.39.4` |
| `@eslint/js` | `^9.39.4` | `9.39.4` |
| `eslint-plugin-react-hooks` | `^7.0.1` | `7.0.1` |
| `eslint-plugin-react-refresh` | `^0.5.2` | `0.5.2` |
| `globals` | `^17.4.0` | `17.4.0` |
| `@types/react` | `^19.2.14` | `19.2.14` |
| `@types/react-dom` | `^19.2.3` | `19.2.3` |

Backend (`backend/package.json`, resolved installed versions):

| Dependency | package.json spec | Resolved |
|---|---:|---:|
| `bcryptjs` | `^3.0.3` | `3.0.3` |
| `cors` | `^2.8.6` | `2.8.6` |
| `dotenv` | `^17.4.2` | `17.4.2` |
| `ethers` | `^6.16.0` | `6.16.0` |
| `express` | `^5.2.1` | `5.2.1` |
| `express-rate-limit` | `^8.5.2` | `8.5.2` |
| `express-validator` | `^7.3.2` | `7.3.2` |
| `jsonwebtoken` | `^9.0.3` | `9.0.3` |
| `mongoose` | `^9.4.1` | `9.4.1` |
| `multer` | `^2.1.1` | `2.1.1` |
| `nodemailer` | `^8.0.5` | `8.0.5` |
| `sharp` | `^0.35.3` | `0.35.3` |
| `tesseract.js` | `^7.0.0` | `7.0.0` |
| `xlsx` | `^0.18.5` | `0.18.5` |

Blockchain/Hardhat (`package.json`, `hardhat.config.js`):

| Dependency/setting | package.json/config value | Resolved |
|---|---:|---:|
| `@nomicfoundation/hardhat-toolbox` | `^5.0.0` | `5.0.0` |
| `hardhat` | `^2.22.0` | `2.28.6` |
| Solidity compiler | `version: "0.8.20"` | `0.8.20` |
| Optimizer | `enabled: true`, `runs: 200` | configured |
| Network `localhost` | `url: "http://127.0.0.1:8545"`, `chainId: 31337` | configured |
| Network `hardhat` | `chainId: 31337` | configured |

Database:

- MongoDB is external and configured by `MONGO_URI` in `backend/.env`.
- ODM dependency is `mongoose@9.4.1`.

Source files: `package.json`, `backend/package.json`, `frontend/package.json`, `package-lock.json`, `backend/package-lock.json`, `frontend/package-lock.json`, `hardhat.config.js`, `backend/src/config/db.js`.

## 3. Smart Contract Design

Contract name and inheritance:

- `contract Voting` in `contracts/artifacts/Voting.sol`.
- No inheritance is used.
- SPDX/license and compiler: `// SPDX-License-Identifier: MIT`, `pragma solidity ^0.8.20;`.

Structs:

- `struct Candidate { uint256 id; string name; uint256 voteCount; }`
- `struct Election { uint256 id; string title; address superAdmin; bool isActive; bool electionStarted; uint256 candidateCount; }`

State variables and mappings:

- `address public immutable admin;` - deployer address.
- `uint256 public electionCount;` - total number of elections created.
- `mapping(uint256 => Election) public elections;` - `electionId => Election`.
- `mapping(uint256 => mapping(uint256 => Candidate)) private candidates;` - `electionId => candidateId => Candidate`.
- `mapping(uint256 => mapping(address => bool)) public registeredVoters;` - `electionId => voter => bool`.
- `mapping(uint256 => mapping(address => bool)) public hasVoted;` - `electionId => voter => bool`.
- `mapping(uint256 => mapping(address => bool)) public registrationVerifiers;` - `electionId => verifier => bool`.

Modifiers:

- `modifier onlyAdmin()` - requires `msg.sender == admin`.
- `modifier onlySuperAdmin(uint256 electionId)` - requires `msg.sender == elections[electionId].superAdmin`.
- `modifier onlySuperAdminOrVerifier(uint256 electionId)` - requires super admin or `registrationVerifiers[electionId][msg.sender]`.
- `modifier electionExists(uint256 electionId)` - requires `electionId >= 1 && electionId <= electionCount`.
- `modifier electionActive(uint256 electionId)` - requires `elections[electionId].isActive`.
- `modifier beforeElection(uint256 electionId)` - requires `!elections[electionId].electionStarted`.

Functions:

| Signature | Description |
|---|---|
| `constructor()` | Sets immutable `admin = msg.sender`. |
| `function createElection(string memory title) external returns (uint256)` | Creates a new election, sets `superAdmin: msg.sender`, initializes inactive/not-started state, emits `ElectionCreated`, returns `electionId`. |
| `function addCandidate(uint256 electionId, string memory name) external electionExists(electionId) onlySuperAdmin(electionId) beforeElection(electionId)` | Adds a candidate to an election before voting starts and emits `CandidateAdded`. |
| `function assignRegistrationVerifier(uint256 electionId, address verifier) external electionExists(electionId) onlySuperAdmin(electionId)` | Authorizes a verifier wallet for one election and emits `RegistrationVerifierAssigned`. |
| `function removeRegistrationVerifier(uint256 electionId, address verifier) external electionExists(electionId) onlySuperAdmin(electionId)` | Revokes a verifier wallet for one election and emits `RegistrationVerifierRemoved`. |
| `function authorizeVoter(uint256 electionId, address voter) external electionExists(electionId) onlySuperAdminOrVerifier(electionId)` | Marks a voter wallet as authorized for one election and emits `VoterAuthorized`. |
| `function startElection(uint256 electionId) external electionExists(electionId) onlySuperAdmin(electionId)` | Requires candidates, flips `isActive` and `electionStarted`, emits `ElectionStarted`. |
| `function endElection(uint256 electionId) external electionExists(electionId) onlySuperAdmin(electionId) electionActive(electionId)` | Sets `isActive = false`, emits `ElectionEnded`. |
| `function vote(uint256 electionId, uint256 candidateId) external electionExists(electionId) electionActive(electionId)` | Requires registered voter, not previously voted, and valid candidate; increments `voteCount`, sets `hasVoted`, emits `VoteCast`. |
| `function getCandidates(uint256 electionId) external view electionExists(electionId) returns (Candidate[] memory)` | Returns all candidates for an election. |
| `function getCandidate(uint256 electionId, uint256 id) external view electionExists(electionId) returns (Candidate memory)` | Returns one candidate by ID. |
| `function getResults(uint256 electionId) external view returns (Candidate[] memory)` | Returns `this.getCandidates(electionId)`. |
| `function getCandidateCount(uint256 electionId) external view electionExists(electionId) returns (uint256)` | Returns `elections[electionId].candidateCount`. |
| `function getElectionStatus(uint256 electionId) external view electionExists(electionId) returns (bool active, bool started)` | Returns `isActive` and `electionStarted`. |
| `function getElectionCount() external view returns (uint256)` | Returns `electionCount`. |
| `function getWinner(uint256 electionId) external view electionExists(electionId) returns (string memory winnerName)` | Requires election inactive and candidates present; scans highest `voteCount`, returns winner name. |

Role model:

- Super Admin is per-election on-chain: `createElection` sets `elections[electionId].superAdmin = msg.sender`.
- Registration Verifier role is per-election on-chain: `assignRegistrationVerifier` sets `registrationVerifiers[electionId][verifier] = true`.
- Verifier revocation is per-election: `removeRegistrationVerifier` sets `registrationVerifiers[electionId][verifier] = false`.
- Voter authorization is guarded by `onlySuperAdminOrVerifier(electionId)`.
- Off-chain role mirrors are stored in `User.adminRoles[]`, `Election.superAdmin`, and `Election.verifiers`.
- Current limitation: `authController.verifySuperAdminOtp` calls `createElectionOnChain()` through the backend signer from `backend/.env PRIVATE_KEY`, while MongoDB stores the registering user's wallet in `Election.superAdmin`. Browser-side admin transactions (`contract.addCandidate`, `contract.startElection`, `contract.endElection`) require the on-chain `superAdmin`, so they only work if the browser wallet equals the backend signer that created the on-chain election.

Events:

- `event ElectionCreated(uint256 indexed electionId, string title, address indexed superAdmin);`
- `event CandidateAdded(uint256 indexed electionId, uint256 indexed candidateId, string name);`
- `event VoterAuthorized(uint256 indexed electionId, address indexed voter);`
- `event RegistrationVerifierAssigned(uint256 indexed electionId, address indexed verifier);`
- `event RegistrationVerifierRemoved(uint256 indexed electionId, address indexed verifier);`
- `event ElectionStarted(uint256 indexed electionId, uint256 timestamp);`
- `event ElectionEnded(uint256 indexed electionId, uint256 timestamp);`
- `event VoteCast(uint256 indexed electionId, address indexed voter, uint256 indexed candidateId);`

Test suite:

- Current `test/` directory contains no test files.
- `npm.cmd test` output: `0 passing (1ms)`.
- Current pass/fail count: 0 passing, 0 failing.
- Git history shows `test/Voting.test.js` was deleted in commit `dea4c5d Multiple Election Implementation`; no replacement test file exists.

Source files: `contracts/artifacts/Voting.sol`, `backend/src/services/blockchainService.js`, `frontend/src/context/VotingContext.jsx`, `test/`.

## 4. Database Schema

### User (`backend/src/models/User.js`)

Top-level fields:

- `name: { type: String, required: true }` - person/account display name.
- `phone: { type: String, trim: true }` - admin/verifier contact number.
- `password: { type: String, select: false }` - bcrypt-hashed admin/verifier password.
- `email: { type: String, required: true, unique: true, lowercase: true, trim: true }` - unique login/identity email.
- `citizenshipNumber: { type: String, required: function () { return this.role === 'user'; }, unique: true, sparse: true }` - voter identity number.
- `employeeId: { type: String, trim: true, sparse: true }` - roster employee/student ID.
- `dob: { type: String, required: function () { return this.role === 'user'; } }` - voter date of birth.
- `gender: { type: String, enum: ['male', 'female', 'other'], required: function () { return this.role === 'user'; } }` - voter gender.
- `address: { type: String, required: function () { return this.role === 'user'; } }` - voter address.
- `documentPath: { type: String, default: 'pending_upload' }` - backward-compatible primary document path.
- `documentFrontPath: { type: String }` - uploaded citizenship front image path.
- `documentBackPath: { type: String }` - uploaded citizenship back image path.
- `ocrData.citizenshipNumber: { type: String, default: null }` - OCR citizenship number.
- `ocrData.fullName: { type: String, default: null }` - OCR full name.
- `ocrData.gender: { type: String, default: null }` - OCR gender.
- `ocrData.dateOfBirth.year: { type: String, default: null }` - OCR DOB year.
- `ocrData.dateOfBirth.month: { type: String, default: null }` - OCR DOB month.
- `ocrData.dateOfBirth.day: { type: String, default: null }` - OCR DOB day.
- `ocrData.birthDistrict: { type: String, default: null }` - OCR birth district.
- `ocrData.birthMunicipality: { type: String, default: null }` - OCR birth municipality.
- `ocrData.birthWardNo: { type: String, default: null }` - OCR birth ward number.
- `ocrData.permanentDistrict: { type: String, default: null }` - OCR permanent district.
- `ocrData.permanentMunicipality: { type: String, default: null }` - OCR permanent municipality.
- `ocrData.permanentWardNo: { type: String, default: null }` - OCR permanent ward number.
- `ocrData.confidence: { type: Number, default: null }` - OCR confidence.
- `ocrData.rawText: { type: String, default: null }` - raw OCR text.
- `ocrData.extractedAt: { type: Date, default: Date.now }` - OCR extraction time.
- `ocrData.ocrSuccess: { type: Boolean, default: false }` - OCR success flag.
- `ocrData.ocrError: { type: String, default: null }` - OCR error message.
- `walletAddress: { type: String, required: function () { return this.role === 'user'; }, unique: true, sparse: true }` - bound Ethereum wallet.
- `role: { type: String, enum: ['user', 'admin', 'verifier'], default: 'user' }` - backward-compatible broad role.
- `elections: [electionRegistrationSchema]` - per-election voter registration state.
- `adminRoles: [adminRoleSchema]` - per-election admin/verifier role state.

`User.elections[]` subdocument (`electionRegistrationSchema`):

- `electionId: { type: Number, required: true }` - election namespace.
- `status: { type: String, enum: ['pending', 'registered', 'rejected', 'blocked'], default: 'pending' }` - per-election voter status.
- `rejectionReason: { type: String }` - rejection/block reason.
- `approvedBy: { type: String, lowercase: true, trim: true }` - approving verifier/admin wallet.
- `approvedAt: { type: Date }` - approval timestamp.
- `txHash: { type: String }` - latest blockchain authorization transaction hash.
- `syncHistory[].txHash: { type: String, required: true }` - historical sync transaction hash.
- `syncHistory[].syncedAt: { type: Date, default: Date.now }` - sync timestamp.
- Subdocument has `{ timestamps: true }`.

`User.adminRoles[]` subdocument (`adminRoleSchema`):

- `electionId: { type: Number, required: true }` - election namespace.
- `role: { type: String, enum: ['superadmin', 'verifier'], required: true }` - role for election.
- `assignedAt: { type: Date, default: Date.now }` - assignment timestamp.
- Subdocument has `{ timestamps: true }`.

User helper methods:

- `userSchema.methods.matchPassword = async function (enteredPassword)` - compares password with bcrypt hash.
- `userSchema.methods.getElectionRole = function (electionId)` - returns `'superadmin'`, `'verifier'`, or `null`.
- `userSchema.methods.addElectionRole = function (electionId, role)` - adds/updates `adminRoles[]` and promotes top-level `role` to `admin`.
- `userSchema.methods.getElectionRegistration = function (electionId)` - returns matching `elections[]` entry or `null`.
- `userSchema.methods.setElectionRegistration = function (electionId, updates = {})` - creates/updates per-election registration and appends `syncHistory` when `txHash` is supplied.

### Election (`backend/src/models/Election.js`)

- `electionId: { type: Number, required: true, unique: true }` - on-chain election ID.
- `title: { type: String, required: true, trim: true }` - election title.
- `description: { type: String, default: '', trim: true }` - setup description.
- `superAdmin: { type: String, required: true, lowercase: true, trim: true }` - off-chain administrator wallet mirror.
- `verifiers: [{ type: String, lowercase: true, trim: true }]` - accepted verifier wallet mirrors.
- `registrationPeriod.startDate: { type: Date, default: null }` - registration opening time.
- `registrationPeriod.endDate: { type: Date, default: null }` - registration closing time.
- `votingPeriod.startDate: { type: Date, default: null }` - voting period start.
- `votingPeriod.endDate: { type: Date, default: null }` - voting period end.
- `status: { type: String, enum: ['draft', 'registration_open', 'voting_active', 'ended'], default: 'draft' }` - off-chain lifecycle status.
- `inviteToken: { type: String, required: true, unique: true, default: () => crypto.randomBytes(16).toString('hex') }` - voter registration link token.

### Candidate (`backend/src/models/Candidate.js`)

- `electionId: { type: Number, required: true }` - election namespace.
- `candidateId: { type: Number, required: true }` - on-chain candidate ID.
- `party: { type: String, default: '', trim: true }` - off-chain party/affiliation.
- `photoPath: { type: String, default: null }` - off-chain candidate photo path.
- Index: `candidateSchema.index({ electionId: 1, candidateId: 1 }, { unique: true })`.
- Static: `candidateSchema.statics.syncWithChain = async function (electionId, onChainIds)` - deletes metadata not present on-chain.

### VoterRoster (`backend/src/models/VoterRoster.js`)

- `electionId: { type: Number, required: true }` - election namespace.
- `email: { type: String, required: true, lowercase: true, trim: true }` - eligible voter email.
- `fullName: { type: String, required: true, trim: true }` - roster full name.
- `employeeId: { type: String, required: true, trim: true }` - roster employee/student ID.
- `citizenshipNumber: { type: String, required: true, trim: true }` - roster citizenship number.
- `dateOfBirth: { type: String, required: true, trim: true }` - `YYYY-MM-DD` DOB string.
- `address: { type: String, required: true, trim: true }` - roster address.
- `invitationSent: { type: Boolean, default: false }` - registration email sent flag.
- `registeredUserId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }` - linked registered user.
- Index: `voterRosterSchema.index({ electionId: 1, email: 1 }, { unique: true })`.

### VerifierInvite (`backend/src/models/VerifierInvite.js`)

- `electionId: { type: Number, required: true }` - election namespace.
- `name: { type: String, required: true, trim: true }` - invited verifier name.
- `email: { type: String, required: true, lowercase: true, trim: true }` - invited verifier email.
- `token: { type: String, required: true, unique: true, default: () => crypto.randomBytes(16).toString('hex') }` - invite link token.
- `hashedInviteCode: { type: String, required: true }` - SHA-256 secret code hash.
- `codeAttempts: { type: Number, default: 0 }` - failed invite-code attempts.
- `status: { type: String, enum: ['pending', 'accepted', 'expired', 'revoked'], default: 'pending' }` - invite lifecycle.
- `expiresAt: { type: Date, default: null }` - invite expiry, usually registration end date.
- Index: `verifierInviteSchema.index({ electionId: 1, email: 1 })`.
- Helpers: `VerifierInvite.hashInviteCode = hashInviteCode`, `VerifierInvite.verifyInviteCode = verifyInviteCode`.

### Otp (`backend/src/models/Otp.js`)

- `email: { type: String, required: true, lowercase: true, trim: true }` - OTP owner email.
- `otp: { type: String, required: true }` - SHA-256 hash of OTP.
- `purpose: { type: String, required: true, validate: ... }` - `login`, `superadmin_registration`, `registration_<electionId>`, `verifier_registration_<electionId>`, or `voting_<electionId>`.
- `attempts: { type: Number, default: 0 }` - failed verification attempts.
- `userData: { type: mongoose.Schema.Types.Mixed, default: null }` - pending registration/login context.
- `expiresAt: { type: Date, required: true }` - TTL expiry.
- Indexes: `otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })`, `otpSchema.index({ email: 1, purpose: 1 })`.

### Nonce (`backend/src/models/Nonce.js`)

- `walletAddress: { type: String, required: true, lowercase: true, trim: true }` - wallet requesting signature challenge.
- `message: { type: String, required: true }` - exact signable challenge.
- `expiresAt: { type: Date, required: true }` - TTL expiry.
- Index: `nonceSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })`.

### OtpLimit (`backend/src/models/OtpLimit.js`)

- `email: { type: String, required: true, lowercase: true, trim: true }` - rate-limit subject.
- `purpose: { type: String, required: true, validate: ... }` - same purpose grammar as `Otp`.
- `requestTimestamps: { type: [Date], default: [] }` - rolling request window.
- `lockoutUntil: { type: Date, default: null }` - active lockout timestamp.
- Indexes: `otpLimitSchema.index({ email: 1, purpose: 1 }, { unique: true })`, `otpLimitSchema.index({ updatedAt: 1 }, { expireAfterSeconds: 24 * 60 * 60 })`.

Source files: `backend/src/models/User.js`, `backend/src/models/Election.js`, `backend/src/models/Candidate.js`, `backend/src/models/VoterRoster.js`, `backend/src/models/VerifierInvite.js`, `backend/src/models/Otp.js`, `backend/src/models/Nonce.js`, `backend/src/models/OtpLimit.js`.

## 5. REST API Routes

Routes are mounted in `backend/src/app.js` as `/api/auth`, `/api/user`, `/api/admin`, and `/api/elections`.

### `authRoutes.js` mounted at `/api/auth`

| Method | Full path | Controller | Purpose |
|---|---|---|---|
| GET | `/api/auth/nonce` | `getWalletNonce` | Generate a wallet signature challenge stored in `Nonce`. |
| POST | `/api/auth/register-init` | `registerInit` | Start voter registration for an invitation token; validates roster, wallet signature, and sends OTP. |
| POST | `/api/auth/verify-register-otp` | `verifyRegisterOtp` | Verify voter OTP, create/update `User`, set `User.elections[]` status `pending`. |
| POST | `/api/auth/login` | `loginUser` | Start voter login; sends OTP and wallet signature challenge. |
| POST | `/api/auth/admin-login` | `adminLoginInit` | Verify admin/verifier password, send OTP. |
| POST | `/api/auth/verify-otp` | `verifyOtp` | Verify login OTP, verify voter wallet signature when required, return JWT. |
| POST | `/api/auth/request-vote-otp` | `requestVoteOTP` | Protected; send per-election voting OTP for registered voters. Election-scoped by body `electionId`. |
| POST | `/api/auth/verify-vote-otp` | `verifyVoteOTP` | Protected; verify per-election voting OTP. Election-scoped by body `electionId`. |
| POST | `/api/auth/register-verifier-init` | `registerVerifierInit` | Validate verifier invite/code, wallet signature, password, send OTP. |
| POST | `/api/auth/verify-verifier-otp` | `verifyVerifierOtp` | Verify verifier OTP, call on-chain verifier assignment, create/update user role. |
| POST | `/api/auth/register-superadmin-init` | `registerSuperAdminInit` | Validate administrator details, wallet signature, election details, send OTP. |
| POST | `/api/auth/verify-superadmin-otp` | `verifySuperAdminOtp` | Verify administrator OTP, create election on-chain, create `Election`, assign `adminRoles[]`. |

### `userRoutes.js` mounted at `/api/user`

| Method | Full path | Controller | Purpose |
|---|---|---|---|
| POST | `/api/user/upload-document` | `uploadDocument` | Protected; upload citizenship front/back images, run OCR on back side, save document/OCR data. |
| POST | `/api/user/connect-wallet` | `connectWallet` | Protected; currently disabled with error "Wallet linking after login is disabled..." |
| GET | `/api/user/profile` | `getProfile` | Protected; return serialized session user, election schedule, verifier contacts. |
| GET | `/api/user/candidates-meta` | `getCandidates` | Protected; currently wired to election controller without `:electionId`, so no visible frontend caller and likely invalid because `req.params.electionId` is undefined. |

### `adminRoutes.js` mounted at `/api/admin`

All routes below are electionId-scoped and use `protect`, `isRegistrationVerifier`.

| Method | Full path | Controller | Purpose |
|---|---|---|---|
| GET | `/api/admin/elections/:electionId/pending-users` | `getPendingUsers` | List pending voter applications for one election, enriched with roster/OCR comparison. |
| POST | `/api/admin/elections/:electionId/approve/:id` | `approveUser` | Authorize voter on-chain and then save per-election `registered` status. |
| POST | `/api/admin/elections/:electionId/reject/:id` | `rejectUser` | Save per-election `rejected` status and reason. |
| POST | `/api/admin/elections/:electionId/block/:id` | `blockUser` | Save per-election `blocked` status. |
| GET | `/api/admin/elections/:electionId/registered-users` | `getRegisteredUsers` | List registered voters for one election. |
| POST | `/api/admin/elections/:electionId/sync-voter/:id` | `syncVoter` | Re-authorize a registered voter on-chain if missing. |

### `electionRoutes.js` mounted at `/api/elections`

| Method | Full path | Controller | Purpose |
|---|---|---|---|
| POST | `/api/elections` | `createElection` | Protected; create `Election`, optionally using supplied on-chain `electionId`/`txHash`, else backend creates on-chain. |
| GET | `/api/elections` | `getElections` | Public; list elections sorted newest first. |
| GET | `/api/elections/by-token/:inviteToken` | `getElectionByToken` | Public; validate voter registration token and return basic election info. |
| GET | `/api/elections/verifier-invite/:token` | `getVerifierInviteByToken` | Public; validate verifier invitation token and return metadata. |
| GET | `/api/elections/:electionId/setup-summary` | `getSetupSummary` | Protected/super admin; return setup checklist state. Election-scoped. |
| GET | `/api/elections/:electionId` | `getElectionById` | Public/private; return election with on-chain status if available. Election-scoped. |
| POST | `/api/elections/:electionId/roster/upload` | `uploadVoterRoster` | Protected/super admin; import Excel roster only. Election-scoped. |
| POST | `/api/elections/:electionId/open-registration` | `openRegistration` | Protected/super admin; flip draft to registration open and email unsent roster entries. Election-scoped. |
| POST | `/api/elections/:electionId/candidates` | `addCandidate` | Protected/super admin; save candidate metadata after on-chain candidate exists. Election-scoped. |
| GET | `/api/elections/:electionId/candidates` | `getCandidates` | Public; return on-chain candidates merged with metadata. Election-scoped. |
| POST | `/api/elections/:electionId/verifiers` | `assignVerifier` | Protected/super admin; create/update pending verifier invite and email link. Election-scoped. |
| DELETE | `/api/elections/:electionId/verifiers/:verifierAddress` | `removeVerifier` | Protected/super admin; remove verifier from Mongo role mirrors after chain removal. Election-scoped. |
| POST | `/api/elections/:electionId/start` | `startElection` | Protected/super admin; update Mongo status after on-chain start confirmation. Election-scoped. |
| POST | `/api/elections/:electionId/end` | `endElection` | Protected/super admin; update Mongo status after on-chain end confirmation. Election-scoped. |
| GET | `/api/elections/:electionId/results` | `getElectionResults` | Public; return candidates and on-chain winner. Election-scoped. |
| POST | `/api/elections/:electionId/sync-blockchain` | `syncElectionFromChain` | Protected/verifier or super admin; reconcile Mongo election status/candidate metadata from chain. Election-scoped. |

Source files: `backend/src/app.js`, `backend/src/routes/authRoutes.js`, `backend/src/routes/userRoutes.js`, `backend/src/routes/adminRoutes.js`, `backend/src/routes/electionRoutes.js`, `backend/src/controllers/*.js`.

## 6. Frontend Structure

Pages (`frontend/src/pages`):

- `Home.jsx` - public landing/home page.
- `ElectionPortal.jsx` - lists elections, search, role-specific links, create election entry.
- `CreateElection.jsx` - four-step Election Administrator onboarding and first election deployment flow.
- `ElectionSetup.jsx` - setup checklist for candidates, roster import, verifier invites, and open registration.
- `AdminDashboard.jsx` - election administrator console for verifier list, candidate overview, start/end election.
- `VerifierDashboard.jsx` - registration verifier review table with OCR/roster comparison, approve/reject/block actions.
- `VerifierRegister.jsx` - invitation-based verifier self-registration flow.
- `Register.jsx` - invitation-based voter registration flow.
- `UploadDocument.jsx` - citizenship front/back upload and OCR trigger.
- `Login.jsx` - voter vs admin/verifier login toggle.
- `VerifyOtp.jsx` - shared login OTP verification page.
- `Dashboard.jsx` - voter registration status dashboard.
- `Voting.jsx` - wrapper around `VotingDashboard`.
- `ElectionResults.jsx` - public official results page.

Major components (`frontend/src/components`):

- `VotingDashboard.jsx` - ballot/results interface for one election, calls `vote()` in context.
- `CandidateCard.jsx` - candidate display and vote button.
- `OTPModal.jsx` - voting OTP request/verification modal.
- `VerificationReviewModal.jsx` - detailed verifier review modal/drawer.
- `ConfirmDialog.jsx` - reusable confirmation/reason dialog.
- `ProtectedRoute.jsx` - JWT and status-based route guard.
- `AdminRoute.jsx` - older admin-only guard; present but not used in `App.jsx`.
- `Navbar.jsx` - navigation/header.
- `LogoutButton.jsx` - reusable logout control.
- `ThemeToggle.jsx` - theme toggle.

CreateElection wizard (`frontend/src/pages/CreateElection.jsx`):

1. Step 1 - `Step 1 - Election Configuration`: collects `title`, `description`, `registrationStartDate`, `registrationEndDate`, `votingStartDate`, `votingEndDate`; validates required fields and date ordering.
2. Step 2 - `Step 2 - Election Administrator Credentials`: collects admin `name`, `email`, `phone`, `address`, `password`, `confirmPassword`; enforces minimum 8-character password and matching confirmation.
3. Step 3 - `Step 3 - Connect MetaMask Wallet`: calls `GET /api/auth/nonce?walletAddress=${address}`, signs `message` with `personal_sign`, then calls `POST /api/auth/register-superadmin-init` to send OTP.
4. Step 4 - `Step 4 - Verify Email OTP`: calls `POST /api/auth/verify-superadmin-otp`; backend creates the on-chain election and Mongo election, frontend stores JWT via `AuthContext.login`, then navigates to `/elections/${electionId}/setup`.

Login toggle (`frontend/src/pages/Login.jsx`):

- `LOGIN_MODE.VOTER` calls `POST /api/auth/login`, handles wallet matching and MetaMask signature, then navigates to `/verify-otp` with `{ email, signature, message }`.
- `LOGIN_MODE.ADMIN` calls `POST /api/auth/admin-login` with email/password, then navigates to `/verify-otp` without wallet signature.
- `VerifyOtp.jsx` uses the shared `POST /api/auth/verify-otp` endpoint and routes admins/verifiers to election dashboards and voters to upload/status dashboard.

Roster upload vs "Open Registration":

- Roster upload is `ElectionSetup.handleRosterUpload` -> `VotingContext.uploadRoster` -> `POST /api/elections/:electionId/roster/upload`. It imports/upserts roster rows only and explicitly does not flip status or send emails.
- "Open Registration" is `ElectionSetup.handleOpenRegistration` -> `VotingContext.openRegistration` -> `POST /api/elections/:electionId/open-registration`. It changes `Election.status` from `draft` to `registration_open` and sends invitation emails to unsent roster entries.

Source files: `frontend/src/pages/*.jsx`, `frontend/src/components/*.jsx`, `frontend/src/context/AuthContext.jsx`, `frontend/src/context/VotingContext.jsx`, `frontend/src/App.jsx`.

## 7. Authentication & Security Mechanisms

JWT:

- Created by `generateToken(id, role, walletAddress)` with payload `{ id, role, walletAddress }`, signed using mandatory `process.env.JWT_SECRET`, `expiresIn: '2h'`.
- Verified by `protect` middleware, which loads the current `User` from MongoDB and rejects missing users, expired/invalid tokens, globally blocked legacy users, all-blocked voter accounts, and election-scoped blocked registrations.
- Frontend `API` interceptor attaches `Authorization: Bearer ${token}` from `sessionStorage`.

OTP:

- OTP values are generated by `generateOTP()` and hashed by `hashOTP(otp)` before storage in `Otp.otp`.
- `Otp.purpose` scopes usage: `login`, `registration_<electionId>`, `verifier_registration_<electionId>`, `superadmin_registration`, and `voting_<electionId>`.
- OTP documents expire through a MongoDB TTL index on `expiresAt`.
- OTP records are deleted after successful verification.
- Verification locks the current OTP after 5 failed attempts.

Wallet signature:

- `GET /api/auth/nonce` calls `generateNonce(walletAddress)`, stores `Nonce { walletAddress, message, expiresAt }`, and returns the exact `message`.
- `verifySignature(walletAddress, signature, message)` loads the nonce record, rejects expired/nonexistent challenges, uses `ethers.verifyMessage(message, signature)`, compares recovered address to claimed wallet, and deletes the nonce on success.
- Voter registration, voter login, verifier registration, and superadmin registration all use wallet signatures.

Password:

- Admin/verifier registration pre-hashes passwords with bcrypt before storing in `Otp.userData`; `User` also has a pre-save guard that hashes un-hashed passwords and skips strings starting with bcrypt prefixes.
- `adminLoginInit` uses `User.findOne(...).select('+password')` and `user.matchPassword(password)`.
- Voter accounts do not use passwords; voters use email OTP plus wallet signature.

Multi-tenant isolation:

- `isSuperAdmin` checks `req.params.electionId || req.body.electionId`, loads `Election`, then allows if `req.user.getElectionRole(electionId) === 'superadmin'` or if `req.user.walletAddress` matches `Election.superAdmin`.
- `isRegistrationVerifier` allows if `adminRoles[]` contains `superadmin` or `verifier` for that election, or if wallet matches `Election.superAdmin` or appears in `Election.verifiers`.
- Voter status is isolated in `User.elections[]`; middleware blocks only the relevant election when `electionId` is present.

Rate limiting and validation:

- `authLimiter`: 5 requests per 5 minutes, used on auth/OTP endpoints.
- `nonceLimiter`: 10 requests per 5 minutes, used on `GET /api/auth/nonce`.
- `registrationLimiter`: 10 successful registration requests per 15 minutes, used on `POST /api/auth/register-init`.
- `checkAndRecordOtpRequest(email, purpose)` adds application-level OTP cooldown/lockout: first two requests no cooldown, requests #3-#5 get 60s cooldown, 6th attempt within 15 minutes triggers 30-minute lockout.
- `express-validator` validators cover nonce fetch, voter registration, OTP verification, login, admin login, verifier registration, superadmin registration, and voting OTP.
- Several election/admin endpoints rely on controller checks rather than route-level validators; e.g. candidate, roster, reject, and approve routes do not currently apply `validateAddCandidate`, `validateRejectUser`, or `validateMongoIdParam`.

Known fixed security/lifecycle issues in git history:

- Commit `8ccb152 fix: enforce strict user status lifecycle and admin approval flow` replaced loose `verified/approved` flow with `pending/registered/rejected/blocked`, required rejection reasons, added block handling, and allowed non-blocked users to log in for status visibility.
- Commit `dea4c5d Multiple Election Implementation` moved approval to per-election `User.elections[]` and introduced the explicit ordering in `approveUser`: `registerVoterOnChain(electionId, user.walletAddress)` runs before `user.setElectionRegistration(electionId, { status: 'registered', ... txHash })` and `await user.save()`. This hardens against DB/chain divergence where a voter could be marked registered off-chain before authorization succeeds.

Source files: `backend/src/utils/generateToken.js`, `backend/src/middleware/auth.js`, `backend/src/middleware/electionRole.js`, `backend/src/middleware/rateLimiter.js`, `backend/src/middleware/validator.js`, `backend/src/services/walletService.js`, `backend/src/services/otpService.js`, `backend/src/services/otpLimitService.js`, `backend/src/controllers/authController.js`, `backend/src/controllers/adminController.js`, `frontend/src/api/api.js`.

## 8. Feature Completion Status

| Feature | Status | Notes |
|---|---|---|
| Voter registration | Completed | Tokenized election registration via `Register.jsx`, `/api/auth/register-init`, `/api/auth/verify-register-otp`, `User.elections[]`. |
| OTP verification | Completed | Registration, login, verifier, superadmin, and voting OTP contexts implemented with hashed OTPs and TTL. |
| Wallet signature verification | Completed | Nonce/signature verification via `walletService.js`; used in registration/login/admin onboarding. |
| JWT auth | Completed | `generateToken`, `protect`, Axios token interceptor. |
| Admin approval | Completed | `VerifierDashboard.jsx` -> `/api/admin/elections/:electionId/approve/:id` -> `authorizeVoter` -> per-election status update. |
| Candidate management | In Progress | Candidate add flow exists, but browser signer must match on-chain `superAdmin`; no candidate edit/delete. |
| Election management | In Progress | Create, setup, start, end, results exist; on-chain superAdmin mismatch is a current risk if backend signer and admin wallet differ. |
| Blockchain vote casting | Completed | `VotingContext.executeVoteOnChain` calls `contract.vote(Number(electionId), candidateId)`. |
| Multi-election support | Completed | Contract state is nested by `electionId`; DB uses `Election`, `User.elections[]`, `User.adminRoles[]`. |
| Onboarding/wizard flow | Completed | `CreateElection.jsx` and `VerifierRegister.jsx` provide multi-step flows. |
| Password-based login | Completed | Admin/verifier login uses password plus OTP; voter login intentionally does not use password. |
| OCR-based identity verification | In Progress | OCR extraction and comparison UI exist; OCR failure does not block upload and final decision remains verifier-driven. |
| Roster upload | Completed | Excel import with required columns and row-level validation. |
| Open registration/email invitations | Completed | Separate status flip plus email dispatch implemented in `openRegistration`. |
| Verifier invitations | Completed | Verifier invite link plus separate one-time code; self-registration assigns role on-chain. |
| Result generation | Completed | `getElectionResults` merges chain candidates/metadata and calls `getWinnerFromChain`. |
| Rate limiting | Completed | IP rate limiters plus OTP purpose-specific limiter. |
| Request validation | In Progress | Auth flows validated; some election/admin endpoints still rely mainly on controller checks. |
| Smart contract tests | Planned | No current test files; Hardhat reports `0 passing`. |
| Voter resync | Completed | Backend endpoint exists for registered voters missing on-chain authorization, but no visible frontend caller. |
| Post-registration wallet linking | Planned | Endpoint exists but returns disabled error by design. |

Source files: `frontend/src/pages/*.jsx`, `frontend/src/context/VotingContext.jsx`, `backend/src/controllers/*.js`, `backend/src/services/*.js`, `contracts/artifacts/Voting.sol`.

## 9. Known Issues, Bugs Fixed, and Limitations

Bugs fixed:

- Strict lifecycle fix: `8ccb152` changed admin approval flow from legacy `verified/approved` naming to current `pending/registered/rejected/blocked`, added blocking, and made rejection reason explicit.
- Multi-election state fix: `dea4c5d` introduced `Election`, `VoterRoster`, `VerifierInvite`, `User.elections[]`, and `User.adminRoles[]`, replacing global voter/admin state with election-scoped state.
- Blockchain authorization ordering hardening: current `approveUser` updates MongoDB only after `registerVoterOnChain` succeeds.
- Conflict cleanup: `6b8c53f fix: resolve conflict markers and finalize cleanup in Register.jsx`.

Current limitations/incomplete areas:

- No current smart contract tests: `test/` is empty and `npm.cmd test` reports `0 passing`.
- On-chain Super Admin mismatch risk: backend `createElectionOnChain()` signs `createElection` with `backend/.env PRIVATE_KEY`, but `CreateElection.jsx` captures the administrator's browser wallet and Mongo stores that in `Election.superAdmin`. Browser-side admin contract calls require the on-chain `superAdmin` and may fail unless both wallets are the same.
- `backend/src/routes/userRoutes.js` maps `GET /api/user/candidates-meta` to `electionController.getCandidates`, but that controller expects `req.params.electionId`; no frontend caller exists.
- `connectWallet` controller is intentionally disabled after registration; wallet must be connected during registration.
- Candidate add metadata endpoint does not itself call `addCandidateOnChain`; it assumes the frontend has already completed the on-chain transaction and then verifies/merges chain data.
- OCR is best-effort: `uploadDocument` stores OCR errors but does not block upload. The verifier UI must decide approval.
- Roster import header matching is case-sensitive and only accepts listed variants in `uploadVoterRoster`.
- Generic `uploadCitizenship` middleware allows PDFs, but `UploadDocument.jsx` accepts JPG/PNG and OCR service uses `sharp` image processing; PDF OCR behavior is not guaranteed by the current UI flow.
- No candidate removal/update function exists in `Voting.sol`.
- No on-chain ballot secrecy beyond wallet anonymity/pseudonymity is implemented; votes are public increments tied to `VoteCast` voter address event.
- Several middleware validators are exported but not applied to current admin/election routes.

TODO/deferred markers:

- `rg` found no active `TODO`/`FIXME` markers in source files outside the prompt and placeholder UI text.
- Comments document planned/known operational constraints, such as stale candidate metadata purging after Hardhat node restart in `Candidate.js` and `blockchainService.js`.

Source files: `backend/src/controllers/adminController.js`, `backend/src/controllers/electionController.js`, `backend/src/controllers/userController.js`, `backend/src/routes/userRoutes.js`, `backend/src/services/blockchainService.js`, `backend/src/models/Candidate.js`, `frontend/src/context/VotingContext.jsx`, `frontend/src/pages/CreateElection.jsx`, `contracts/artifacts/Voting.sol`, git commits `8ccb152`, `dea4c5d`, `6b8c53f`.

## 10. Repo Stats & Recent History

Key directory tree, 2-3 levels:

```text
D:\Blockchain_based_voting_system
|-- backend
|   |-- src
|   |   |-- config
|   |   |-- controllers
|   |   |-- middleware
|   |   |-- models
|   |   |-- routes
|   |   |-- services
|   |   `-- utils
|   `-- uploads
|       |-- candidates
|       `-- rosters
|-- contracts
|   `-- artifacts
|-- frontend
|   |-- public
|   `-- src
|       |-- api
|       |-- assets
|       |-- components
|       |-- constants
|       |-- context
|       |-- pages
|       `-- utils
|-- scripts
`-- test
```

Approximate LOC per layer:

- Contracts: 216 lines counted from `contracts/**/*.sol`.
- Backend: 5,845 lines counted from `backend/src/**/*.js`, `backend/src/**/*.json`, and `backend/server.js`.
- Frontend: 7,054 lines counted from `frontend/src/**/*.js`, `frontend/src/**/*.jsx`, `frontend/src/**/*.css`, and `frontend/src/**/*.json`.

Git log summary since `[DATE OF MID-TERM REPORT - not provided in prompt]`:

- Multi-election architecture: `dea4c5d Multiple Election Implementation` added election-scoped routes, controllers, models, per-election user registration/roles, frontend election portal/setup/results/verifier pages, and deleted the old single-election `contracts/Voting.sol`/`test/Voting.test.js`.
- Authentication and registration hardening: `de26180`, `2590f66`, `b0ac89d`, `dd4d9c8`, and `65b5a6e` cover hashed OTPs, wallet signatures, password-based admin/verifier login, JWT middleware, OTP rate limiting, and email flows.
- Admin/verifier/voter management: `865fae6`, `f359ca0`, `a471ed1`, and `8f88954` implemented admin dashboards, voter synchronization, blockchain integration services, candidate metadata, and authorization routes.
- OCR and comparison engine: `4ddeb78` introduced OCR registration/document services; `2590f66` added `verificationComparisonService.js` and the verifier review modal/metrics UI.
- Frontend application growth: `09fe19e`, `a6dd2fc`, `e3e7bdf`, and `1cdc372` built the initial React app, dashboards, voting context, protected routes, and blockchain-aware UI.
- Fixes/cleanup: `8ccb152` fixed status lifecycle/approval flow; `6b8c53f` fixed conflict markers in `Register.jsx`; `d76e700`/`de26180` removed prompt/documentation artifacts in history.

Source files: repository tree from `rg --files`, git history from `git log --oneline --stat`, LOC counted from `contracts`, `backend/src`, `frontend/src`.

## 11. Data Flow

Election creation:

1. Frontend `CreateElection.jsx` Step 3 calls `GET /api/auth/nonce?walletAddress=${address}` and signs the returned `message`.
2. `CreateElection.jsx` calls `POST /api/auth/register-superadmin-init` with administrator details, wallet signature, and `electionDetails`.
3. `authController.registerSuperAdminInit` verifies signature, role conflicts, password length, election dates, and OTP rate limit; stores pending admin/election data in `Otp` with purpose `superadmin_registration`; sends OTP.
4. Step 4 calls `POST /api/auth/verify-superadmin-otp`.
5. `authController.verifySuperAdminOtp` verifies OTP, creates/updates `User`, calls `createElectionOnChain(cleanElectionDetails.title)`, receives `electionId`/`txHash`, calls `user.addElectionRole(electionId, 'superadmin')`, saves user, creates `Election`, deletes OTP, emails confirmation, returns JWT.
6. Blockchain transaction: `blockchainService.createElectionOnChain` calls `contract.createElection(title)` and parses `ElectionCreated`.

Registration:

1. `ElectionSetup.jsx` imports roster through `POST /api/elections/:electionId/roster/upload`, writing `VoterRoster` rows.
2. `ElectionSetup.jsx` opens registration through `POST /api/elections/:electionId/open-registration`, which updates `Election.status = 'registration_open'` and emails roster invite links using `Election.inviteToken`.
3. `Register.jsx` loads `GET /api/elections/by-token/:inviteToken`, collects voter data, requests nonce, signs wallet challenge, and calls `POST /api/auth/register-init`.
4. `authController.registerInit` validates election status, roster match, wallet signature, identity uniqueness, and OTP rate limit; writes `Otp` with purpose `registration_<electionId>`.
5. `Register.jsx` calls `POST /api/auth/verify-register-otp`; `verifyRegisterOtp` creates/updates `User`, calls `user.setElectionRegistration(electionId, { status: 'pending', ... })`, updates `VoterRoster.registeredUserId`, deletes OTP, returns JWT.
6. `UploadDocument.jsx` calls `POST /api/user/upload-document`; `userController.uploadDocument` saves file paths, runs `extractCitizenshipData(backFile.path)`, stores `ocrData`, and emails pending status.

Verifier approval:

1. `VerifierDashboard.jsx` calls `GET /api/admin/elections/:electionId/pending-users`.
2. `adminController.getPendingUsers` finds `User` documents with `elections: { $elemMatch: { electionId, status: 'pending' } }`, loads roster records, compares user/Excel/OCR data through `compareVoterData`, and returns review objects.
3. Approve button calls `VotingContext.approveVoter`, which calls `POST /api/admin/elections/:electionId/approve/:id`.
4. `adminController.approveUser` validates election status, user, wallet, roster linkage, current per-election status, then calls `registerVoterOnChain(electionId, user.walletAddress)` if `txHash` was not supplied.
5. After transaction success, it calls `user.setElectionRegistration(electionId, { status: 'registered', approvedBy, approvedAt, txHash })`, saves `User`, links `VoterRoster.registeredUserId`, and emails approval.

Blockchain authorization:

- Backend service `registerVoterOnChain(electionId, walletAddress)` signs with `backend/.env PRIVATE_KEY` and calls `contract.authorizeVoter(Number(electionId), walletAddress)`.
- Contract guard is `onlySuperAdminOrVerifier(electionId)`; the backend signer must therefore be on-chain superAdmin or verifier for that election.
- Frontend verifier assignment self-registration calls `verifyVerifierOtp`, which uses backend `assignRegistrationVerifierOnChain(electionId, walletAddress)`.

Login:

1. Voter mode in `Login.jsx` calls `POST /api/auth/login`; backend checks voter role/status, creates login OTP, and creates a nonce challenge.
2. Browser signs `signMessage`, then `VerifyOtp.jsx` calls `POST /api/auth/verify-otp` with `{ email, otp, signature, message }`.
3. `verifyOtp` validates OTP, verifies wallet signature for voters, deletes OTP, and returns JWT from `generateToken`.
4. Admin/verifier mode calls `POST /api/auth/admin-login` with password, then uses the same `VerifyOtp.jsx` endpoint without signature.

Vote casting:

1. `VotingDashboard.jsx` loads candidates through `VotingContext.loadCandidates`, preferring `GET /api/elections/:electionId/candidates`, with fallback to `contract.getCandidates(eId)`.
2. User clicks `CandidateCard` vote button; `VotingContext.vote` checks MetaMask wallet equals `user.walletAddress`, opens `OTPModal`.
3. `OTPModal` calls `POST /api/auth/request-vote-otp` and `POST /api/auth/verify-vote-otp`.
4. After OTP success, `VotingContext.executeVoteOnChain` calls `contract.vote(Number(electionId), candidateId)` from the browser signer.
5. Contract `vote` checks `registeredVoters[electionId][msg.sender]`, `!hasVoted[electionId][msg.sender]`, active election, and candidate validity, then increments vote count and emits `VoteCast`.

Result generation:

1. `ElectionResults.jsx` calls `GET /api/elections/:electionId/results`.
2. `electionController.getElectionResults` calls `getCandidatesWithMetadata(electionId)`, which reads `getCandidatesFromChain`, purges stale `Candidate` metadata via `Candidate.syncWithChain`, merges `party`/`photoPath`, then calls `getWinnerFromChain(electionId)`.
3. `VotingDashboard.jsx` also reads final results directly from `contract.getWinner(eId)` and candidate vote counts when the election has ended.

Source files: `frontend/src/pages/CreateElection.jsx`, `frontend/src/pages/Register.jsx`, `frontend/src/pages/UploadDocument.jsx`, `frontend/src/pages/VerifierDashboard.jsx`, `frontend/src/components/OTPModal.jsx`, `frontend/src/components/VotingDashboard.jsx`, `frontend/src/context/VotingContext.jsx`, `backend/src/controllers/authController.js`, `backend/src/controllers/electionController.js`, `backend/src/controllers/adminController.js`, `backend/src/controllers/userController.js`, `backend/src/services/blockchainService.js`, `backend/src/services/ocrService.js`, `contracts/artifacts/Voting.sol`.

## 12. Add "Cross References"

Section source cross references:

- 1. System Overview & Architecture: `contracts/artifacts/Voting.sol`, `backend/src/app.js`, `backend/src/models/*.js`, `frontend/src/App.jsx`, `frontend/src/context/VotingContext.jsx`.
- 2. Technology Stack: `package.json`, `backend/package.json`, `frontend/package.json`, `hardhat.config.js`.
- 3. Smart Contract Design: `contracts/artifacts/Voting.sol`, `backend/src/services/blockchainService.js`, `frontend/src/context/VotingContext.jsx`, `test/`.
- 4. Database Schema: `backend/src/models/User.js`, `Election.js`, `Candidate.js`, `VoterRoster.js`, `VerifierInvite.js`, `Otp.js`, `Nonce.js`, `OtpLimit.js`.
- 5. REST API Routes: `backend/src/app.js`, `backend/src/routes/*.js`, `backend/src/controllers/*.js`.
- 6. Frontend Structure: `frontend/src/App.jsx`, `frontend/src/pages/*.jsx`, `frontend/src/components/*.jsx`, `frontend/src/context/*.jsx`.
- 7. Authentication & Security Mechanisms: `backend/src/controllers/authController.js`, `backend/src/middleware/auth.js`, `backend/src/middleware/electionRole.js`, `backend/src/middleware/rateLimiter.js`, `backend/src/middleware/validator.js`, `backend/src/services/walletService.js`, `backend/src/services/otpService.js`, `backend/src/services/otpLimitService.js`, `backend/src/utils/generateToken.js`.
- 8. Feature Completion Status: `frontend/src/pages/*.jsx`, `frontend/src/context/VotingContext.jsx`, `backend/src/controllers/*.js`, `contracts/artifacts/Voting.sol`.
- 9. Known Issues, Bugs Fixed, and Limitations: `backend/src/controllers/adminController.js`, `backend/src/controllers/electionController.js`, `backend/src/routes/userRoutes.js`, `frontend/src/context/VotingContext.jsx`, git commits `8ccb152`, `dea4c5d`, `6b8c53f`.
- 10. Repo Stats & Recent History: repo directory tree, `git log`, `rg --files`.
- 11. Data Flow: `frontend/src/pages/CreateElection.jsx`, `Register.jsx`, `UploadDocument.jsx`, `VerifierDashboard.jsx`, `ElectionResults.jsx`, `frontend/src/components/OTPModal.jsx`, `VotingDashboard.jsx`, `backend/src/controllers/*.js`, `backend/src/services/blockchainService.js`, `contracts/artifacts/Voting.sol`.
- 13. API/Frontend Mapping: `frontend/src/api/api.js`, `frontend/src/pages/*.jsx`, `frontend/src/components/*.jsx`, `frontend/src/context/VotingContext.jsx`, `backend/src/routes/*.js`, `backend/src/controllers/*.js`.
- 14. Database Relationships: `backend/src/models/*.js`, `backend/src/controllers/*.js`, `backend/src/utils/userResponse.js`.
- 15. Configuration: `backend/.env`, `frontend/.env`, `frontend/vite.config.js`, `hardhat.config.js`, `scripts/deploy.js`, `scripts/initialize.js`, `.gitignore`.
- 16. Code Metrics: `frontend/src/pages`, `frontend/src/components`, `backend/src/controllers`, `backend/src/middleware`, `backend/src/models`, `backend/src/routes`, `contracts/**/*.sol`.

## 13. Add API ↔ Frontend Mapping

| Endpoint | Frontend page/component that calls it | Trigger | Controller |
|---|---|---|---|
| `GET /api/auth/nonce` | `Register.jsx`, `CreateElection.jsx`, `VerifierRegister.jsx` | Wallet connect/sign challenge | `authController.getWalletNonce` |
| `POST /api/auth/register-init` | `Register.jsx` | `handleSubmit`, `handleResendOtp` | `authController.registerInit` |
| `POST /api/auth/verify-register-otp` | `Register.jsx` | `handleVerifyOtp` | `authController.verifyRegisterOtp` |
| `POST /api/auth/login` | `Login.jsx` | voter tab `handleVoterLogin` | `authController.loginUser` |
| `POST /api/auth/admin-login` | `Login.jsx` | admin/verifier tab `handleAdminLogin` | `authController.adminLoginInit` |
| `POST /api/auth/verify-otp` | `VerifyOtp.jsx` | OTP form submit | `authController.verifyOtp` |
| `POST /api/auth/request-vote-otp` | `OTPModal.jsx` | modal open / resend | `authController.requestVoteOTP` |
| `POST /api/auth/verify-vote-otp` | `OTPModal.jsx` | voting OTP submit | `authController.verifyVoteOTP` |
| `POST /api/auth/register-verifier-init` | `VerifierRegister.jsx` | `handleConnectWallet` after invite code/password/signature | `authController.registerVerifierInit` |
| `POST /api/auth/verify-verifier-otp` | `VerifierRegister.jsx` | `handleVerifyOtp` | `authController.verifyVerifierOtp` |
| `POST /api/auth/register-superadmin-init` | `CreateElection.jsx` | Step 3 `handleInitRegistration` | `authController.registerSuperAdminInit` |
| `POST /api/auth/verify-superadmin-otp` | `CreateElection.jsx` | Step 4 `handleVerifyOtp` | `authController.verifySuperAdminOtp` |
| `POST /api/user/upload-document` | `UploadDocument.jsx` | `handleUpload` | `userController.uploadDocument` |
| `POST /api/user/connect-wallet` | No visible current caller | Endpoint disabled | `userController.connectWallet` |
| `GET /api/user/profile` | `AuthContext.jsx` | app/session refresh | `userController.getProfile` |
| `GET /api/user/candidates-meta` | No visible current caller | Legacy/unused | `electionController.getCandidates` |
| `GET /api/admin/elections/:electionId/pending-users` | `VerifierDashboard.jsx` | `fetchPendingUsers` | `adminController.getPendingUsers` |
| `POST /api/admin/elections/:electionId/approve/:id` | `VerifierDashboard.jsx` -> `VotingContext.approveVoter` | approve button/review modal | `adminController.approveUser` |
| `POST /api/admin/elections/:electionId/reject/:id` | `VerifierDashboard.jsx` | `executeReject` | `adminController.rejectUser` |
| `POST /api/admin/elections/:electionId/block/:id` | `VerifierDashboard.jsx` | `executeBlock` | `adminController.blockUser` |
| `GET /api/admin/elections/:electionId/registered-users` | No visible current caller | Endpoint exists | `adminController.getRegisteredUsers` |
| `POST /api/admin/elections/:electionId/sync-voter/:id` | No visible current caller | Endpoint exists | `adminController.syncVoter` |
| `POST /api/elections` | `VotingContext.createElection` only; no current page call found | Context method | `electionController.createElection` |
| `GET /api/elections` | `ElectionPortal.jsx` | `fetchElections` | `electionController.getElections` |
| `GET /api/elections/by-token/:inviteToken` | `Register.jsx` | invitation token validation | `electionController.getElectionByToken` |
| `GET /api/elections/verifier-invite/:token` | `VerifierRegister.jsx` | invitation token validation | `electionController.getVerifierInviteByToken` |
| `GET /api/elections/:electionId/setup-summary` | `ElectionSetup.jsx` | `fetchSetupSummary` | `electionController.getSetupSummary` |
| `GET /api/elections/:electionId` | `AdminDashboard.jsx` | `fetchElectionDetails` | `electionController.getElectionById` |
| `POST /api/elections/:electionId/roster/upload` | `ElectionSetup.jsx` -> `VotingContext.uploadRoster` | `handleRosterUpload` | `electionController.uploadVoterRoster` |
| `POST /api/elections/:electionId/open-registration` | `ElectionSetup.jsx` -> `VotingContext.openRegistration` | final setup action | `electionController.openRegistration` |
| `POST /api/elections/:electionId/candidates` | `ElectionSetup.jsx` -> `VotingContext.addCandidate` | after `contract.addCandidate` succeeds | `electionController.addCandidate` |
| `GET /api/elections/:electionId/candidates` | `VotingContext.loadCandidates`, `AdminDashboard.jsx` | candidate loading | `electionController.getCandidates` |
| `POST /api/elections/:electionId/verifiers` | `ElectionSetup.jsx` -> `VotingContext.assignVerifier` | `handleInviteVerifier` | `electionController.assignVerifier` |
| `DELETE /api/elections/:electionId/verifiers/:verifierAddress` | `AdminDashboard.jsx` -> `VotingContext.removeVerifier` | after `contract.removeRegistrationVerifier` succeeds | `electionController.removeVerifier` |
| `POST /api/elections/:electionId/start` | `AdminDashboard.jsx` -> `VotingContext.startElection` | after `contract.startElection` succeeds | `electionController.startElection` |
| `POST /api/elections/:electionId/end` | `AdminDashboard.jsx` -> `VotingContext.endElection` | after `contract.endElection` succeeds | `electionController.endElection` |
| `GET /api/elections/:electionId/results` | `ElectionResults.jsx` | `fetchResults` | `electionController.getElectionResults` |
| `POST /api/elections/:electionId/sync-blockchain` | `ElectionSetup.jsx`, `AdminDashboard.jsx`, `VerifierDashboard.jsx` -> `VotingContext.syncBlockchain` | sync button | `electionController.syncElectionFromChain` |

Source files: `frontend/src/api/api.js`, `frontend/src/pages/*.jsx`, `frontend/src/components/OTPModal.jsx`, `frontend/src/context/AuthContext.jsx`, `frontend/src/context/VotingContext.jsx`, `backend/src/routes/*.js`, `backend/src/controllers/*.js`.

## 14. Add Database Relationships

Relationship overview:

```text
Election
  -> Candidate
  -> VoterRoster
  -> VerifierInvite
  -> User.elections[]
  -> User.adminRoles[]

User
  -> OTP
  -> Nonce
  -> VoterRoster.registeredUserId

VoterRoster
  -> User.elections[]

VerifierInvite
  -> User.adminRoles[]
  -> Election.verifiers

Candidate
  -> Voting.sol candidates[electionId][candidateId]
```

Details:

- `Election.electionId` is the shared tenant key used by `Candidate.electionId`, `VoterRoster.electionId`, `VerifierInvite.electionId`, `User.elections[].electionId`, `User.adminRoles[].electionId`, and every election-scoped contract mapping.
- `Election.superAdmin` stores a wallet mirror for route authorization; `User.adminRoles[]` stores the user's election-scoped role; `Voting.sol.elections[electionId].superAdmin` stores the on-chain role.
- `Election.verifiers[]` stores accepted verifier wallet mirrors; `User.adminRoles[]` stores verifier role entries; `Voting.sol.registrationVerifiers[electionId][wallet]` is the on-chain authority.
- `VoterRoster.registeredUserId` references `User._id` after registration/approval linkage.
- `User.elections[]` stores per-election voter status, approval metadata, `txHash`, and `syncHistory`.
- `Otp.email` relates to `User.email` during registration/login/voting flows, but OTPs are temporary TTL documents.
- `Nonce.walletAddress` relates to `User.walletAddress` or pending wallet address during signature verification, but nonces are temporary TTL documents.
- `Candidate` stores metadata only; on-chain candidate name and vote count remain authoritative.

Source files: `backend/src/models/*.js`, `backend/src/controllers/authController.js`, `backend/src/controllers/electionController.js`, `backend/src/controllers/adminController.js`, `backend/src/utils/userResponse.js`, `contracts/artifacts/Voting.sol`.

## 15. Add configuration documentation

Backend environment (`backend/.env`, values intentionally redacted in this report):

- `PORT` - Express listen port; `backend/server.js` defaults to `5000`.
- `MONGO_URI` - MongoDB connection string used by `connectDB()`.
- `JWT_SECRET` - mandatory JWT signing secret.
- `PRIVATE_KEY` - backend blockchain signer used by `blockchainService.js`; current `.env` comments warn it is the default Hardhat test key.
- `CONTRACT_ADDRESS` - deployed contract address used by backend service.
- `EMAIL_USER` - Gmail/Nodemailer username.
- `EMAIL_PASS` - Gmail/Nodemailer app password or password.
- Optional `FRONTEND_ORIGIN` - allowed CORS origin and email link origin; defaults to `http://localhost:5173`.

Frontend environment (`frontend/.env`):

- `VITE_CHAIN_ID` - expected chain ID; `VotingContext.jsx` defaults to `31337`.
- `VITE_CHAIN_NAME` - display name for network warnings; defaults to `Hardhat Local`.
- `VITE_RPC_URL` - RPC URL shown in network warnings; defaults to `http://127.0.0.1:8545`.
- Optional `VITE_API_URL` - Axios base URL; `frontend/src/api/api.js` defaults to `http://localhost:5000/api`.

Hardhat:

- `hardhat.config.js` uses Solidity `0.8.20`, optimizer enabled with `runs: 200`.
- `localhost` and `hardhat` networks use `chainId: 31337`.
- Source path is `./contracts`, test path is `./test`, cache path is `./cache`, artifacts path is `./artifacts`.

Deployment/config generation:

- `scripts/deploy.js` deploys `Voting`, writes `frontend/src/utils/deployed-address.json`, copies ABI to `frontend/src/utils/abi.json`, patches `backend/.env` `CONTRACT_ADDRESS`, and writes `backend/src/config/contractABI.json`.
- `scripts/initialize.js` only verifies the deployed contract is reachable and prints account information; it does not create initial elections/candidates.
- `frontend/src/utils/deployed-address.json` currently contains address `0x5FbDB2315678afecb367f032d93F642f64180aa3`, network `localhost`, `chainId: 31337`, `deployedAt: 2026-07-31T06:57:00.563Z`.

Server/CORS/static files:

- `backend/src/app.js` allows `process.env.FRONTEND_ORIGIN || 'http://localhost:5173'`.
- Uploaded files are served in development through `app.use('/uploads', express.static('uploads'))`.
- `backend/src/middleware/upload.js` creates `backend/uploads`, `backend/uploads/candidates`, and `backend/uploads/rosters`.

Git ignore/security:

- `.gitignore` ignores `.env`, generated ABI/address JSON files, `artifacts/`, `cache/`, `node_modules/`, `frontend/dist/`, and logs.
- Current workspace still has local generated ABI/address files and local `.env` files; values should remain uncommitted.

Source files: `backend/.env`, `frontend/.env`, `.gitignore`, `hardhat.config.js`, `scripts/deploy.js`, `scripts/initialize.js`, `backend/server.js`, `backend/src/app.js`, `backend/src/middleware/upload.js`, `frontend/src/api/api.js`, `frontend/src/context/VotingContext.jsx`, `frontend/vite.config.js`.

## 16. Add code metrics

Counts from current workspace:

| Metric | Count |
|---|---:|
| Number of React pages | 14 |
| Number of Components | 10 |
| Number of Controllers | 4 |
| Number of Middleware | 6 |
| Number of Models | 8 |
| Number of Routes | 4 |
| Number of Solidity contracts | 1 |
| Number of Smart Contract Functions | 15 |
| Number of API endpoints | 38 |

Detailed counts:

- React pages: `AdminDashboard.jsx`, `CreateElection.jsx`, `Dashboard.jsx`, `ElectionPortal.jsx`, `ElectionResults.jsx`, `ElectionSetup.jsx`, `Home.jsx`, `Login.jsx`, `Register.jsx`, `UploadDocument.jsx`, `VerifierDashboard.jsx`, `VerifierRegister.jsx`, `VerifyOtp.jsx`, `Voting.jsx`.
- Components: `AdminRoute.jsx`, `CandidateCard.jsx`, `ConfirmDialog.jsx`, `LogoutButton.jsx`, `Navbar.jsx`, `OTPModal.jsx`, `ProtectedRoute.jsx`, `ThemeToggle.jsx`, `VerificationReviewModal.jsx`, `VotingDashboard.jsx`.
- Controllers: `adminController.js`, `authController.js`, `electionController.js`, `userController.js`.
- Middleware: `auth.js`, `electionRole.js`, `errorHandler.js`, `rateLimiter.js`, `upload.js`, `validator.js`.
- Models: `Candidate.js`, `Election.js`, `Nonce.js`, `Otp.js`, `OtpLimit.js`, `User.js`, `VerifierInvite.js`, `VoterRoster.js`.
- Route files: `adminRoutes.js`, `authRoutes.js`, `electionRoutes.js`, `userRoutes.js`.
- Solidity contract: `Voting` in `contracts/artifacts/Voting.sol`.
- Verification commands run:
  - `npm.cmd run compile` -> `Nothing to compile`.
  - `npm.cmd test` -> `0 passing (1ms)`.

Source files: `frontend/src/pages`, `frontend/src/components`, `backend/src/controllers`, `backend/src/middleware`, `backend/src/models`, `backend/src/routes`, `contracts/artifacts/Voting.sol`, `test/`.
