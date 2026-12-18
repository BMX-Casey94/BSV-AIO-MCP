import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { defaultConfig } from "../src/config.js";
import { refreshAdvisories, type SecurityAdvisoriesFile } from "../src/ingest/fetchAdvisories.js";
import { createServerWithStore } from "../src/server.js";
import type { KnowledgeStore } from "../src/store/knowledgeStore.js";
import type { ConformanceVectorResult, TypedHit } from "../src/types.js";

const ROOT = resolve(import.meta.dirname, "../..");

async function callToolJson<T>(
  client: Client,
  name: string,
  args: Record<string, unknown>,
): Promise<T> {
  const res = await client.callTool({ name, arguments: args });
  const text = (res.content[0] as { type: "text"; text: string }).text;
  return JSON.parse(text) as T;
}

describe("refreshAdvisories", () => {
  it("refuses to run without allowRefresh", async () => {
    await expect(
      refreshAdvisories({
        root: ROOT,
        repos: ["bsv-blockchain/ts-stack"],
        allowRefresh: false,
        fetch: (async () => {
          throw new Error("network must not be called");
        }) as typeof fetch,
      }),
    ).rejects.toThrow(/BSV_AIO_ALLOW_REFRESH/);
  });

  it("merges repository advisories with global reviewed patch versions and enforces 80% retention", async () => {
    const root = mkdtempSync(join(tmpdir(), "bsv-aio-adv-"));
    try {
      mkdirSync(join(root, "reference"), { recursive: true });
      const mockFetch = (async (url: string | URL) => {
        const href = String(url);
        if (href.includes("/repos/bsv-blockchain/ts-stack/security-advisories")) {
          return new Response(
            JSON.stringify([
              {
                ghsa_id: "GHSA-test-0001-aaaa",
                cve_id: "CVE-2026-99999",
                severity: "high",
                state: "published",
                published_at: "2026-07-06T23:34:55Z",
                updated_at: "2026-07-06T23:34:56Z",
                withdrawn_at: null,
                html_url: "https://github.com/bsv-blockchain/ts-stack/security/advisories/GHSA-test-0001-aaaa",
                summary: "Test createAction output redirection",
                description: "Detailed advisory prose.",
                vulnerabilities: [
                  {
                    package: { ecosystem: "npm", name: "@bsv/wallet-toolbox" },
                    vulnerable_version_range: "<= 2.1.21",
                    patched_versions: null,
                  },
                ],
              },
              {
                ghsa_id: "GHSA-withdrawn-0002",
                severity: "low",
                state: "published",
                published_at: "2026-01-01T00:00:00Z",
                withdrawn_at: "2026-02-01T00:00:00Z",
                summary: "Withdrawn advisory must be skipped",
              },
            ]),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        if (href.includes("/advisories/GHSA-test-0001-aaaa")) {
          return new Response(
            JSON.stringify({
              ghsa_id: "GHSA-test-0001-aaaa",
              cve_id: "CVE-2026-99999",
              nvd_published_at: "2026-09-24T17:17:05Z",
              vulnerabilities: [
                {
                  package: { ecosystem: "npm", name: "@bsv/wallet-toolbox" },
                  vulnerable_version_range: ">= 1.1.47, < 2.4.0",
                  first_patched_version: "2.4.0",
                },
              ],
            }),
            { status: 200, headers: { "content-type": "application/json" } },
          );
        }
        return new Response("Not Found", { status: 404 });
      }) as typeof fetch;

      const result = await refreshAdvisories({
        root,
        repos: ["bsv-blockchain/ts-stack"],
        allowRefresh: true,
        fetch: mockFetch,
      });
      expect(result.count).toBe(1);
      const written = JSON.parse(
        readFileSync(join(root, "reference", "security-advisories.json"), "utf8"),
      ) as SecurityAdvisoriesFile;
      expect(written.count).toBe(1);
      expect(written.advisories[0]?.ghsa_id).toBe("GHSA-test-0001-aaaa");
      expect(written.advisories[0]?.nvd_published_at).toBe("2026-09-24T17:17:05Z");
      expect(written.advisories[0]?.vulnerabilities[0]?.patched_versions).toBe("2.4.0");
      expect(written.advisories[0]?.vulnerabilities[0]?.vulnerable_version_range).toBe(
        ">= 1.1.47, < 2.4.0",
      );

      // Seed 5 advisories then attempt a 1-advisory refresh -> 80% guard refuses.
      writeFileSync(
        join(root, "reference", "security-advisories.json"),
        JSON.stringify({ count: 5, advisories: [] }),
      );
      await expect(
        refreshAdvisories({
          root,
          repos: ["bsv-blockchain/ts-stack"],
          allowRefresh: true,
          fetch: mockFetch,
        }),
      ).rejects.toThrow(/80%/);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});

describe("pinned 2026 security advisories, stack facts, and BRC-100 conformance vectors", () => {
  let store: KnowledgeStore;
  let client: Client;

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

  it("finds GHSA-qp3j-h5xf-p2p7 and GHSA-36f9-7rg5-cpf8 / CVE-2026-56744 via search_knowledge", async () => {
    const trustBoundary = await callToolJson<{ hits: TypedHit[] }>(client, "search_knowledge", {
      query: "GHSA-qp3j-h5xf-p2p7",
    });
    expect(trustBoundary.hits.some((h) => h.id === "advisory:GHSA-qp3j-h5xf-p2p7")).toBe(true);

    const createActionAdv = await callToolJson<{ hits: TypedHit[] }>(client, "search_knowledge", {
      query: "CVE-2026-56744",
    });
    expect(createActionAdv.hits.some((h) => h.id === "advisory:GHSA-36f9-7rg5-cpf8")).toBe(true);

    const byGhsa = await callToolJson<{ hits: TypedHit[] }>(client, "search_knowledge", {
      query: "GHSA-36f9-7rg5-cpf8",
    });
    expect(byGhsa.hits.some((h) => h.id === "advisory:GHSA-36f9-7rg5-cpf8")).toBe(true);
  });

  it("serves advisory://index and individual advisory://{GHSA-ID} cards via get_resource", async () => {
    const idx = await callToolJson<{ text: string }>(client, "get_resource", {
      uri: "advisory://index",
    });
    const parsed = JSON.parse(idx.text) as SecurityAdvisoriesFile;
    expect(parsed.count).toBeGreaterThanOrEqual(8);

    const card = await callToolJson<{ text: string; hit: TypedHit }>(client, "get_resource", {
      uri: "advisory://GHSA-36f9-7rg5-cpf8",
    });
    expect(card.text).toContain("CVE-2026-56744");
    expect(card.text).toContain("2.4.0");
    expect(card.hit.authority).toBe(2);
  });

  it("pins ts-stack Generated Stack Facts with current package versions and conformance totals", async () => {
    const facts = await callToolJson<{ text: string }>(client, "get_resource", {
      uri: "repo://ts-stack/docs/reference/stack-facts.md",
    });
    expect(facts.text).toContain("@bsv/wallet-toolbox-client");
    expect(facts.text).toContain("@bsv/message-box-client");
    expect(facts.text).toContain("Conformance corpus");
  });

  it("serves ts-stack BRC-100 conformance vectors via get_conformance_vector", async () => {
    const res = await callToolJson<ConformanceVectorResult>(client, "get_conformance_vector", {
      domain: "ts-stack-brc100",
      case: "createaction",
    });
    expect(res.found).toBe(true);
    expect(res.hit?.kind).toBe("test");
    expect(res.hit?.authority).toBe(0);
    const body = res.body as { vectors?: unknown[] };
    expect(Array.isArray(body.vectors)).toBe(true);
    expect((body.vectors ?? []).length).toBeGreaterThanOrEqual(50);
  });

  it("investigate leads versioned vulnerability questions with advisory cards, not package identity cards", async () => {
    const vuln = await callToolJson<{
      hits: TypedHit[];
      claims: Array<{ text: string; support: string[]; status: string }>;
      recommended_next: Array<{ tool?: string }>;
    }>(client, "investigate", {
      question: "Is @bsv/wallet-toolbox 2.1.21 vulnerable?",
    });
    expect(vuln.hits[0]?.id).toMatch(/^advisory:GHSA-/);
    expect(vuln.claims[0]?.status).toBe("supports");
    expect(vuln.claims[0]?.text).toContain("vulnerable");
    expect(vuln.claims[0]?.text).toContain("CVE-2026-56744");
    expect(vuln.claims[0]?.text).toContain("2.13.2");
    expect(vuln.recommended_next.some((r) => r.tool === "check_dependency")).toBe(true);

    const patched = await callToolJson<{
      claims: Array<{ text: string; status: string }>;
    }>(client, "investigate", {
      question: "Is @bsv/wallet-toolbox 2.19.1 vulnerable?",
    });
    expect(patched.claims[0]?.status).toBe("supports");
    expect(patched.claims[0]?.text).toMatch(/No pinned security advisory.*affects @bsv\/wallet-toolbox@2\.19\.1/i);

    const explicitCve = await callToolJson<{
      hits: TypedHit[];
      claims: Array<{ text: string; support: string[]; status: string }>;
    }>(client, "investigate", {
      question: "What is CVE-2026-56744?",
    });
    expect(explicitCve.hits[0]?.id).toBe("advisory:GHSA-36f9-7rg5-cpf8");
    expect(explicitCve.claims[0]?.support).toContain("advisory:GHSA-36f9-7rg5-cpf8");

    const unknownCve = await callToolJson<{
      hits: TypedHit[];
      claims: Array<{ status: string }>;
      gaps: string[];
    }>(client, "investigate", {
      question: "What is CVE-2026-99999?",
    });
    expect(unknownCve.claims[0]?.status).toBe("insufficient");
    expect(unknownCve.hits).toEqual([]);
    expect(unknownCve.gaps.some((g) => g.includes("CVE-2026-99999"))).toBe(true);
  });
});

describe("SQLite startup cache and read-only enforcement", () => {
  it("reuses a matching on-disk SQLite cache without re-ingesting and rejects writes on the serving handle", () => {
    const dir = mkdtempSync(join(tmpdir(), "bsv-aio-cache-"));
    const dbPath = join(dir, "knowledge.sqlite");
    try {
      const cold = createServerWithStore({ ...defaultConfig(ROOT), dbPath });
      expect(cold.cacheHit).toBe(false);
      expect(cold.store.countByKind("brc")).toBeGreaterThanOrEqual(270);
      // Serving handle must be strictly read-only.
      expect(() => cold.store.setMeta("probe.write", "forbidden")).toThrow();

      // A second concurrent client opening the same file hits the cache immediately, read-only.
      const warm = createServerWithStore({ ...defaultConfig(ROOT), dbPath });
      expect(warm.cacheHit).toBe(true);
      expect(warm.store.countByKind("brc")).toBe(cold.store.countByKind("brc"));
      expect(() => warm.store.setMeta("probe.write", "forbidden")).toThrow();

      warm.store.close();
      cold.store.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 60_000);
});
