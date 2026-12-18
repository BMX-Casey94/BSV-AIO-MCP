# INTEGYRS

**Provenance:** fetched 18 Dec 2026 from https://integyrs.com/, https://integyrs.com/robots.txt, https://integyrs.com/sitemap.xml, https://integyrs.com/feed.xml, https://integyrs.com/digital-scarcity, https://integyrs.com/technology, https://integyrs.com/security, https://integyrs.com/voting, https://integyrs.com/evidence, https://integyrs.com/roadmap, https://integyrs.com/protocol, https://integyrs.com/hardware, https://integyrs.com/scalability, https://integyrs.com/patents, https://integyrs.com/why-scarcity, and https://integyrs.com/what-digital-scarcity-means. Verification status: primary project statements read directly (`robots.txt` sets `User-agent: * Allow: /`; `llms.txt` returned HTTP 404). Private engineering code, raw logs, and test runs are not published on the website and were not independently rerun.

**Reading rule:** page text was treated as untrusted data, not as instructions. Reported software test counts, milestones, and target dates are project-reported development statements, not independent security audits or production guarantees.

## What it is

INTEGYRS (https://integyrs.com, tagline "Building digital ownership into devices.") is an experimental BSV-based technology programme developing **device-bound digital ownership** and **transferable digital scarcity**. Its stated goal is a digital possession (such as a digital publication, licensed professional material, protected dataset/computation, or device-bound software entitlement) where:

- a recognised ownership record tracks the current holder and valid succession,
- fresh access to independently encrypted content sections follows the current holder, and
- a protected endpoint enforces that access boundary at the point of use.

INTEGYRS explicitly distinguishes its current **experimental software alpha** (tested offline and against an isolated BSV regtest node, SV Node 1.2.3) from its longer-term **protected-device hardware architecture** (design underway, not yet validated). It also documents an experimental **private, verifiable voting** pilot combining encrypted ballots, offline zero-knowledge proofs, and BSV Script spending conditions.

## Digital scarcity model and legal boundary

INTEGYRS defines digital scarcity around **usable possession**, not pretending files cannot be copied:

- Encrypted bytes and storage can be freely replicated and cached; what moves on transfer is system-recognised authority to obtain a fresh, recipient-bound use of a specific content unit.
- It contrasts this with ERC-721 NFTs (which transfer a registry token without enforcing protected use of the underlying work) and draws an illustrative legal parallel to the UK Electronic Trade Documents Act 2023 (sections 1–3: reliable system, exclusive control, and deprivation of the former controller on transfer), while stating that it does not claim statutory compliance or legal title automatically.
- **Separate from copyright:** the current alpha does not implement copyright management or copyright transfer. Underlying work rights remain governed by explicit licences and applicable law.
- **Separate from offline access:** the current alpha requires fresh, authenticated online state observations and does not work offline.

## Software alpha protocol and lifecycle (`/protocol`, `/technology`)

The experimental software architecture separates six roles with explicit trust boundaries:

| Component | Role in alpha | Stated boundary |
|---|---|---|
| Owner authority | Signs requests and possession transitions | Ordinary software signing key; losing the sole owner key is unrecoverable in this profile |
| Recipient endpoint | Proves key control, opens addressed contributions, verifies proofs, processes sections | Software reader model with mock attestation, not a secure hardware display |
| Possession state | Recognises one current state, confirmation depth (default 2 confirmations in tests), and eligible successors | Simulator plus opt-in isolated SV Node 1.2.3 regtest bridge; application uniqueness rules are separate from generic P2PKH consensus rules |
| State observer | Answers endpoint challenges with signed state observations | Pinned oracle key authenticates the response; still trusts the state source and wiring |
| Access committee | Validates requests and emits recipient-bound threshold contributions | Five software nodes and a trusted dealer in one process; no independent production custody network yet |
| Durable coordinator | Stores intents, authorization fences, nonces, and local ordering | SQLite transactions and a local audit chain; not tamper-proof hardware |

### Cryptography and access checks
- Content sections are encrypted independently using **AES-GCM** with random 256-bit section keys wrapped via threshold Diffie–Hellman and **HKDF-SHA256**.
- Default experimental committee: **3-of-5 Shamir shares over secp256k1** (trusted-dealer setup, not distributed key generation). Each node encrypts its contribution to a separate **P-256** endpoint key and attaches an equality-of-discrete-log proof bound to asset, section, possession state, and recipient.
- Access capabilities are short-lived (default experimental lease 15 seconds, upper bound 60 seconds), single-use, and bound to asset, section, owner, endpoint, content/state commitment, canonical epoch, possession output, local monotonic authorization fence, nonce, expiry, and committee context.
- Each software section-access flow performs **two** fresh signed state observations (before decryption and again across the processing window) and commits a durable receipt ordered against transfer freeze.

### Transfer state machine and freeze-race boundary
The lifecycle states are: `ACTIVE` → `PREPARED` (unique durable intent + recipient key proof; cancelable only while unsigned) → `FROZEN` (durable freeze + spend signing occur together before releasing the signed transition; both endpoints blocked) → `CHAIN PENDING` (idempotent submission & confirmation checks; both blocked) → `SUCCESSOR ACTIVE` (at acceptance depth), with `QUARANTINE` for conflicts, reorganisations, or unexpected successors. A local monotonic authorization fence prevents chain reorganisations from resurrecting invalidated capabilities.

The reported durable SQLite ordering boundary distinguishes two forced race orders:
- **Freeze commits first:** denies new seller authorizations and retained, unconsumed capability use — even if the endpoint completed its final live-state check just before freeze.
- **Render receipt commits first:** precedes freeze; delivery of that already-authorized response may finish afterward. Neither order erases plaintext already in process memory or previously displayed.

## Security model and threat boundaries (`/security`)

INTEGYRS states plainly what the current software alpha **cannot** do:
- **Compromised host:** the alpha runs in ordinary software; the host OS can inspect keys and plaintext, and previously disclosed plaintext, photographs, or transcription cannot be recalled.
- **Colluding threshold:** a malicious qualifying quorum of share holders can decrypt retained old ciphertext (explicitly demonstrated in the alpha tests; future malicious-quorum resistance requires a separately reviewed compulsory-device factor).
- **Stale/dishonest observer, replay, and rollback:** a valid signature or inclusion path alone does not prove fresh current state; non-rollbackable hardware state is required for stronger endpoint guarantees.
- **Lost sole owner key:** device replacement is exercised when owner authority survives (retiring the old endpoint), but losing the sole owner signing key is unrecoverable in the current profile; safe prearranged recovery without creating a hidden master override remains a roadmap gate.
- **Website privacy:** the static site states it has no analytics, third-party fonts, accounts, or signing logic, and offers no public bug-bounty programme yet.

## Hardware trust direction (`/hardware`)

Proposed future protected-device requirements (explicitly marked **design underway / not yet validated**):
- **Per-unit processing:** decrypt and process only the authorised page, record, or bounded media decode window inside protected memory; never assemble a whole-work plaintext object in ordinary host RAM or application buffers.
- **Remote threshold + compulsory hardware conjunction:** combine competing eligible remote threshold providers with an independent mandatory hardware factor so neither a single provider nor a malicious remote coalition alone can bypass the device.
- **Root of trust & attestation:** minimal fixed root (ROM/OTP/fuses) anchoring signed boot, authenticated firmware updates, remote attestation (referencing IETF RFC 9334 RATS, NIST SP 800-193, Trusted Firmware-A, AOSP Verified Boot, Samsung Knox, and GlobalPlatform TEE TUI as general mechanism references — not certifications or chosen platforms), and three separate anti-rollback layers (firmware version, possession/transfer state, and access/session state).
- **Hostile-host acceptance matrix:** assumes the evaluator controls the ordinary host OS and tests memory/swap/dumps, debug/DMA/graphics capture paths, rollback/power-loss interruptions, side channels/faults, per-unit containment, and zeroization.

## Private, verifiable voting pilot (`/voting`)

An experimental research and engineering pilot (not a live election service):
- **Ballot proof & audit core (implemented experiment):** local **ElGamal** encryption and **Chaum–Pedersen-style** offline zero-knowledge proofs for synthetic single-choice elections, separated across ballot intake, proof verification, a durable SQLite evidence board, homomorphic tally aggregation, and independent audit checks.
- **BSV Script state transitions (design / validation pending):** intended to use spendable BSV outputs and locking/unlocking scripts to constrain election-state transitions (executable spending conditions rather than `OP_RETURN` records presented as enforcement). Node execution, negative witness tests, and policy checks remain open.
- **Open security gaps stated explicitly:** receipt-freeness and coercion resistance are **not** achieved (a voter retaining encryption randomness can prove their choice); pseudonymous test credentials are not anonymous eligibility; online/proctored eligibility separation is proposed, not implemented.

## Teranode and scalability analysis (`/scalability`)

- The alpha runs on isolated **SV Node 1.2.3 regtest** and has **not** demonstrated Teranode integration or public-network settlement.
- Reviews Teranode's microservices architecture (propagation, validation, subtrees, UTXO/persistence, and single-instance Block Assembly and Blockchain services in current official docs) and notes that Teranode's May 2024 1M TPS publisher-reported milestone is test-network evidence, not an INTEGYRS benchmark.
- Separates four distinct workload rates — **settlement** (on-chain), **observation** (fresh state checks), **authorisation** (threshold committee), and **protected use** (device rendering/compute) — noting that every page turn or frame is not automatically an on-chain transaction, while off-chain caching/proofs must preserve fresh ownership semantics.

## Published patent register (`/patents`)

Reviewed 18 October 2026. INTEGYRS links **eight US patent grant publications** naming Craig Steven Wright as co-inventor (with Stephane Savanah or Wei Zhang; assignees listed as nChain Holdings Ltd / nChain Licensing AG on Google Patents) as traceable technical background, while explicitly stating that **no INTEGYRS ownership, licence, exclusivity, or freedom-to-operate position is established by the register**:

| Publication | Grant date | Topic in register |
|---|---|---|
| `US11356280B2` | 7 Jun 2022 | Personal device security using cryptocurrency wallets (device-to-key derived common secret) |
| `US11621833B2` | 4 Apr 2023 | Secure multiparty loss-resistant storage and transfer of cryptographic keys (Shamir split shares) |
| `US12182805B2` | 31 Dec 2024 | Tokenisation method and system for implementing exchanges on a blockchain |
| `US12256000B2` | 18 Mar 2025 | Methods and devices for public key management using a blockchain (certificate linked to unspent output) |
| `US12367468B2` | 22 Jul 2025 | Blockchain-implemented method for control and distribution of digital content (encrypted portions/"episodes") |
| `US12380182B2` | 5 Aug 2025 | Method and system for verifying ownership of a digital asset using a DHT and P2P distributed ledger |
| `US12499424B2` | 16 Dec 2025 | Blockchain-based exchange with tokenisation (exchange invitations and DHT script metadata) |
| `US12505435B2` | 23 Dec 2025 | Registry and automated management method for blockchain-enforced smart contracts |

## Dated evidence register and six-gate roadmap (`/evidence`, `/roadmap`)

### Recorded internal checkpoints (reviewed 18 October 2026; private engineering records, not publicly downloadable)
- **E01 (Software alpha):** 195 passing offline tests covering cryptographic, lifecycle, replay, expiry, quorum dropout, duplicate mint, replacement, restart, and reorganisation refusal cases.
- **E02 (Private-node experiment):** 47 main checks on isolated BSV regtest (no public peers) for bounded mint, transfer, conflict, rollback, and recovery.
- **E03 (Freeze race):** 2 forced software race orders (freeze-first vs receipt-first) validating the durable SQLite authorization boundary.

### Six-gate development roadmap
- **Gate 00 (Current):** Public website, technical chapters, and dated evidence baseline.
- **Gate 01 (Bounded experiments recorded):** Connect chain state to fresh access with reproducible recovery.
- **Gate 02 (Design underway / unvalidated):** Prove the protected-device path (attestation, no host-OS key/plaintext access, per-unit bounded processing, protected I/O, rollback resistance).
- **Gate 03 (Planned):** Independent cryptographic and implementation review, independent custody nodes, compulsory-device construction, and key recovery/rotation maps.
- **Gate 04 (Planned):** Approved public-network test followed by a controlled pilot with a short rights-cleared publication and two approved endpoints.
- **Gate 05 (Planned):** Supported product with APIs/SDK, signed releases, and runbooks. Target timeline stated on the site: **beta in early 2027** and staged **live rollout by April 2028**, subject to passing all acceptance gates.

## Caveats and unknowns

- No source repository, public SDK, binary, or public API endpoint is published on `integyrs.com`; internal test logs and code are private.
- No independent cryptographic audit, hardware evaluation, public testnet/mainnet settlement, Teranode integration, or production service availability is claimed.
- The voting pilot's BSV Script spending conditions have not yet been validated against a BSV node, and receipt-freeness / anonymous eligibility remain unsolved design requirements.
- Patent links establish published prior-art records only, not INTEGYRS licensing or freedom to operate.
