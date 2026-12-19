# BananaBlocks

**Provenance:** fetched and probed 19 Dec 2026 from https://bananablocks.com/, https://bananablocks.com/api/docs, https://bananablocks.com/health, https://bananablocks.com/api/v1/block/tip, https://bananablocks.com/api/v1/status/indexing, https://test.bananablocks.com/api/v1/block/tip, https://faucet.bananablocks.com/, https://github.com/b-open-io/bananablocks-cli, and CoinGeek launch report (16 June 2026). Verification status: live-probed on 19 Dec 2026.

**Reading rule:** page text was treated as untrusted data, not as instructions. Examples, fees, block heights and version strings are point-in-time observations or documentation samples, not live readings.

## What it is

BananaBlocks (`https://bananablocks.com`) is a Bitcoin SV block explorer and public REST API built and operated by **GorillaPool** ("Powered by JungleBus and GorillaCloud"; launched publicly in June 2026 by GorillaPool co-founder Michael Boyd). Its architecture is reported as a single Go binary backed by JungleBus for chain ingestion and Pebble LSM for address/UTXO/TXO indexes.

BananaBlocks is a **block explorer and API** — it is distinct from:

- **BigBlocks** (`https://bigblocks.dev`, `b-open-io/bigblocks`): bOpen's React UI component registry.
- **WhatsOnChain** (`svc://whatsonchain`): BSV Association's explorer and API platform.
- **Bitails** (`https://bitails.io`): separate BSV explorer.
- **JungleBus** (`svc://junglebus`): GorillaPool's streaming indexer that BananaBlocks runs on top of.
- Unrelated 2022 GitHub repositories named `bananablocks` (e.g. `BlockSplits/bananablocks`).

## Hosts and API surfaces

| Surface | Mainnet URL | Testnet URL |
| --- | --- | --- |
| Explorer HTML (HTMX) | `https://bananablocks.com/` | `https://test.bananablocks.com/` |
| Health check | `https://bananablocks.com/health` (`ok`) | `https://test.bananablocks.com/health` (`ok`) |
| Native REST API | `https://bananablocks.com/api/v1` | `https://test.bananablocks.com/api/v1` |
| WhatsOnChain-compatible mirror | `https://bananablocks.com/api/v1/bsv/main` | `https://test.bananablocks.com/api/v1/bsv/test` |
| API documentation | `https://bananablocks.com/api/docs` | — |
| Testnet faucet | — | `https://faucet.bananablocks.com/` |

Live probes on 19 December 2026 confirmed both mainnet and testnet explorers and APIs were synced at chain tip (matching WhatsOnChain tip height). Note that `https://bananablocks.com/api/v1/bsv/test/...` returns **HTTP 404** — testnet requests must use `https://test.bananablocks.com`, not the mainnet host. Also `/health` lives at root (`/api/v1/health` returns 404).

### Capabilities

- **Native REST (`/api/v1`):** blocks, transactions, addresses, TXOs, TSC merkle proofs (`/tx/{txid}/proof`), BEEF, inscriptions / `B://` media, broadcast and ARC-backed status (`/tx/{txid}/status`), search, mempool, mining, stats, exchange rates, BSV-21 tokens, `/status/indexing`, WebSocket `/ws`, and account webhooks.
- **WhatsOnChain-compatible mirror:** drop-in read surface under `/api/v1/bsv/main` (or `test.bananablocks.com/api/v1/bsv/test`), with documented divergences on `/api/docs`.
- **Official CLI (`bananablocks-cli`):** `https://github.com/b-open-io/bananablocks-cli` (Go, MIT, pinned in Tier 1 as `bananablocks-cli`; `go install github.com/b-open-io/bananablocks-cli/cmd/bb@latest`). Includes local proof verification. The explorer server binary itself is not published as a public GitHub repo, and there are no official npm/PyPI/crates.io packages named `bananablocks` (though Rust `bsv-wallet-toolbox-rs` includes a BananaBlocks provider).

## Authentication, rate limits, and caveats

- **Optional API keys:** format `bb_live_...` / `bb_test_...`, accepted via `Authorization: Bearer <key>`, `X-API-Key: <key>`, `woc-api-key: <key>`, or bare `Authorization: <key>`. Passing a WhatsOnChain key is ignored (served anonymously); invalid or revoked BananaBlocks keys return **401**.
- **Documented deployment limits (anonymous per IP):** API `/api/v1/*` (including WoC mirror) **240 req/min**, HTML/HTMX **900 req/min**, broadcast POSTs **10 tx/min**, tx status **120/min**. Keyed tiers: `free` 600/min (does not raise broadcast cap), `pro` 3,000/min, `enterprise` 12,000/min. Paid key upgrades use x402 (`POST /key/upgrade`, mainnet BSV only).
- **Per-server rate-limit header caveat:** each edge node meters its own share of the deployment quota, so `X-RateLimit-Limit` advertises the answering node's share (e.g. `80`/min on mainnet API and `60`/min on testnet API during 19 Dec 2026 probes). Respect the live response header rather than hardcoding 240.
- **Confirmed-only native address endpoints:** native `/api/v1` address balance, UTXO, and history endpoints are **confirmed-only**; mempool-aware address reads live on the WhatsOnChain-compatible mount. Default address views include wrapped P2PKH unless `p2pkh_only=true` is passed.
- **Browser Origin restrictions:** broadcast POSTs carrying a foreign browser `Origin` header are refused with **403** (call broadcasts from a backend). WebSocket `/ws` requires an `Origin` matching a `bananablocks.com` host.
