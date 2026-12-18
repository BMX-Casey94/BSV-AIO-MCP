import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const GITHUB_API_ORIGIN = "https://api.github.com";
const RETENTION_FLOOR = 0.8;
const RETENTION_APPLIES_FROM = 2;
const REPO_PATTERN = /^[A-Za-z0-9._-]+\/[A-Za-z0-9._-]+$/;

export type AdvisoryVulnerability = {
  ecosystem: string;
  package: string;
  vulnerable_version_range: string | null;
  patched_versions: string | null;
};

export type AdvisoryCwe = {
  cwe_id: string;
  name: string;
};

export type PinnedAdvisory = {
  ghsa_id: string;
  cve_id: string | null;
  repo: string;
  severity: string;
  published_at: string;
  updated_at: string;
  nvd_published_at: string | null;
  html_url: string;
  summary: string;
  cvss: { score: number | null; vector_string: string | null } | null;
  cwes: AdvisoryCwe[];
  vulnerabilities: AdvisoryVulnerability[];
  references: string[];
  description: string;
};

export type SecurityAdvisoriesFile = {
  generated: string;
  policy: string;
  repos: string[];
  count: number;
  advisories: PinnedAdvisory[];
};

export type RefreshAdvisoriesOptions = {
  root: string;
  repos: string[];
  allowRefresh: boolean;
  fetch: typeof fetch;
};

type RawGitHubAdvisory = {
  ghsa_id?: unknown;
  cve_id?: unknown;
  severity?: unknown;
  state?: unknown;
  published_at?: unknown;
  updated_at?: unknown;
  nvd_published_at?: unknown;
  withdrawn_at?: unknown;
  html_url?: unknown;
  summary?: unknown;
  description?: unknown;
  cvss?: { score?: unknown; vector_string?: unknown } | null;
  cwes?: Array<{ cwe_id?: unknown; name?: unknown }>;
  references?: unknown;
  vulnerabilities?: Array<{
    package?: { ecosystem?: unknown; name?: unknown } | null;
    vulnerable_version_range?: unknown;
    patched_versions?: unknown;
    first_patched_version?: unknown;
  }>;
};

/**
 * Offline security-advisory refresh: queries GitHub's repository security-advisories API for
 * every pinned Tier 0/1 repository, enriches each entry from the global GitHub Advisory Database
 * when available (capturing NVD publication dates and reviewed first-patched versions), applies
 * an 80% retention guard, and writes `reference/security-advisories.json`. Never imported by the
 * query path.
 */
export async function refreshAdvisories(
  options: RefreshAdvisoriesOptions,
): Promise<{ repos: number; count: number; advisories: PinnedAdvisory[] }> {
  if (options.allowRefresh !== true) {
    throw new Error(
      "Security advisories refresh is an explicit offline job: run it with BSV_AIO_ALLOW_REFRESH=1. The query path serves committed cards and never fetches.",
    );
  }

  const repos = [...new Set(options.repos.map((r) => assertRepo(r)))].sort((a, b) =>
    a.localeCompare(b, "en-GB"),
  );
  const byId = new Map<string, PinnedAdvisory>();

  for (const repo of repos) {
    const rawList = await fetchRepoAdvisories(repo, options.fetch);
    for (const raw of rawList) {
      if (raw.withdrawn_at !== null && raw.withdrawn_at !== undefined) {
        continue;
      }
      const state = str(raw.state);
      if (state && state !== "published") {
        continue;
      }
      const ghsaId = str(raw.ghsa_id);
      if (!ghsaId) {
        continue;
      }
      const globalRaw = await fetchGlobalAdvisory(ghsaId, options.fetch);
      const merged = mergeAdvisory(repo, raw, globalRaw);
      if (!byId.has(ghsaId) || merged.vulnerabilities.length > (byId.get(ghsaId)?.vulnerabilities.length ?? 0)) {
        byId.set(ghsaId, merged);
      }
    }
  }

  const advisories = [...byId.values()].sort(
    (a, b) => b.published_at.localeCompare(a.published_at) || a.ghsa_id.localeCompare(b.ghsa_id),
  );

  const dest = join(options.root, "reference", "security-advisories.json");
  assertRetention(dest, advisories.length);

  const file: SecurityAdvisoriesFile = {
    generated: new Date().toISOString().slice(0, 10),
    policy:
      "Pinned GitHub Security Advisories for Tier 0/1 repositories. Refreshed by the gated refresh:advisories job (BSV_AIO_ALLOW_REFRESH=1); the query path never live-fetches.",
    repos,
    count: advisories.length,
    advisories,
  };
  writeFileSync(dest, `${JSON.stringify(file, null, 2)}\n`, "utf8");
  return { repos: repos.length, count: advisories.length, advisories };
}

/** Collect deduplicated repository slugs from the committed Tier 0 and Tier 1 manifests. */
export function collectManifestRepos(root: string): string[] {
  const repos = new Set<string>();
  for (const tier of ["tier0", "tier1"] as const) {
    const abs = join(root, "reference", tier, "manifest.json");
    if (!existsSync(abs)) {
      continue;
    }
    const parsed = JSON.parse(readFileSync(abs, "utf8")) as {
      repos?: Array<{ repo?: unknown }>;
    };
    for (const row of Array.isArray(parsed.repos) ? parsed.repos : []) {
      const repo = str(row?.repo);
      if (repo) {
        repos.add(repo);
      }
    }
  }
  return [...repos].sort((a, b) => a.localeCompare(b, "en-GB"));
}

async function fetchRepoAdvisories(
  repo: string,
  fetchImpl: typeof fetch,
): Promise<RawGitHubAdvisory[]> {
  const response = await fetchImpl(
    `${GITHUB_API_ORIGIN}/repos/${repo}/security-advisories?per_page=100`,
    { headers: githubHeaders() },
  );
  if (response.status === 404) {
    return [];
  }
  if (!response.ok) {
    throw new Error(
      `Security advisories refresh could not query ${repo}: HTTP ${response.status}.`,
    );
  }
  const body = (await response.json()) as unknown;
  return Array.isArray(body) ? (body as RawGitHubAdvisory[]) : [];
}

async function fetchGlobalAdvisory(
  ghsaId: string,
  fetchImpl: typeof fetch,
): Promise<RawGitHubAdvisory | undefined> {
  const response = await fetchImpl(`${GITHUB_API_ORIGIN}/advisories/${encodeURIComponent(ghsaId)}`, {
    headers: githubHeaders(),
  });
  if (response.status === 404) {
    return undefined;
  }
  if (!response.ok) {
    return undefined;
  }
  const body = (await response.json()) as unknown;
  return body && typeof body === "object" ? (body as RawGitHubAdvisory) : undefined;
}

function mergeAdvisory(
  repo: string,
  repoRaw: RawGitHubAdvisory,
  globalRaw: RawGitHubAdvisory | undefined,
): PinnedAdvisory {
  const ghsaId = str(repoRaw.ghsa_id);
  const cveId = str(globalRaw?.cve_id) || str(repoRaw.cve_id) || null;
  const severity = (str(repoRaw.severity) || str(globalRaw?.severity) || "unknown").toLowerCase();
  const publishedAt = str(repoRaw.published_at) || str(globalRaw?.published_at);
  const updatedAt = str(globalRaw?.updated_at) || str(repoRaw.updated_at) || publishedAt;
  const nvdPublishedAt = str(globalRaw?.nvd_published_at) || null;
  const htmlUrl =
    str(repoRaw.html_url) ||
    str(globalRaw?.html_url) ||
    `https://github.com/${repo}/security/advisories/${ghsaId}`;
  const summary = str(repoRaw.summary) || str(globalRaw?.summary) || ghsaId;
  const description = str(repoRaw.description) || str(globalRaw?.description);

  const cvssSource =
    repoRaw.cvss && typeof repoRaw.cvss.score === "number"
      ? repoRaw.cvss
      : globalRaw?.cvss && typeof globalRaw.cvss.score === "number"
        ? globalRaw.cvss
        : null;
  const cvss = cvssSource
    ? {
        score: typeof cvssSource.score === "number" ? cvssSource.score : null,
        vector_string: str(cvssSource.vector_string) || null,
      }
    : null;

  const cwes = mergeCwes(repoRaw.cwes, globalRaw?.cwes);
  const vulnerabilities = mergeVulnerabilities(repoRaw.vulnerabilities, globalRaw?.vulnerabilities);
  const references = mergeReferences(htmlUrl, repoRaw.references, globalRaw?.references);

  return {
    ghsa_id: ghsaId,
    cve_id: cveId,
    repo,
    severity,
    published_at: publishedAt,
    updated_at: updatedAt,
    nvd_published_at: nvdPublishedAt,
    html_url: htmlUrl,
    summary,
    cvss,
    cwes,
    vulnerabilities,
    references,
    description,
  };
}

function mergeCwes(
  a: RawGitHubAdvisory["cwes"],
  b: RawGitHubAdvisory["cwes"],
): AdvisoryCwe[] {
  const seen = new Map<string, string>();
  for (const list of [a, b]) {
    for (const item of Array.isArray(list) ? list : []) {
      const id = str(item?.cwe_id);
      if (id && !seen.has(id)) {
        seen.set(id, str(item?.name));
      }
    }
  }
  return [...seen.entries()]
    .sort(([x], [y]) => x.localeCompare(y))
    .map(([cwe_id, name]) => ({ cwe_id, name }));
}

function mergeVulnerabilities(
  repoVulns: RawGitHubAdvisory["vulnerabilities"],
  globalVulns: RawGitHubAdvisory["vulnerabilities"],
): AdvisoryVulnerability[] {
  const globalByPkg = new Map<string, AdvisoryVulnerability>();
  for (const v of normalizeVulns(globalVulns)) {
    globalByPkg.set(`${v.ecosystem}:${v.package}`, v);
  }
  const out = new Map<string, AdvisoryVulnerability>();
  for (const v of normalizeVulns(repoVulns)) {
    const key = `${v.ecosystem}:${v.package}`;
    const enriched = globalByPkg.get(key);
    out.set(key, {
      ecosystem: v.ecosystem,
      package: v.package,
      // Prefer the global reviewed entry when it carries a concrete first_patched_version
      // that the repository advisory left null (e.g. CVE-2026-56744 patched in 2.4.0).
      vulnerable_version_range:
        !v.patched_versions && enriched?.patched_versions
          ? (enriched.vulnerable_version_range ?? v.vulnerable_version_range)
          : (v.vulnerable_version_range ?? enriched?.vulnerable_version_range ?? null),
      patched_versions: v.patched_versions ?? enriched?.patched_versions ?? null,
    });
  }
  for (const [key, v] of globalByPkg) {
    if (!out.has(key)) {
      out.set(key, v);
    }
  }
  return [...out.values()].sort(
    (a, b) => a.package.localeCompare(b.package, "en-GB") || a.ecosystem.localeCompare(b.ecosystem),
  );
}

function normalizeVulns(list: RawGitHubAdvisory["vulnerabilities"]): AdvisoryVulnerability[] {
  const out: AdvisoryVulnerability[] = [];
  for (const item of Array.isArray(list) ? list : []) {
    const pkg = str(item?.package?.name);
    if (!pkg) {
      continue;
    }
    const ecosystem = str(item?.package?.ecosystem) || "unknown";
    const range = str(item?.vulnerable_version_range) || null;
    const patched = str(item?.patched_versions) || str(item?.first_patched_version) || null;
    out.push({
      ecosystem,
      package: pkg,
      vulnerable_version_range: range,
      patched_versions: patched,
    });
  }
  return out;
}

function mergeReferences(htmlUrl: string, a: unknown, b: unknown): string[] {
  const urls = new Set<string>();
  if (htmlUrl) {
    urls.add(htmlUrl);
  }
  for (const list of [a, b]) {
    if (!Array.isArray(list)) {
      continue;
    }
    for (const item of list) {
      const value = str(item);
      if (value) {
        urls.add(value);
      }
    }
  }
  return [...urls];
}

function assertRetention(dest: string, nextCount: number): void {
  if (!existsSync(dest)) {
    return;
  }
  let previous = 0;
  try {
    const parsed = JSON.parse(readFileSync(dest, "utf8")) as {
      count?: unknown;
      advisories?: unknown;
    };
    previous =
      typeof parsed.count === "number"
        ? parsed.count
        : Array.isArray(parsed.advisories)
          ? parsed.advisories.length
          : 0;
  } catch (cause) {
    throw new Error(
      `Security advisories refresh refused: existing ${dest} is corrupt. No file was written.`,
      { cause },
    );
  }
  if (previous < RETENTION_APPLIES_FROM) {
    return;
  }
  const minimum = Math.ceil(previous * RETENTION_FLOOR);
  if (nextCount < minimum) {
    throw new Error(
      `Security advisories refresh refused: ${nextCount} advisories is below 80% of the previous ${previous} (at least ${minimum} required). No file was written.`,
    );
  }
}

function githubHeaders(): Record<string, string> {
  const token = process.env.GITHUB_TOKEN || process.env.GH_TOKEN;
  return {
    accept: "application/vnd.github+json",
    "user-agent": "bsv-aio-mcp-refresh",
    ...(token ? { authorization: `Bearer ${token}` } : {}),
  };
}

function assertRepo(repo: string): string {
  const trimmed = repo.trim();
  if (!REPO_PATTERN.test(trimmed)) {
    throw new Error(`Security advisories refresh rejected the repository name ${JSON.stringify(repo)}.`);
  }
  return trimmed;
}

function str(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}
