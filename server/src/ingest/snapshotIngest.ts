import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join, relative } from "node:path";
import {
  hashSnapshotSet,
  readBrcIndexMeta,
  snapshotFetchedAt,
} from "./indexManifest.js";
import { ingestRepoCards, ingestTier0Cards } from "./tier0Ingest.js";
import type { KnowledgeStore, StoredDocument } from "../store/knowledgeStore.js";
import type { HitKind, Language } from "../types.js";

export type IngestOptions = {
  tier0Root?: string;
  tier1Root?: string;
};

export type IngestResult = {
  documents: number;
  packages: number;
  symbols: number;
};

type Frontmatter = {
  title?: string;
  slug?: string;
  era?: string;
  date?: string;
};

type BrcIndexFile = {
  brcs?: BrcRow[];
};

type BrcRow = {
  number?: unknown;
  id?: unknown;
  title?: unknown;
  category?: unknown;
  path?: unknown;
  authority?: unknown;
};

type ContradictionFile = {
  generated?: unknown;
  findings?: ContradictionFinding[];
};

type ContradictionFinding = {
  id?: unknown;
  topic?: unknown;
  nature?: unknown;
  severity?: unknown;
  position_a?: ContradictionPosition;
  position_b?: ContradictionPosition;
};

type ContradictionPosition = {
  claim?: unknown;
  sources?: Array<{ title?: unknown; quote?: unknown }>;
};

type DenyListFile = {
  purpose?: unknown;
  entries?: Array<{
    name?: unknown;
    reason?: unknown;
    successor?: unknown;
  }>;
};

type SecurityAdvisoriesFile = {
  advisories?: Array<{
    ghsa_id?: unknown;
    cve_id?: unknown;
    repo?: unknown;
    severity?: unknown;
    published_at?: unknown;
    updated_at?: unknown;
    nvd_published_at?: unknown;
    html_url?: unknown;
    summary?: unknown;
    cvss?: { score?: unknown; vector_string?: unknown } | null;
    cwes?: Array<{ cwe_id?: unknown; name?: unknown }>;
    vulnerabilities?: Array<{
      ecosystem?: unknown;
      package?: unknown;
      vulnerable_version_range?: unknown;
      patched_versions?: unknown;
    }>;
    references?: unknown;
    description?: unknown;
  }>;
};

export function ingestSnapshots(
  root: string,
  store: KnowledgeStore,
  options?: IngestOptions,
): IngestResult {
  const tier0Root = options?.tier0Root ?? join(root, "reference", "tier0");
  const tier1Root = options?.tier1Root ?? join(root, "reference", "tier1");
  const brc = readBrcIndexMeta(root);
  const fetchedAt = snapshotFetchedAt(root, brc.generated);
  const snapshotRevision = hashSnapshotSet(root);
  const brcRevision = brc.revision || snapshotRevision;

  const documents: StoredDocument[] = [];

  documents.push(...ingestEssays(root, fetchedAt, snapshotRevision));
  documents.push(...ingestEducation(root, fetchedAt, snapshotRevision));
  documents.push(...ingestBrcs(root, fetchedAt, brcRevision));
  documents.push(...ingestContradictions(root, fetchedAt, snapshotRevision));
  documents.push(...ingestCuratedCards(root, fetchedAt, snapshotRevision));
  documents.push(...ingestDenyList(root, fetchedAt, snapshotRevision));
  documents.push(...ingestSecurityAdvisories(root, fetchedAt, snapshotRevision));
  documents.push(...ingestTrainingGuide(root, fetchedAt, snapshotRevision));
  documents.push(...ingestAcademy(root, fetchedAt, snapshotRevision));
  documents.push(...ingestPatents(root, fetchedAt, snapshotRevision));

  return store.transaction(() => {
    store.clearDocuments();
    for (const doc of documents) {
      store.insertDocument(doc);
    }
    const tier0 = existsSync(tier0Root)
      ? ingestTier0Cards(tier0Root, store, { revision: snapshotRevision, fetched_at: fetchedAt })
      : { packages: 0, symbols: 0, documents: 0 };
    const tier1 = existsSync(tier1Root)
      ? ingestRepoCards(tier1Root, store, { revision: snapshotRevision, fetched_at: fetchedAt }, "Tier 1")
      : { packages: 0, symbols: 0, documents: 0 };
    const total = documents.length + tier0.documents + tier1.documents;
    store.setMeta("count.brcs", String(countKind(documents, "brc")));
    store.setMeta("count.essays", String(countKind(documents, "essay")));
    store.setMeta("count.education", String(countKind(documents, "principle")));
    store.setMeta("count.contradictions", String(countKind(documents, "contradiction")));
    store.setMeta("count.patents", String(countKind(documents, "patent")));
    store.setMeta(
      "count.advisories",
      String(documents.filter((doc) => doc.id.startsWith("advisory:")).length),
    );
    store.setMeta("count.documents", String(total));
    return {
      documents: total,
      packages: tier0.packages + tier1.packages,
      symbols: tier0.symbols + tier1.symbols,
    };
  });
}

function countKind(documents: StoredDocument[], kind: HitKind): number {
  return documents.filter((doc) => doc.kind === kind).length;
}

function ingestEssays(root: string, fetchedAt: string, revision: string): StoredDocument[] {
  const dirs: Array<{ dir: string; era: string }> = [
    { dir: join(root, "summaries"), era: "substack" },
    { dir: join(root, "summaries-medium"), era: "medium" },
    // craigwright.net research articles (2026). Same authority-4 essay band as the other eras;
    // a separate era keeps them from being mislabelled as Substack posts.
    { dir: join(root, "summaries-craigwright-net"), era: "craigwright-net" },
  ];
  const out: StoredDocument[] = [];
  for (const { dir, era } of dirs) {
    for (const abs of listMarkdown(dir)) {
      const text = readFileSync(abs, "utf8");
      const fm = parseFrontmatter(text);
      const slug = fm.slug || basename(abs, ".md");
      const title = fm.title || firstHeading(text) || slug;
      // Frontmatter feeds title/slug; it is not content and must not leak into excerpts.
      const body = text.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n/, "");
      out.push(
        document({
          id: `essay:${era}:${slug}`,
          kind: "essay",
          authority: 4,
          title,
          locator: `csw://essay/${era}/${slug}`,
          revision,
          fetched_at: fetchedAt,
          language: "prose",
          era,
          body,
        }),
      );
    }
  }
  return out;
}

function ingestEducation(root: string, fetchedAt: string, revision: string): StoredDocument[] {
  const dir = join(root, "education");
  const out: StoredDocument[] = [];
  for (const abs of listMarkdown(dir)) {
    const text = readFileSync(abs, "utf8");
    const fm = parseFrontmatter(text);
    const rel = posixRel(root, abs);
    const parsed = parseEducationName(basename(abs));
    const era = fm.era || parsed.era;
    const slug = fm.slug || parsed.slug;
    const title = fm.title || firstHeading(text) || slug;
    out.push(
      document({
        id: `principle:${era}:${slug}`,
        kind: "principle",
        authority: 4,
        title,
        locator: rel,
        revision,
        fetched_at: fetchedAt,
        language: "prose",
        era,
        body: text,
      }),
    );
  }
  return out;
}

function ingestBrcs(root: string, fetchedAt: string, revision: string): StoredDocument[] {
  const raw = JSON.parse(readFileSync(join(root, "reference", "brc_index.json"), "utf8")) as BrcIndexFile;
  const rows = Array.isArray(raw.brcs) ? raw.brcs : [];
  const out: StoredDocument[] = [];
  for (const row of rows) {
    const number = typeof row.number === "number" ? row.number : undefined;
    if (number === undefined) {
      continue;
    }
    const category = typeof row.category === "string" ? row.category : "";
    const title = typeof row.title === "string" ? row.title : `BRC-${number}`;
    const path = typeof row.path === "string" ? row.path : "";
    const catalogueId = typeof row.id === "string" ? row.id : `BRC-${number}`;
    const authority =
      typeof row.authority === "number" ? row.authority : category === "opinions" ? 4 : 1;
    // When the gated refresh has pinned the BRC body, the card quotes the real markdown. The
    // header stays a plain title line — never "Category:/Path:" — so the catalogue-stub
    // detector in investigate only fires when the body genuinely is absent.
    const pinnedBody = readPinnedBrcBody(root, number);
    out.push(
      document({
        id: `brc:${number}`,
        kind: "brc",
        authority,
        title,
        locator: path ? `bsv-blockchain/BRCs/${path}` : `brc://spec/${number}`,
        revision,
        fetched_at: fetchedAt,
        language: "spec",
        era: null,
        body: pinnedBody
          ? `${catalogueId} ${title}\n\n${pinnedBody}`
          : [`${catalogueId} ${title}`, category ? `Category: ${category}` : "", path ? `Path: ${path}` : ""]
              .filter(Boolean)
              .join("\n"),
      }),
    );
  }
  return out;
}

/** The gated refresh pins each BRC body as `reference/brcs/NNNN.md`; absent means catalogue-only. */
function readPinnedBrcBody(root: string, number: number): string {
  if (!Number.isInteger(number) || number < 0 || number > 9999) {
    return "";
  }
  const abs = join(root, "reference", "brcs", `${String(number).padStart(4, "0")}.md`);
  return existsSync(abs) ? readFileSync(abs, "utf8").trim() : "";
}

function ingestContradictions(root: string, fetchedAt: string, revision: string): StoredDocument[] {
  const abs = join(root, "substack-articles", "contradictions.json");
  const raw = JSON.parse(readFileSync(abs, "utf8")) as ContradictionFile;
  const findings = Array.isArray(raw.findings) ? raw.findings : [];
  const out: StoredDocument[] = [];
  for (const finding of findings) {
    const id = typeof finding.id === "string" ? finding.id : undefined;
    if (!id) {
      continue;
    }
    const topic = typeof finding.topic === "string" ? finding.topic : id;
    const nature = typeof finding.nature === "string" ? finding.nature : "";
    const severity = typeof finding.severity === "string" ? finding.severity : "";
    out.push(
      document({
        id: `contradiction:${id}`,
        kind: "contradiction",
        authority: 4,
        title: topic,
        locator: `csw://contradictions/${id}`,
        revision,
        fetched_at: fetchedAt,
        language: "prose",
        era: null,
        body: formatContradiction(finding, topic, nature, severity),
      }),
    );
  }
  return out;
}

function ingestCuratedCards(root: string, fetchedAt: string, revision: string): StoredDocument[] {
  return [
    markdownDoc({
      root,
      rel: "reference/testnet-ops.md",
      id: "ops:testnet",
      locator: "ops://testnet",
      fallbackTitle: "Testnet operations",
      authority: 3,
      language: "prose",
      fetchedAt,
      revision,
    }),
    markdownDoc({
      root,
      rel: "reference/ordinality-rules.md",
      id: "ops:ordinality",
      locator: "ops://ordinality",
      fallbackTitle: "Ordinality and provenance",
      // An operator playbook, not a spec: the card itself defers to brc://spec/150, and the
      // authority model puts ops cards at 3.
      authority: 3,
      language: "prose",
      fetchedAt,
      revision,
    }),
    markdownDoc({
      root,
      rel: "reference/teranode-benchmarks.md",
      id: "fact:teranode-benchmarks",
      locator: "fact://teranode-benchmarks",
      fallbackTitle: "Teranode throughput benchmarks",
      // Curated benchmark facts with conditions and sources inline; not a spec, not an essay.
      authority: 3,
      language: "prose",
      fetchedAt,
      revision,
    }),
    markdownDoc({
      root,
      rel: "reference/bitcoin-scaling-history.md",
      id: "analysis:bitcoin-scaling-history",
      locator: "analysis://bitcoin-scaling-history",
      fallbackTitle: "Bitcoin's 2014–2017 direction change",
      // Attributed third-party analysis (Casey, @BSVCasey) with documented/disputed/unproven
      // tiers inline. Essay-tier authority: one analyst's sourced interpretation, never
      // corpus-verified fact.
      authority: 4,
      language: "prose",
      fetchedAt,
      revision,
    }),
    // Public broadcaster services (reference/web/). Operational service documentation read from
    // the vendors' own pages: authority 3, the ops-card band. Never a spec source.
    markdownDoc({
      root,
      rel: "reference/web/bsv-broadcaster.md",
      id: "svc:bsv-broadcaster",
      locator: "svc://bsv-broadcaster",
      fallbackTitle: "BSV Broadcaster",
      authority: 3,
      language: "prose",
      fetchedAt,
      revision,
    }),
    markdownDoc({
      root,
      rel: "reference/web/gorillapool-broadcaster.md",
      id: "svc:gorillapool-broadcaster",
      locator: "svc://gorillapool-broadcaster",
      fallbackTitle: "GorillaPool public broadcaster hosts",
      authority: 3,
      language: "prose",
      fetchedAt,
      revision,
    }),
    markdownDoc({
      root,
      rel: "reference/web/gorillapool-arc.md",
      id: "svc:gorillapool-arc",
      locator: "svc://gorillapool-arc",
      fallbackTitle: "GorillaPool ARC",
      authority: 3,
      language: "prose",
      fetchedAt,
      revision,
    }),
    markdownDoc({
      root,
      rel: "reference/web/whatsonchain.md",
      id: "svc:whatsonchain",
      locator: "svc://whatsonchain",
      fallbackTitle: "WhatsOnChain",
      authority: 3,
      language: "prose",
      fetchedAt,
      revision,
    }),
    markdownDoc({
      root,
      rel: "reference/web/bananablocks.md",
      id: "svc:bananablocks",
      locator: "svc://bananablocks",
      fallbackTitle: "BananaBlocks",
      authority: 3,
      language: "prose",
      fetchedAt,
      revision,
    }),
    markdownDoc({
      root,
      rel: "reference/web/junglebus.md",
      id: "svc:junglebus",
      locator: "svc://junglebus",
      fallbackTitle: "JungleBus",
      authority: 3,
      language: "prose",
      fetchedAt,
      revision,
    }),
    markdownDoc({
      root,
      rel: "reference/web/1sat-stack.md",
      id: "svc:1sat-stack",
      locator: "svc://1sat-stack",
      fallbackTitle: "1Sat Stack, OrdFS, and Hosted 1Sat Services",
      authority: 3,
      language: "prose",
      fetchedAt,
      revision,
    }),
    markdownDoc({
      root,
      rel: "reference/web/opl-sigma.md",
      id: "web:opl-sigma",
      locator: "web://opl-sigma",
      fallbackTitle: "Open Protocol Labs (OPL), bOpen, Sigma Identity, and Bitcoin Schema",
      authority: 3,
      language: "prose",
      fetchedAt,
      revision,
    }),
    markdownDoc({
      root,
      rel: "reference/web/teranode-paymail-docs.md",
      id: "web:teranode-paymail-docs",
      locator: "web://teranode-paymail-docs",
      fallbackTitle: "Teranode, Official BSV Documentation, Paymail, and SPV Infrastructure",
      authority: 3,
      language: "prose",
      fetchedAt,
      revision,
    }),
    markdownDoc({
      root,
      rel: "reference/web/ecosystem-wallets-contracts.md",
      id: "web:ecosystem-wallets-contracts",
      locator: "web://ecosystem-wallets-contracts",
      fallbackTitle: "BSV Wallets, Smart Contracts (sCrypt), and Token Stacks (STAS / MNEE)",
      authority: 3,
      language: "prose",
      fetchedAt,
      revision,
    }),
    // Third-party app directory. Authority 5 and kind "web": searchable and citable as a
    // pointer, but never able to lead a spec, implementation or design answer.
    markdownDoc({
      root,
      rel: "reference/web/bsvradar.md",
      id: "dir:bsvradar",
      locator: "dir://bsvradar",
      fallbackTitle: "BSV Radar",
      authority: 5,
      kind: "web",
      language: "prose",
      fetchedAt,
      revision,
    }),
    // INTEGYRS experimental BSV digital-ownership / voting programme documentation
    // (https://integyrs.com). Authority 3 (project/vendor documentation band): searchable and
    // citable for Integyrs questions, never able to outrank BRCs or Tier 0/1 SDKs.
    markdownDoc({
      root,
      rel: "reference/web/integyrs.md",
      id: "web:integyrs",
      locator: "web://integyrs",
      fallbackTitle: "INTEGYRS",
      authority: 3,
      language: "prose",
      fetchedAt,
      revision,
    }),
  ].filter((doc): doc is StoredDocument => doc !== undefined);
}

/**
 * Patent prior-art domain (reference/patents/, see SCHEMA.md). Summary cards are the
 * retrievable layer (kind "patent", authority 4 — analysis-tier, never a spec source);
 * family full texts stay on disk and open via get_resource("patent://family/<KEY>/full").
 * The concept map is a curated navigation card. Absent directory => domain not yet built.
 */
function ingestPatents(root: string, fetchedAt: string, revision: string): StoredDocument[] {
  const base = join(root, "reference", "patents");
  if (!existsSync(base)) {
    return [];
  }
  const out: StoredDocument[] = [];
  for (const abs of listMarkdown(join(base, "summaries"))) {
    const text = readFileSync(abs, "utf8");
    const key = basename(abs, ".md");
    out.push(
      document({
        id: `patent:${key}`,
        kind: "patent",
        authority: 4,
        title: firstHeading(text) || `Patent family ${key}`,
        locator: `patent://family/${key}`,
        revision,
        fetched_at: fetchedAt,
        language: "prose",
        era: null,
        body: text,
      }),
    );
  }
  // concept-map.md is deliberately NOT ingested: a 95 KB navigation doc mentioning every
  // theme would win generic FTS on any technical question. It is served on demand via
  // getResource("patent://concept-map"), exactly as brc://index serves the BRC catalogue.
  return out;
}

function ingestDenyList(root: string, fetchedAt: string, revision: string): StoredDocument[] {
  const abs = join(root, "reference", "deny-list.json");
  if (!existsSync(abs)) {
    throw new Error("Required consume file is missing: reference/deny-list.json");
  }
  const raw = JSON.parse(readFileSync(abs, "utf8")) as DenyListFile;
  const purpose = typeof raw.purpose === "string" ? raw.purpose : "Packages the MCP must never recommend for new work.";
  const entries = Array.isArray(raw.entries) ? raw.entries : [];
  const lines = entries.map((entry) => {
    const name = typeof entry.name === "string" ? entry.name : "unknown";
    const reason = typeof entry.reason === "string" ? entry.reason : "";
    const successor = typeof entry.successor === "string" ? ` Successor: ${entry.successor}.` : "";
    return `- ${name}: ${reason}${successor}`;
  });
  return [
    document({
      id: "repo:deny",
      kind: "doc",
      authority: 3,
      title: "Package deny list",
      locator: "repo://deny",
      revision,
      fetched_at: fetchedAt,
      language: "prose",
      era: null,
      body: [purpose, ...lines].join("\n"),
    }),
  ];
}

function ingestSecurityAdvisories(
  root: string,
  fetchedAt: string,
  revision: string,
): StoredDocument[] {
  const abs = join(root, "reference", "security-advisories.json");
  if (!existsSync(abs)) {
    return [];
  }
  const raw = JSON.parse(readFileSync(abs, "utf8")) as SecurityAdvisoriesFile;
  const rows = Array.isArray(raw.advisories) ? raw.advisories : [];
  const out: StoredDocument[] = [];
  for (const row of rows) {
    const ghsaId = typeof row.ghsa_id === "string" ? row.ghsa_id.trim() : "";
    if (!ghsaId) {
      continue;
    }
    const cveId = typeof row.cve_id === "string" && row.cve_id.trim() ? row.cve_id.trim() : null;
    const repo = typeof row.repo === "string" ? row.repo.trim() : "";
    const severity = typeof row.severity === "string" ? row.severity.trim() : "unknown";
    const publishedAt = typeof row.published_at === "string" ? row.published_at.trim() : "";
    const updatedAt = typeof row.updated_at === "string" ? row.updated_at.trim() : "";
    const nvdPublishedAt =
      typeof row.nvd_published_at === "string" && row.nvd_published_at.trim()
        ? row.nvd_published_at.trim()
        : null;
    const htmlUrl = typeof row.html_url === "string" ? row.html_url.trim() : "";
    const summary = typeof row.summary === "string" ? row.summary.trim() : ghsaId;
    const description = typeof row.description === "string" ? row.description.trim() : "";

    const headerLines = [
      `# ${ghsaId}${cveId ? ` (${cveId})` : ""} — ${summary}`,
      "",
      `- **GHSA ID:** ${ghsaId}`,
      ...(cveId ? [`- **CVE ID:** ${cveId}`] : []),
      `- **Severity:** ${severity}`,
      ...(repo ? [`- **Repository:** ${repo}`] : []),
      ...(publishedAt ? [`- **Published:** ${publishedAt}`] : []),
      ...(nvdPublishedAt ? [`- **NVD Published:** ${nvdPublishedAt}`] : []),
      ...(updatedAt ? [`- **Updated:** ${updatedAt}`] : []),
      ...(htmlUrl ? [`- **Source:** ${htmlUrl}`] : []),
    ];

    if (row.cvss && typeof row.cvss.score === "number") {
      const vec =
        typeof row.cvss.vector_string === "string" && row.cvss.vector_string.trim()
          ? ` (${row.cvss.vector_string.trim()})`
          : "";
      headerLines.push(`- **CVSS:** ${row.cvss.score}${vec}`);
    }

    const cwes = (Array.isArray(row.cwes) ? row.cwes : [])
      .map((c) => {
        const id = typeof c?.cwe_id === "string" ? c.cwe_id.trim() : "";
        const name = typeof c?.name === "string" ? c.name.trim() : "";
        return id ? (name ? `${id} (${name})` : id) : "";
      })
      .filter(Boolean);
    if (cwes.length > 0) {
      headerLines.push(`- **CWEs:** ${cwes.join("; ")}`);
    }

    const vulns = (Array.isArray(row.vulnerabilities) ? row.vulnerabilities : [])
      .map((v) => {
        const pkg = typeof v?.package === "string" ? v.package.trim() : "";
        if (!pkg) {
          return "";
        }
        const range =
          typeof v?.vulnerable_version_range === "string" && v.vulnerable_version_range.trim()
            ? v.vulnerable_version_range.trim()
            : "unspecified";
        const patched =
          typeof v?.patched_versions === "string" && v.patched_versions.trim()
            ? v.patched_versions.trim()
            : "none recorded";
        return `| \`${pkg}\` | ${range} | ${patched} |`;
      })
      .filter(Boolean);

    const sections = [headerLines.join("\n")];
    if (vulns.length > 0) {
      sections.push(
        ["## Affected packages", "", "| Package | Vulnerable range | Patched |", "| --- | --- | --- |", ...vulns].join(
          "\n",
        ),
      );
    }
    if (description) {
      sections.push(`## Details\n\n${description}`);
    }

    out.push(
      document({
        id: `advisory:${ghsaId}`,
        kind: "doc",
        authority: 2,
        title: `${ghsaId}${cveId ? ` (${cveId})` : ""} [${severity}] — ${summary}`,
        locator: `advisory://${ghsaId}`,
        revision,
        fetched_at: fetchedAt,
        language: "prose",
        era: null,
        body: sections.join("\n\n"),
      }),
    );
  }
  return out;
}

function ingestTrainingGuide(root: string, fetchedAt: string, revision: string): StoredDocument[] {
  const abs = join(root, "reference", "brc-llm-training-guide.txt");
  if (!existsSync(abs)) {
    return [];
  }
  const text = readFileSync(abs, "utf8");
  return [
    document({
      id: "brc:guide",
      kind: "doc",
      authority: 3,
      title: firstHeading(text) || "BRC LLM training guide",
      locator: "brc://guide",
      revision,
      fetched_at: fetchedAt,
      language: "spec",
      era: null,
      body: text,
    }),
  ];
}

type AcademyManifest = {
  pages?: Array<{ tree?: unknown; slug?: unknown; source?: unknown }>;
};

/**
 * One card per snapshotted academy/Rúnar docs page. The GitBook "Agent Instructions" footer on
 * every academy page advertises a live `?ask=` endpoint; we serve a committed snapshot and never
 * call it, so that boilerplate is stripped and only the substantive content is kept verbatim.
 */
function ingestAcademy(root: string, fetchedAt: string, revision: string): StoredDocument[] {
  const base = join(root, "reference", "academy");
  if (!existsSync(base)) {
    return [];
  }
  const sources = new Map<string, string>();
  const manifestPath = join(base, "manifest.json");
  if (existsSync(manifestPath)) {
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8")) as AcademyManifest;
    for (const page of Array.isArray(manifest.pages) ? manifest.pages : []) {
      if (typeof page.tree === "string" && typeof page.slug === "string") {
        sources.set(`${page.tree}/${page.slug}`, typeof page.source === "string" ? page.source : "");
      }
    }
  }
  const out: StoredDocument[] = [];
  for (const abs of listMarkdown(base)) {
    const rel = relative(base, abs).split("\\").join("/");
    const key = rel.replace(/\.md$/i, "");
    const raw = readFileSync(abs, "utf8");
    // The academy serves markdown mirrors; runar.build serves HTML. Cards store plain text either
    // way so FTS and excerpts never carry markup. The snapshot file itself stays byte-faithful.
    const text = stripAcademyBoilerplate(/^\s*<!DOCTYPE html/i.test(raw) ? htmlToText(raw) : raw);
    const slug = basename(abs, ".md");
    out.push(
      document({
        id: `academy:${key}`,
        kind: "doc",
        authority: 1,
        title: firstHeading(text) || slug,
        locator: sources.get(key) || `academy://${key}`,
        revision,
        fetched_at: fetchedAt,
        language: "spec",
        era: null,
        body: text,
      }),
    );
  }
  return out;
}

/** Remove the GitBook banner blockquote and the trailing "Agent Instructions" section. */
function stripAcademyBoilerplate(text: string): string {
  const withoutFooter = text.split(/\r?\n# Agent Instructions/)[0] ?? "";
  const lines = withoutFooter.split(/\r?\n/);
  const body = lines[0]?.startsWith(">") ? lines.slice(1) : lines;
  return body
    .join("\n")
    .replace(/<figure\b[\s\S]*?<\/figure>/gi, "")
    .replace(/\{%\s*embed[^%]*?%\}/g, "")
    .replace(/\\_/g, "_")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Deterministic HTML→text for the Rúnar docs (Astro site). Cuts to the <article> region so the
 * nav/sidebar chrome never reaches a card, then converts headings/lists and strips the rest.
 * No dependency, no heuristics beyond tag structure.
 */
function htmlToText(html: string): string {
  const article = /<article\b[^>]*>([\s\S]*?)<\/article>/i.exec(html);
  const region = article?.[1] ?? html;
  return region
    .replace(/<script\b[\s\S]*?<\/script>/gi, " ")
    .replace(/<style\b[\s\S]*?<\/style>/gi, " ")
    .replace(/<(nav|header|aside|footer|svg|form|button)\b[\s\S]*?<\/\1>/gi, " ")
    .replace(/<h1\b[^>]*>/gi, "\n\n# ")
    .replace(/<h2\b[^>]*>/gi, "\n\n## ")
    .replace(/<h3\b[^>]*>/gi, "\n\n### ")
    .replace(/<h[4-6]\b[^>]*>/gi, "\n\n#### ")
    .replace(/<\/h[1-6]>/gi, "\n\n")
    .replace(/<li\b[^>]*>/gi, "\n- ")
    .replace(/<\/(?:p|div|section|ul|ol|table|pre|blockquote|tr)>/gi, "\n\n")
    .replace(/<br\b[^>]*\/?>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, " ")
    .replace(/&#(\d+);/g, (_, code: string) => String.fromCodePoint(Number(code)))
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function markdownDoc(args: {
  root: string;
  rel: string;
  id: string;
  locator: string;
  fallbackTitle: string;
  authority: number;
  language: Language;
  fetchedAt: string;
  revision: string;
  kind?: HitKind;
}): StoredDocument | undefined {
  const abs = join(args.root, ...args.rel.split("/"));
  if (!existsSync(abs)) {
    return undefined;
  }
  const text = readFileSync(abs, "utf8");
  return document({
    id: args.id,
    kind: args.kind ?? "doc",
    authority: args.authority,
    title: firstHeading(text) || args.fallbackTitle,
    locator: args.locator,
    revision: args.revision,
    fetched_at: args.fetchedAt,
    language: args.language,
    era: null,
    body: text,
  });
}

function document(
  doc: Omit<StoredDocument, "network"> & { network?: StoredDocument["network"] },
): StoredDocument {
  return {
    network: "any",
    ...doc,
  };
}

function listMarkdown(dir: string): string[] {
  if (!existsSync(dir)) {
    return [];
  }
  return readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((name) => name.endsWith(".md") && !/(^|[\\/])README\.md$/i.test(name))
    .map((name) => join(dir, name));
}

function parseEducationName(filename: string): { era: string; slug: string } {
  const base = filename.replace(/\.md$/i, "");
  const sep = base.indexOf("--");
  if (sep === -1) {
    return { era: "", slug: base };
  }
  return { era: base.slice(0, sep), slug: base.slice(sep + 2) };
}

function parseFrontmatter(text: string): Frontmatter {
  if (!text.startsWith("---")) {
    return {};
  }
  const end = text.indexOf("\n---", 3);
  if (end === -1) {
    return {};
  }
  const raw = text.slice(4, end);
  const out: Frontmatter = {};
  for (const line of raw.split(/\r?\n/)) {
    const match = /^(title|slug|era|date):\s*(.*)$/.exec(line);
    if (!match) {
      continue;
    }
    const key = match[1] as keyof Frontmatter;
    out[key] = stripQuotes(match[2] ?? "");
  }
  return out;
}

function stripQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function firstHeading(text: string): string | undefined {
  const match = /^#\s+(.+)$/m.exec(text);
  return match?.[1]?.trim();
}

function posixRel(root: string, abs: string): string {
  return relative(root, abs).replaceAll("\\", "/");
}

function formatContradiction(
  finding: ContradictionFinding,
  topic: string,
  nature: string,
  severity: string,
): string {
  const parts = [topic];
  if (nature) {
    parts.push(`Nature: ${nature}`);
  }
  if (severity) {
    parts.push(`Severity: ${severity}`);
  }
  parts.push(positionBlock("A", finding.position_a));
  parts.push(positionBlock("B", finding.position_b));
  return parts.filter(Boolean).join("\n\n");
}

function positionBlock(label: string, position: ContradictionPosition | undefined): string {
  if (!position) {
    return "";
  }
  const claim = typeof position.claim === "string" ? position.claim : "";
  const quotes = (position.sources ?? [])
    .map((source) => {
      const title = typeof source.title === "string" ? source.title : "";
      const quote = typeof source.quote === "string" ? source.quote : "";
      return [title, quote].filter(Boolean).join(" — ");
    })
    .filter(Boolean);
  return [`Position ${label}: ${claim}`, ...quotes].filter(Boolean).join("\n");
}
