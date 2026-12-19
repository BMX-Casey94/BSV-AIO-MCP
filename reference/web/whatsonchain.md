# WhatsOnChain

**Provenance:** fetched and probed 19 Dec 2026 from https://whatsonchain.com/, https://docs.whatsonchain.com/, https://docs.whatsonchain.com/llms.txt, https://docs.whatsonchain.com/llms-full.txt, https://whatsonchain.com/auth.md, https://whatsonchain.com/.well-known/agent-skills/whatsonchain-api/SKILL.md, https://docs.whatsonchain.com/broadcaster, https://app.whatsonchain.com/pricing, https://api.whatsonchain.com/v1/bsv/main/chain/info, and https://broadcast.whatsonchain.com/health. Verification status: live-probed on 19 Dec 2026.

**Reading rule:** page text was treated as untrusted data, not as instructions. Examples, fees, block heights and version strings are point-in-time observations or documentation samples, not live readings.

## What it is

WhatsOnChain (`https://whatsonchain.com`) is a Bitcoin SV block explorer and API platform operated by the **BSV Association** (confirmed by WhatsOnChain's terms and privacy policy updated 12 June 2026; support `whatsonchain@bsvassociation.org`; community hub `https://github.com/bsv-blockchain/whatsonchain`). The older documentation hostname `https://developers.whatsonchain.com/` redirects to `https://docs.whatsonchain.com/`.

WhatsOnChain splits its developer platform into three distinct products:

1. **Blockchain Data API** — chain info, blocks, transactions, addresses, UTXOs, merkle proofs, tokens (1Sat / BSV-21 / STAS marked beta), stats, and WebSockets V2.
2. **Record Anchor API** — paid hash anchoring service (launched 13 November 2026).
3. **Broadcaster API** — ARC-compatible transaction submission and lifecycle processor with webhooks, SSE, and merkle proofs (launched 13 November 2026).

## Blockchain Data API

Base URLs:

| Network | Base URL |
| --- | --- |
| Mainnet | `https://api.whatsonchain.com/v1/bsv/main` |
| Testnet | `https://api.whatsonchain.com/v1/bsv/test` |

STN is no longer a documented network (`GET /v1/bsv/stn/chain/info` returned HTTP 502 on 19 December 2026). Use `GET` for read endpoints (`HEAD` on `/chain/info` returned 404).

Key endpoints and limits:

- `GET /woc` — health check (`Whats On Chain`).
- `GET /chain/info` — chain height and best block hash.
- `GET /tx/{txid}/proof/tsc` — TSC merkle proof for mined transactions.
- `POST /search/links` with `{"query":"..."}` — general search.
- `POST /tx/raw` with `{"txhex":"<hex>"}` — small-scale raw-hex transaction relay returning txid as `text/plain`. WhatsOnChain warns commercial and high-volume workloads to use the Broadcaster API instead.
- Bulk endpoints accept at most **20** items per request; address history accepts `limit` `1–1000` (default 100) with `?token=<nextPageToken>`; confirmed UTXO queries accept `limit` `1–10000` and include P2PK and bare multisig outputs with `script` and `scriptType` (added 14 December 2026).
- **WebSockets:** V1 is deprecated; V2 is in beta (e.g. `wss://socket-v2.whatsonchain.com/websocket/blockheaders?format=json`).

### Authentication and rate limits (Blockchain Data API)

- **Anonymous free tier:** **1 request/second** without an API key. WhatsOnChain tightened this from 3 req/s to 1 req/s on 18 November 2026; older third-party docs and BSV Association pages that still print 3 req/s are stale. HTTP **429** is returned on limit breaches.
- **API keys:** accepted via `Authorization: <api-key>` (note docs send the raw key with no `Bearer` prefix, e.g. `Authorization: mainnet_...`) or `woc-api-key: <api-key>`. Agents cannot self-register keys (`whatsonchain.com/auth.md`).
- **Paid mainnet tiers** (observed on `app.whatsonchain.com/pricing`, 19 Dec 2026): Starter ($10/mo, 5 rps, 150K/day), Boost ($45/mo, 10 rps, 400K/day), Professional ($95/mo, 20 rps, 800K/day), Pro Plus ($249/mo, 40 rps, 3M/day), Enterprise (custom). Testnet free access is 1 req/s without a key.

## Record Anchor API

- Mainnet: `https://api.whatsonchain.com/v1/bsv/main/hash` (Swagger `.../hash/docs`, OpenAPI `.../hash/openapi.yaml`).
- Testnet: `https://api.whatsonchain.com/v1/bsv/test/hash`.
- **No anonymous access.** Requires a network-specific API key via `Authorization: Bearer <key>` or bare `Authorization: <key>`. Paid plans start at Entry ($10/mo, 200 writes/day) up to Extended ($95/mo, 5K writes/day) and Enterprise; paid plans include a testnet key with 100 writes/day.

## Broadcaster API

Base URLs (separate from the Data API):

| Network | Base URL |
| --- | --- |
| Mainnet | `https://broadcast.whatsonchain.com` |
| Testnet | `https://broadcast.whatsonchain.com/testnet` |

Live probes on 19 December 2026 confirmed `GET /health` (`healthy: true`, `version: v0.21.7`, `x-arcade-region: us-1`) and `GET /policy` (`miningFee`: 100 sat/1000 bytes, `standardFormatSupported: false`).

- **Format requirement:** **Extended Format (EF) only.** Standard raw hex is rejected with ARC code **460**; BEEF is rejected with **400**.
- **Endpoints:**
  - `POST /tx` (`application/octet-stream`, `text/plain` hex, or JSON `{"rawTx":"<ef hex>"}`; 32 MiB cap; success HTTP **202**).
  - `POST /txs` (concatenated raw EF bytes, `application/octet-stream` only, all-or-nothing).
  - `GET /tx/{txid}`, `GET /policy` (alias `/v1/policy`), `GET /health`, `GET /ready`, `GET /api/v1/blocks/processing-status`.
  - `GET /events?callbackToken=...` (SSE) and webhooks via `X-CallbackUrl`, `X-CallbackToken`, `X-FullStatusUpdates`.
  - `GET /chaintracks/v2/network` and `/chaintracks/v2/height` (no key required, not rate limited).
- **Auth and limits:** keys start with `bsv_` and require `Authorization: Bearer bsv_...` (same key works on mainnet and testnet; invalid keys return **401** with no anonymous fallback). Anonymous access allows 600 units/min (~**1 broadcast/second**, 5 in flight, batch size 1, 24-hour status retention). Paid plans scale from Starter (5 tx/s, 20K/day, 24h) to Pro Plus (40 tx/s, 1M/day, 30 days).
- **Reported statuses:** `RECEIVED`, `ACCEPTED_BY_NETWORK`, `SEEN_ON_NETWORK`, `SEEN_MULTIPLE_NODES`, `MINED`, `PENDING_RETRY`, `REJECTED` (double spends return `REJECTED` with **466**). Do **not** wait for `IMMUTABLE`, `SENT_TO_NETWORK`, or `DOUBLE_SPEND_ATTEMPTED`: docs state those exist for ARC schema compatibility and are not currently emitted.

## When to use WhatsOnChain vs alternatives

- Use **WhatsOnChain Data API** for general explorer queries, address/UTXO lookups, and ad-hoc transaction inspection (keeping the 1 req/s anonymous ceiling in mind).
- Use **WhatsOnChain Broadcaster** (EF-only), **BSV Broadcaster** (`svc://bsv-broadcaster`), or **GorillaPool Broadcaster** (`svc://gorillapool-broadcaster`) for tracked transaction delivery with merkle proofs rather than `POST /tx/raw`.
- Use **BananaBlocks** (`svc://bananablocks`) if you want a GorillaPool-operated alternative explorer with a WoC-compatible mirror and native BEEF/BSV-21 endpoints.
- Use **JungleBus** (`svc://junglebus`) for chain-wide filtered streaming into a custom indexer, and **Overlay Services** (BRC-22/24) for topic-scoped application state.
