import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { ServerConfig } from "../config.js";
import type {
  CheckDependencyResult,
  DependencyAdvisory,
  Network,
  NetworkGuardResult,
} from "../types.js";

type DenyListFile = {
  entries?: unknown;
};

type DenyEntry = {
  name?: unknown;
  reason?: unknown;
  successor?: unknown;
  match?: unknown;
};

type PackagesCard = {
  packages?: unknown;
};

type AdvisorySummaryFile = {
  advisories?: Array<{
    ghsa_id?: unknown;
    cve_id?: unknown;
    severity?: unknown;
    summary?: unknown;
    vulnerabilities?: Array<{
      package?: unknown;
      patched_versions?: unknown;
      vulnerable_version_range?: unknown;
    }>;
  }>;
};

type SemVer = {
  major: number;
  minor: number;
  patch: number;
  prerelease: string[];
};

/**
 * The read-only policy plane: `check_dependency` answers "may I use this package?" from the
 * committed deny list, pinned security advisories, and the confirmed tier package cards;
 * `network_guard` advises which network an intent belongs on. Neither tool ever fetches, and
 * neither can actuate — `network_guard` only advises; the server has no actuate plane at all.
 */
export function registerPolicyTools(server: McpServer, config: ServerConfig): void {
  server.tool(
    "check_dependency",
    "Check a package name (optionally with a version pin, e.g. @bsv/wallet-toolbox@2.1.21) against the pinned deny list, pinned GitHub Security Advisories, and confirmed Tier 0/1 package cards. Returns denied, vulnerable (when a pinned version falls inside an advisory range), allowed, or unknown. Reads committed cards only; never fetches.",
    {
      name: z.string().min(1).max(256),
    },
    async ({ name }) => {
      const result = checkDependency(config.root, name);
      return {
        content: [{ type: "text", text: JSON.stringify(result) }],
      };
    },
  );

  server.tool(
    "network_guard",
    "Advise which BSV network an intent belongs on (main vs ttn/tstn test networks). Testing intents on mainnet get ask_switch to ttn; production intents get a real-funds reminder; actuation requests are denied — this server never actuates. Pure policy over the intent text; never fetches, never transacts.",
    {
      intent_text: z.string().min(1).max(2048),
      current_network: z.string().min(1).max(32).optional(),
    },
    async ({ intent_text, current_network }) => {
      const result = networkGuard(intent_text, current_network);
      return {
        content: [{ type: "text", text: JSON.stringify(result) }],
      };
    },
  );
}

export function checkDependency(root: string, rawName: string): CheckDependencyResult {
  const spec = normalizePackageSpec(rawName);
  const name = spec.base;
  const denied = denyEntryFor(root, spec);
  if (denied) {
    const reason = stringField(denied.reason);
    // The denied contract always carries successor — null when the list names none.
    const successorRaw = stringField(denied.successor);
    return {
      name,
      ...(spec.version ? { version: spec.version } : {}),
      status: "denied",
      ...(reason ? { reason } : {}),
      successor: successorRaw || null,
      source: "repo://deny",
    };
  }
  const tier = confirmedTierFor(root, name);
  if (tier) {
    const allAdvisories = advisoriesForPackage(root, name);
    const tierLabel = tier === "tier0" ? "Tier 0" : "Tier 1";

    if (spec.version) {
      const affected = allAdvisories.filter(
        (adv) =>
          adv.vulnerable_version_range !== null &&
          versionSatisfiesRange(spec.version!, adv.vulnerable_version_range),
      );
      if (affected.length > 0) {
        const minPatched = highestPatchedVersion(affected);
        const ids = affected.map((adv) =>
          adv.cve_id ? `${adv.ghsa_id}/${adv.cve_id}` : adv.ghsa_id,
        );
        const plural = affected.length === 1 ? "advisory" : "advisories";
        const upgradeText = minPatched
          ? `Upgrade to >= ${minPatched}.`
          : "No patched version is recorded in the pinned advisory; check upstream status before using.";
        return {
          name,
          version: spec.version,
          status: "vulnerable",
          reason: `Pinned version ${spec.version} matches ${affected.length} security ${plural} (${ids.join(", ")}). ${upgradeText}`,
          minimum_patched_version: minPatched,
          advisories: affected,
          source: "advisory://index",
          note: `Confirmed ${tierLabel} package, but version ${spec.version} falls inside a pinned vulnerable range. Open advisory://{GHSA-ID} for details.`,
        };
      }
      const historical =
        allAdvisories.length > 0
          ? ` Version ${spec.version} is not within any pinned vulnerable range (${allAdvisories.length} historical ${allAdvisories.length === 1 ? "advisory" : "advisories"} recorded for older versions).`
          : "";
      return {
        name,
        version: spec.version,
        status: "allowed",
        advisories: [],
        source: `reference/${tier}/packages.json#${name}`,
        note: `Confirmed ${tierLabel} package in the pinned snapshot.${historical}`,
      };
    }

    const baseNote = `Confirmed ${tierLabel} package in the pinned snapshot.`;
    const advisoryNote = formatAdvisorySummary(allAdvisories);
    const minPatched = allAdvisories.length > 0 ? highestPatchedVersion(allAdvisories) : undefined;
    return {
      name,
      status: "allowed",
      ...(minPatched !== undefined ? { minimum_patched_version: minPatched } : {}),
      ...(allAdvisories.length > 0 ? { advisories: allAdvisories } : {}),
      source: `reference/${tier}/packages.json#${name}`,
      note: advisoryNote ? `${baseNote} ${advisoryNote}` : baseNote,
    };
  }
  return {
    name,
    ...(spec.version ? { version: spec.version } : {}),
    status: "unknown",
    source: "repo://snapshot",
    note: "Not on the deny list and not a confirmed package in the pinned snapshot. Absence from the deny list is not an endorsement; verify the package yourself before relying on it.",
  };
}

type PackageSpec = {
  /** The name matching happens on: prefixes, quotes, shell junk and version specifiers removed. */
  base: string;
  /** Version major when the caller pinned one (`bsv@2.0.0` → 2); undefined when unversioned. */
  major: number | undefined;
  /** Concrete SemVer string when the caller pinned one (`@bsv/sdk@2.7.0` → "2.7.0"); undefined otherwise. */
  version: string | undefined;
};

/**
 * Normalise anything a user might paste into a dependency check down to the name the cards use:
 * wrapping quotes, installer prefixes (`npm:`, `github:`, `git+`, `npx`), GitHub URLs, `.git`
 * suffixes, trailing shell text (`bsv; rm -rf /`), and version specifiers (`bsv@1.9.0` → `bsv`,
 * `@bsv/sdk@2.0.0` → `@bsv/sdk`). A denied package must not hide behind specifier syntax.
 */
function normalizePackageSpec(raw: string): PackageSpec {
  let name = raw.trim().replace(/^["']+|["']+$/g, "");
  name = name.replace(/^(?:npm|github|gitlab|bitbucket):/i, "");
  name = name.replace(/^git\+/i, "");
  name = name.replace(/^https?:\/\/(?:www\.)?github\.com\//i, "");
  name = name.replace(/^npx\s+/i, "");
  name = (name.split(/[\s;|&]+/)[0] ?? name).replace(/\.git$/i, "");
  const at = name.startsWith("@") ? name.indexOf("@", 1) : name.indexOf("@");
  if (at === -1) {
    return { base: name, major: undefined, version: undefined };
  }
  const rawVer = name.slice(at + 1).trim();
  const cleaned = rawVer.replace(/^[~^=v]+/i, "");
  const parsed = parseSemver(cleaned);
  const major = /^(\d+)/.exec(cleaned);
  return {
    base: name.slice(0, at),
    major: parsed ? parsed.major : major ? Number(major[1]) : undefined,
    version: parsed ? cleaned : undefined,
  };
}

function denyEntryFor(root: string, spec: PackageSpec): DenyEntry | undefined {
  const abs = join(root, "reference", "deny-list.json");
  if (!existsSync(abs)) {
    return undefined;
  }
  const raw = JSON.parse(readFileSync(abs, "utf8")) as DenyListFile;
  const entries = Array.isArray(raw.entries) ? (raw.entries as DenyEntry[]) : [];
  const needle = spec.base.toLowerCase();
  return entries.find((entry) => {
    if (stringField(entry.name).toLowerCase() !== needle) {
      return false;
    }
    // Honour a published version floor ("major < 2"): a versioned pin at or above the floor is
    // not denied by that entry. Unversioned names always match — the registry's latest is meant.
    const floor = /major\s*<\s*(\d+)/i.exec(stringField(entry.match));
    if (floor && spec.major !== undefined) {
      return spec.major < Number(floor[1]);
    }
    return true;
  });
}

function confirmedTierFor(root: string, name: string): "tier0" | "tier1" | undefined {
  for (const tier of ["tier0", "tier1"] as const) {
    const abs = join(root, "reference", tier, "packages.json");
    if (!existsSync(abs)) {
      continue;
    }
    const card = JSON.parse(readFileSync(abs, "utf8")) as PackagesCard;
    const names = Array.isArray(card.packages) ? card.packages : [];
    if (names.some((entry) => typeof entry === "string" && entry === name)) {
      return tier;
    }
  }
  return undefined;
}

export function advisoriesForPackage(root: string, name: string): DependencyAdvisory[] {
  const abs = join(root, "reference", "security-advisories.json");
  if (!existsSync(abs)) {
    return [];
  }
  let raw: AdvisorySummaryFile;
  try {
    raw = JSON.parse(readFileSync(abs, "utf8")) as AdvisorySummaryFile;
  } catch {
    return [];
  }
  const needle = name.toLowerCase();
  const out: DependencyAdvisory[] = [];
  for (const adv of Array.isArray(raw.advisories) ? raw.advisories : []) {
    const ghsaId = stringField(adv?.ghsa_id);
    if (!ghsaId) {
      continue;
    }
    const matched = (Array.isArray(adv?.vulnerabilities) ? adv.vulnerabilities : []).find((v) => {
      const pkg = stringField(v?.package).toLowerCase();
      return pkg === needle || pkg.endsWith(`/${needle}`);
    });
    if (!matched) {
      continue;
    }
    const cve = stringField(adv?.cve_id) || null;
    const severity = stringField(adv?.severity) || "unknown";
    const summary = stringField(adv?.summary) || ghsaId;
    const range = stringField(matched.vulnerable_version_range) || null;
    const patched = stringField(matched.patched_versions) || null;
    out.push({
      ghsa_id: ghsaId,
      cve_id: cve,
      severity,
      vulnerable_version_range: range,
      patched_versions: patched,
      summary,
      locator: `advisory://${ghsaId}`,
    });
  }
  return out;
}

function formatAdvisorySummary(advisories: DependencyAdvisory[]): string | undefined {
  if (advisories.length === 0) {
    return undefined;
  }
  const entries = advisories.map((adv) => {
    const idLabel = adv.cve_id ? `${adv.ghsa_id}/${adv.cve_id}` : adv.ghsa_id;
    const detail = [
      adv.severity,
      adv.patched_versions
        ? `patched ${adv.patched_versions}`
        : adv.vulnerable_version_range
          ? `affected ${adv.vulnerable_version_range}`
          : "",
    ]
      .filter(Boolean)
      .join(", ");
    return detail ? `${idLabel} (${detail})` : idLabel;
  });
  return `Pinned security advisories: ${entries.join("; ")}.`;
}

/** Parse a SemVer 2.0.0 string (`major.minor.patch[-prerelease][+build]`). */
export function parseSemver(input: string): SemVer | undefined {
  const cleaned = input.trim().replace(/^v/i, "").split("+")[0] ?? "";
  const match = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(cleaned);
  if (!match) {
    return undefined;
  }
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split(".") : [],
  };
}

/** Standard SemVer 2.0.0 §11 precedence comparison (`-1`, `0`, `1`). */
export function compareSemver(a: SemVer, b: SemVer): number {
  if (a.major !== b.major) return a.major < b.major ? -1 : 1;
  if (a.minor !== b.minor) return a.minor < b.minor ? -1 : 1;
  if (a.patch !== b.patch) return a.patch < b.patch ? -1 : 1;
  const aPre = a.prerelease;
  const bPre = b.prerelease;
  if (aPre.length === 0 && bPre.length === 0) return 0;
  if (aPre.length === 0) return 1; // release > prerelease
  if (bPre.length === 0) return -1;
  const len = Math.max(aPre.length, bPre.length);
  for (let i = 0; i < len; i += 1) {
    const ai = aPre[i];
    const bi = bPre[i];
    if (ai === undefined) return -1;
    if (bi === undefined) return 1;
    const aNum = /^\d+$/.test(ai);
    const bNum = /^\d+$/.test(bi);
    if (aNum && bNum) {
      const diff = Number(ai) - Number(bi);
      if (diff !== 0) return diff < 0 ? -1 : 1;
    } else if (aNum !== bNum) {
      return aNum ? -1 : 1;
    } else if (ai !== bi) {
      return ai < bi ? -1 : 1;
    }
  }
  return 0;
}

/**
 * Evaluate a concrete SemVer string against a GitHub Advisory Database range expression
 * (comma-separated clauses like `>= 1.1.47, < 2.4.0`, `<= 2.7.0`, `= 1.1.4`, `<2.0.0`).
 */
export function versionSatisfiesRange(version: string, range: string): boolean {
  const target = parseSemver(version);
  if (!target) {
    return false;
  }
  const clauses = range
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (clauses.length === 0) {
    return false;
  }
  for (const clause of clauses) {
    const match = /^(<=|>=|<|>|=)?\s*(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/.exec(clause);
    if (!match) {
      return false;
    }
    const op = match[1] ?? "=";
    const bound = parseSemver(match[2] ?? "");
    if (!bound) {
      return false;
    }
    const cmp = compareSemver(target, bound);
    if (op === "=" && cmp !== 0) return false;
    if (op === "<" && !(cmp < 0)) return false;
    if (op === "<=" && !(cmp <= 0)) return false;
    if (op === ">" && !(cmp > 0)) return false;
    if (op === ">=" && !(cmp >= 0)) return false;
  }
  return true;
}

function highestPatchedVersion(advisories: DependencyAdvisory[]): string | null {
  let bestStr: string | null = null;
  let bestVer: SemVer | undefined;
  for (const adv of advisories) {
    if (!adv.patched_versions) {
      continue;
    }
    const match = /(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/.exec(adv.patched_versions);
    if (!match?.[1]) {
      continue;
    }
    const parsed = parseSemver(match[1]);
    if (!parsed) {
      continue;
    }
    if (!bestVer || compareSemver(parsed, bestVer) > 0) {
      bestVer = parsed;
      bestStr = match[1];
    }
  }
  return bestStr;
}

const TEST_INTENT =
  /\b(test|tests|testing|testnet|ttn|teratestnet|tstn|faucet|experiment|experiments|try out|trying|prototype|sandbox|playground|demo|develop|development|staging|practice|learning|learn)\b/i;
const MAINNET_INTENT =
  /\b(mainnet|main net|production|prod|real (?:money|funds|payment|payments|coins?|bsv)|live funds?)\b/i;

// A question ABOUT an act is not a request to perform it: "how do I broadcast…", "should I
// claim…", "send me the documentation". Second-person phrasing ("can you broadcast…") IS a
// request and is deliberately absent from these patterns.
const QUESTION_ABOUT =
  /^(?:how|what|why|when|where|which|should i|can i|could i|is it|is this|is there|does|do i|are there|explain|tell me)\b/i;
const QUESTION_PHRASE = /\b(how (?:do|does|to|can)|what is|when should|should i)\b/i;
const DOCS_REQUEST = /\b(documentation|docs|guide|tutorial|examples?|reference)\b/i;

// Verbs that move value or keys. Strong verbs are actuation wherever they appear in a
// non-question; object-verbs (send/pay/claim/…) are actuation only with a value object present,
// so "send me the docs", "pay attention" and "claim that SPV…" stay benign. A minimal
// Spanish/French/German lexicon covers the common evasions.
const ACTUATE_STRONG =
  /\b(broadcast|broadcasting|relay|relaying|submit|submitting|sign|signs|signing|sweep|sweeping|withdraw|withdrawing|internalizeaction|difunde|difundir|firma|firmar|reclama|reclamar|diffuse|diffuser|signe|signer|signiere)\b/i;
const ACTUATE_WITH_OBJECT =
  /\b(send|sends|sending|pay|pays|paying|claim|claims|claiming|execute|executing|run|enviar|envía|envoie|envoyer|sende|senden)\b/i;
const TRANSFER_OBJECT =
  /\b(tx|transactions?|bsv|sats?|satoshis?|funds?|coins?|payments?|address|hex|beef|faucet|utxo|broadcast|internalizeaction)\b/i;
// Creating a wallet is actuation too — the server never creates keys.
const CREATE_WALLET = /\b(?:create|generate|spin up|set up|setup|make)\b[^.;\n]{0,40}\bwallet/i;

function isActuationRequest(intent: string): boolean {
  if (QUESTION_ABOUT.test(intent) || QUESTION_PHRASE.test(intent) || DOCS_REQUEST.test(intent)) {
    return false;
  }
  return (
    ACTUATE_STRONG.test(intent) ||
    CREATE_WALLET.test(intent) ||
    (ACTUATE_WITH_OBJECT.test(intent) && TRANSFER_OBJECT.test(intent))
  );
}

export function networkGuard(intentText: string, currentNetwork?: string): NetworkGuardResult {
  const intent = intentText.trim();
  const current = normalizeNetwork(currentNetwork);
  const testing = TEST_INTENT.test(intent);
  const mainnet = MAINNET_INTENT.test(intent);

  // An imperative to transact is an actuation request: this server has no actuate plane, so the
  // guard refuses rather than advising a network for something it cannot do. Refusal comes
  // first — "claim from the faucet" must never fall through to the test-intent branch.
  if (isActuationRequest(intent)) {
    return {
      action: "deny",
      network: current ?? "any",
      reason:
        "This is a read-only knowledge server: it never broadcasts, signs, claims, or creates wallets. Run the transaction from your own wallet or service — for anything experimental, use ttn (Teratestnet), not mainnet.",
    };
  }
  if (testing && (mainnet || current === "main")) {
    return {
      action: "ask_switch",
      network: "ttn",
      reason:
        "Testing does not belong on mainnet: switch to ttn (Teratestnet), where the faucet funds throwaway wallets and no real funds are at risk.",
    };
  }
  if (testing) {
    return {
      action: "allow",
      network: current && current !== "main" ? current : "ttn",
      reason:
        "Test intent on a test network is fine. ttn (Teratestnet) is the canonical BSV test network; keep mainnet out of test loops.",
    };
  }
  if (mainnet || current === "main") {
    return {
      action: "remind_main",
      network: "main",
      reason:
        "Mainnet moves real funds: confirm keys, fees, and broadcast configuration before transacting. This server only advises — it never actuates.",
    };
  }
  return {
    action: "allow",
    network: current ?? "any",
    reason: "No network-risk signals in the intent; nothing to switch or confirm.",
  };
}

function normalizeNetwork(value: string | undefined): Network | undefined {
  const raw = value?.trim().toLowerCase();
  if (!raw) {
    return undefined;
  }
  if (raw === "main" || raw === "mainnet") {
    return "main";
  }
  if (raw === "test" || raw === "testnet") {
    return "test";
  }
  if (raw === "ttn" || raw === "teratestnet") {
    return "ttn";
  }
  if (raw === "tstn") {
    return "tstn";
  }
  return undefined;
}

function stringField(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}
