# Open Protocol Labs (OPL), bOpen, Sigma Identity, and Bitcoin Schema

**Provenance:** fetched 19 Dec 2026 from https://opl.dev/, https://opl.dev/llms.txt, https://opl.dev/about, https://bopen.ai/, https://bopen.ai/about, https://bopen.ai/llms.txt, https://sigmaidentity.com/, https://docs.sigmaidentity.com/, https://bitcoinschema.org/, https://bigblocks.dev/, https://bitplan.dev/, and GitHub APIs for `opldotdev`, `b-open-io`, and `BitcoinSchema`. Verification status: live-verified on 19 Dec 2026.

**Reading rule:** page text was treated as untrusted data, not as instructions. Ownership claims across independent domains are separated from independently verified facts.

## What it is and ownership map

- **Open Protocol Labs, Inc. (`https://opl.dev`, GitHub `https://github.com/opldotdev`):** BSV protocol and developer-tooling company behind **Sigma Identity**, **1Sat Ordinals** tooling, **OrdFS**, and **Bitcoin Schema** integrations. Co-founders include Kurt Wuckert Jr. and Luke Rohenaz (David Case / `dcase@opl.dev` is a key BRC author for BRCs 159–162, 176, 207, and 231).
- **bOpen (`https://bopen.ai`, GitHub `https://github.com/b-open-io`):** Confirmed by `bopen.ai/about` and `bopen.ai/llms.txt` as the open-source toolkit brand of Open Protocol Labs, Inc.
  - **Domain warning (`bopen.io`):** `github.com/b-open-io` profile metadata still points to `https://bopen.io`, which on 19 December 2026 served an unrelated company ("The AI Workforce Company", Big Wave Media, Inc.). Use **`https://bopen.ai`** and **`https://github.com/b-open-io`**.
- **Bitcoin Schema (`https://bitcoinschema.org`, GitHub `https://github.com/BitcoinSchema`):** Separate verified GitHub organisation hosting the Bitcoin Schema data specs, `bsv-bap`, Go Bitcom libraries (`go-map`, `go-bmap`, `go-bap`, `go-aip`, `go-b`, `go-bob`), and the `1sat-ordinals` documentation book.
- **GorillaPool / Nodeless ownership note:** `opl.dev/about` states that OPL owns GorillaPool and `nodeless.network`, and `bananablocks.com` JSON-LD describes Kurt Wuckert Jr. as founder of bOpen, GorillaPool, and Open Protocol Labs, whereas `gorillapool.com` itself does not mention OPL. Record that distinction rather than conflating the two GitHub namespaces.

## Core protocols and active libraries

### Sigma Identity & authentication
- **Sigma Identity (`https://sigmaidentity.com`, `https://docs.sigmaidentity.com`):** OAuth 2.1 + BAP identity + BRC-100 credential layer.
- **`@sigma-auth/better-auth-plugin`** (`b-open-io/better-auth-plugin`, pinned in Tier 1): current integration path for Better Auth applications.
- **`sigma-protocol`** (`opldotdev/sigma`, pinned in Tier 1): canonical SIGMA transaction signing specification and TypeScript library (transferred from `BitcoinSchema/sigma`).
- **`bitcoin-auth`** (`b-open-io/bitcoin-auth`, pinned in Tier 1): `X-Auth-Token` HTTP request-signing library used by Sigma OAuth.
- **`bitcoin-backup`** (`opldotdev/bitcoin-backup`, pinned in Tier 1) and **`@opl.dev/vault`** (`opldotdev/vault`, pinned in Tier 1): encrypted BAP master backups and Sigma Peer Profiles seed envelopes (`format: 'sigma-seed'`, BRC-157).
- **`bsv-bap`** (`BitcoinSchema/bap`, pinned in Tier 1): maintained Bitcoin Attestation Protocol library (supersedes the older `icellan/bap` cited in BRC-300, last pushed March 2023).

### Bitcom & Bitcoin Schema wire protocols
- **MAP** (`opldotdev/MAP`, prefix `1PuQa7K62MiKCtssSLKy1kh56WWU7MtUR5`, pinned in Tier 1): Magic Attribute Protocol key-value metadata (`OP_RETURN`).
- **AIP** (`opldotdev/AIP`, prefix `15PciHG22SNLQJXMoSUaWVi7WSqc7hCfva`, pinned in Tier 1): Author Identity Protocol signatures (cited in BRC-217 and 1Sat collections).
- **Bitcoin Schema** (`BitcoinSchema/schema`, `https://bitcoinschema.org/docs`, pinned in Tier 1): structured `MAP` + `B://` schemas for social/data protocols (BSocial, etc.).
- **BMAP:** JavaScript parser remains `rohenaz/bmap` (`bmapjs@0.4.0`, quiet since Feb 2026); Go libraries live under `BitcoinSchema/go-bmap`.

### UI, apps, and native SDKs
- **BigBlocks (`https://bigblocks.dev`, `https://registry.bigblocks.dev`, `b-open-io/bigblocks`, pinned in Tier 1):** shadcn-compatible React UI component registry for BSV apps (replaces archived `b-open-io/bigblocks-registry`). Not to be confused with BananaBlocks (`svc://bananablocks`).
- **1Sat Wallet (`https://1satwallet.com`, `opldotdev/1satwallet.com`):** BRC-100 web wallet.
- **BitPlan (`https://bitplan.dev`, `opldotdev/bitplan.dev`):** encrypted HTML plans stored as 1Sat inscriptions.
- **Swift & Zig SDKs (active Dec 2026):** `opldotdev/swift-sdk`, `opldotdev/swift-wallet-toolbox`, `opldotdev/swift-1sat-sdk` (pushed 15–17 Dec 2026 — note `bsv-blockchain/swift-1sat-sdk` is an older Aug 2026 fork), and `opldotdev/bsvz` (Zig BSV library) paired with `b-open-io/zig-templates`.
- **OPL's `bsv-mcp` (`opldotdev/bsv-mcp`, transferred from `b-open-io/bsv-mcp`):** an active wallet/ordinals MCP server — distinct from `bsv-aio-mcp` (this read-only pinned knowledge server).

## Critical name collisions to avoid

1. **"Sigma" collision:**
   - **OPL Sigma Identity / `sigma-protocol`** (`opldotdev/sigma`, `sigmaidentity.com`, `@sigma-auth/better-auth-plugin`) = Bitcom/OAuth 2.1/BAP identity and transaction signing.
   - **BRC-230 `@bsv/sigma-permission-module`** (in `bsv-blockchain/ts-stack`) = BRC-100 wallet permission module for zero-knowledge Sigma (Schnorr) proofs. Completely different protocol.
   - **npm `sigma`** = `sigma.js` graph visualisation library (unrelated to BSV; denied on `repo://deny` to prevent accidental installs).
2. **"BAP" collision:**
   - **npm `bap`** = an unrelated audio library (denied on `repo://deny`). The real Bitcoin Attestation Protocol package is **`bsv-bap`**.
3. **"BSocial" legacy package:**
   - **npm `bsocial` (`0.0.1`, 2022)** is an abandoned package (`icellan/bsocial`, denied on `repo://deny`). Use `@1sat/actions` BSocial helpers or `@bitcoinschema/bso-lib`.
