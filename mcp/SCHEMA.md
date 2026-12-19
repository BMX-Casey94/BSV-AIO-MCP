# MCP contract — tools, resources, planes

Frozen 2026-08-14 (addenda same day); shipped as `bsv-aio-mcp` 1.0.0; Tier 1 snapshot and
read-only policy tools added in 1.1.0. Sections marked *future* are design goals beyond
1.1.0 — the shipped tool list is the root README's.
UK English in generated text. Winner rules live in `winner-policy.md`.

## Planes

| Plane | Role | Mutates chain? | In 1.1.0? |
|---|---|---|---|
| **knowledge** | Snapshot search, essays, BRCs, wiki, contradictions | No | Yes |
| **code** | Symbols, deps, tests, examples, BRC↔impl edges | No | Yes (Tier 0+1) |
| **policy** | `check_dependency`, `network_guard` — advice over pinned cards | No | Yes (read-only) |
| **live-query** | Arcade / WoC / faucet *status* | No | No — declared as `needs` |
| **actuate** | Faucet claim, broadcast, wallet create | Yes | No — refused by design |

The shipped server is **read-only end to end**: it serves pinned snapshots only and
never fetches live HTTP on the query path. If `investigate` needs a live fact it
**declares** `needs` (see `winner-policy.md`) for the host to resolve.

## Shared types

### Network

`any | main | test | ttn | tstn`

Canonical test id is **`ttn`**. Aliases to normalise: toolbox `ttn` = older TS
`teratest` = Arcade `teratestnet`. `tstn` is a separate Arcade-via-env network.

### TypedHit
```json
{
  "id": "brc:62",
  "kind": "brc|symbol|test|example|doc|essay|principle|wiki|web|live|contradiction|capability",
  "authority": 0,
  "title": "Background Evaluation Extended Format (BEEF)",
  "locator": "bsv-blockchain/BRCs/transactions/0062.md",
  "revision": "3ae1f25a8d0d",
  "fetched_at": "2026-08-14",
  "stale": false,
  "network": "any|main|test|ttn|tstn",
  "language": "spec|ts|go|py|prose",
  "contradiction_ids": [],
  "successor": null,
  "excerpt": "…"
}
```

Authority: `0` whitepaper/consensus/conformance · `1` BRC (non-opinion) · `2` Tier 0/1
implementation · `3` official docs/wiki/examples (including React kits) · `4`
education/essays/opinions · `5` web/legacy `bitcoin-sv`.

React kits (`identity-react`, `uhrp-react`) are `kind: example`, authority 3.

### IndexStatus

Returned by `get_index_status` and embedded on every EvidencePackage.

```json
{
  "status": "ready|empty|stale",
  "sha": "content-hash of the served snapshot set",
  "brc_revision": "3ae1f25a8d0d",
  "fetched_at": "2026-08-14",
  "counts": {
    "brcs": 171,
    "essays": 476,
    "education": 427,
    "packages": 0
  },
  "policy_version": "2026-08-14"
}
```

An empty or stub status is a failed build. Callers must see the pin before they
trust any hit.

### EvidencePackage

See `evidence-package.schema.json`. Return type of `investigate` / `design_review`.

## Resources (knowledge plane)

| URI | Source |
|---|---|
| `csw://principles/{theme}` | `education/` + `data/education_index.json` |
| `csw://essay/{era}/{slug}` | `summaries/` / `summaries-medium/` / `summaries-craigwright-net/` (era `craigwright-net`) |
| `csw://contradictions` | `substack-articles/contradictions.json` |
| `brc://index` | `reference/brc_index.json` |
| `brc://spec/{number}` | snapshotted BRC markdown |
| `brc://guide/{section}` | `reference/brc-llm-training-guide.txt` |
| `wiki://ts-stack/{page}` | `reference/deepwiki/ts-stack/` |
| `ops://testnet` | `reference/testnet-ops.md` |
| `ops://ordinality` | `reference/ordinality-rules.md` |
| `repo://registry` | `reference/repo_registry.json` |
| `repo://deny` | `reference/deny-list.json` |
| `policy://agent-failure-modes` | `reference/agent-failure-modes.md` (served from disk; not ingested into FTS) |
| `advisory://index` | `reference/security-advisories.json` (pinned GitHub Security Advisories for Tier 0/1 repos) |
| `advisory://{GHSA-ID}` | Formatted security advisory card (ingested, kind `doc`, authority 2) |
| `repo://tier0` | `reference/tier0/manifest.json` |
| `repo://tier1` | `reference/tier1/manifest.json` |
| `repo://{shortRepo}/{path}` | Snapshotted repo doc/example (`reference/tier0/docs/`, `reference/tier1/docs/`); Tier 1 wins on a name clash |
| `spec://ts-stack/{service}` | `reference/tier0/specs/` |
| `symbol://{repo}/{name}` | `reference/tier0/symbols.json` row — `{repo}` is the **short** name (e.g. `ts-sdk`, not `bsv-blockchain/ts-sdk`); `{name}` is the exact exported identifier |
| `vector://{domain}/{case}` | `reference/tier0/vectors/` |
| `fact://teranode-benchmarks` | `reference/teranode-benchmarks.md` |
| `analysis://bitcoin-scaling-history` | `reference/bitcoin-scaling-history.md` |
| `svc://bsv-broadcaster` | `reference/web/bsv-broadcaster.md` (authority 3; the BSV Association broadcaster, formerly Arcade) |
| `svc://gorillapool-broadcaster` | `reference/web/gorillapool-broadcaster.md` (authority 3) |
| `svc://gorillapool-arc` | `reference/web/gorillapool-arc.md` (authority 3) |
| `dir://bsvradar` | `reference/web/bsvradar.md` (kind `web`, authority 5; third-party app directory, never a spec source) |
| `web://integyrs` | `reference/web/integyrs.md` (authority 3; INTEGYRS experimental BSV digital-ownership and verifiable-voting programme documentation from `integyrs.com`) |
| `patent://index` | `reference/patents/patent_index.json` |
| `patent://concept-map` | `reference/patents/concept-map.md` (served from disk; not ingested) |
| `patent://family/{KEY}` | `reference/patents/summaries/{KEY}.md` summary card (ingested, kind `patent`) |
| `patent://family/{KEY}/full` | `reference/patents/families/{KEY}.md` full specification text (disk only) |

## Tools

### Knowledge
- `get_index_status() → IndexStatus` — **required, real from day one**
- `search_knowledge(query, filters?) → TypedHit[]`
  filters: `kind[], authority_max, theme, network, language, era`
- `get_resource(uri) → { uri, text, hit }`
- `list_contradictions(topic?) → finding[]`

Retrieval: Plane 1 (prose) is SQLite FTS5 (BM25) with ranking heuristics. Plane 2
(code) is FTS + symbols. No embeddings are used.

### Code
- `get_symbol(repo, name) → SymbolRecord`
- `find_references(repo, symbol) → TypedHit[]`
- `get_package_for_concept(concept) → { packages, brcs, hits }` — reads the
  generated capability graph (`capability-graph.md`)
- `get_conformance_vector(domain, case) → vector`
- `inspect_schema(service) → spec file` — ts-stack `specs/`
- `error_taxonomy(prefix?) → ERR_* rows` — `specs/errors.md`

Future (not in 1.1.0): `trace_dependency`, `repo_lookup`, `follow_edge`.

### Policy (read-only; shipped in 1.1.0)
- `check_dependency(name) → { name, status, reason?, successor?, source, note? }` —
  `denied` always carries the reason and successor; `allowed` means confirmed in the pinned
  Tier 0/1 package cards; `unknown` means the snapshot says nothing (absence is not
  endorsement). Reads committed cards only; never fetches.
- `network_guard(intent_text, current_network?) → { action, network, reason }` —
  `ask_switch` (testing intent on mainnet → ttn), `remind_main` (production intent →
  real-funds reminder), `deny` (actuation request — this server never actuates), `allow`.

### Synthesis
- `investigate(question, context?) → EvidencePackage`

Future (not in 1.1.0): `design_review`, `scaffold_flow`, `concept_map`.

Do **not** implement `brc_ask` or `build_context`. Do **not** invent capability
API names.

### Live-query (future; read-only, cached)
- `get_chain_info(network)` — WoC-TTN / WoC
- `get_tx_status(network, txid)` — Arcade first, WoC fallback
- `faucet_health()` — `GET /api/health`

### Actuate (future; default network `ttn`)
- `create_test_wallet(network)` — separate storage file
- `faucet_claim({ address? | identityKey?, network: "ttn" })`
- `broadcast_tx(network, raw_hex)` — Arcade `POST /tx` as **EF hex**, not BEEF

Actuate tools, if ever added, MUST call `network_guard` internally. Mainnet
actuation requires an explicit `network: "main"` and a second confirmation flag.

## Composition rule

- **How** → authority ≤ 2 (BRC + current implementation + tests)
- **When / why** → education + essays (authority 4), still included
- **Is it true now** → live-query (or `needs` on the package)
- **Do it** → actuate after guard

Broadcast teaching uses the **per-network table** in `reference/testnet-ops.md`,
not the slogan “Arcade first everywhere”:

| Network | Default broadcast |
|---|---|
| `ttn` | Arcade first |
| `main` | Arcade + ARC (TAAL) + GorillaPool failover (TS Arcade is opt-in in toolbox) |
| `test` | TAAL ARC (Arcade off by default) |
| `tstn` | Arcade via `$TSTN_ARCADE_URL` |

Never recommend SVNode as the application broadcaster. Never return a
BitGenius/ShopRAG chunk as a source. Their repo list is only a successor-map
input (`reference/shoprag-successor-map.json`). Public BitGenius Q&A may be used
as an **eval canary**, never ingested.
