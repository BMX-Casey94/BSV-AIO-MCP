# bb — BananaBlocks CLI

`bb` is a command-line client for the [BananaBlocks](https://bananablocks.com)
BSV explorer API: block/transaction/address/token queries, local SPV proof
verification (BEEF and TSC), transaction broadcast, live event streaming over
WebSocket, and **x402 pay-to-upgrade** — buying API rate-limit tiers with an
on-chain BSV payment, straight from the terminal.

`--host` selects which BananaBlocks deployment to talk to (e.g. a testnet
node or a self-hosted instance). Commands use BananaBlocks' native
`/api/v1/...` routes, and `bb broadcast` uses its WhatsonChain-compatible
mount (`/api/v1/bsv/<chain>/tx/broadcast`), so `bb` does not work against
WhatsonChain itself or other WoC-compatible providers. `bb get <path>` can
fetch any `/api/v1/...` path on the host.

## Install

```sh
go install github.com/b-open-io/bananablocks-cli/cmd/bb@latest   # installs as "bb"
```

Or build from source:

```sh
make build     # → bin/bb
make install   # → $GOBIN, versioned via ldflags
```

## Configuration

| Flag        | Env          | Default                    |
|-------------|--------------|----------------------------|
| `--host`    | `BB_HOST`    | `https://bananablocks.com` |
| `--api-key` | `BB_API_KEY` | (anonymous)                |
| `--timeout` |              | `30s`                      |
| `--chain`   |              | `main`                     |

`--chain` is not inferred from `--host`. For a testnet node (e.g.
`--host https://test.bananablocks.com`) pass `--chain test`; otherwise
broadcasts use the deprecated `bsv/main` alias and `--verify` checks testnet
proofs against the mainnet header service, which reports them UNVERIFIED or
even INVALID. `bb` warns on stderr when the host name starts with `test.` and
`--chain` is `main`.

## Commands

### Query

```sh
bb block tip                       # chain tip
bb block tip --protocols           # protocol counts in the tip block
bb block 800000                    # block by height or hash
bb block 800000 --protocols        # protocol counts in the block
bb blocks --limit 10               # recent blocks (max 100)
bb blocks --from 800000            # page backwards from a height
bb tx <txid>                       # transaction JSON
bb tx <txid> --hex                 # raw hex
bb tx <txid> --bin -o tx.bin       # raw bytes (cheapest for very large txs)
bb address <addr>                  # address summary
bb address <addr> --utxos          # confirmed unspent outputs
bb address <addr> --utxos --cursor <c>        # deep paging (--page reaches 1000)
bb address <addr> --utxos-beef -o coins.beef  # a page of UTXOs as one BEEF with proofs
bb address <addr> --txs --from-height 800000  # confirmed history, oldest first
bb address <addr> --balance        # confirmed balance only
bb address <addr> --tokens         # BSV-21 token balances (top 1,000; warns if truncated)
bb address <addr> --csv -o h.csv   # 100 most recent txs as CSV
bb tokens --limit 50 --page 1      # token list (limit 1-100)
bb token <tokenId>                 # detail (amounts are strings, smallest unit)
bb token <tokenId> --holders       # token holders (--page, --limit)
bb token <tokenId> --funding       # fee address and funding status
bb token <tokenId> --icon          # download the icon
bb stats network --window 24h      # network stats (also: summary, richlist,
                                   # mempool, protocols, price, rates)
bb stats protocols --days 30       # --days: network, protocols, price
bb stats richlist --page 1 --limit 100
bb status                          # node indexing / data-freshness status
bb health                          # server health check
bb get "blocks?limit=5"            # any API path, pretty-printed
```

### SPV verification

`--verify` recomputes merkle roots **locally** and, by default, confirms them
against an **independent block-headers service** (a proof-of-work-validated
chain, chosen per `--chain` (not per `--host`: pass `--chain test` for testnet
hosts); override with `--headers-url`). This means a
matching proof genuinely belongs to the honest chain — a malicious indexer
can't pass a fabricated proof by also serving a matching header. Pass
`--no-headers` to fall back to cross-checking against the serving API's own
blocks, which is weaker (it re-trusts that server) and clearly labelled as
such in the output.

```sh
bb tx <txid> --proof               # TSC merkle proof
bb tx <txid> --proof --verify      # verify the TSC path against an independent header
bb tx <txid> --beef -o tx.beef     # BEEF (BRC-62) to a file
bb tx <txid> --verify              # fetch BEEF, verify every BUMP in it
bb tx <txid> --verify --no-headers # weaker: cross-check against the serving API only
```

### Broadcast

```sh
bb broadcast 01000000...           # hex string
bb broadcast tx.hex                # file (hex or binary)
cat tx.hex | bb broadcast -        # stdin
bb broadcast tx1.hex tx2.hex       # batch via the multi endpoint
```

Several transactions are sent in order, split into batches the server admits
for your caller (anonymous callers get small batches); `bb` waits out the
broadcast rate limit between them. The command exits non-zero unless every
transaction is `accepted` — a pending status such as `QUEUED` is printed but
not counted as accepted. If a batch fails upstream (502/503), some of it may
already be on the network: resubmit the same hex rather than rebuilding.

### Live events

```sh
bb watch                           # new blocks (default channel)
bb watch blocks mempool            # multiple channels
bb watch lock:address:<addr>       # txs paying to an address (spend:address:<addr> for spends)
bb watch tx:<txid>                 # updates for one transaction
```

One JSON event per line; reconnects automatically. Channels are `blocks`,
`mempool`, `lock:address:<addr>`, `spend:address:<addr>`,
`lock:scripthash:<hash>`, `spend:scripthash:<hash>` and `tx:<txid>` (hashes
and txids in 64 lowercase hex); a channel name the server rejects ends the
command, and at most 100 distinct channels can be watched at once.

### On-chain content

```sh
bb media <txid>:<vout>                       # unified media endpoint
bb media <txid>:<vout> --kind inscription    # or nft, bfile
bb media <txid>:<vout> --stdout | jq .       # stream to stdout
bb media <txid> --kind bfile                 # first B:// file (bare b://<txid>)
```

### Writing to files (`-o`)

`-o FILE` replaces the file atomically (a failed download never leaves a
half-written file) and keeps an existing file's permissions. `-o -`, or any
path that is stdout (`/dev/stdout`, a symlink to it), writes to stdout, so
`>>` redirects keep appending; `/dev/fd/N` writes through that descriptor; a
FIFO or device is written in place. A destination that is stderr is refused,
since bb's messages go there. Default download names (`bb media`,
`bb token --icon`) never follow an existing symlink.

### API key & x402 pay-to-upgrade

```sh
bb key usage                       # tier, rate limit, today's usage
bb key upgrade --dry-run           # fetch the 402 challenge, don't pay
bb key upgrade --tier pro          # buy a tier upgrade on-chain
bb key upgrade                     # resume a saved pending payment (never pays twice)
```

`bb key upgrade` implements the x402 (BRC-120-style, scheme `bsv-tx-v1`)
payment flow:

1. The server answers with a **402 challenge**: a price in satoshis and a
   per-challenge P2PKH payment address, expiring after a short TTL.
2. `bb` builds and signs a transaction paying that address from your funding
   key's UTXOs (change returns to your address).
3. The signed transaction is submitted back as an `X402-Proof` header. **The
   server broadcasts it** — `bb` never does, so nothing leaves your wallet if
   the upgrade is rejected.

Payment is always mainnet BSV, even when `--host` is a testnet node: tiers are
account-wide, and the server never credits a testnet payment (the payee script
is the same on both chains, so this mistake is easy to make). The funding key's
mainnet address must hold the coins. Against a testnet host (`--chain` other
than `main`, or a host named `test.*`), `bb` reads the funding UTXOs from a
mainnet host — `https://bananablocks.com`, or the one `--funding-host` names —
and still submits the proof to `--host`.

The funding key is a WIF private key. Prefer `--wif-file`, which keeps the key
out of shell history and process environments:

```sh
printf '%s\n' '<funding-wif>' > ~/.config/bb/funding.wif
chmod 600 ~/.config/bb/funding.wif
BB_API_KEY=bb_live_... bb key upgrade --tier pro --wif-file ~/.config/bb/funding.wif --yes
```

`--wif` and the `BB_WIF` environment variable also work for ephemeral or test
use, but are less safe: shells, inherited environments, logs, and scrollback
can expose the value. When more than one source is set, `--wif-file` wins,
then `--wif`, then `BB_WIF`.

You'll be shown the price, payee, and funding address and asked to confirm
before anything is signed (skip with `--yes`).

#### Pending payments and resuming

The server can answer the proof with **202 Accepted** and a `Retry-After`
header: it broadcast your payment, but the network has not accepted it yet.
A 202 grants nothing, and the challenge stays open. `bb` waits `Retry-After`
seconds (10 if the header is missing or unreadable, clamped to 1–60) and
resubmits the **same** proof until the server answers 200, printing one line
per pending answer to stderr:

```
payment 3f2a… not settled yet (payment broadcast but not yet accepted by the network; resubmit the same proof); resubmitting the same proof in 10s
```

`bb` treats a 429, a 5xx (a node draining or restarting behind the load
balancer, say) and a submit that fails in transit (the connection drops or
`--timeout` fires) the same way: it waits (`Retry-After` when sent, else 10
seconds) and resubmits the same proof.

`--wait` (default `10m`) caps how long `bb` keeps doing that. It is separate
from `--timeout`, which bounds each request. Ctrl-C stops the wait at once.

Before the first submit, `bb` saves the proof to
`<user config dir>/bb/pending-upgrades.json` (mode 0600; `~/.config/bb/` on
Linux, `~/Library/Application Support/bb/` on macOS), keyed by a fingerprint of
the host and API key (the key itself is not written; the host's case, a
default port, a trailing slash and whitespace around the key do not change it)
and the challenge id.
**If the wait runs out, the run is interrupted, or the connection drops, your
payment is saved: rerun `bb key upgrade` and it resubmits the saved proof
instead of building a new payment. Do not pay again.** Resuming works even
after the challenge's `expires_at`, when the server has already moved on to a
new challenge id; a second payment for the same challenge is not credited.
`bb` also resumes, rather than pays, whenever the server hands out a challenge
id that already has a saved proof, even one saved under another spelling of
the host or key.
While a saved proof is unsettled, the rate-limit offer below does not pay
either; it points you at `bb key upgrade`. Only one paying run per store may
be active at a time; a second one exits at once.

`bb` removes the saved entry when the upgrade settles, and when the server
answers 404 `challenge not found`. A 422 (rejected by broadcast) is
resubmitted up to three times and then kept saved for a rerun, since it is not
always final; so is a 409 "key is already on a tier at or above this
challenge", which a later resubmit can reconcile. When the server says the
proof can never settle (409 payment request closed / payment already refused,
400/402, a 410 "challenge is not a mainnet payment request" (it never
settles), or a 410 "challenge expired" once the day after the challenge's
expiry has passed — an earlier expired-410 keeps the proof, since a
late-accepted payment still settles),
`bb` stops resubmitting it and
marks it **closed**: it no longer blocks new upgrades, but its challenge stays
recorded as paid until a week after the challenge expires, so if the server re-serves that same open
challenge `bb` refuses to pay it again (only one payment ever settles a
challenge). Check the payment transaction's status before you reuse its
inputs. Any other 404, such as a bare `404 page not found` from
a server where the upgrade route is not enabled, keeps the entry, and a proof
is never carried across a redirect.
If the server says **challenge already consumed** or **payment txid already
used**, an earlier submit most likely settled and
its response was lost: `bb` reads the key's tier from `/api/v1/key/usage` and
reports success when the key is at or above the purchased tier and the proof
was last submitted less than an hour earlier. Below that tier within the hour,
it keeps the entry and asks you to rerun, since a new tier can take a minute to
show on every server.
A submit answered **challenge already consumed** settled nothing, so it does
not count as a submit and rerunning does not restart that hour.
An entry last submitted longer ago can never settle again, so `bb` removes it
and exits non-zero whatever the tier: below it (say the tier has since lapsed)
the payment is gone, and at or above it the payment settled long ago, so it is
not reported as this run's upgrade. Either way this run buys nothing, and the
next `bb key upgrade` buys a fresh upgrade or renewal.

`bb` also advertises `X-Payment-Accept: x402` on every request made with an
API key, so when a keyed command gets **rate-limited** the server answers with
a payable 402 challenge instead of a bare 429 (or a plain 429 when no higher
tier can be bought). Without an API key the server's 402 would carry no
challenge, only a hint to create a key, and there would be nothing to pay, so
anonymous requests do not advertise x402 and keep the plain 429 (which
`bb broadcast` waits out between batches). `bb` prints the upgrade terms and either
points you at `bb key upgrade` or — when running interactively with a
funding key already available — offers to pay the challenge on the spot:

```
Error: HTTP 402: rate limit exceeded
This API key can be upgraded on-chain (x402):
  tier:    pro (30 days)
  price:   5000000 sats
  pay to:  1...
  from:    1...
Pay 5000000 sats now to upgrade to "pro"? [y/N]:
```

Prices are set by the server and quoted per challenge — bb always shows the
live price and confirms before signing.

Scripts are unaffected: without a TTY it prints the `bb key upgrade` hint and
exits non-zero as before. The inline offer only pays from a key set explicitly
for that command (`--wif-file` or `--wif`); an inherited `BB_WIF` prints the
hint instead, so an ambient funding key can't be spent from an unrelated
command that happens to hit a rate limit.

## Development

```sh
make build    # plain Go build, no codegen
make test     # unit tests (SPV vectors, x402 wire contract, payment builder)
make lint     # golangci-lint
```

## Security

`bb` handles a funding private key and verifies proofs locally. See
[SECURITY.md](SECURITY.md) for how keys and payments are handled and how to
report a vulnerability privately.

## License

MIT
