import { existsSync } from "node:fs";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ServerConfig } from "./config.js";
import { hashSnapshotSet } from "./ingest/indexManifest.js";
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
};

export function createServer(config: ServerConfig): McpServer {
  return createServerWithStore(config).server;
}

function isCacheCurrent(store: KnowledgeStore, expectedRevision: string): boolean {
  return (
    store.getMeta("snapshot.revision") === expectedRevision &&
    Number(store.getMeta("count.documents") ?? "0") > 0
  );
}

function tryOpenCachedReadonly(dbPath: string, expectedRevision: string): KnowledgeStore | undefined {
  if (!existsSync(dbPath)) {
    return undefined;
  }
  let readonlyDb: ReturnType<typeof openDatabaseReadonly> | undefined;
  try {
    readonlyDb = openDatabaseReadonly(dbPath);
    const store = createKnowledgeStore(readonlyDb);
    if (isCacheCurrent(store, expectedRevision)) {
      return store;
    }
    readonlyDb.close();
  } catch {
    try {
      readonlyDb?.close();
    } catch {
      // Ignore cleanup errors on a stale or unreadable cache.
    }
  }
  return undefined;
}

function openOrBuildStore(config: ServerConfig): KnowledgeStore {
  if (config.dbPath === ":memory:") {
    const ingestDb = openDatabase(":memory:");
    const store = createKnowledgeStore(ingestDb);
    ingestSnapshots(config.root, store, { tier0Root: config.tier0Root, tier1Root: config.tier1Root });
    return store;
  }

  const expectedRevision = hashSnapshotSet(config.root);
  const cached = tryOpenCachedReadonly(config.dbPath, expectedRevision);
  if (cached) {
    return cached;
  }

  try {
    const ingestDb = openDatabase(config.dbPath);
    let store = createKnowledgeStore(ingestDb);
    if (!isCacheCurrent(store, expectedRevision)) {
      ingestSnapshots(config.root, store, { tier0Root: config.tier0Root, tier1Root: config.tier1Root });
    }

    // Serve queries from a read-only handle: no tool ever writes, so the query path should be
    // physically unable to.
    try {
      const readonlyDb = openDatabaseReadonly(config.dbPath);
      ingestDb.close();
      store = createKnowledgeStore(readonlyDb);
    } catch {
      // Defence-in-depth only — fall back to the read-write ingest handle rather than fail startup.
    }
    return store;
  } catch (err) {
    process.stderr.write(
      `[bsv-aio-mcp] Failed to open/build SQLite cache at ${config.dbPath} (${err instanceof Error ? err.message : String(err)}); falling back to in-memory index.\n`,
    );
    const memoryDb = openDatabase(":memory:");
    const store = createKnowledgeStore(memoryDb);
    ingestSnapshots(config.root, store, { tier0Root: config.tier0Root, tier1Root: config.tier1Root });
    return store;
  }
}

export function createServerWithStore(config: ServerConfig): CreatedServer {
  const store = openOrBuildStore(config);

  const server = new McpServer({
    name: "bsv-aio-mcp",
    version: "1.1.0",
  });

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

  return { server, store };
}
