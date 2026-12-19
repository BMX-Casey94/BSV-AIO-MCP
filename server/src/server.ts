import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, renameSync, rmSync } from "node:fs";
import { dirname } from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ServerConfig } from "./config.js";
import { computeIngestCacheKey, INGEST_CACHE_VERSION } from "./ingest/indexManifest.js";
import { ingestSnapshots } from "./ingest/snapshotIngest.js";
import { openDatabase, openDatabaseReadonly } from "./store/db.js";
import { createKnowledgeStore, type KnowledgeStore } from "./store/knowledgeStore.js";
import { registerCodeTools } from "./tools/codeTools.js";
import { registerInvestigateTools } from "./tools/investigateTools.js";
import { registerKnowledgeTools } from "./tools/knowledgeTools.js";
import { registerPolicyTools } from "./tools/policyTools.js";
import { buildIndexStatus } from "./tools/statusTools.js";

export type CreatedServer = {
  server: McpServer;
  store: KnowledgeStore;
  cacheHit?: boolean;
};

export const SERVER_INSTRUCTIONS_MAX_CHARS = 1250;

export const SERVER_INSTRUCTIONS = [
  "BSV-AIO-MCP is a read-only BSV knowledge server over pinned snapshots (no live HTTP or actuation).",
  "When working on Bitcoin SV (BSV) code, packages, or protocols:",
  "1. Fees: never hardcode legacy rates (1 sat/byte, 500 sat/kB); query broadcaster policy or use the wallet fee model.",
  "2. Wallets: default user apps to BRC-100 (WalletClient); avoid window.yours, archived spv-wallet/metanet-desktop, Centi, or browser WIF custody.",
  "3. Packages: in TypeScript use @bsv/sdk (>= 2), not bsv v1. Call check_dependency (with @version when known) before installing BSV packages.",
  "4. Protocol: no SegWit, Taproot, PSBT, RBF, or Lightning on BSV; use native Script, OP_FALSE OP_RETURN for data, SPV/BEEF (BRC-62), and BRC-100.",
  "5. Broadcasting: avoid retired mAPI. Prefer BSV Broadcaster (POST /tx, Raw/EF only — convert BEEF to EF) or ARC (POST /v1/tx); never mix endpoints.",
  "6. Networks: small low-value mainnet tests are fine (often preferred given sub-penny fees); use ttn/tstn for larger/destructive runs, call network_guard, and keep main/ttn/tstn storage separate.",
  'Use get_index_status for snapshot currency, investigate for technical queries, and get_resource("policy://agent-failure-modes") for the full checklist.',
].join("\n");

export function createServer(config: ServerConfig): McpServer {
  return createServerWithStore(config).server;
}

export function createServerWithStore(config: ServerConfig): CreatedServer {
  const { store, cacheHit } = openPreparedStore(config);

  const server = new McpServer(
    {
      name: "bsv-aio-mcp",
      version: "1.4.2",
    },
    {
      instructions: SERVER_INSTRUCTIONS,
    },
  );

  server.tool(
    "get_index_status",
    "Return the pinned snapshot status for this knowledge index. Callers must read this pin before trusting any hit.",
    async () => {
      const status = buildIndexStatus(config.root, store);
      return {
        content: [{ type: "text", text: JSON.stringify(status) }],
      };
    },
  );

  registerKnowledgeTools(server, config, store);
  registerInvestigateTools(server, config.root, store);
  registerCodeTools(server, config, store);
  registerPolicyTools(server, config);

  return { server, store, cacheHit };
}

/**
 * Prepares the SQLite knowledge store.
 * - `:memory:` (tests): always ingests fresh in-process.
 * - File-backed DB: if an existing file matches the computed ingest cache key, opens strictly
 *   read-only and skips ingest entirely. On cache miss, builds into an isolated sibling temp
 *   file and atomically renames into place before reopening strictly read-only — never serving
 *   queries from a writable handle.
 */
function openPreparedStore(config: ServerConfig): { store: KnowledgeStore; cacheHit: boolean } {
  if (config.dbPath === ":memory:") {
    const db = openDatabase(":memory:");
    const store = createKnowledgeStore(db);
    ingestSnapshots(config.root, store, {
      tier0Root: config.tier0Root,
      tier1Root: config.tier1Root,
    });
    return { store, cacheHit: false };
  }

  const cacheKey = computeIngestCacheKey(config.root, config.tier0Root, config.tier1Root);

  // Fast path: reuse an up-to-date on-disk index directly in read-only mode.
  if (existsSync(config.dbPath)) {
    const cached = tryOpenMatchingCache(config.dbPath, cacheKey);
    if (cached) {
      return { store: cached, cacheHit: true };
    }
  }

  // Cold/stale path: build into an isolated sibling file so concurrent readers never observe
  // a half-cleared database, then atomically swap into place.
  mkdirSync(dirname(config.dbPath), { recursive: true });
  const tmpPath = `${config.dbPath}.build.${process.pid}.${randomBytes(4).toString("hex")}.tmp`;
  try {
    buildIndexFile(tmpPath, config, cacheKey);
    try {
      renameSync(tmpPath, config.dbPath);
    } catch (renameErr) {
      // On Windows, renaming over an open file can fail with EPERM/EBUSY. Fall back to a
      // transactional in-place rebuild protected by busy_timeout, then reopen read-only.
      rmSync(tmpPath, { force: true });
      const code = (renameErr as NodeJS.ErrnoException)?.code;
      if (code !== "EPERM" && code !== "EBUSY" && code !== "EACCES") {
        throw renameErr;
      }
      buildIndexFile(config.dbPath, config, cacheKey);
    }
  } catch (err) {
    rmSync(tmpPath, { force: true });
    throw err;
  }

  // Fail closed: the serving path must run on a read-only handle so no tool can write.
  const readonlyDb = openDatabaseReadonly(config.dbPath);
  return { store: createKnowledgeStore(readonlyDb), cacheHit: false };
}

function tryOpenMatchingCache(dbPath: string, expectedKey: string): KnowledgeStore | undefined {
  let db;
  try {
    db = openDatabaseReadonly(dbPath);
    const store = createKnowledgeStore(db);
    const version = store.getMeta("ingest.version");
    const key = store.getMeta("ingest.cache_key");
    const docCount = Number.parseInt(store.getMeta("count.documents") ?? "0", 10);
    if (version === INGEST_CACHE_VERSION && key === expectedKey && docCount > 0) {
      return store;
    }
    store.close();
    return undefined;
  } catch {
    try {
      db?.close();
    } catch {
      // Ignore secondary close error on corrupt/incomplete cache file.
    }
    return undefined;
  }
}

function buildIndexFile(targetPath: string, config: ServerConfig, cacheKey: string): void {
  const db = openDatabase(targetPath);
  const store = createKnowledgeStore(db);
  try {
    ingestSnapshots(config.root, store, {
      tier0Root: config.tier0Root,
      tier1Root: config.tier1Root,
    });
    store.setMeta("ingest.version", INGEST_CACHE_VERSION);
    store.setMeta("ingest.cache_key", cacheKey);
  } finally {
    store.close();
  }
}
