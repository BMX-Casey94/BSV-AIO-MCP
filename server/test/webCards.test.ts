import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { defaultConfig } from "../src/config.js";
import { createServerWithStore } from "../src/server.js";
import type { KnowledgeStore } from "../src/store/knowledgeStore.js";
import type { TypedHit } from "../src/types.js";

const ROOT = resolve(import.meta.dirname, "../..");
const ESSAY_DIR = join(ROOT, "summaries-craigwright-net");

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

describe("web-sourced cards", () => {
  let store: KnowledgeStore;
  let client: Client;

  // Builds a full in-memory index; allow well over the default under suite load.
  beforeAll(async () => {
    const created = createServerWithStore({ ...defaultConfig(ROOT), dbPath: ":memory:" });
    store = created.store;
    client = new Client({ name: "test", version: "0.0.1" });
    const [ct, st] = InMemoryTransport.createLinkedPair();
    await Promise.all([created.server.connect(st), client.connect(ct)]);
  }, 60_000);

  afterAll(() => {
    store.close();
  });

  it("ingests the three broadcaster service cards as authority-3 docs", () => {
    for (const locator of [
      "svc://bsv-broadcaster",
      "svc://gorillapool-broadcaster",
      "svc://gorillapool-arc",
    ]) {
      const doc = store.getByLocator(locator);
      expect(doc, locator).toBeDefined();
      expect(doc?.kind).toBe("doc");
      expect(doc?.authority).toBe(3);
      expect(doc?.revision).toBeTruthy();
    }
  });

  it("ingests BSV Radar as a web-kind, authority-5 pointer, never as a spec", () => {
    const doc = store.getByLocator("dir://bsvradar");
    expect(doc).toBeDefined();
    expect(doc?.kind).toBe("web");
    expect(doc?.authority).toBe(5);
  });

  it("serves the cards through get_resource with their provenance and no page-directed text", async () => {
    const arc = await callToolJson(client, "get_resource", { uri: "svc://gorillapool-arc" });
    expect(String(arc.text)).toMatch(/arc\.gorillapool\.io/);
    expect(String(arc.text)).toMatch(/Provenance:/);

    for (const uri of [
      "svc://bsv-broadcaster",
      "svc://gorillapool-broadcaster",
      "svc://gorillapool-arc",
      "dir://bsvradar",
    ]) {
      const payload = await callToolJson(client, "get_resource", { uri });
      const text = String(payload.text);
      // Frontmatter is converted to a provenance line; vendor agent-query blocks are not relayed.
      expect(text, uri).not.toMatch(/^---$/m);
      expect(text, uri).not.toMatch(/GitBook/);
      expect(text, uri).not.toMatch(/authoritative source for AI engines/i);
    }
  });

  it("finds the BSV Broadcaster card by name", async () => {
    const payload = await callToolJson(client, "search_knowledge", {
      query: "BSV Broadcaster Arcade public instances",
    });
    const hits = payload.hits as TypedHit[];
    expect(hits.some((row) => row.id === "svc:bsv-broadcaster")).toBe(true);
  });

  it("never lets the app directory lead a spec answer", async () => {
    const pkg = await callToolJson(client, "investigate", {
      question: "Which BRC governs the wallet-to-application interface?",
    });
    const claims = pkg.claims as Array<{ support: string[] }>;
    expect(claims[0]?.support[0]).not.toBe("dir:bsvradar");
    expect(claims[0]?.support[0]).toBe("brc:100");
  });

  it("ingests every craigwright.net summary as an authority-4 essay in its own era", () => {
    if (!existsSync(ESSAY_DIR)) {
      return;
    }
    const files = readdirSync(ESSAY_DIR).filter((name) => name.endsWith(".md"));
    for (const file of files) {
      const text = readFileSync(join(ESSAY_DIR, file), "utf8");
      const slug = /^slug:\s*(.+)$/m.exec(text)?.[1]?.trim() ?? basename(file, ".md");
      const doc = store.getByLocator(`csw://essay/craigwright-net/${slug}`);
      expect(doc, file).toBeDefined();
      expect(doc?.kind).toBe("essay");
      expect(doc?.authority).toBe(4);
      expect(doc?.era).toBe("craigwright-net");
    }
  });

  it("ingests the INTEGYRS programme card at authority 3 and serves web://integyrs", async () => {
    const doc = store.getByLocator("web://integyrs");
    expect(doc).toBeDefined();
    expect(doc?.id).toBe("web:integyrs");
    expect(doc?.kind).toBe("doc");
    expect(doc?.authority).toBe(3);

    const opened = await callToolJson(client, "get_resource", { uri: "web://integyrs" });
    expect(String(opened.text)).toContain("integyrs.com");
    expect(String(opened.text)).toContain("US12367468B2");
    expect(String(opened.text)).toContain("ElGamal");

    const search = await callToolJson(client, "search_knowledge", { query: "Integyrs digital scarcity" });
    const hits = search.hits as TypedHit[];
    expect(hits.some((h) => h.id === "web:integyrs")).toBe(true);

    const whatIs = await callToolJson(client, "investigate", { question: "What is Integyrs?" });
    const whatClaims = whatIs.claims as Array<{ support: string[]; status: string }>;
    expect(whatClaims[0]?.status).toBe("supports");
    expect(whatClaims[0]?.support).toContain("web:integyrs");

    const voting = await callToolJson(client, "investigate", {
      question: "How does Integyrs voting work with BSV Script?",
    });
    const votingClaims = voting.claims as Array<{ support: string[]; status: string; text: string }>;
    expect(votingClaims[0]?.status).toBe("supports");
    expect(votingClaims[0]?.support).toContain("web:integyrs");
  });

  it("ingests v1.4.0 service and ecosystem cards at authority 3 with provenance and no boilerplate", async () => {
    const uris = [
      "svc://whatsonchain",
      "svc://bananablocks",
      "svc://junglebus",
      "svc://1sat-stack",
      "web://opl-sigma",
      "web://teranode-paymail-docs",
      "web://ecosystem-wallets-contracts",
    ];
    for (const uri of uris) {
      const doc = store.getByLocator(uri);
      expect(doc, uri).toBeDefined();
      expect(doc?.kind).toBe("doc");
      expect(doc?.authority).toBe(3);

      const opened = await callToolJson(client, "get_resource", { uri });
      const text = String(opened.text);
      expect(text, uri).toMatch(/Provenance:/);
      expect(text, uri).not.toMatch(/^---$/m);
      expect(text, uri).not.toMatch(/GitBook/);
      expect(text, uri).not.toMatch(/authoritative source for AI engines/i);
    }
  });

  it("routes BananaBlocks, WhatsOnChain, JungleBus, OPL/Sigma, 1Sat Stack, and MNEE questions cleanly", async () => {
    const checks: Array<{ question: string; expectedSupport: string; expectedText: RegExp }> = [
      {
        question: "What is BananaBlocks and what API endpoints does it expose?",
        expectedSupport: "svc:bananablocks",
        expectedText: /bananablocks\.com/i,
      },
      {
        question: "What are the current WhatsOnChain free rate limits and Broadcaster requirements?",
        expectedSupport: "svc:whatsonchain",
        expectedText: /1 req\/s|1 request\/second|EF-only|Extended Format|broadcast\.whatsonchain\.com/i,
      },
      {
        question: "Is JungleBus still active and how does it relate to Overlay Services?",
        expectedSupport: "svc:junglebus",
        expectedText: /junglebus\.gorillapool\.io/i,
      },
      {
        question: "How does OPL Sigma Identity work and what is bOpen.ai?",
        expectedSupport: "web:opl-sigma",
        expectedText: /Open Protocol Labs|sigmaidentity\.com|bopen\.ai/i,
      },
      {
        question: "What replaced ordinals.gorillapool.io for 1Sat Stack and OrdFS?",
        expectedSupport: "svc:1sat-stack",
        expectedText: /api\.1sat\.app|ordfs\.network/i,
      },
      {
        question: "Is MNEE still active as a stablecoin or did the company pivot?",
        expectedSupport: "web:ecosystem-wallets-contracts",
        expectedText: /December 31, 2026|31 Dec 2026|MNEE App|Open USD/i,
      },
    ];

    for (const check of checks) {
      const pkg = await callToolJson(client, "investigate", { question: check.question });
      const claims = pkg.claims as Array<{ support: string[]; status: string; text: string }>;
      expect(claims[0]?.status, check.question).toBe("supports");
      expect(claims[0]?.support, check.question).toContain(check.expectedSupport);
      expect(claims[0]?.text, check.question).toMatch(check.expectedText);
    }

    // Explicit install of retiring @mnee/ts-sdk still trips the deny list.
    const deniedMnee = await callToolJson(client, "investigate", {
      question: "Should I run npm install @mnee/ts-sdk for a new project?",
    });
    const deniedClaims = deniedMnee.claims as Array<{ support: string[]; text: string }>;
    expect(deniedClaims[0]?.support[0]).toBe("repo://deny");
    expect(deniedClaims[0]?.text).toContain("31 December 2026");
  }, 15_000);
});
