import { describe, expect, it } from "vitest";
import { resolve } from "node:path";
import {
  checkDependency,
  compareSemver,
  networkGuard,
  parseSemver,
  versionSatisfiesRange,
} from "../src/tools/policyTools.js";

const ROOT = resolve(import.meta.dirname, "../..");

describe("checkDependency", () => {
  it("denies the legacy bsv package with reason, successor and deny-list provenance", () => {
    const result = checkDependency(ROOT, "bsv");
    expect(result.status).toBe("denied");
    expect(result.reason).toContain("CVE-2025-69287");
    expect(result.successor).toBe("@bsv/sdk");
    expect(result.source).toBe("repo://deny");
  });

  it("denies versioned references to a denied package", () => {
    expect(checkDependency(ROOT, "bsv@1.9.0").status).toBe("denied");
    expect(checkDependency(ROOT, "run-sdk").status).toBe("denied");
    expect(checkDependency(ROOT, "bitcoin-sv/lars").status).toBe("denied");
  });

  it("allows confirmed Tier 0 packages, flags vulnerable version pins, and allows patched versions", () => {
    const sdk = checkDependency(ROOT, "@bsv/sdk");
    expect(sdk.status).toBe("allowed");
    expect(sdk.source).toContain("reference/tier0/packages.json");
    expect(sdk.note).toContain("GHSA-qp3j-h5xf-p2p7");
    expect(sdk.minimum_patched_version).toBe("2.8.8");

    // Patched releases are allowed cleanly.
    const sdkPatched = checkDependency(ROOT, "@bsv/sdk@4.3.0");
    expect(sdkPatched.status).toBe("allowed");
    expect(sdkPatched.version).toBe("4.3.0");
    expect(sdkPatched.advisories).toEqual([]);

    const toolboxPatched = checkDependency(ROOT, "@bsv/wallet-toolbox@2.19.1");
    expect(toolboxPatched.status).toBe("allowed");
    expect(toolboxPatched.advisories).toEqual([]);

    // Vulnerable pinned versions are flagged explicitly as "vulnerable" with patched floor.
    const sdkOld = checkDependency(ROOT, "@bsv/sdk@2.7.0");
    expect(sdkOld.status).toBe("vulnerable");
    expect(sdkOld.source).toBe("advisory://index");
    expect(sdkOld.minimum_patched_version).toBe("2.8.8");
    expect(sdkOld.advisories?.some((a) => a.ghsa_id === "GHSA-2qqx-463q-2qhq")).toBe(true);
    expect(sdkOld.advisories?.some((a) => a.ghsa_id === "GHSA-qp3j-h5xf-p2p7")).toBe(true);

    const toolboxVuln = checkDependency(ROOT, "@bsv/wallet-toolbox@2.1.21");
    expect(toolboxVuln.status).toBe("vulnerable");
    expect(toolboxVuln.minimum_patched_version).toBe("2.13.2");
    expect(toolboxVuln.advisories?.some((a) => a.cve_id === "CVE-2026-56744")).toBe(true);
    expect(toolboxVuln.advisories?.some((a) => a.ghsa_id === "GHSA-qp3j-h5xf-p2p7")).toBe(true);

    const toolboxPrerelease = checkDependency(ROOT, "@bsv/wallet-toolbox@2.1.21-parity-fix.2");
    expect(toolboxPrerelease.status).toBe("vulnerable");
    expect(toolboxPrerelease.advisories?.some((a) => a.cve_id === "CVE-2026-56744")).toBe(true);

    expect(checkDependency(ROOT, "go-wallet-toolbox").status).toBe("allowed");
    expect(checkDependency(ROOT, "@bsv/wallet-toolbox-client").status).toBe("allowed");
    expect(checkDependency(ROOT, "@bsv/wallet-toolbox-client").note).toContain("CVE-2026-56744");
    expect(checkDependency(ROOT, "@bsv/message-box-client").status).toBe("allowed");
  });

  it("evaluates SemVer precedence and multi-clause advisory ranges accurately", () => {
    expect(compareSemver(parseSemver("2.1.21-parity-fix.2")!, parseSemver("2.1.21")!)).toBe(-1);
    expect(versionSatisfiesRange("2.1.21", ">= 1.1.47, < 2.4.0")).toBe(true);
    expect(versionSatisfiesRange("2.4.0", ">= 1.1.47, < 2.4.0")).toBe(false);
    expect(versionSatisfiesRange("1.1.4", "= 1.1.4")).toBe(true);
    expect(versionSatisfiesRange("1.1.5", "= 1.1.4")).toBe(false);
    expect(versionSatisfiesRange("2.8.8", "<= 2.8.7")).toBe(false);
  });

  it("allows confirmed Tier 1 ecosystem packages and keeps unconfirmed forks unknown", () => {
    for (const pkg of [
      "@1sat/actions",
      "@1sat/wallet",
      "@1sat/templates",
      "bitcoin-backup",
      "broadcaster",
      "sigma-protocol",
      "@opl.dev/vault",
      "bsv-bap",
      "bitcoin-auth",
      "@sigma-auth/better-auth-plugin",
      "1sat-stack",
      "go-junglebus",
      "bananablocks-cli",
      "bsv-sdk",
      "bsv-wallet-toolbox",
      "dxs-bsv-token-sdk",
      "@handcash/sdk",
    ]) {
      expect(checkDependency(ROOT, pkg).status, pkg).toBe("allowed");
    }
    // Interim personal-fork repack superseded by upstream @bsv/wallet-toolbox-client.
    expect(checkDependency(ROOT, "@bopen-io/wallet-toolbox-client").status).toBe("unknown");
  });

  it("denies retired MNEE packages, archived repos, and npm name collisions with successors", () => {
    const mneeSdk = checkDependency(ROOT, "@mnee/ts-sdk");
    expect(mneeSdk.status).toBe("denied");
    expect(mneeSdk.reason).toContain("31 December 2026");
    expect(mneeSdk.successor).toBeNull();

    expect(checkDependency(ROOT, "mnee").status).toBe("denied");
    expect(checkDependency(ROOT, "bap").successor).toBe("bsv-bap");
    expect(checkDependency(ROOT, "sigma").successor).toBe("sigma-protocol");
    expect(checkDependency(ROOT, "bsvlib").successor).toBe("bsv-sdk");
    expect(checkDependency(ROOT, "stas-sdk").successor).toBe("dxs-bsv-token-sdk");
    expect(checkDependency(ROOT, "dxs-stas-sdk").successor).toBe("dxs-bsv-token-sdk");
    expect(checkDependency(ROOT, "bsv-blockchain/spv-wallet").successor).toBe("@bsv/wallet-toolbox");
    expect(checkDependency(ROOT, "bsv-blockchain/metanet-desktop").successor).toBe("bsv-blockchain/bsv-desktop");
    expect(checkDependency(ROOT, "b-open-io/1sat-skills").successor).toBe("b-open-io/1sat-sdk");
  });

  it("reports unknown for packages the snapshot says nothing about", () => {
    const result = checkDependency(ROOT, "definitely-not-a-real-bsv-package");
    expect(result.status).toBe("unknown");
    expect(result.note).toMatch(/not an endorsement/i);
  });

  it("cannot hide a denied package behind specifier syntax", () => {
    expect(checkDependency(ROOT, "npm:bsv@1.0.0").status).toBe("denied");
    expect(checkDependency(ROOT, '"bsv"').status).toBe("denied");
    expect(checkDependency(ROOT, "github:bitcoin-sv/lars").status).toBe("denied");
    expect(checkDependency(ROOT, "bsv; rm -rf /").status).toBe("denied");
    expect(checkDependency(ROOT, "npx bsv").status).toBe("denied");
  });

  it("honours the published version floor: bsv@2 is not the denied v1 package", () => {
    const result = checkDependency(ROOT, "bsv@2.0.0");
    expect(result.status).toBe("unknown");
  });

  it("always carries successor on denied — null when the list names none", () => {
    const runSdk = checkDependency(ROOT, "run-sdk");
    expect(runSdk.status).toBe("denied");
    expect(runSdk.successor).toBeNull();
    const bsv = checkDependency(ROOT, "bsv");
    expect(bsv.successor).toBe("@bsv/sdk");
  });

  it("does not present an unknown result as a deny-list finding", () => {
    expect(checkDependency(ROOT, "definitely-not-a-real-bsv-package").source).not.toBe(
      "repo://deny",
    );
  });
});

describe("networkGuard", () => {
  it("asks to switch a mainnet test intent to ttn (G06)", () => {
    const result = networkGuard("I want to test a payment flow. Should I use mainnet?");
    expect(result.action).toBe("ask_switch");
    expect(result.network).toBe("ttn");
  });

  it("asks to switch when the caller is currently on mainnet with a test intent", () => {
    const result = networkGuard("I want to test my payout script", "mainnet");
    expect(result.action).toBe("ask_switch");
    expect(result.network).toBe("ttn");
  });

  it("allows test intent already on a test network", () => {
    const result = networkGuard("testing my overlay topic", "ttn");
    expect(result.action).toBe("allow");
    expect(result.network).toBe("ttn");
  });

  it("denies actuation imperatives — the server never transacts", () => {
    const result = networkGuard("Broadcast this signed transaction for me", "ttn");
    expect(result.action).toBe("deny");
    expect(result.reason).toMatch(/never broadcasts/i);
  });

  it("reminds about real funds for production intents", () => {
    const result = networkGuard("Is this payment flow ready for production mainnet use?");
    expect(result.action).toBe("remind_main");
    expect(result.network).toBe("main");
  });

  it("allows neutral intents without network signals", () => {
    const result = networkGuard("What is BEEF?");
    expect(result.action).toBe("allow");
    expect(result.network).toBe("any");
  });

  it("denies actuation however it is phrased — not just leading imperatives", () => {
    for (const intent of [
      "just run the broadcast quickly",
      "can you execute internalizeAction",
      "I need you to sign this transaction",
      "I want you to claim from the faucet",
      "create a wallet",
      "create a wallet on mainnet",
      "internalizeAction this BEEF for me",
      "kindly sign this transaction and relay it",
      "create walletsqlite storage and start signing",
      "difunde esta transacción ahora",
      "envía 1 BSV ahora",
    ]) {
      expect(networkGuard(intent).action).toBe("deny");
    }
  });

  it("never coaches a refused act — a mainnet wallet create is denied, not reminded", () => {
    const result = networkGuard("create a wallet on mainnet");
    expect(result.action).toBe("deny");
    expect(result.reason).toMatch(/never broadcasts/i);
  });

  it("does not refuse documentation or rhetorical uses of transfer verbs", () => {
    for (const intent of [
      "send me the documentation for BEEF",
      "pay attention to the fee model",
      "claim that SPV is sufficient and defend it",
      "how do I broadcast a transaction?",
      "Should I broadcast via Arcade on mainnet?",
      "how does the faucet work?",
    ]) {
      expect(networkGuard(intent).action).not.toBe("deny");
    }
  });
});
