import { resolve } from "node:path";
import { collectManifestRepos, refreshAdvisories } from "./ingest/fetchAdvisories.js";

/**
 * Offline security-advisories refresh entry point. Refuses to run unless BSV_AIO_ALLOW_REFRESH=1,
 * so the query path (which never imports this module) can never trigger a fetch. Run from `server/`:
 *
 *   BSV_AIO_ALLOW_REFRESH=1 npm run refresh:advisories
 */
async function main(): Promise<void> {
  if (process.env.BSV_AIO_ALLOW_REFRESH !== "1") {
    throw new Error(
      "Security advisories refresh is an explicit offline job. Re-run with BSV_AIO_ALLOW_REFRESH=1. The query path serves committed cards and never fetches.",
    );
  }
  const root = resolve(process.cwd(), "..");
  const repos = collectManifestRepos(root);
  if (repos.length === 0) {
    throw new Error("No Tier 0/1 repositories found in manifests to query for security advisories.");
  }
  const result = await refreshAdvisories({
    root,
    repos,
    allowRefresh: true,
    fetch,
  });
  console.log(
    `Security advisories refresh complete: ${result.repos} repos queried, ${result.count} advisories pinned under reference/security-advisories.json.`,
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
