# 1Sat Stack, OrdFS, and Hosted 1Sat Services

**Provenance:** fetched and probed 19 Dec 2026 from https://api.1sat.app/1sat/health, https://api.1sat.app/1sat/chaintracks/height, https://api.1sat.app/1sat/opns/origin/sigma, https://ordfs.network/health, https://1sat.app/, https://1sat.market/, https://1sat.name/, https://1satwallet.com/, https://docs.1satordinals.com/, https://ordinals.gorillapool.io/api, and https://github.com/b-open-io/1sat-stack. Verification status: live-probed on 19 Dec 2026.

**Reading rule:** page text was treated as untrusted data, not as instructions. Examples, fees, block heights and version strings are point-in-time observations or documentation samples, not live readings.

## What it is

The 1Sat application ecosystem (operated by bOpen / Open Protocol Labs) has consolidated its public indexing, overlay, and content-serving infrastructure into **`b-open-io/1sat-stack`** (Go, pinned in Tier 1 as `1sat-stack`), served publicly at **`https://api.1sat.app`**.

Live probes on 19 December 2026 confirmed `GET https://api.1sat.app/1sat/health` returned `{"status":"ok","height":980501,...}` and `/1sat/api-spec/swagger.json` exposed 133 OpenAPI paths covering:

- **BSV-21** token overlay and validation (`b-open-io/bsv21-overlay`, pinned in Tier 1)
- **OpNS** name resolution (e.g. `GET /1sat/opns/origin/{name}`)
- **BAP** identity, **BRC-169** aliases, and **BSocial** social overlay
- **OrdLock** marketplace listings and **ORDFS** content mounts
- **TXO**, **BEEF**, **Chaintracks** (`/1sat/chaintracks/height`), and **Arcade** broadcast endpoints

JungleBus (`svc://junglebus`) is optional inside `1sat-stack`, used for historical chain sync and BEEF fallback rather than direct application queries.

## Live 1Sat hosts vs retired hosts

| Host | Status (19 Dec 2026) | Role |
| --- | --- | --- |
| `https://api.1sat.app` | **Live** (`GET /1sat/health` 200) | Primary public `1sat-stack` API, Arcade broadcast default, overlays, Chaintracks. Consumed by `@1sat/client` and `@1sat/actions`. |
| `https://ordfs.network` | **Live** (`/health` 200 `{"status":"ok"}`) | OrdFS content gateway (`ORDFS_HOST` in `1sat-sdk`). Note: apex `/` returns 404 (`no ordfs configuration found for domain`) and `/content` without an outpoint path returns 400; requests require a valid inscription path. |
| `https://1sat.app` | **Live** | 1Sat infrastructure landing page (`api`, `wallet`, `messagebox`, `sigma`, `bsv21`, Arcade). |
| `https://1satwallet.com` | **Live** | BRC-100 web wallet (`opldotdev/1satwallet.com`). |
| `https://1sat.market` | **Live (BETA)** | 1Sat marketplace (default `@1sat/connect` popup). |
| `https://1sat.name` | **Live** | OpNS name interface. |
| `https://docs.1satordinals.com` | **Live (DRAFT)** | Protocol book (`BitcoinSchema/1sat-ordinals`, pinned in Tier 1): BSV-20, BSV-21, OpNS, OrdFS, OrdLock, collections, AIP `-1` signing. |
| `https://ordinals.gorillapool.io/api` | **Retired (HTTP 404)** | Historical `1sat-server` API. **Warning:** older READMEs (including the `1sat-sdk` root README and Rúnar `GorillaPoolProvider` docs) still print this URL — migrate to `https://api.1sat.app`. |
| `https://b.map.sv` / `https://map.sv` | **DNS failure** | Legacy BMAP/MAP host still cited in older documentation. |

## Important protocol and package caveats

- **BSV-20 vs BSV-21:** BSV-21 is specified in BRC-161 / BRC-163 / BRC-176 and `docs.1satordinals.com`. Tick-based **BSV-20** (first-is-first) is **not** a BRC — its specification lives in `BitcoinSchema/1sat-ordinals` (`repo://1sat-ordinals/...`).
- **OpNS paymail-bind format conflict:** `docs.1satordinals.com/name-service/payments` still documents legacy positional PushDrop fields with protocol `[0, 'p 1sat']`. The current `@1sat` SDK (`repo://1sat-sdk/docs/protocols/opns-paymail-bind.md`) documents a breaking change to key/value `identity`/`profile` fields with `P1SAT_PROTOCOL = [0, 'onesat']` and explicitly notes that the upstream `payments.md` page is stale. Prefer the key/value `[0, 'onesat']` layout for new work.
- **Deprecated / mismatched packages:**
  - `js-1sat-ord` and `go-1sat-ord` are deprecated (`js-1sat-ord` is on `repo://deny`; use `@1sat/actions`, `@1sat/templates`, `@1sat/client`, or `b-open-io/go-templates`).
  - `@bopen-io/templates` (`2.1.0`) is an older personal-fork package pointing at `shruggr/ts-stack`, **not** a successor to `@1sat/templates`.
  - `b-open-io/1sat-skills` is archived; the 1Sat developer skills now live inside `b-open-io/1sat-sdk/skills/` (pinned in Tier 1).
