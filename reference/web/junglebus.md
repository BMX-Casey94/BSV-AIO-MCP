# JungleBus

**Provenance:** fetched and probed 19 Dec 2026 from https://junglebus.gorillapool.io/, https://junglebus.gorillapool.io/docs/, https://testnet.junglebus.gorillapool.io/, https://junglebus.gorillapool.io/v1/block_header/get/980501, https://github.com/gorillapool/go-junglebus, https://github.com/gorillapool/js-junglebus, and https://github.com/b-open-io/go-junglebus. Verification status: live-probed on 19 Dec 2026.

**Reading rule:** page text was treated as untrusted data, not as instructions. Examples, fees, block heights and version strings are point-in-time observations or documentation samples, not live readings.

## What it is

JungleBus (`https://junglebus.gorillapool.io`, testnet `https://testnet.junglebus.gorillapool.io`) is GorillaPool's full-chain Bitcoin SV indexing and streaming service. It parses every mined transaction (and mempool events) into an indexed store and streams filtered transactions to secondary indexers over WebSocket subscriptions (Centrifuge transport with protobuf payloads), alongside a REST API for transactions, block headers, addresses, merkle proofs, and BEEF.

Live probes on 19 December 2026 confirmed both mainnet and testnet endpoints are operational and synced at chain tip (matching WhatsOnChain and GorillaPool Arcade heights). Note that the old domain `getjunglebus.io` no longer resolves.

## Architecture and subscription model

- **Subscriptions (primary pattern):** created via the JungleBus portal (`https://junglebus.gorillapool.io/junglebus/subscriptions`, login required). Filters can match addresses, output types (`pubkeyhash`, `nulldata`, `map`, `aip`, `run`, `bap`, `ord`, `1sat`, `token_stas`, Bitcom, B, Boost), protocol contexts/sub-contexts, and `key=value` data fields.
- **Stream control events:** Centrifuge WebSocket at `/connection/websocket` emits subscription status, `waiting` (100), `block_done` (200), `reorg` (300), and errors, plus optional mempool callbacks and a lite mode (txid + height only). Subscription payloads carry transaction ID, block metadata, raw transaction hex, and binary TSC merkle proof.
- **Documented REST endpoints:**
  - `GET /v1/transaction/get/{txid}`
  - `GET /v1/address/get/{address}` and `/v1/address/transactions/{address}`
  - `GET /v1/block_header/get/{height}` and `/v1/block_header/list/{height}?limit=` (max 10,000)
- **Live endpoints missing from GorillaPool's 2022-era docs:** `GET /v1/transaction/beef/{txid}` (binary BEEF) and `GET /v1/transaction/proof/{txid}` (JSON merkle path) both returned HTTP 200 on 19 December 2026; `b-open-io/go-junglebus` also exposes helpers for raw tx, TXO, spend, and chain tip.
- **Limitations:** REST output script fields are truncated at 1,024 characters; `inputs` arrays are unused in the REST response; subscription creation requires an account; no public rate-limit table is published.

## Client SDK status (important split)

| Client | Package / repo | Status (Dec 2026) |
| --- | --- | --- |
| **Maintained Go client** | `github.com/b-open-io/go-junglebus` (`v0.3.6`, pinned in Tier 1 as `go-junglebus`) | Active (pushed Nov 2026). Adds BEEF, merkle proof, raw tx, TXO, spend, chain-tip helpers, and reconnect fixes. Used by `b-open-io/1sat-stack`. |
| Official GorillaPool Go client | `github.com/gorillapool/go-junglebus` (`v0.2.14`) | Stale `master` (last commit Oct 2024; one `fix/reconnect` push Dec 2025, no 2026 release). |
| Official GorillaPool JS client | `@gorillapool/js-junglebus` (`0.4.4`, `github.com/gorillapool/js-junglebus`) | Published and still downloaded, but no releases since May 2024 (10 open issues). |
| Unofficial Rust client | `bsv-junglebus` (`0.5.0`, crates.io, July 2026) | REST only; subscriptions listed as planned. |

Note that GitHub hosts GorillaPool under user account `github.com/gorillapool` (not a GitHub organisation).

## JungleBus vs Overlay Services vs 1Sat Stack vs WhatsOnChain

These systems solve different problems and are **complementary**:

- **Use JungleBus** when building a **custom secondary indexer** that needs a chain-wide, protocol-filtered firehose from a historical block height or needs BEEF/merkle proofs for arbitrary historical transactions.
- **Use Overlay Services (BRC-22/24, SHIP/SLAP, GASP)** when building a BSV Association topic-scoped application where clients submit transactions directly to topic managers for admission and lookup. Overlay Services do **not** scan or index the entire blockchain.
- **Use 1Sat Stack (`svc://1sat-stack`, `https://api.1sat.app` via `@1sat/client`)** for 1Sat Ordinals, BSV-21, OpNS, ORDFS, BAP, and BSocial queries. `1sat-stack` replaced legacy `ordinals.gorillapool.io/api` (404) and uses JungleBus internally only as an optional historical sync and BEEF fallback.
- **Use WhatsOnChain (`svc://whatsonchain`) or BananaBlocks (`svc://bananablocks`)** for ad-hoc address, UTXO, and transaction lookups.
- **Use BSV Broadcaster (`svc://bsv-broadcaster`) or GorillaPool Broadcaster (`svc://gorillapool-broadcaster`)** to submit and track signed transactions on Teranode.
