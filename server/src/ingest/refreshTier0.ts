import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { writeCapabilityGraph } from "./capabilityGraph.js";
import { scanExports, type ScannedSymbol } from "./exportScan.js";

/** A row of `reference/tier0/manifest.json`. `sha` and `package` stay null until refresh confirms them. */
export type Tier0RepoPin = {
  repo: string;
  sha: string | null;
  package: string | null;
  /** Confirmed workspace packages discovered under `packages/**` when `workspace_packages` is true. */
  packages?: string[];
  /** When true, discover non-private workspace packages under `packages/**` (monorepos like ts-stack, 1sat-sdk). */
  workspace_packages?: boolean;
  /** When true, snapshot `conformance/vectors/wallet/brc100/*.json` into `vectors/ts-stack-brc100/`. */
  conformance_vectors?: boolean;
  language: string;
  role: string;
  /** Live upstream state at pin time; "archived" repos are frozen but source-intact. */
  status?: string;
  /** Where development continues when the pinned repo is archived. */
  successor?: string;
};

export type BrcDateStamp = {
  added_at: string;
  updated_at: string;
};

export type RefreshTier0Options = {
  root: string;
  tier0Root: string;
  repos: Tier0RepoPin[];
  allowRefresh: boolean;
  fetch: typeof fetch;
  /** Label used in error messages so the Tier 1 run reads "Tier 1 refresh …". */
  label?: string;
  /** When true, resolve current GitHub HEAD for every non-archived repo instead of reusing `row.sha`. */
  resolveLatest?: boolean;
  /**
   * Optional per-BRC commit-date lookup (`added_at` / `updated_at`, UTC `YYYY-MM-DD`).
   * Defaults to a blobless bare `git log` pass when running with the real global `fetch`;
   * offline tests using a mocked `fetch` skip live git clones unless they supply this hook.
   */
  fetchBrcDates?: (repo: string, sha: string) => Map<number, BrcDateStamp>;
};

export type RefreshTier0Result = {
  repos: number;
  packages: string[];
  brcs: number;
  vectors: number;
  docs: number;
  examples: number;
};

type ManifestFile = {
  generated?: unknown;
  policy?: unknown;
  repos?: unknown;
};

type PackagesFile = {
  revision?: unknown;
  packages?: unknown;
};

const CODELOAD_ORIGIN = "https://codeload.github.com";
const GITHUB_API_ORIGIN = "https://api.github.com";
const DEFAULT_POLICY =
  "Query path reads committed cards only. Refresh fetches the GitHub tarball at the pinned SHA when BSV_AIO_ALLOW_REFRESH=1.";
const RETENTION_FLOOR = 0.8;
const RETENTION_APPLIES_FROM = 2;
/**
 * Only these manifest roles publish a package label; every other role keeps `package: null`.
 * Tier 0 uses sdk/wallet; Tier 1 adds service/library; "docs" pins the repository's markdown
 * documentation without leaking website-build manifests into `packages.json`.
 */
const PACKAGE_ROLES = new Set(["sdk", "wallet", "service", "library"]);
/** Symbols are scanned only for repos a consumer imports; servers and docs-only repos are not. */
const SYMBOL_ROLES = new Set(["sdk", "wallet", "library"]);
/** Repo documentation worth snapshotting: the README, `docs/**` markdown, and `examples/**` code. */
const DOCS_ROLES = new Set(["sdk", "wallet", "service", "library", "docs", "templates", "specs"]);
const DOCS_PER_REPO_CAP = 50;
const DOCS_REPO_CAP = 80;
const MONOREPO_DOCS_PER_REPO_CAP = 250;
const MONOREPO_PKG_READMES_CAP = 120;
const MONOREPO_SKILLS_CAP = 30;
const EXAMPLES_PER_REPO_CAP = 25;
const DOC_MAX_BYTES = 256 * 1024;
const EXAMPLE_MAX_BYTES = 64 * 1024;
const EXAMPLE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mts", ".cts", ".go", ".py", ".rs", ".md"]);
const BOILERPLATE_MD =
  /^(?:LICENSE|CHANGELOG|CONTRIBUTING|CODE_OF_CONDUCT|CLAUDE|AGENTS|SUMMARY|NOTICE|PATENTS)(?:\.mdx?)?$/i;
/** Nested READMEs inside test/fixture/example/src subtrees are noise that crowds out real package READMEs. */
const INTERNAL_PACKAGE_README =
  /(?:^|\/)(?:__tests__|__tests|test|tests|fixtures|examples?|docs|src|deploy|guides)\//i;
/** Directories skipped while discovering publishable workspace packages in a monorepo. */
const WORKSPACE_SKIP_DIRS = new Set([
  "node_modules",
  "dist",
  "out",
  "src",
  "test",
  "tests",
  "__tests__",
  "__tests",
  "fixtures",
  "examples",
  "example",
  "docs",
  "frontend",
  "test-app",
]);
/** Core packages prioritised first when deduplicating monorepo symbol names. */
const PRIORITY_WORKSPACE_PACKAGES = new Set([
  "@bsv/sdk",
  "@bsv/wallet-toolbox",
  "@bsv/wallet-toolbox-client",
  "@bsv/message-box-client",
  "@1sat/actions",
  "@1sat/wallet",
]);

/**
 * Upstream mislabels dropped from the mention edges. The go-sdk inscription example calls a
 * 1Sat ordinals inscription "BRC-43"; real BRC-43 is key-derivation security levels/protocol
 * IDs. Keeping the edge would attach go-sdk to a BRC it does not implement.
 */
const MENTION_SUPPRESSIONS: Record<string, ReadonlySet<number>> = {
  "go-sdk": new Set([43]),
};
const REPO_PATTERN = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;
const SHA_PATTERN = /^[0-9a-f]{7,40}$/;
/** The BRC body set only guards against collapse once a real corpus exists. */
const BRC_RETENTION_APPLIES_FROM = 50;
const VECTOR_RETENTION_APPLIES_FROM = 10;
/** A conformance vector is a small args/result pair; anything larger is reviewed by a human. */
const VECTOR_MAX_BYTES = 1024 * 1024;

/**
 * Offline Tier 0 refresh: downloads each pinned GitHub tree, reads the package label out of the
 * checkout's own manifest, scans public exports into `symbols.json`, copies the spec repo's
 * `specs/`, and rewrites the Tier 0 cards from the one `repos` run — all-or-nothing across the
 * cards. Never reachable from the query path — the server serves committed cards only.
 */
export async function refreshTier0(options: RefreshTier0Options): Promise<RefreshTier0Result> {
  const label = options.label ?? "Tier 0";
  if (options.allowRefresh !== true) {
    throw new Error(
      `${label} refresh is an explicit offline job: run it with BSV_AIO_ALLOW_REFRESH=1. The query path serves committed cards and never fetches.`,
    );
  }

  const pinned: Tier0RepoPin[] = [];
  const specSources: string[] = [];
  const brcSources: Array<{ checkout: string; sha: string; repo: string }> = [];
  const vectorSources: Array<{
    checkout: string;
    sha: string;
    repo: string;
    subdir?: string;
    domainPrefix?: string;
    rawEnvelope?: boolean;
  }> = [];
  const docSources: Array<{
    checkout: string;
    sha: string;
    repo: string;
    packageName: string;
    role: string;
    workspacePackages?: WorkspacePackage[];
  }> = [];
  const packages = new Set<string>();
  const symbols: ScannedSymbol[] = [];

  for (const row of options.repos) {
    const repo = assertRepo(row.repo, label);
    const shouldResolve =
      !row.sha || (options.resolveLatest === true && row.status !== "archived");
    const sha = shouldResolve
      ? await resolveHeadSha(repo, options.fetch, label)
      : assertSha(repo, row.sha!, label);
    const checkout = await downloadCheckout(options.root, repo, sha, options.fetch, label);
    const role = row.role.trim().toLowerCase();
    const publishes = PACKAGE_ROLES.has(role);
    const workspacePkgs = row.workspace_packages === true ? discoverWorkspacePackages(checkout) : [];
    const packageName =
      publishes && workspacePkgs.length === 0
        ? packageLabel(checkout, row.language, repo, label)
        : undefined;
    if (packageName) {
      packages.add(packageName);
    }
    for (const wp of workspacePkgs) {
      packages.add(wp.name);
    }
    // Scan symbols for imported single-package repos and for monorepos with confirmed workspace packages.
    if (workspacePkgs.length > 0 && row.language === "ts") {
      const ordered = [...workspacePkgs].sort((a, b) => {
        const aPrio = PRIORITY_WORKSPACE_PACKAGES.has(a.name) ? 0 : 1;
        const bPrio = PRIORITY_WORKSPACE_PACKAGES.has(b.name) ? 0 : 1;
        return aPrio - bPrio || a.name.localeCompare(b.name, "en-GB");
      });
      for (const wp of ordered) {
        for (const sym of scanExports(wp.dir, repo, "ts")) {
          symbols.push({
            ...sym,
            package: wp.name,
            locator: `${wp.relDir}/${sym.locator}`,
          });
        }
      }
    } else if (publishes && SYMBOL_ROLES.has(role) && (row.language === "ts" || row.language === "go")) {
      symbols.push(...scanExports(checkout, repo, row.language));
    }
    if (DOCS_ROLES.has(role)) {
      docSources.push({
        checkout,
        sha,
        repo,
        packageName: packageName ?? repo.split("/").pop() ?? repo,
        role,
        ...(workspacePkgs.length > 0 ? { workspacePackages: workspacePkgs } : {}),
      });
    }
    const specs = join(checkout, "specs");
    if (role === "specs" && existsSync(specs)) {
      specSources.push(specs);
    }
    if (role === "standards") {
      brcSources.push({ checkout, sha, repo });
    }
    if (role === "vectors") {
      vectorSources.push({ checkout, sha, repo });
    }
    if (
      row.conformance_vectors === true &&
      existsSync(join(checkout, "conformance", "vectors", "wallet", "brc100"))
    ) {
      vectorSources.push({
        checkout,
        sha,
        repo,
        subdir: "conformance/vectors/wallet/brc100",
        domainPrefix: "ts-stack-brc100",
        rawEnvelope: true,
      });
    }
    const pinnedRow: Tier0RepoPin = {
      ...row,
      repo,
      sha,
      package:
        workspacePkgs.length > 0
          ? null
          : publishes
            ? (packageName ?? row.package ?? null)
            : null,
      ...(workspacePkgs.length > 0
        ? { packages: workspacePkgs.map((wp) => wp.name).sort((a, b) => a.localeCompare(b, "en-GB")) }
        : {}),
    };
    pinned.push(pinnedRow);
  }

  const names = [...packages].sort((a, b) => a.localeCompare(b, "en-GB"));
  // Existing cards are read and validated before any card is written, so a corrupt card set fails
  // the run with nothing half-rewritten.
  const policy = readManifestPolicy(options.tier0Root, label);
  assertPackageIntegrity(options.tier0Root, names, label);
  // Plan the BRC-body and vector snapshots up front: a retention breach or unreadable checkout
  // throws here, while every committed card is still untouched.
  const brcDest = join(options.root, "reference", "brcs");
  const vectorDest = join(options.tier0Root, "vectors");
  const brcPlan = planBrcBodies(brcDest, brcSources, label);
  const vectorPlan = planVectors(vectorDest, vectorSources, label);
  const docsPlan = planRepoDocs(docSources);

  mkdirSync(options.tier0Root, { recursive: true });
  writeJsonFile(join(options.tier0Root, "packages.json"), {
    revision: pinRevision(pinned),
    packages: names,
  });
  writeJsonFile(join(options.tier0Root, "symbols.json"), {
    revision: pinRevision(pinned),
    symbols: uniqueSymbols(symbols),
  });
  writeJsonFile(join(options.tier0Root, "manifest.json"), {
    generated: new Date().toISOString().slice(0, 10),
    policy,
    repos: pinned,
  });
  for (const source of specSources) {
    replaceDirectory(source, join(options.tier0Root, "specs"));
  }
  const brcs = brcPlan ? writeBrcBodies(brcDest, brcPlan) : 0;
  if (brcPlan) {
    const brcDateLookup =
      options.fetchBrcDates ??
      (options.fetch === globalThis.fetch ? readBrcDatesFromGitHistory : undefined);
    writeBrcIndex(options.root, brcPlan, brcSources, label, brcDateLookup);
  }
  const vectors = vectorPlan ? writeVectors(vectorDest, vectorPlan) : 0;
  const docsResult = writeRepoDocs(join(options.tier0Root, "docs"), docsPlan);
  // The graph is derived from the mentions + cards just written. Only regenerate
  // when this job wrote the real committed tier (fixture tests use a temp dir).
  const productionTiers = [
    join(options.root, "reference", "tier0"),
    join(options.root, "reference", "tier1"),
  ];
  if (productionTiers.includes(options.tier0Root)) {
    writeCapabilityGraph(options.root);
  }

  return {
    repos: pinned.length,
    packages: names,
    brcs,
    vectors,
    docs: docsResult.docs,
    examples: docsResult.examples,
  };
}

/** A planned BRC-body snapshot: which `NNNN.md` files to pin, plus provenance for the manifest. */
type BrcBodyPlan = {
  files: Array<{ name: string; rel: string; abs: string; repo: string }>;
  sources: Array<{ repo: string; sha: string }>;
};

/** A planned vector snapshot: merged `{domain}/{case}.json` cards with their source parts. */
type VectorPlan = {
  files: Array<{ rel: string; card: string }>;
};

/**
 * Plans the BRC body snapshot from the standards checkout(s): every `NNNN.md` in the repo is a
 * BRC body, keyed flat by number so ingest can find `0062.md` for BRC-62. Returns undefined when
 * no standards repo is pinned, in which case the committed bodies are left exactly as they are.
 */
function planBrcBodies(
  dest: string,
  sources: Array<{ checkout: string; sha: string; repo: string }>,
  label: string,
): BrcBodyPlan | undefined {
  if (sources.length === 0) {
    return undefined;
  }
  const byName = new Map<string, { rel: string; abs: string; repo: string }>();
  for (const source of sources) {
    for (const rel of walkFiles(source.checkout)) {
      const name = rel.split("/").pop() ?? "";
      if (!/^\d{4}\.md$/.test(name) || byName.has(name)) {
        continue;
      }
      byName.set(name, { rel, abs: join(source.checkout, ...rel.split("/")), repo: source.repo });
    }
  }
  const files = [...byName.entries()]
    .sort(([a], [b]) => a.localeCompare(b, "en-GB"))
    .map(([name, entry]) => ({ name, rel: entry.rel, abs: entry.abs, repo: entry.repo }));
  assertRetention(
    label,
    "BRC bodies",
    walkFiles(dest).filter((rel) => /^\d{4}\.md$/.test(rel)).length,
    files.length,
    BRC_RETENTION_APPLIES_FROM,
  );
  return { files, sources: sources.map(({ repo, sha }) => ({ repo, sha })) };
}

/** Rewrites `reference/brcs/` from the plan and records per-file hashes for the snapshot audit. */
function writeBrcBodies(dest: string, plan: BrcBodyPlan): number {
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });
  const hashes: Record<string, string> = {};
  for (const file of plan.files) {
    const bytes = readFileSync(file.abs);
    writeFileSync(join(dest, file.name), bytes);
    hashes[file.name] = createHash("sha256").update(bytes).digest("hex");
  }
  writeJsonFile(join(dest, "manifest.json"), {
    generated: new Date().toISOString().slice(0, 10),
    sources: plan.sources,
    count: plan.files.length,
    files: hashes,
  });
  return plan.files.length;
}

/** One row of `reference/brc_index.json` — the BRC catalogue the query path ingests from. */
type BrcIndexRow = {
  number: number;
  id: string;
  title: string;
  category: string;
  path: string;
  raw_url: string;
  html_url: string;
  in_tree: boolean;
  authority: number;
  added_at?: string;
  updated_at?: string;
  implementations: string[];
  education_themes: string[];
};

/**
 * Extracts per-BRC `added_at` and `updated_at` dates (UTC `YYYY-MM-DD`) at a pinned commit SHA
 * via a blobless bare clone (`--filter=blob:none --bare`). Tracking by `NNNN.md` filename rather
 * than directory path preserves original `added_at` when a BRC moves between categories.
 */
function readBrcDatesFromGitHistory(repo: string, sha: string): Map<number, BrcDateStamp> {
  const out = new Map<number, BrcDateStamp>();
  const dir = mkdtempSync(join(tmpdir(), "bsv-aio-brc-dates-"));
  try {
    execFileSync(
      "git",
      ["clone", "--filter=blob:none", "--bare", "--quiet", `https://github.com/${repo}.git`, dir],
      { stdio: ["ignore", "pipe", "pipe"], timeout: 60_000 },
    );
    const log = execFileSync(
      "git",
      ["--git-dir", dir, "log", "--first-parent", "-m", "-M", "--format=COMMIT\t%cI", "--name-status", sha],
      { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, timeout: 60_000 },
    );
    let currentDate = "";
    for (const line of log.split("\n")) {
      if (line.startsWith("COMMIT\t")) {
        const parsed = new Date(line.slice(7).trim());
        currentDate = Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString().slice(0, 10);
        continue;
      }
      if (!line || !currentDate) {
        continue;
      }
      const parts = line.split("\t");
      if (parts[0] === "D") {
        continue;
      }
      const target = parts.length >= 3 ? parts[2] : parts[1];
      const match = target ? /(?:^|\/)(\d{4})\.md$/.exec(target) : null;
      if (!match) {
        continue;
      }
      const num = Number(match[1]);
      const existing = out.get(num);
      if (!existing) {
        out.set(num, { added_at: currentDate, updated_at: currentDate });
      } else {
        existing.added_at = currentDate;
      }
    }
  } catch {
    return out;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return out;
}

/** Parses a standards checkout's SUMMARY.md into a `path → title` map for catalogue titles. */
function parseSummaryTitles(checkout: string): Map<string, string> {
  const summaryPath = join(checkout, "SUMMARY.md");
  const titles = new Map<string, string>();
  if (!existsSync(summaryPath)) {
    return titles;
  }
  for (const line of readFileSync(summaryPath, "utf8").split("\n")) {
    const match = /^\s*\*\s+\[(.+)\]\(\.\/([^)]+)\)\s*$/.exec(line);
    const title = match?.[1];
    const path = match?.[2];
    if (title && path) {
      titles.set(path, title.trim());
    }
  }
  return titles;
}

/** Falls back to the body's own `# BRC-N: Title` heading when SUMMARY.md doesn't list the file. */
function titleFromBody(abs: string, number: number): string {
  const head = readFileSync(abs, "utf8").slice(0, 4096);
  const title = /^#\s+BRC-\d+:\s*(.+)$/m.exec(head)?.[1];
  return title ? title.trim() : `BRC-${number}`;
}

/**
 * Regenerates `reference/brc_index.json` from the same standards checkout that pinned the bodies,
 * so the catalogue and the pinned bodies can never drift apart (a stale index once hid every BRC
 * merged after the pin). Retention-guarded like the bodies; runs only when a standards repo is
 * pinned, so Tier 1 refreshes leave the catalogue untouched.
 */
function writeBrcIndex(
  root: string,
  plan: BrcBodyPlan,
  sources: Array<{ checkout: string; sha: string; repo: string }>,
  label: string,
  fetchBrcDates?: (repo: string, sha: string) => Map<number, BrcDateStamp>,
): number {
  const indexPath = join(root, "reference", "brc_index.json");
  const previousFile = existsSync(indexPath)
    ? (JSON.parse(readFileSync(indexPath, "utf8")) as {
        count?: unknown;
        brcs?: Array<{ number?: unknown; added_at?: unknown; updated_at?: unknown }>;
      })
    : undefined;
  const previousDates = new Map<number, BrcDateStamp>();
  if (Array.isArray(previousFile?.brcs)) {
    for (const prev of previousFile.brcs) {
      if (
        typeof prev.number === "number" &&
        typeof prev.added_at === "string" &&
        typeof prev.updated_at === "string"
      ) {
        previousDates.set(prev.number, { added_at: prev.added_at, updated_at: prev.updated_at });
      }
    }
  }
  const titles = new Map<string, string>();
  const liveDates = new Map<number, BrcDateStamp>();
  for (const source of sources) {
    for (const [path, title] of parseSummaryTitles(source.checkout)) {
      if (!titles.has(path)) {
        titles.set(path, title);
      }
    }
    if (fetchBrcDates) {
      for (const [num, stamp] of fetchBrcDates(source.repo, source.sha)) {
        if (!liveDates.has(num)) {
          liveDates.set(num, stamp);
        }
      }
    }
  }
  const rows: BrcIndexRow[] = [];
  for (const file of plan.files) {
    const number = Number(file.name.slice(0, 4));
    const category = file.rel.includes("/") ? (file.rel.split("/")[0] ?? "") : "";
    const stamp = liveDates.get(number) ?? previousDates.get(number);
    rows.push({
      number,
      id: `BRC-${number}`,
      title: titles.get(file.rel) ?? titleFromBody(file.abs, number),
      category,
      path: file.rel,
      raw_url: `https://raw.githubusercontent.com/${file.repo}/master/${file.rel}`,
      html_url: `https://github.com/${file.repo}/blob/master/${file.rel}`,
      in_tree: true,
      authority: category === "opinions" ? 4 : 1,
      ...(stamp ? { added_at: stamp.added_at, updated_at: stamp.updated_at } : {}),
      implementations: [],
      education_themes: [],
    });
  }
  rows.sort((a, b) => a.number - b.number);
  const previous = previousFile?.count ?? 0;
  assertRetention(
    label,
    "BRC catalogue entries",
    typeof previous === "number" ? previous : 0,
    rows.length,
    BRC_RETENTION_APPLIES_FROM,
  );
  const byCategory: Record<string, number> = {};
  for (const row of rows) {
    byCategory[row.category] = (byCategory[row.category] ?? 0) + 1;
  }
  writeJsonFile(indexPath, {
    generated: new Date().toISOString().slice(0, 10),
    source: `https://github.com/${plan.sources[0]?.repo ?? "bsv-blockchain/BRCs"}`,
    revision: plan.sources[0]?.sha ?? "",
    policy:
      "Hot snapshot. Regenerated by the gated refresh from the pinned standards checkout; the query path never live-fetches.",
    count: rows.length,
    by_category: byCategory,
    brcs: rows,
  });
  return rows.length;
}

/** Matches the universal-test-vectors layout: `{case}-args.json` / `{case}-result.json` pairs. */
const VECTOR_PART = /^(.+)-(args|result)\.json$/i;
/** Root-level JSON is repo tooling (package.json, tsconfig.json), never a conformance vector. */
const TOOLING_JSON = new Set(["package.json", "package-lock.json", "tsconfig.json"]);

/**
 * Plans the vector snapshot from the vectors checkout(s). Each `{domain}/{case}-args/result`
 * pair becomes one `{domain}/{case}.json` card so `vector://{domain}/{case}` resolves to a
 * single document; unpaired JSON files under a domain directory are pinned as-is.
 */
function planVectors(
  dest: string,
  sources: Array<{
    checkout: string;
    sha: string;
    repo: string;
    subdir?: string;
    domainPrefix?: string;
    rawEnvelope?: boolean;
  }>,
  label: string,
): VectorPlan | undefined {
  if (sources.length === 0) {
    return undefined;
  }
  const files: Array<{ rel: string; card: string }> = [];
  for (const source of sources) {
    const provenance = `${source.repo}@${source.sha}`;
    if (source.subdir && source.domainPrefix && source.rawEnvelope) {
      const base = join(source.checkout, ...source.subdir.split("/"));
      for (const rel of walkFiles(base)) {
        if (!rel.toLowerCase().endsWith(".json")) {
          continue;
        }
        const name = rel.split("/").pop() ?? "";
        if (TOOLING_JSON.has(name.toLowerCase())) {
          continue;
        }
        const abs = join(base, ...rel.split("/"));
        if (statSync(abs).size > VECTOR_MAX_BYTES) {
          continue;
        }
        let parsed: unknown;
        try {
          parsed = JSON.parse(readFileSync(abs, "utf8")) as unknown;
        } catch (cause) {
          throw new Error(`${label} refresh could not parse the vector file ${abs}.`, { cause });
        }
        const envelope =
          parsed && typeof parsed === "object" && !Array.isArray(parsed)
            ? { source: provenance, ...(parsed as Record<string, unknown>) }
            : { source: provenance, body: parsed };
        files.push({
          rel: `${source.domainPrefix}/${name}`,
          card: `${JSON.stringify(envelope, null, 2)}\n`,
        });
      }
      continue;
    }
    // The generator writes its vectors to `generated/`; the domain is the directory under it.
    const base = existsSync(join(source.checkout, "generated"))
      ? join(source.checkout, "generated")
      : source.checkout;
    const groups = new Map<string, { args?: string; result?: string; raw: string[] }>();
    for (const rel of walkFiles(base)) {
      if (!rel.toLowerCase().endsWith(".json") || !rel.includes("/")) {
        continue;
      }
      const name = rel.split("/").pop() ?? "";
      if (TOOLING_JSON.has(name.toLowerCase())) {
        continue;
      }
      const abs = join(base, ...rel.split("/"));
      if (statSync(abs).size > VECTOR_MAX_BYTES) {
        continue;
      }
      const domain = rel.split("/").slice(0, -1).join("/");
      const part = VECTOR_PART.exec(name);
      const partName = part?.[2]?.toLowerCase();
      const key = part ? `${domain}/${part[1]}` : rel.replace(/\.json$/i, "");
      const group = groups.get(key) ?? { raw: [] };
      if (partName === "args" || partName === "result") {
        group[partName] = abs;
      } else {
        group.raw.push(abs);
      }
      groups.set(key, group);
    }
    for (const [key, group] of [...groups.entries()].sort(([a], [b]) => a.localeCompare(b, "en-GB"))) {
      const card: Record<string, unknown> = {
        domain: key.split("/").slice(0, -1).join("/"),
        case: key.split("/").pop(),
        source: provenance,
      };
      for (const [field, abs] of [
        ["args", group.args],
        ["result", group.result],
        ...group.raw.map((abs): [string, string] => ["body", abs]),
      ] as Array<[string, string | undefined]>) {
        if (abs === undefined) {
          continue;
        }
        try {
          card[field] = JSON.parse(readFileSync(abs, "utf8")) as unknown;
        } catch (cause) {
          throw new Error(`${label} refresh could not parse the vector part ${abs}.`, { cause });
        }
      }
      files.push({ rel: `${key}.json`, card: `${JSON.stringify(card, null, 2)}\n` });
    }
  }
  assertRetention(
    label,
    "conformance vectors",
    walkFiles(dest).filter((rel) => rel.toLowerCase().endsWith(".json")).length,
    files.length,
    VECTOR_RETENTION_APPLIES_FROM,
  );
  return { files };
}

/** Rewrites `reference/tier0/vectors/` from the plan. */
function writeVectors(dest: string, plan: VectorPlan): number {
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });
  for (const file of plan.files) {
    const target = join(dest, ...file.rel.split("/"));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, file.card, "utf8");
  }
  return plan.files.length;
}

/** A planned repo-docs snapshot: README/docs/examples per repo, plus evidenced BRC mentions. */
type RepoDocsPlan = {
  files: Array<{ rel: string; abs: string; example: boolean }>;
  mentions: Record<string, number[]>;
};

/**
 * Plans the per-repo documentation snapshot from each checkout: the root README, `docs/**.md`,
 * and `examples/**` source files, bounded per repo so a doc-heavy repo cannot bloat the snapshot.
 * BRC references found in the snapshotted text become the evidenced BRC↔package edges — an edge
 * exists only because the repo's own documentation cites the BRC, never by inference.
 */
/** Lower ranks snapshot first: markdown walkthroughs, then shallow paths over deep source trees. */
function exampleRank(rel: string): number {
  const depth = rel.split("/").length;
  const markdown = /\.mdx?$/i.test(rel) ? 0 : 100;
  return markdown + depth;
}

type WorkspacePackage = {
  name: string;
  dir: string;
  relDir: string;
};

/**
 * Discovers every publishable (`private !== true`) package manifest under `packages/**`,
 * continuing into nested subpackages (e.g. `packages/wallet/wallet-toolbox/client`) while
 * skipping source, test, example, fixture, docs, and build directories.
 */
function discoverWorkspacePackages(checkout: string): WorkspacePackage[] {
  const packagesRoot = join(checkout, "packages");
  if (!existsSync(packagesRoot)) {
    return [];
  }
  const found: WorkspacePackage[] = [];
  const seen = new Set<string>();
  const walk = (absDir: string, relDir: string): void => {
    const manifestPath = join(absDir, "package.json");
    if (existsSync(manifestPath)) {
      try {
        const parsed = JSON.parse(readFileSync(manifestPath, "utf8")) as {
          name?: unknown;
          private?: unknown;
        };
        const name = typeof parsed.name === "string" ? parsed.name.trim() : "";
        if (parsed.private !== true && name && !seen.has(name)) {
          seen.add(name);
          found.push({ name, dir: absDir, relDir });
        }
      } catch {
        // Ignore unparseable package.json inside non-workspace subtrees.
      }
    }
    for (const entry of readdirSync(absDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || entry.name.startsWith(".") || WORKSPACE_SKIP_DIRS.has(entry.name)) {
        continue;
      }
      walk(join(absDir, entry.name), `${relDir}/${entry.name}`);
    }
  };
  walk(packagesRoot, "packages");
  return found.sort((a, b) => a.name.localeCompare(b.name, "en-GB"));
}

function extractBrcNumbers(text: string, suppressed?: ReadonlySet<number>): number[] {
  const found = new Set<number>();
  // Slash continuations count too: "BRC-103/104" cites both 103 and 104; zero-padded
  // forms ("BRC-0102") normalise through Number().
  for (const match of text.matchAll(/\bBRC-(\d{1,4})((?:\/\d{1,4})*)\b/g)) {
    if (match[1]) {
      const n = Number(match[1]);
      if (!suppressed?.has(n)) {
        found.add(n);
      }
    }
    for (const extra of (match[2] ?? "").matchAll(/\/(\d{1,4})/g)) {
      if (extra[1]) {
        const n = Number(extra[1]);
        if (!suppressed?.has(n)) {
          found.add(n);
        }
      }
    }
  }
  return [...found];
}

function planRepoDocs(
  sources: Array<{
    checkout: string;
    sha: string;
    repo: string;
    packageName: string;
    role: string;
    workspacePackages?: WorkspacePackage[];
  }>,
): RepoDocsPlan {
  const files: RepoDocsPlan["files"] = [];
  const mentions: Record<string, number[]> = {};
  for (const source of sources) {
    const shortRepo = source.repo.split("/").pop() ?? source.repo;
    const isMonorepo = (source.workspacePackages?.length ?? 0) > 0;
    const docsCap = isMonorepo ? MONOREPO_DOCS_PER_REPO_CAP : DOCS_PER_REPO_CAP;
    const pkgReadmeCap = isMonorepo ? MONOREPO_PKG_READMES_CAP : DOCS_PER_REPO_CAP;
    const found = new Set<number>();
    const perPkgFound = new Map<string, Set<number>>();
    // Longest relDir first so nested packages (wallet-toolbox/client) match before their parent (wallet-toolbox).
    const sortedWorkspace = [...(source.workspacePackages ?? [])].sort(
      (a, b) => b.relDir.length - a.relDir.length,
    );
    const suppressed = MENTION_SUPPRESSIONS[source.packageName];
    const seenRel = new Set<string>();
    const consider = (rel: string, example: boolean): void => {
      if (seenRel.has(rel)) {
        return;
      }
      seenRel.add(rel);
      const abs = join(source.checkout, ...rel.split("/"));
      const text = readFileSync(abs, "utf8");
      for (const n of extractBrcNumbers(text, suppressed)) {
        found.add(n);
      }
      if (sortedWorkspace.length > 0) {
        const owner = sortedWorkspace.find(
          (wp) => rel === `${wp.relDir}/README.md` || rel.startsWith(`${wp.relDir}/`),
        );
        if (owner) {
          const pkgSuppressed = MENTION_SUPPRESSIONS[owner.name];
          const set = perPkgFound.get(owner.name) ?? new Set<number>();
          for (const n of extractBrcNumbers(text, pkgSuppressed)) {
            set.add(n);
          }
          if (set.size > 0) {
            perPkgFound.set(owner.name, set);
          }
        }
      }
      files.push({ rel: `${shortRepo}/${rel}`, abs, example });
    };
    const all = walkFiles(source.checkout);
    const size = (rel: string): number => statSync(join(source.checkout, ...rel.split("/"))).size;
    const readme = all.filter((rel) => /^README\.md$/i.test(rel));
    const rootGuides = all
      .filter((rel) => !rel.includes("/") && /\.mdx?$/i.test(rel) && !/^README\.md$/i.test(rel))
      .filter((rel) => !BOILERPLATE_MD.test(rel))
      .filter((rel) => size(rel) <= DOC_MAX_BYTES);
    const docs =
      source.role === "docs"
        ? all
            .filter((rel) => /\.mdx?$/i.test(rel) && !/^README\.md$/i.test(rel))
            .filter((rel) => !BOILERPLATE_MD.test(rel.split("/").pop() ?? ""))
            .filter((rel) => !/^(?:docs\/)?(?:plans|superpowers)\//i.test(rel))
            .filter((rel) => !INTERNAL_PACKAGE_README.test(rel))
            .filter((rel) => size(rel) <= DOC_MAX_BYTES)
            .slice(0, DOCS_REPO_CAP)
        : all
            .filter((rel) => /^docs\//i.test(rel) && /\.mdx?$/i.test(rel))
            // docs/plans/ and docs/superpowers/ hold internal roadmaps and agent working documents
            // (unimplemented intentions), not documentation of shipped behaviour — quoting them as
            // fact would mislead answers.
            .filter((rel) => !/^docs\/(plans|superpowers)\//i.test(rel))
            .filter((rel) => size(rel) <= DOC_MAX_BYTES)
            .slice(0, docsCap);
    // Monorepos document each package in its own README — at any depth under packages/
    // (ts-stack nests them: packages/overlays/overlay is where the archived overlay-services
    // successor lives) — and deployable reference services under infra/*/.
    const packageReadmes = all
      .filter((rel) => /^(packages|infra)\/(.+\/)?README\.md$/i.test(rel))
      .filter((rel) => !isMonorepo || !INTERNAL_PACKAGE_README.test(rel))
      .filter((rel) => size(rel) <= DOC_MAX_BYTES)
      .slice(0, pkgReadmeCap);
    // Capture public developer skill guides (e.g. b-open-io/1sat-sdk/skills/*/SKILL.md) in monorepos.
    const skillDocs = isMonorepo
      ? all
          .filter((rel) => /^skills\/.+\.mdx?$/i.test(rel))
          .filter((rel) => !INTERNAL_PACKAGE_README.test(rel))
          .filter((rel) => size(rel) <= DOC_MAX_BYTES)
          .slice(0, MONOREPO_SKILLS_CAP)
      : [];
    // For monorepos, also pin top-level governance/security/conformance records that sit outside docs/.
    const extraMonorepoDocs: string[] = [];
    if (isMonorepo) {
      for (const rel of [".github/SECURITY.md", "SECURITY.md", "conformance/COVERAGE.md"]) {
        const abs = join(source.checkout, ...rel.split("/"));
        if (existsSync(abs) && statSync(abs).size <= DOC_MAX_BYTES) {
          extraMonorepoDocs.push(rel);
        }
      }
    }
    const examples = all
      .filter((rel) => /^examples?\//i.test(rel))
      .filter((rel) => EXAMPLE_EXTENSIONS.has(rel.slice(rel.lastIndexOf(".")).toLowerCase()))
      .filter((rel) => size(rel) <= EXAMPLE_MAX_BYTES)
      // Markdown walkthroughs first, shallow paths first: the cap must not let a deep source
      // tree (certifier_server_example/internal/…) crowd out the explanatory examples.
      .sort((a, b) => exampleRank(a) - exampleRank(b) || a.localeCompare(b, "en-GB"))
      .slice(0, EXAMPLES_PER_REPO_CAP);
    // A templates repo's shipped templates live in `src/`, not `examples/` — they are the examples.
    const templates =
      source.role === "templates"
        ? all
            .filter((rel) => /^src\//i.test(rel))
            .filter((rel) => EXAMPLE_EXTENSIONS.has(rel.slice(rel.lastIndexOf(".")).toLowerCase()))
            .filter((rel) => size(rel) <= EXAMPLE_MAX_BYTES)
            .slice(0, EXAMPLES_PER_REPO_CAP)
        : [];
    for (const rel of readme) {
      consider(rel, false);
    }
    for (const rel of [...rootGuides, ...docs, ...packageReadmes, ...skillDocs, ...extraMonorepoDocs]) {
      consider(rel, false);
    }
    for (const rel of [...examples, ...templates]) {
      consider(rel, true);
    }
    if (found.size > 0) {
      mentions[source.packageName] = [...found].sort((a, b) => a - b);
    }
    for (const [pkg, nums] of perPkgFound) {
      const merged = new Set([...(mentions[pkg] ?? []), ...nums]);
      mentions[pkg] = [...merged].sort((a, b) => a - b);
    }
  }
  files.sort((a, b) => a.rel.localeCompare(b.rel, "en-GB"));
  return { files, mentions };
}

/** Rewrites `{tierRoot}/docs/` from the plan and records per-file hashes plus BRC mentions. */
function writeRepoDocs(
  dest: string,
  plan: RepoDocsPlan,
): { docs: number; examples: number } {
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });
  const hashes: Record<string, { sha256: string; example: boolean }> = {};
  let docs = 0;
  let examples = 0;
  for (const file of plan.files) {
    const bytes = readFileSync(file.abs);
    const target = join(dest, ...file.rel.split("/"));
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, bytes);
    hashes[file.rel] = {
      sha256: createHash("sha256").update(bytes).digest("hex"),
      example: file.example,
    };
    if (file.example) {
      examples += 1;
    } else {
      docs += 1;
    }
  }
  writeJsonFile(join(dest, "manifest.json"), {
    generated: new Date().toISOString().slice(0, 10),
    count: plan.files.length,
    files: hashes,
  });
  writeJsonFile(join(dest, "brc-mentions.json"), {
    generated: new Date().toISOString().slice(0, 10),
    policy:
      "BRC numbers cited by each repo's own snapshotted README/docs/examples. The only BRC-to-package edges the capability graph trusts.",
    mentions: plan.mentions,
  });
  return { docs, examples };
}

/** Fails the run when a snapshot would collapse below 80% of the committed corpus. */
function assertRetention(
  label: string,
  kind: string,
  previous: number,
  next: number,
  appliesFrom: number,
): void {
  if (previous < appliesFrom) {
    return;
  }
  const minimum = Math.ceil(previous * RETENTION_FLOOR);
  if (next < minimum) {
    throw new Error(
      `${label} refresh refused: ${next} ${kind} is below 80% of the previous ${previous} (at least ${minimum} required). No cards were written.`,
    );
  }
}

/** Repository-relative file paths ("/" separated), skipping dot-directories and node_modules. */
function walkFiles(root: string): string[] {
  if (!existsSync(root)) {
    return [];
  }
  return readdirSync(root, { recursive: true, encoding: "utf8" })
    .map((name) => name.replaceAll("\\", "/"))
    .filter(
      (rel) =>
        !rel.split("/").some((segment) => segment.startsWith(".") || segment === "node_modules"),
    )
    .filter(
      (rel) =>
        lstatSync(join(root, ...rel.split("/")), { throwIfNoEntry: false })?.isFile() === true,
    )
    .sort();
}

async function resolveHeadSha(
  repo: string,
  fetchImpl: typeof fetch,
  label: string,
): Promise<string> {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  const response = await fetchImpl(`${GITHUB_API_ORIGIN}/repos/${repo}/commits/HEAD`, {
    headers: {
      accept: "application/vnd.github+json",
      "user-agent": "bsv-aio-mcp-refresh",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
  });
  if (response.ok) {
    const body = (await response.json()) as { sha?: unknown };
    return assertSha(repo, typeof body.sha === "string" ? body.sha : "", label);
  }
  if (response.status === 403) {
    const gitRes = await fetchImpl(
      `https://github.com/${repo}.git/info/refs?service=git-upload-pack`,
      { headers: { "user-agent": "git/2.40" } },
    );
    if (gitRes.ok) {
      const text = await gitRes.text();
      const match = /([0-9a-f]{40})\s+HEAD\b/.exec(text);
      if (match?.[1]) {
        return assertSha(repo, match[1], label);
      }
    }
  }
  throw new Error(`${label} refresh could not resolve HEAD for ${repo}: HTTP ${response.status}.`);
}

async function downloadCheckout(
  root: string,
  repo: string,
  sha: string,
  fetchImpl: typeof fetch,
  label: string,
): Promise<string> {
  const response = await fetchImpl(`${CODELOAD_ORIGIN}/${repo}/tar.gz/${sha}`);
  if (!response.ok) {
    throw new Error(
      `${label} refresh could not download ${repo} at ${sha}: HTTP ${response.status}.`,
    );
  }
  const bytes = Buffer.from(await response.arrayBuffer());
  const destination = join(root, "server", "data", "checkouts", ...repo.split("/"), sha);
  rmSync(destination, { recursive: true, force: true });
  mkdirSync(destination, { recursive: true });

  const archive = join(dirname(destination), `${sha}.tar.gz`);
  writeFileSync(archive, bytes);
  const tarBin = process.platform === "win32" ? "tar.exe" : "tar";
  try {
    execFileSync(tarBin, ["-xzf", archive, "-C", destination], { stdio: "pipe" });
  } catch (cause) {
    throw new Error(`${label} refresh could not extract the ${repo} tarball at ${sha}.`, { cause });
  } finally {
    rmSync(archive, { force: true });
  }
  return checkoutRoot(destination, repo.split("/").pop() ?? repo);
}

/** A codeload tarball nests everything under `{reponame}-{sha}`; a plain archive does not. */
function checkoutRoot(destination: string, repoName: string): string {
  const entries = readdirSync(destination, { withFileTypes: true });
  const only = entries.length === 1 ? entries[0] : undefined;
  if (only?.isDirectory() && only.name.startsWith(`${repoName}-`)) {
    return join(destination, only.name);
  }
  return destination;
}

/**
 * A TypeScript package label is its `package.json` name verbatim (`@bsv/sdk`) — unless the
 * manifest is `"private": true`, in which case the name is not a publishable identity and the
 * repository's own short name stands in (`uhrp-services`). A Go package label is the last path
 * segment of the `go.mod` module line, not the full module path (`go-sdk`).
 */
function packageLabel(
  checkout: string,
  language: string,
  repo: string,
  label: string,
): string | undefined {
  // A private Node manifest's name is a placeholder (`@bsv/project`), not an identity: the repo
  // short name is the honest label. Checked before the readers so the placeholder never leaks.
  if (language !== "go" && language !== "py" && language !== "rs" && language !== "swift" && isPrivateNodePackage(checkout)) {
    return repo.split("/").pop() ?? undefined;
  }
  const readersByLang: Record<string, Array<(dir: string, lbl: string) => string | undefined>> = {
    go: [goModuleLabel, nodePackageLabel],
    py: [pythonPackageLabel, nodePackageLabel],
    rs: [rustPackageLabel, nodePackageLabel],
    swift: [swiftPackageLabel, nodePackageLabel],
  };
  const readers = readersByLang[language] ?? [
    nodePackageLabel,
    goModuleLabel,
    pythonPackageLabel,
    rustPackageLabel,
    swiftPackageLabel,
  ];
  for (const read of readers) {
    const found = read(checkout, label);
    if (found) {
      return found;
    }
  }
  return undefined;
}

function pythonPackageLabel(checkout: string, _label: string): string | undefined {
  const abs = join(checkout, "pyproject.toml");
  if (!existsSync(abs)) {
    return undefined;
  }
  const text = readFileSync(abs, "utf8");
  const section = /\[project\][\s\S]*?(?=\n\[|$)/.exec(text)?.[0] ?? "";
  const match = /^\s*name\s*=\s*["']([^"']+)["']/m.exec(section);
  return match?.[1]?.trim() || undefined;
}

function rustPackageLabel(checkout: string, _label: string): string | undefined {
  const abs = join(checkout, "Cargo.toml");
  if (!existsSync(abs)) {
    return undefined;
  }
  const text = readFileSync(abs, "utf8");
  const section = /\[package\][\s\S]*?(?=\n\[|$)/.exec(text)?.[0] ?? "";
  const match = /^\s*name\s*=\s*["']([^"']+)["']/m.exec(section);
  return match?.[1]?.trim() || undefined;
}

function swiftPackageLabel(checkout: string, _label: string): string | undefined {
  const abs = join(checkout, "Package.swift");
  if (!existsSync(abs)) {
    return undefined;
  }
  const text = readFileSync(abs, "utf8");
  const match = /\bPackage\s*\([\s\S]{0,400}?\bname\s*:\s*"([^"]+)"/.exec(text);
  return match?.[1]?.trim() || undefined;
}

function isPrivateNodePackage(checkout: string): boolean {
  const abs = join(checkout, "package.json");
  if (!existsSync(abs)) {
    return false;
  }
  try {
    const parsed = JSON.parse(readFileSync(abs, "utf8")) as { private?: unknown };
    return parsed.private === true;
  } catch {
    return false;
  }
}

function nodePackageLabel(checkout: string, label: string): string | undefined {
  const abs = join(checkout, "package.json");
  if (!existsSync(abs)) {
    return undefined;
  }
  let parsed: { name?: unknown };
  try {
    parsed = JSON.parse(readFileSync(abs, "utf8")) as { name?: unknown };
  } catch (cause) {
    throw new Error(`${label} refresh could not parse ${abs}.`, { cause });
  }
  const name = typeof parsed.name === "string" ? parsed.name.trim() : "";
  return name || undefined;
}

function goModuleLabel(checkout: string, _label: string): string | undefined {
  const abs = join(checkout, "go.mod");
  if (!existsSync(abs)) {
    return undefined;
  }
  const match = /^module\s+(\S+)\s*$/m.exec(readFileSync(abs, "utf8"));
  const modulePath = match?.[1]?.trim() ?? "";
  const segment = modulePath.split("/").pop() ?? "";
  return segment || undefined;
}

function assertPackageIntegrity(tier0Root: string, names: string[], label: string): void {
  const previous = previousPackages(tier0Root, label);
  if (previous.length < RETENTION_APPLIES_FROM) {
    return;
  }
  const minimum = Math.ceil(previous.length * RETENTION_FLOOR);
  if (names.length < minimum) {
    throw new Error(
      `${label} refresh refused: ${names.length} confirmed package(s) is below 80% of the previous ${previous.length} (at least ${minimum} required). No cards were written.`,
    );
  }
}

/** A malformed `packages.json` throws rather than silently disabling the 80% guard. */
function previousPackages(tier0Root: string, label: string): string[] {
  const abs = join(tier0Root, "packages.json");
  const card = readJsonFile<PackagesFile>(abs, label);
  if (!card) {
    return [];
  }
  if (!Array.isArray(card.packages)) {
    throw corruptCard(abs, '"packages" must be an array of package names', label);
  }
  for (const name of card.packages) {
    if (typeof name !== "string" || name.trim() === "") {
      throw corruptCard(abs, "every entry of \"packages\" must be a non-empty string", label);
    }
  }
  return card.packages as string[];
}

/**
 * Reads the committed `manifest.json` before anything is written, both to carry its policy note
 * forward and so a corrupt manifest fails the run while `packages.json` is still untouched.
 */
function readManifestPolicy(tier0Root: string, label: string): string {
  const abs = join(tier0Root, "manifest.json");
  const card = readJsonFile<ManifestFile>(abs, label);
  if (!card) {
    return DEFAULT_POLICY;
  }
  if (card.repos !== undefined) {
    if (!Array.isArray(card.repos)) {
      throw corruptCard(abs, '"repos" must be an array of pinned rows', label);
    }
    for (const row of card.repos) {
      if (typeof (row as Tier0RepoPin | null)?.repo !== "string") {
        throw corruptCard(abs, 'every entry of "repos" must carry a string "repo"', label);
      }
    }
  }
  if (card.policy !== undefined && typeof card.policy !== "string") {
    throw corruptCard(abs, '"policy" must be a string', label);
  }
  return typeof card.policy === "string" ? card.policy : DEFAULT_POLICY;
}

function corruptCard(abs: string, reason: string, label: string): Error {
  return new Error(
    `${label} refresh refused: the existing card ${abs} is corrupt — ${reason}. No cards were written.`,
  );
}

function uniqueSymbols(rows: ScannedSymbol[]): ScannedSymbol[] {
  const seen = new Set<string>();
  const out: ScannedSymbol[] = [];
  for (const row of rows) {
    const key = `${row.repo}:${row.name}`;
    if (seen.has(key) || row.exported !== true) {
      continue;
    }
    seen.add(key);
    out.push(row);
  }
  return out.sort(
    (a, b) => a.repo.localeCompare(b.repo, "en-GB") || a.name.localeCompare(b.name, "en-GB"),
  );
}

function pinRevision(pinned: Tier0RepoPin[]): string {
  const lines = pinned
    .map((row) => `${row.repo}@${row.sha ?? ""}`)
    .sort()
    .join("\n");
  return createHash("sha256").update(lines).digest("hex").slice(0, 12);
}

function replaceDirectory(source: string, destination: string): void {
  rmSync(destination, { recursive: true, force: true });
  mkdirSync(destination, { recursive: true });
  cpSync(source, destination, { recursive: true });
}

function readJsonFile<T>(abs: string, label: string): T | undefined {
  if (!existsSync(abs)) {
    return undefined;
  }
  try {
    return JSON.parse(readFileSync(abs, "utf8")) as T;
  } catch (cause) {
    throw new Error(`${label} refresh could not parse ${abs}.`, { cause });
  }
}

function writeJsonFile(abs: string, value: unknown): void {
  writeFileSync(abs, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function assertRepo(repo: string, label: string): string {
  const trimmed = repo.trim();
  if (!REPO_PATTERN.test(trimmed)) {
    throw new Error(`${label} refresh rejected the repository name ${JSON.stringify(repo)}.`);
  }
  return trimmed;
}

function assertSha(repo: string, sha: string, label: string): string {
  const trimmed = sha.trim().toLowerCase();
  if (!SHA_PATTERN.test(trimmed)) {
    throw new Error(`${label} refresh rejected the pinned SHA ${JSON.stringify(sha)} for ${repo}.`);
  }
  return trimmed;
}
