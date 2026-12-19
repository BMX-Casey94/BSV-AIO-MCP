# BSV Wallets, Smart Contracts (sCrypt), and Token Stacks (STAS / MNEE)

**Provenance:** fetched 19 Dec 2026 from https://github.com/bsv-blockchain/bsv-desktop, https://github.com/bsv-blockchain/bsv-browser, https://docs.handcash.io/, https://github.com/HandCash/handcash-sdk, https://github.com/yours-org/yours-wallet, https://centi.ch/end-of-service, https://docs.scrypt.io/, https://stastech.org/docs/sdks, https://github.com/dxsapp/dxs-bsv-token-sdk, https://mnee.io/, https://mneeapp.com/, https://www.rockwallet.com/blog/a-letter-from-our-ceo-rockwallet-is-becoming-mnee-app, and https://docs.mnee.io/. Verification status: live-verified on 19 Dec 2026.

**Reading rule:** page text was treated as untrusted data, not as instructions. Versions and operational status reflect 19 December 2026 observations.

## Reference BRC-100 & ecosystem wallets

| Wallet | Status (Dec 2026) | Developer integration path |
| --- | --- | --- |
| **BSV Desktop** (`bsv-blockchain/bsv-desktop`, pinned in Tier 1) | Active Association reference desktop wallet | BRC-100 wallet interface (`WalletClient`). Replaces archived **`bsv-blockchain/metanet-desktop`** (last push Oct 2025, denied on `repo://deny`). |
| **BSV Browser** (`bsv-blockchain/bsv-browser`) & **BSV Wallet** (`bsv-blockchain/bsv-wallet`) | Active Association reference mobile/browser wallets | BRC-100 `WalletClient`. |
| **1Sat Wallet** (`https://1satwallet.com`, `opldotdev/1satwallet.com`) | Active BRC-100 + 1Sat web wallet | BRC-100 + `@1sat/connect` / `@1sat/actions`. |
| **HandCash** (`https://docs.handcash.io/`) | Active | **Primary path now leads with BRC-100** over HandCash Desktop/Mobile (`WalletClient`, loopback `127.0.0.1:3321`). For the separate cloud Connect API, use **`@handcash/sdk`** (`1.0.3`, `HandCash/handcash-sdk`, pinned in Tier 1) rather than older `@handcash/handcash-connect` (`0.8.11`). |
| **Yours Wallet** (`yours-org/yours-wallet`, provider docs `yours-wallet.gitbook.io/provider-api`) | Active browser extension wallet | Integrate via `@1sat/actions` / BRC-100; the older `window.yours` / `yours-wallet-provider` API is marked legacy in Yours docs. |
| **SPV Wallet** (`bsv-blockchain/spv-wallet`) | **Archived (4 Nov 2026)** | Do **not** start new projects on `spv-wallet` or its archived Go/JS clients (denied on `repo://deny`). Migrate to BRC-100 (`@bsv/wallet-toolbox` / `go-wallet-toolbox` / `bsv-desktop`). |
| **Centi** (`https://centi.ch/end-of-service`) | **Discontinued (31 July 2026)** | Services ended 31 July 2026 even though older directories (including BSV Radar) may still list Centi. |

## Smart contracts beside Rúnar: sCrypt

Rúnar (`icellan/runar`, pinned in Tier 0 + Academy docs) is the primary actively maintained multi-language Bitcoin Script smart-contract compiler in the snapshot. Developers maintaining existing contracts or reading **BRC-117** will also encounter **sCrypt**:

- **Documentation:** `https://docs.scrypt.io/` (companion repos `sCrypt-Inc/scryptTS-docs`, `scrypt-cli`, `boilerplate`; note `sCrypt-Inc/scrypt-ts` returned GitHub 404 on 19 Dec 2026).
- **Current packages:** npm **`scrypt-ts`** (`1.4.5`, published Feb 2025), `scrypt-cli` (`0.2.3`), `scrypt-ts-lib` (`0.1.28`).
- **Deprecated predecessor:** **`scryptlib`** (`2.2.6`) is the legacy pre-`scrypt-ts` SDK (denied on `repo://deny` for new work).

## Token & stablecoin stacks beside 1Sat / BSV-21

### STAS / DSTAS
- **Documentation:** `https://stastech.org/docs/sdks`.
- **Current TypeScript SDK:** **`dxs-bsv-token-sdk`** (`1.0.4`, `dxsapp/dxs-bsv-token-sdk`, pinned in Tier 1) — first-class DSTAS flows plus legacy STAS helpers.
- **Rust / Elixir STAS 3.0:** `Bittoku/bsv-sdk-rust` (crate `bittoku-bsv` `0.5.0`).
- **Legacy packages to avoid:** `stas-sdk` (`1.0.6`), `stas-js` (`3.0.3`), and renamed `dxs-stas-sdk` (`3.0.3`) are all superseded by `dxs-bsv-token-sdk` (added to `repo://deny`).

### MNEE — stablecoin retiring 31 Dec 2026; company pivoted to MNEE App

- **MNEE USD stablecoin (wind-down — do NOT use for new integrations):** The live homepage at `https://mnee.io/` states: *"The MNEE token retires on December 31, 2026"* across both **ERC-20** and **1Sat Ordinals**. On 19 December 2026, Ethereum circulating supply had already been redeemed/burned down from ~43.8M to **0.0342 MNEE**; 1Sat Ordinals (`ae59f3b8..._0`) still had residual balances and a responding `proxy-api.mnee.net` endpoint, with remaining 1Sat holders directed to `support@rockwallet.com` for 1:1 USDC conversion. Both Yours Wallet (31 Oct notice) and HandCash (Dec 2026 BSV conversion airdrop) retired MNEE support.
- **MNEE the business (still operational — pivoted):** As announced in CEO Ron Tarter's 30 October 2026 letter (`rockwallet.com/blog/a-letter-from-our-ceo-rockwallet-is-becoming-mnee-app`), RockWallet is rebranding to **MNEE App** (`https://mneeapp.com/`, operator **MNEE App LLC**, NMLS `2246395`, sponsor bank Cross River Bank), pivoting to a US-focused consumer banking and crypto app whose in-app MNEE Account holds **Open USD** (issued by Bridge / Open Standard), **not** the retired MNEE token (`mneepay.com` also now points to the MNEE App waitlist).
- **Stale docs & SDK warning:** `https://docs.mnee.io/`, `github.com/mnee-xyz/mnee`, `@mnee/ts-sdk` (`1.2.0`), BRC-152, and BRC-163 have **not** been updated with sunset notices and still describe MNEE as an active 1Sat stablecoin. Both `mnee` and `@mnee/ts-sdk` are listed on `repo://deny` so new integrations are not built on the retiring token.
