# 🗳️ VoteChain: Blockchain-Based Voting System

> **VoteChain** is a full-stack, decentralized, tamper-proof voting platform that blends on-chain cryptographic integrity with off-chain identity verification. By recording votes directly on an Ethereum smart contract and safeguarding entry via a multi-factor system (Email OTP + MetaMask Cryptographic Signatures), VoteChain ensures absolute transparency, guaranteed one-person-one-vote enforcement, and total resilience against election tampering.

---

## 📋 Table of Contents

1. [Project Overview & Vision](#-project-overview--vision)
2. [Electoral System Workflows](#-electoral-system-workflows)
3. [System Architecture](#%EF%B8%8F-system-architecture)
4. [Comparative Technology Audit](#-comparative-technology-audit)
5. [Current Development Status](#-current-development-status)
6. [Security Model & Cryptographic Safeguards](#-security-model--cryptographic-safeguards)
7. [Installation & Local Setup Guide](#%EF%B8%8F-installation--local-setup-guide)
8. [Technical Limitations & Design Gaps](#-technical-limitations--design-gaps)
9. [Future Roadmap & Scale Planning](#%EF%B8%8F-future-roadmap--scale-planning)
10. [Folder Structure Overview](#-folder-structure-overview)
11. [Contribution & Auditing Guidelines](#-contribution--auditing-guidelines)

---

## 🌟 Project Overview & Vision

Traditional voting systems—both paper-based and centralized electronic voting systems (DRE)—suffer from single-point-of-failure vulnerabilities, lack of independent voter auditability, susceptibility to insider manipulation, and high logistical overhead. 

**VoteChain** addresses these failures by establishing **decentralized, public trust**:
* **On-Chain Immutability:** Once a vote is cast, it is recorded in a Solidity smart contract deployed on the blockchain. Not even the system administrator can modify, delete, or re-route a cast vote.
* **Cryptographic Identity Binding:** Every eligible voter is bound to a single, verified Ethereum wallet address. Attempts to swap wallets or impersonate identities are blocked through automated cryptographic signature verification.
* **Dual-Layer Authentication:** All sensitive actions (registration, session login, and ballot casting) are guarded by multi-factor checks: Nodemailer email-delivered One-Time Passwords (OTPs) and MetaMask digital signature challenges.
* **Encrypted Votes:** Votes are encrypted in the voter's browser. Nobody can read them or see the counts until the election has ended and both the administrator and a verifier have signed. See [VOTE_COUNT_SECURITY.md](docs/VOTE_COUNT_SECURITY.md).
* **End-to-End Auditability:** Anyone can audit the overall results and election state transitions directly from the public blockchain ledger, while voters appear only as wallet addresses.

---

## 🔄 Electoral System Workflows

```
   [Phase 1: Registration]                  [Phase 2: Authentication]                [Phase 3: Casting Ballot]
   
   Voter Inputs Identity Details             Voter Enters Email on Login             Voter selects candidate in UI
                │                                         │                                         │
                ▼                                         ▼                                         ▼
     Fetch & Sign Wallet Nonce                 Fetch & Sign Wallet Nonce                 Request Email Voting OTP
                │                                         │                                         │
                ▼                                         ▼                                         ▼
   Submit Reg + Signature + Msg             Submit Email + OTP + Signature           Confirm & Input 6-Digit Code
                │                                         │                                         │
                ▼                                         ▼                                         ▼
     Verify Email OTP (JWT)                     Backend Issues Session JWT             Metamask Transaction Signature
                │                                         │                                         │
                ▼                                         ▼                                         ▼
    Upload Identity Document                  Redirected to Voter Dashboard           Solidity EVM Validation & Cast
                │                                                                                           │
                ▼                                                                                           ▼
    Admin Reviews & Authorizes                                                                     Vote Finalized On-Chain
```

### Phase 1: Voter Onboarding & Verification
1. **Registration Request:** The user provides their name, email, government ID, date of birth, and home address at `/register`.
2. **Cryptographic Nonce Collection:** The frontend requests a dynamic, unique challenge message from `/api/auth/nonce`. The user must sign this challenge via MetaMask using their private key (`personal_sign` method).
3. **Identity Registration Initiation:** The frontend submits the registration data, signature, and challenge to `/api/auth/register-init`. The backend cryptographically recovers the signer address using `ethers.js` and validates it against the submitted wallet address. If verified, the backend dispatches an email OTP and caches the temporary registration.
4. **OTP Validation:** The voter enters their email OTP. On validation, a `pending` User profile is created in MongoDB, and a session JWT is issued.
5. **Document Upload:** The voter uploads an image/PDF of their government ID.
6. **Administrative Review:** The administrator reviews the uploaded ID. Upon clicking **Approve**, the backend calls the smart contract's `authorizeVoter(walletAddress)` using the server's admin key. The voter's address is permanently whitelisted on-chain, and their user status updates to `registered`.

### Phase 2: Secure Session Access
1. **Login Intent:** The voter inputs their email at `/login`.
2. **Two-Factor Challenge Dispatch:** If the email corresponds to a registered voter, the backend automatically generates a dynamic signing challenge and sends an email OTP.
3. **Dual-Factor Signature:** The voter connects MetaMask, which prompts them to sign the challenge.
4. **Unified Verification:** The voter enters the email OTP. The frontend submits the `{ email, otp, signature, message }` payload. The backend validates both the email OTP and the wallet signature. If both match, a secure session JWT is generated.

### Phase 3: CASTING THE BALLOT
1. **Live Election Verification:** The voter dashboard displays active candidates fetched directly from the smart contract.
2. **Voting OTP Gate:** The voter clicks **Cast Your Vote** on a candidate. The UI triggers a voting OTP request via `/api/auth/request-vote-otp`. The voter enters the 6-digit email OTP.
3. **On-Chain Submission:** Once verified, the browser encrypts the choice with the public keys of the administrator and the verifier. It then sends `vote(electionId, ephemeralX, ephemeralParity, sealedChoice, permitDeadline, permit)` through MetaMask. The server never receives the choice. The permit is a 10-minute server signature issued only after the voting OTP is verified, so the OTP cannot be skipped.
4. **EVM Contract Guards:** The `Voting.sol` smart contract enforces strict decentralized constraints:
   * Checks if the election is active (`isActive == true`).
   * Checks if the caller is authorized (`registeredVoters[msg.sender] == true`).
   * Checks that the voting end date has not passed and that the voting permit is valid.
   * Checks if the caller has already voted (`hasVoted[msg.sender] == false`).
   * Checks that the encrypted vote has a valid format.
5. **Immutable Record:** The contract flags `hasVoted[msg.sender] = true`, stores the encrypted vote, and emits a `VoteCast` event without the choice. Candidate counts stay at 0.

### Phase 4: Opening the Results
1. **Election End:** The administrator clicks **End Election**, confirms in MetaMask, and signs once more. This signature recreates the administrator's key and releases it to the contract.
2. **Verifier Signature:** The verifier receives an email, clicks **Open Results** on the verifier dashboard, and signs. This releases the second key.
3. **Counting:** `Voting.sol` decrypts and counts the votes itself. The results are then public. Votes for a candidate that does not exist are counted as invalid.

An election cannot start until a verifier has registered, because the verifier's key is needed to encrypt the votes.

---

## 🖥️ System Architecture

VoteChain uses a distributed, hybrid architecture where user credentials and identity documentation are stored off-chain (MongoDB) for privacy and heavy file storage, while the voting transactions, candidate registers, and election lifecycles are stored on-chain (Ethereum EVM) for decentralized trust.

```
                  ┌─────────────────────────────────────────────────────────────┐
                  │                    REACT FRONTEND (Vite)                    │
                  │  - Global State Contexts (AuthContext, VotingContext)       │
                  │  - Tailwind CSS Glassmorphic Responsive Interface          │
                  │  - Ethers.js client integrations with MetaMask provider     │
                  └──────────────────┬──────────────────────┬───────────────────┘
                                     │                      │
                       HTTPS REST    │                      │ JSON-RPC Wallet
                       JSON Payload  │                      │ Transaction Signs
                                     ▼                      ▼
┌──────────────────────────────────────────┐  ┌─────────────────────────────────┐
│           NODE.JS / EXPRESS API          │  │     LOCAL ETHEREUM NODE         │
│  - JWT & Role Middleware Gates           │  │     (Hardhat JSON-RPC Provider) │
│  - OTP Nodemailer Service                │  │                                 │
│  - Cryptographic Signature Recovery      │  │  ┌───────────────────────────┐  │
│  - Rule-Based Voter Roster Matching      │  │  │        Voting.sol         │  │
│                                          │  │  │     (Smart Contract)      │  │
│  ┌────────────────────────────────────┐  │  │  │                           │  │
│  │    Ethers.js Administrative Signer │──┼──┼─▶│  - addCandidate()         │  │
│  │    (Triggers Voter Authorizations) │  │  │  │  - authorizeVoter()       │  │
│  └────────────────────────────────────┘  │  │  │  - startElection()        │  │
│                                          │  │  │  - endElection()          │  │
│  ┌────────────────────────────────────┐  │  │  │  - vote()                 │  │
│                                          │  │  │  - releaseKey()           │  │
│                                          │  │  │  - openVotes()            │  │
│  │    MongoDB Storage (Mongoose)      │  │  │  └───────────────────────────┘  │
│  │    - User Profiles (Encrypted JWT) │  │  └─────────────────────────────────┘
│  │    - Active TTL Nonce Challenges   │  │
│  └────────────────────────────────────┘  │
└──────────────────────────────────────────┘
```

---

## 📊 Comparative Technology Audit

The following table compares the architectural requirements laid out in the original **Block chain based voting system.pdf** proposal with our current production-ready implementation:

| Module / Requirement | Proposed in PDF Proposal | Implemented in Current Codebase | Status & Gap Analysis |
| :--- | :--- | :--- | :--- |
| **Blockchain Compiler** | Solidity | Solidity `^0.8.20` | **Fully Aligned.** Local compilation and deployment configured via Hardhat. |
| **Identity Scanning** | QR Code organizational scans | Manual form registration | **Deviation.** The QR code module was omitted in favor of standard registration details. |
| **Document Validation** | OCR Extraction (Tesseract OCR) | Rule-based roster matching | **Alternative Implemented.** Submitted details are compared with the uploaded voter roster (`matchingEngine.js`). There is no OCR. |
| **Verification Database** | Firebase / MySQL | MongoDB + Mongoose | **Alternative Implemented.** Used a robust document-store (MongoDB) which is highly performant. |
| **Two-Factor Access** | SMS / Email OTP | Nodemailer Gmail SMTP OTP | **Aligned.** Email OTP flows are fully operational; SMS was skipped to avoid third-party API costs. |
| **Wallet Integration** | MetaMask | MetaMask + Ethers.js | **Fully Aligned.** Client wallet integration implemented via Web3 browser provider. |
| **Wallet Verification** | Wallet Ownership verified via Digital Signature | Cryptographic Nonce Challenge with ethers.js | **Fully Secure (Newly Added).** Implemented randomized server-side nonces signed by MetaMask to prove private-key ownership. |
| **Ballot Privacy** | Complete Anonymity | Votes encrypted until the results are opened | **Partly aligned.** During voting, choices and counts are hidden from everyone. After opening, each vote can be linked to a wallet address, and the database links wallet addresses to voters. |

---

## 📈 Current Development Status

The system is highly functional, featuring complete integration between the frontend, backend, database, and local Hardhat Ethereum node.

### 🛡️ Completed Modules
* **Dynamic Nonce Service:** Nonce schemas and verification methods built with automatic TTL expiration to block replay attacks.
* **Voter Signature Controls:** Cryptographic wallet signature verification implemented at registration initiation and user login.
* **OTP Challenge System:** Dual email-based Nodemailer OTP challenges protect both voter sessions and ballot casts.
* **Ethers Contract Integrations:** Secure administrative interfaces (voter authorization, candidate registration, and election control) and standard voter transaction prompts.
* **Administrative Console:** Complete voter approval dashboard with in-app PDF/image document previews, candidate addition, and vote results after the election ends.
* **Responsive Visuals:** Glassmorphic UI with floating Light/Dark mode toggles and reactive layout components.
* **Contract Tests:** `test/Voting.test.js` covers roles, voter authorization and revocation, voting dates, vote permits, vote encryption, and opening the results. Run with `npm test` (install the frontend dependencies first, because the tests use the frontend encryption code).

### 🚧 Partially Implemented & Mocks
* **OCR Extraction:** Not implemented. Voter details are typed in and matched against the roster.
* **Official Voter List Validation:** The registration system does not check against a seed database of pre-authorized, eligible citizens. Currently, anyone can register a pending profile.

---

## 🔒 Security Model & Cryptographic Safeguards

### 1. Dual-Factor Authentication (OTP + Signature)
To prevent compromised credentials or unauthorized login attempts, VoteChain implements a dual-factor gate:
* **Off-Chain Verification:** Standard 6-digit random code sent to the voter's registered email via Nodemailer. The OTP is valid for only 5 minutes, is locked after 5 failed attempts, and is deleted upon verification.
* **On-Chain Verification:** The voter must sign a dynamic server-generated cryptographic challenge using their MetaMask wallet. This signature is verified at the API boundary using `ethers.verifyMessage`.

### 2. Cryptographic Wallet Proof-of-Ownership
By requiring signature verification during registration (`/api/auth/register-init`), we address the **Wallet Hijacking Vulnerability**. Voters must prove they hold the private key of the Ethereum wallet they submit. This prevents malicious actors from registering other voters' public addresses to lock them out of the election.

### 3. Replay Attack & Nonce Reuse Protection
All cryptographic challenges are stored in MongoDB under a dedicated `Nonce` collection. When a signature is validated, the nonce record is immediately destroyed (`Nonce.deleteOne`). This ensures a signature cannot be captured and replayed to initiate a new session or register an unauthorized user. An automated TTL index automatically purges unused nonces after 5 minutes.

### 4. Smart Contract EVM Guards
Business rules are enforced at the smart contract level using Solidity modifiers (`onlyAdmin`, `beforeElection`, `electionActive`):
* The `hasVoted` mapping prevents double-voting at the EVM level. Even if the frontend UI is bypassed or the backend database is compromised, the Ethereum network will reject any double-voting transaction.
* Candidates cannot be injected or modified once the election begins, neutralizing insider candidate rigging.

### 5. Vote Encryption
* The administrator and one verifier each hold a secret key. The key is created from a MetaMask signature, so it is not stored anywhere. Signing the same message again gives the same key.
* Every vote is locked with both keys. One key alone opens nothing.
* The contract accepts the keys only after the election has ended, and only the right keys.
* The verifier's key cannot be replaced after registration, and it must differ from the administrator's key.
* The limits are listed in [VOTE_COUNT_SECURITY.md](docs/VOTE_COUNT_SECURITY.md).

---

## ⚙️ Installation & Local Setup Guide

Follow these steps to set up a complete local development environment on a Windows machine.

### Prerequisites
* [Node.js](https://nodejs.org/) (v18.x or v20.x recommended)
* [MongoDB](https://www.mongodb.com/try/download/community) running locally on port `27017`
* [MetaMask Extension](https://metamask.io/) installed in your browser

---

### Step 1: Clone & Install Dependencies
Open terminal and navigate to the project directory:
```bash
# Install root Hardhat dependencies
npm install

# Install backend dependencies
cd backend
npm install

# Install frontend dependencies
cd ../frontend
npm install
```

---

### Step 2: Set Up Environment Variables
Create a `.env` file in the `backend/` directory:
```env
PORT=5000
MONGO_URI=mongodb://localhost:27017/voting-backend
JWT_SECRET=your_super_secure_jwt_secret_key_here

# Nodemailer Email Configuration (Gmail App Passwords)
EMAIL_USER=your-email@gmail.com
EMAIL_PASS=your-four-letter-gmail-app-password

# Admin Wallet Private Key (Default Account #0 from Hardhat node)
PRIVATE_KEY=0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80
CONTRACT_ADDRESS=0x5FbDB2315678afecb367f032d93F642f64180aa3
```

---

### Step 3: Run Local Blockchain & Deploy Contract
Open a separate terminal window at the root directory and start the local Ethereum network:
```bash
# Start the local Hardhat Node
npx hardhat node
```
This command will spin up a local network on `http://127.0.0.1:8545` and print 20 test accounts with their private keys.

In your main terminal, deploy the smart contract:
```bash
# Compile and deploy Voting.sol to localhost
npx hardhat run scripts/deploy.js --network localhost
```
*This script will deploy the contract, save the deployed address to the frontend context at `frontend/src/utils/deployed-address.json`, and copy the compiled ABI to `frontend/src/utils/abi.json` automatically.*

Run the Hardhat initializer:
```bash
# Test contract connection
npx hardhat run scripts/initialize.js --network localhost
```

---

### Step 4: Configure MetaMask Network & Import Admin Account
1. Open MetaMask.
2. Click the **Network Selector** dropdown → **Add Network** → **Add a Network Manually**.
3. Input the following details:
   * **Network Name:** Hardhat Localhost
   * **New RPC URL:** `http://127.0.0.1:8545`
   * **Chain ID:** `31337`
   * **Currency Symbol:** `ETH`
4. Click **Save** and switch to this network.
5. In MetaMask, click **Import Account** and paste the admin private key (printed in Step 2: `0xac0974bec39a17e36ba4a6b4d238ff944bacb478cbed5efcae784d7bf4f2ff80`).

---

### Step 5: Start Backend API Server
Navigate to the `backend/` directory and start the Node server:
```bash
cd backend
npm run dev
```
The console should log:
* `Server running on port 5000`
* `MongoDB Connected Successfully`
* `Blockchain Service initialized with admin wallet`

---

### Step 6: Start Frontend Application
Navigate to the `frontend/` directory and start the Vite server:
```bash
cd ../frontend
npm run dev
```
Open your browser and navigate to `http://localhost:5173`.

---

## 📝 Logs

The backend prints logs to the terminal and saves them in `backend/logs/YYYY-MM-DD.log` (Nepali time, not in git, deleted after 14 days).

* `[HTTP]` lines show each request: path, status and time taken.
* `[EVENT]` lines show key actions such as logins, approvals, and election start and end.
* The 8-character ID in brackets is the request ID. Error responses include it as `requestId`, so you can search the log for it.
* Emails are partly hidden. OTPs, passwords, tokens and individual votes are not logged.

---

## 🛑 Technical Limitations & Design Gaps

While VoteChain provides strong cryptographic guarantees, a production release would benefit from addressing these constraints:
1. **Trusted Server Key:** The account that deploys `Voting.sol` (the backend `PRIVATE_KEY`) can authorize voters in every election and signs all voting permits. Whoever holds this key must be trusted.
2. **Voter Anonymity Gaps:** Choices are hidden during voting. After the results are opened, anyone can see which wallet address voted for whom. The database links real identities to wallet addresses, so a database leak would then reveal how each person voted.
3. **Local Node Coupling:** The backend hardcodes the provider connection to `http://127.0.0.1:8545` instead of using environment variables.
4. **Ties Are Not Resolved:** In a tie, the system shows all scores and names no winner. The organization decides what happens next, for example a new election with the tied candidates.

5. **Both Key Holders Are Needed:** If the administrator or the verifier loses their MetaMask account before the results are opened, the votes can never be counted. If both work together, they can read the votes early.
6. **Encryption Not Audited:** The vote encryption was written for this project and has not been checked by an outside expert.

---

## 🚀 Future Roadmap & Scale Planning

To prepare VoteChain for production-scale deployment, we plan the following upgrades:

```
  ┌────────────────────────┐      ┌────────────────────────┐      ┌────────────────────────┐
  │  1. Anonymity Layer    │      │ 2. High-Performance DB │      │ 3. Multi-Election Hub  │
  │  Integrate zk-SNARKs   │      │ Integrate Redis for    │      │ Factory Contract for   │
  │  to mask wallet-to-vote│ ───▶ │ ultra-fast, stateless  │ ───▶ │ concurrent, multi-     │
  │  mapping on the ledger │      │ session & OTP caching  │      │ tenant election setups │
  └────────────────────────┘      └────────────────────────┘      └────────────────────────┘
```

1. **Voter Privacy Layer (zk-SNARKs):** Integrate zero-knowledge proofs (using tools like Circom and SnarkJS). This allows voters to cryptographically prove they are authorized whitelist members and cast a valid vote without revealing their wallet address.
2. **Stateless Session Layer:** Transition OTP caching from MongoDB to **Redis** to enable stateless, multi-instance horizontal scaling under high load.
3. **Factory Contract Architecture:** Refactor `Voting.sol` into a `VotingFactory` system. This would allow administrators to launch multiple concurrent or recurring elections dynamically without redeploying the contract code.
4. **Decentralized Storage:** Transition government ID document storage from local server uploads to **IPFS** (InterPlanetary File System), securing documents through content-addressable hashes.

---

## 📂 Folder Structure Overview

```
blockchain-voting-system/
├── contracts/                  # Solidity smart contracts
│   └── artifacts/Voting.sol    # Core EVM election contract
├── scripts/                    # Hardhat deployment & initialization scripts
│   ├── deploy.js               # Contract compiler and address exporter
│   └── initialize.js           # Verification test connection script
├── test/                       # Hardhat Mocha/Chai contract tests
│   └── Voting.test.js          # Contract unit tests
├── docs/                       # Project documents
│   ├── VOTE_COUNT_SECURITY.md  # How votes and counts are protected, and the limits
│   ├── steps after every fresh startup.txt
│   ├── sample-voter-roster.xlsx  # Example voter list with invented people
│   ├── schema_reference.md     # Database schemas
│   ├── new_implementation.md   # Implementation report, August 2026
│   ├── old_implementation.md   # Earlier status report, July 2026
│   └── Block chain based voting system.pdf  # Original proposal
├── backend/                    # Node.js Express REST API
│   ├── src/
│   │   ├── controllers/        # Route controllers (Auth, Admin, User)
│   │   ├── middleware/         # Security guards (JWT auth, Admin locks, upload limits)
│   │   ├── models/             # MongoDB Mongoose schemas (User, Nonce)
│   │   ├── routes/             # REST Endpoints mapping
│   │   └── services/           # Off-chain services (blockchain, Nodemailer, wallet verification)
│   ├── server.js               # API Entrypoint
│   └── .env                    # Secret environment file (excluded from git)
└── frontend/                   # React SPA client (Vite + Tailwind CSS)
    ├── src/
    │   ├── api/                # API Client wrapper
    │   ├── components/         # Reusable glassmorphic UI controls
    │   ├── context/            # Shared Context states (Auth, Voting)
    │   ├── pages/              # Visual view routers (Home, Register, Login, Dashboards)
    │   └── utils/              # Vote encryption, Hardhat exported ABIs and address files
```

---

## 🤝 Contribution & Auditing Guidelines

We welcome independent audits and security contributions:
* **Reporting Vulnerabilities:** Please submit security issues by opening an issue with a PoC. Do not publicize zero-day exploits before a patch is released.
* **Coding Standards:** Maintain strict Solidity modifier encapsulation and follow the Express controller error handling guidelines (pass all errors to `next(error)`).
* **Testing Requirements:** Any changes to the smart contract must be backed by a Mocha test addition inside `test/Voting.test.js` with 100% path coverage.

---

*Document revised: December 2026*
