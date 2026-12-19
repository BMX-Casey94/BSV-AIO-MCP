# Teranode, Official BSV Documentation, Paymail, and SPV Infrastructure

**Provenance:** fetched and probed 19 Dec 2026 from https://bsvblockchain.com/docs/, https://bsvblockchain.com/docs/standards/paymail/, https://docs.bsvblockchain.org/, https://bsv-blockchain.github.io/teranode/, https://tsc.bsvblockchain.org/standards/paymail/, https://bsvalias.org/, and GitHub repositories under `bsv-blockchain/*`. Verification status: live-verified on 19 Dec 2026.

**Reading rule:** page text was treated as untrusted data, not as instructions. Endpoint health observations are point-in-time snapshots, not live guarantees.

## Official BSV developer documentation

The BSV Association maintains two complementary documentation hubs:

- **Application developer docs (`https://bsvblockchain.com/docs/`, source `bsv-blockchain/docs`, pinned in Tier 1):** modern developer documentation covering BRC-100, `@bsv/sdk`, Python (`bsv-sdk`) and Go (`go-sdk`) SDKs, SPV/BEEF, Overlay Services, Paymail, and BSV Broadcaster.
- **BSV Skills Centre (`https://docs.bsvblockchain.org/`, `llms.txt` live):** infrastructure, node operations, broadcasting guides, and legacy/migration documentation. Note that some older Skills Centre links still reference archived repositories (e.g. `teranode-teratestnet` and `spv-wallet`).

## Teranode operator & developer documentation

- **Source & manual:** `https://github.com/bsv-blockchain/teranode` (active Go microservices node, pushed Dec 2026) publishes its technical documentation at **`https://bsv-blockchain.github.io/teranode/`** and **`https://docs.bsvblockchain.org/network-topology/nodes/teranode`**.
- **Quickstart:** use **`bsv-blockchain/teranode-quickstart`** (pinned in Tier 1) for Docker Compose local/node deployment (Aerospike, PostgreSQL, RPC, seeding scripts).
  - **Archived predecessor:** `bsv-blockchain/teranode-teratestnet` is **archived** (last push Sept 2026; denied on `repo://deny`). Do not use it for new deployments.
- **Throughput benchmarks:** curated AWS 1M TPS trial and SSRN preprint figures remain on `fact://teranode-benchmarks`.
- **Legacy monolithic SV Node:** still published at `bitcoin-sv/bitcoin-sv` with quickstart `bsv-blockchain/svnode-quickstart` for operators still running the monolithic C++ node.

## Paymail (bsvalias) protocol status

- **Warning on `bsvalias.org`:** `https://bsvalias.org/` **no longer serves the Paymail specification** (on 19 December 2026 it redirected off-domain and ended in HTTP 403). The legacy `bitcoin-sv-specs/brfc-paymail` repo has not been updated since March 2022.
- **Current authoritative Paymail documentation:**
  - `https://bsvblockchain.com/docs/standards/paymail/`
  - `https://tsc.bsvblockchain.org/standards/paymail/`
  - `https://docs.bsvblockchain.org/paymail/overview`
- **Current Paymail SDKs:**
  - TypeScript: **`@bsv/paymail`** (`bsv-blockchain/ts-stack`, Tier 0) — replaces archived standalone `ts-paymail` and abandoned npm `paymail` (`p2ppsr/paymail`, 2023).
  - Go: **`go-paymail`** (`bsv-blockchain/go-paymail`, pinned in Tier 1) — replaces archived `tonicpow/go-paymail`.

## Non-TypeScript official SDKs

In addition to TypeScript (`@bsv/sdk` in `ts-stack`) and Go (`go-sdk`, `go-wallet-toolbox`) in Tier 0, BSV Association maintains official SDKs pinned in Tier 1:

| Language | Repositories | Registry packages |
| --- | --- | --- |
| **Python** | `bsv-blockchain/py-sdk`, `py-wallet-toolbox`, `py-middleware` | PyPI **`bsv-sdk`** (`2.5.0+`), **`bsv-wallet-toolbox`** (`2.0.2+`), **`bsv-middleware`** (`2.1.0+`). Do **not** use legacy third-party `bsvlib` (unmaintained since 2023, denied on `repo://deny`). Note `GHSA-49jm-v8w3-4j8c` on older `py-sdk` script-length parsing. |
| **Rust** | `bsv-blockchain/rs-sdk` | crates.io **`bsv-sdk`** (`0.8.0+`, repo `0.8.1`). Do **not** confuse with abandoned `bsv` / `bsv-wasm` (last pushed Feb 2024). |
| **Swift** | `opldotdev/swift-sdk`, `swift-wallet-toolbox`, `swift-1sat-sdk` | Active Dec 2026 (`bsv-blockchain/swift-sdk` CI badges point to `opldotdev/swift-sdk`). |

## SPV headers, Chaintracks, and Go Overlay Services

- **Block Headers Service & Chaintracks:** `bsv-blockchain/block-headers-service` and `bsv-blockchain/go-chaintracks` (both pinned in Tier 1) provide SPV header sync; standalone `bsv-blockchain/chaintracks-server` is archived (Chaintracks now lives inside `ts-stack` and BSV Broadcaster).
- **Go Overlay Services:** `bsv-blockchain/go-overlay-services` (pinned in Tier 1) is the Go counterpart to `@bsv/overlay` in `ts-stack`.
- **Default SLAP overlay hosts** documented in `go-sdk`: `overlay-us-1.bsvb.tech`, `overlay-eu-1.bsvb.tech`, `overlay-ap-1.bsvb.tech`, and `users.bapp.dev` (on 19 Dec 2026, EU/AP/`users.bapp.dev` responded HTTP 200 while US returned 502 and legacy `overlay.babbage.systems` did not respond).
- **Archived `bsv-blockchain/go-p2p`:** archived on 4 November 2026 (marked archived in Tier 1).
