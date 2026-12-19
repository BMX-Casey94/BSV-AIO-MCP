import { createHash } from "node:crypto";
import { existsSync, lstatSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

export const INGEST_CACHE_VERSION = "2";

export const SNAPSHOT_RELATIVE_PATHS = [
  "reference/brc_index.json",
  "data/education_index.json",
  "substack-articles/contradictions.json",
  "reference/testnet-ops.md",
  "reference/ordinality-rules.md",
  "reference/web/bsv-broadcaster.md",
  "reference/web/gorillapool-broadcaster.md",
  "reference/web/gorillapool-arc.md",
  "reference/web/whatsonchain.md",
  "reference/web/bananablocks.md",
  "reference/web/junglebus.md",
  "reference/web/1sat-stack.md",
  "reference/web/opl-sigma.md",
  "reference/web/teranode-paymail-docs.md",
  "reference/web/ecosystem-wallets-contracts.md",
  "reference/web/bsvradar.md",
  "reference/web/integyrs.md",
  "reference/deny-list.json",
  "reference/agent-failure-modes.md",
  "reference/security-advisories.json",
  "reference/tier0/manifest.json",
  "reference/tier0/packages.json",
  "reference/tier0/symbols.json",
  "reference/tier0/docs/manifest.json",
  "reference/tier0/docs/brc-mentions.json",
  "reference/tier1/manifest.json",
  "reference/tier1/packages.json",
  "reference/tier1/symbols.json",
  "reference/tier1/docs/manifest.json",
  "reference/tier1/docs/brc-mentions.json",
  "reference/academy/manifest.json",
  "reference/brcs/manifest.json",
] as const;

export type BrcIndexMeta = {
  revision: string;
  count: number;
  generated?: string;
};

type BrcIndexFile = {
  revision?: unknown;
  count?: unknown;
  generated?: unknown;
  brcs?: unknown;
};

export function missingSnapshots(root: string): string[] {
  return SNAPSHOT_RELATIVE_PATHS.filter((rel) => !existsSync(join(root, rel)));
}

export function hashSnapshotSet(root: string): string {
  const hash = createHash("sha256");
  for (const rel of SNAPSHOT_RELATIVE_PATHS) {
    hash.update(rel);
    hash.update("\0");
    const abs = join(root, rel);
    if (existsSync(abs)) {
      hash.update(readFileSync(abs));
    } else {
      hash.update("MISSING");
    }
    hash.update("\0");
  }
  return hash.digest("hex");
}

export function readBrcIndexMeta(root: string): BrcIndexMeta {
  const raw = JSON.parse(readFileSync(join(root, "reference", "brc_index.json"), "utf8")) as BrcIndexFile;
  const countFromField = typeof raw.count === "number" ? raw.count : undefined;
  const countFromRows = Array.isArray(raw.brcs) ? raw.brcs.length : 0;
  const generated = typeof raw.generated === "string" ? raw.generated : undefined;
  return {
    revision: typeof raw.revision === "string" ? raw.revision : "",
    count: countFromField ?? countFromRows,
    ...(generated !== undefined ? { generated } : {}),
  };
}

export function snapshotFetchedAt(root: string, generated?: string): string {
  if (generated) {
    return generated;
  }
  return statSync(join(root, "reference", "brc_index.json")).mtime.toISOString();
}

const CORPUS_STAT_DIRS = [
  "summaries",
  "summaries-medium",
  "summaries-craigwright-net",
  "education",
  "reference/brcs",
  "reference/academy",
  "reference/patents/summaries",
  "reference/web",
] as const;

/**
 * Deterministic cache key covering the snapshot content hash, configured tier roots, ingest
 * schema version, and file size/mtime fingerprints across every ingested corpus directory so a
 * persisted SQLite index skips re-ingest on warm starts and invalidates immediately on any change.
 */
export function computeIngestCacheKey(
  root: string,
  tier0Root: string,
  tier1Root: string,
): string {
  const hash = createHash("sha256");
  hash.update(`v:${INGEST_CACHE_VERSION}\0`);
  hash.update(`snap:${hashSnapshotSet(root)}\0`);
  hash.update(`tier0:${resolve(tier0Root)}\0`);
  hash.update(`tier1:${resolve(tier1Root)}\0`);

  const dirs = [
    ...CORPUS_STAT_DIRS.map((rel) => ({ label: rel, abs: join(root, ...rel.split("/")) })),
    { label: "@tier0", abs: resolve(tier0Root) },
    { label: "@tier1", abs: resolve(tier1Root) },
  ];
  for (const { label, abs } of dirs) {
    hash.update(`dir:${label}\0`);
    if (!existsSync(abs)) {
      hash.update("ABSENT\0");
      continue;
    }
    const entries = readdirSync(abs, { recursive: true, encoding: "utf8" })
      .map((name) => name.replaceAll("\\", "/"))
      .filter((rel) => !rel.split("/").some((segment) => segment.startsWith(".")))
      .sort();
    for (const rel of entries) {
      const fileAbs = join(abs, ...rel.split("/"));
      let st;
      try {
        st = lstatSync(fileAbs, { throwIfNoEntry: false });
      } catch {
        continue;
      }
      if (!st?.isFile()) {
        continue;
      }
      hash.update(`${rel}:${st.size}:${Math.trunc(st.mtimeMs)}\0`);
    }
  }
  return hash.digest("hex");
}
