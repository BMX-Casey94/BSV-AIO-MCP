import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { defaultConfig } from "../src/config.js";
import {
  createServerWithStore,
  SERVER_INSTRUCTIONS,
  SERVER_INSTRUCTIONS_MAX_CHARS,
} from "../src/server.js";
import { openDatabase } from "../src/store/db.js";
import { createKnowledgeStore, type KnowledgeStore } from "../src/store/knowledgeStore.js";
import { ingestSnapshots } from "../src/ingest/snapshotIngest.js";
import { buildIndexStatus } from "../src/tools/statusTools.js";
import type { TypedHit } from "../src/types.js";

const ROOT = resolve(import.meta.dirname, "../..");

type ToolJson = Record<string, unknown>;

async function callToolJson(
  client: Client,
  name: string,
  args: Record<string, unknown>,
): Promise<ToolJson> {
  const res = await client.callTool({ name, arguments: args });
  const text = (res.content[0] as { type: "text"; text: string }).text;
  return JSON.parse(text) as ToolJson;
}

describe("ingestSnapshots", () => {
  let store: KnowledgeStore;

  afterEach(() => {
    store.close();
  });

  // Full production ingests are heavyweight; allow well over the 5s default under load.
  it("ingests existing snapshots into FTS with required document counts", () => {
    store = createKnowledgeStore(openDatabase(":memory:"));

    const result = ingestSnapshots(ROOT, store);

    expect(result.documents).toBeGreaterThan(600);
    expect(store.countByKind("brc")).toBeGreaterThanOrEqual(171);
    expect(store.countByKind("principle")).toBeGreaterThanOrEqual(400);
    expect(store.countByKind("contradiction")).toBeGreaterThanOrEqual(80);

    const testnet = store.getByLocator("ops://testnet");
    expect(testnet).toBeDefined();
    expect(testnet?.kind).toBe("doc");
    expect(testnet?.authority).toBe(3);
    expect(testnet?.revision).toBeTruthy();

    const ordinality = store.getByLocator("ops://ordinality");
    expect(ordinality).toBeDefined();
    expect(ordinality?.kind).toBe("doc");
    // An operator playbook, not a spec: the card itself defers to brc://spec/150.
    expect(ordinality?.authority).toBe(3);
    expect(ordinality?.revision).toBeTruthy();

    const deny = store.getByLocator("repo://deny");
    expect(deny).toBeDefined();
    expect(deny?.kind).toBe("doc");
    expect(deny?.authority).toBe(3);
    expect(deny?.revision).toBeTruthy();

    expect(store.ftsCount()).toBe(result.documents);
    const ftsHits = store.searchFts("testnet");
    expect(ftsHits.length).toBeGreaterThan(0);
    expect(ftsHits.some((hit) => hit.id === "ops:testnet" || /testnet/i.test(hit.title))).toBe(true);
  }, 20_000);

  // Second full ingest in this file. The first often fits in 20s; this one does not under suite load.
  it("persists ingest counts so get_index_status can report them", () => {
    store = createKnowledgeStore(openDatabase(":memory:"));
    ingestSnapshots(ROOT, store);

    const status = buildIndexStatus(ROOT, store);
    expect(status.counts.brcs).toBeGreaterThanOrEqual(171);
    expect(status.counts.essays).toBeGreaterThanOrEqual(400);
    expect(status.counts.education).toBeGreaterThanOrEqual(400);
  }, 60_000);
});

describe("knowledge tools", () => {
  let store: KnowledgeStore;
  let client: Client;

  beforeAll(async () => {
    const created = createServerWithStore({ ...defaultConfig(ROOT), dbPath: ":memory:" });
    store = created.store;
    client = new Client({ name: "test", version: "0.0.1" });
    const [ct, st] = InMemoryTransport.createLinkedPair();
    await Promise.all([created.server.connect(st), client.connect(ct)]);
  }, 30_000);

  afterAll(() => {
    store.close();
  });

  it("search_knowledge for BEEF returns BRC-62 at authority 1", async () => {
    const payload = await callToolJson(client, "search_knowledge", { query: "BEEF" });
    const hits = payload.hits as TypedHit[];
    expect(typeof payload.totalCount).toBe("number");
    expect(payload.totalCount).toBeGreaterThan(0);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.length).toBeLessThanOrEqual(20);
    const hit = hits.find((row) => row.id === "brc:62");
    expect(hit).toBeDefined();
    expect(hit?.authority).toBe(1);
  });

  it("search_knowledge for SPV returns at least one principle or essay", async () => {
    const payload = await callToolJson(client, "search_knowledge", { query: "SPV" });
    const hits = payload.hits as TypedHit[];
    expect(hits.some((row) => row.kind === "principle" || row.kind === "essay")).toBe(true);
  });

  it("search_knowledge pins an explicitly numbered BRC ahead of digit collisions", async () => {
    const payload = await callToolJson(client, "search_knowledge", { query: "BRC-166" });
    const hits = payload.hits as TypedHit[];
    expect(hits[0]?.id).toBe("brc:166");
  });

  it("get_resource for ops://ordinality mentions fail closed", async () => {
    const payload = await callToolJson(client, "get_resource", { uri: "ops://ordinality" });
    expect(payload.uri).toBe("ops://ordinality");
    expect(String(payload.text)).toMatch(/fail closed/i);
    expect(payload.hit).toEqual(expect.objectContaining({ locator: "ops://ordinality" }));
  });

  it("get_resource for repo://deny serves deny-list.json", async () => {
    const payload = await callToolJson(client, "get_resource", { uri: "repo://deny" });
    expect(payload.uri).toBe("repo://deny");
    const parsed = JSON.parse(String(payload.text)) as {
      entries?: Array<{ name?: string }>;
    };
    const names = (parsed.entries ?? []).map((entry) => entry.name);
    expect(names.some((name) => name === "bsv" || name === "js-1sat-ord")).toBe(true);
  });

  it("list_contradictions for SPV includes IT-01", async () => {
    const payload = await callToolJson(client, "list_contradictions", { topic: "SPV" });
    const findings = payload.findings as Array<{ id?: string }>;
    expect(findings.some((finding) => finding.id === "IT-01")).toBe(true);
  });

  it("list_contradictions conflicts_only drops non-conflicts and cross-lens duplicates", async () => {
    const all = await callToolJson(client, "list_contradictions", {});
    const conflicts = await callToolJson(client, "list_contradictions", { conflicts_only: true });
    const allFindings = all.findings as Array<{ id?: string; nature?: string; duplicate_of?: string }>;
    const conflictFindings = conflicts.findings as Array<{
      id?: string;
      nature?: string;
      duplicate_of?: string;
    }>;
    expect(allFindings.length).toBe(84);
    expect(conflictFindings.length).toBe(26);
    expect(
      conflictFindings.some(
        (finding) =>
          finding.nature !== "direct-contradiction" && finding.nature !== "tension",
      ),
    ).toBe(false);
    expect(conflictFindings.some((finding) => Boolean(finding.duplicate_of))).toBe(false);
    expect(conflictFindings.some((finding) => finding.id === "IT-01")).toBe(true);
    // Cross-lens duplicates and non-conflict classifications stay excluded.
    for (const excluded of ["XT-01", "XT-18", "IE-08", "IT-08", "XG-03", "XE-01", "XE-02"]) {
      expect(conflictFindings.some((finding) => finding.id === excluded), excluded).toBe(false);
    }
    expect(
      conflictFindings.some((finding) => finding.nature === "direct-contradiction"),
    ).toBe(true);
  });

  it("search_knowledge relaxes a long multi-concept query instead of returning nothing", async () => {
    // Pure AND over all eight tokens zeroes the pile; the relaxed pass must still surface the
    // Nash essay and the fee-dominant contradiction card (CC's reported failure mode).
    const payload = await callToolJson(client, "search_knowledge", {
      query: "mining timing nash simulations fee dominant regimes deviation",
    });
    const hits = payload.hits as TypedHit[];
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.some((row) => row.id.includes("nash"))).toBe(true);
  });

  it("search_knowledge ranks a doc carrying the literal phrase first", async () => {
    // Both BRC-264 (normative) and "Why I troll" (essay) contain the exact phrase "first-seen rule";
    // a coincidental co-occurrence must not outrank a phrase-bearing document.
    const payload = await callToolJson(client, "search_knowledge", { query: "first seen rule" });
    const hits = payload.hits as TypedHit[];
    expect(hits.length).toBeGreaterThan(0);
    const topDoc = store.getById(hits[0]!.id);
    expect(topDoc?.body.toLowerCase()).toMatch(/first[- ]seen rule/);

    const essayPayload = await callToolJson(client, "search_knowledge", {
      query: "first seen rule",
      filters: { kind: ["essay"] },
    });
    const essayHits = essayPayload.hits as TypedHit[];
    expect(essayHits.length).toBeGreaterThan(0);
    expect(essayHits[0]?.id).toContain("why-i-troll");
  });

  it("returns concise invariant instructions on MCP initialize within budget", () => {
    const instructions = client.getInstructions();
    expect(instructions).toBe(SERVER_INSTRUCTIONS);
    expect(instructions).toBeDefined();
    expect(instructions!.length).toBeGreaterThan(200);
    expect(instructions!.length).toBeLessThanOrEqual(SERVER_INSTRUCTIONS_MAX_CHARS);
    for (const marker of [
      "BRC-100",
      "@bsv/sdk",
      "check_dependency",
      "OP_FALSE OP_RETURN",
      "BSV Broadcaster",
      "network_guard",
      "mainnet",
      'get_resource("policy://agent-failure-modes")',
    ]) {
      expect(instructions, marker).toContain(marker);
    }
  });

  it("serves policy://agent-failure-modes from disk without ingesting it into FTS, and every cited URI resolves", async () => {
    // Must not exist in SQLite FTS so its breadth across topics cannot skew search/investigate rankings.
    expect(store.getByLocator("policy://agent-failure-modes")).toBeUndefined();
    const search = await callToolJson(client, "search_knowledge", {
      query: "Common BSV agent failure modes",
    });
    const searchHits = search.hits as TypedHit[];
    expect(searchHits.some((hit) => hit.locator === "policy://agent-failure-modes")).toBe(false);

    const payload = await callToolJson(client, "get_resource", {
      uri: "policy://agent-failure-modes",
    });
    expect(payload.uri).toBe("policy://agent-failure-modes");
    const text = String(payload.text);
    expect(text).toContain("# Common BSV Agent Failure Modes");
    expect(text).toContain("policy.miningFee.satoshis");
    expect(text).toContain("OP_FALSE OP_RETURN");
    expect(payload.hit).toEqual(
      expect.objectContaining({
        locator: "policy://agent-failure-modes",
        kind: "doc",
        authority: 3,
      }),
    );

    // Every canonical pinned URI cited inside the failure-modes table must resolve cleanly.
    const citedUris = [
      ...new Set(
        text.match(
          /\b(?:svc|web|repo|advisory|ops|brc):\/\/[A-Za-z0-9._/-]+/g,
        ) ?? [],
      ),
    ];
    expect(citedUris.length).toBeGreaterThanOrEqual(10);
    for (const uri of citedUris) {
      const res = await callToolJson(client, "get_resource", { uri });
      expect(String(res.text), uri).not.toContain("not present in the pinned snapshot");
      expect(String(res.text).length, uri).toBeGreaterThan(20);
    }
  });
});
