/**
 * Automated checks run at submission time.
 *
 * Supports GitHub and GitLab repositories. Provider is detected from the URL;
 * all check functions dispatch to the right API internally.
 *
 * Results are stored as JSON on the submission record in automated_check_results.
 *
 * `package_location` is a URL to the published package (npm / packagist / etc.).
 * Registry fallback lookups (for license / peer-dep checks) are npm-only for now;
 * when the URL is not an npm URL the fallback is skipped and the repo check stands alone.
 */

import { getSkillRepo } from "../../../../package-info/server/src/services/get-skill-repo";
import { checkLink } from "../../../../roadmap-sync/server/src/services/links";

// ---------------------------------------------------------------------------
// URL / provider helpers
// ---------------------------------------------------------------------------

function parseUrl(raw) {
  let href = (raw || "").trim();
  if (!href) return null;
  if (!/^https?:\/\//i.test(href)) href = `https://${href}`;
  try {
    return new URL(href);
  } catch {
    return null;
  }
}

/**
 * Detect which Git provider hosts the repository and return structured info.
 *
 * Returns one of:
 *   { provider: 'github', owner, repo }
 *   { provider: 'gitlab', projectPath, encoded }   (encoded = URI-encoded path)
 *   { provider: 'unknown' }
 *   null  — if the URL is unparseable
 */
function parseRepoInfo(gitRepository) {
  const url = parseUrl(gitRepository);
  if (!url) return null;

  const hostname = url.hostname.replace(/^www\./i, "").toLowerCase();
  const cleanPath = url.pathname
    .replace(/^\//, "")
    .replace(/\.git$/, "")
    .replace(/\/$/, "");

  if (hostname === "github.com") {
    const parts = cleanPath.split("/");
    if (parts.length < 2 || !parts[0] || !parts[1]) return null;
    return { provider: "github", owner: parts[0], repo: parts[1] };
  }

  if (hostname === "gitlab.com" || hostname.endsWith(".gitlab.com")) {
    if (!cleanPath) return null;
    return {
      provider: "gitlab",
      projectPath: cleanPath,
      encoded: encodeURIComponent(cleanPath),
    };
  }

  return { provider: "unknown" };
}

// ---------------------------------------------------------------------------
// GitHub API helpers
// ---------------------------------------------------------------------------

function githubHeaders() {
  const headers: Record<string, string> = {
    Accept: "application/vnd.github+json",
  };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }
  return headers;
}

async function githubFetch(path) {
  return fetch(`https://api.github.com${path}`, { headers: githubHeaders() });
}

// ---------------------------------------------------------------------------
// GitLab API helpers
// ---------------------------------------------------------------------------

function gitlabHeaders() {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (process.env.GITLAB_TOKEN) {
    // GitLab supports both header styles; PRIVATE-TOKEN is more universally supported.
    headers["PRIVATE-TOKEN"] = process.env.GITLAB_TOKEN;
  }
  return headers;
}

async function gitlabFetch(path) {
  return fetch(`https://gitlab.com/api/v4${path}`, {
    headers: gitlabHeaders(),
  });
}

/**
 * Attempt to fetch a raw file from GitLab across common default branches.
 * Returns the Response if found, or null.
 */
async function gitlabRawFile(encoded, filePath) {
  const encodedFile = encodeURIComponent(filePath);
  const branches = ["main", "master", "HEAD"];
  for (const ref of branches) {
    try {
      const res = await gitlabFetch(
        `/projects/${encoded}/repository/files/${encodedFile}/raw?ref=${ref}`,
      );
      if (res.ok) return res;
    } catch {
      // try next ref
    }
  }
  return null;
}

// ---------------------------------------------------------------------------
// Check: repository is public
// ---------------------------------------------------------------------------

async function checkRepoPublic(gitRepository) {
  const info = parseRepoInfo(gitRepository);

  if (!info) {
    return { passed: null, message: "Could not parse repository URL." };
  }

  if (info.provider === "github") {
    try {
      const res = await githubFetch(`/repos/${info.owner}/${info.repo}`);
      if (res.status === 404) {
        return {
          passed: false,
          message: "Repository not found or is private.",
        };
      }
      if (!res.ok) {
        return { passed: null, message: `GitHub API returned ${res.status}.` };
      }
      const data = (await res.json()) as { private: boolean };
      const isPublic = !data.private;
      return {
        passed: isPublic,
        message: isPublic ? "Repository is public." : "Repository is private.",
      };
    } catch (err) {
      return { passed: null, message: `GitHub check failed: ${err.message}` };
    }
  }

  if (info.provider === "gitlab") {
    try {
      const res = await gitlabFetch(`/projects/${info.encoded}`);
      if (res.status === 404) {
        return {
          passed: false,
          message: "Repository not found or is private.",
        };
      }
      if (!res.ok) {
        return { passed: null, message: `GitLab API returned ${res.status}.` };
      }
      const data = (await res.json()) as { visibility: string };
      const isPublic = data.visibility === "public";
      return {
        passed: isPublic,
        message: isPublic
          ? "Repository is public."
          : `Repository visibility is "${data.visibility}".`,
      };
    } catch (err) {
      return { passed: null, message: `GitLab check failed: ${err.message}` };
    }
  }

  return {
    passed: null,
    skipped: true,
    message: `Unsupported provider; manual check required.`,
  };
}

// ---------------------------------------------------------------------------
// Check: README exists
// ---------------------------------------------------------------------------

async function checkReadmeExists(gitRepository) {
  const info = parseRepoInfo(gitRepository);

  if (!info) {
    return { passed: null, message: "Could not parse repository URL." };
  }

  if (info.provider === "github") {
    try {
      const res = await githubFetch(`/repos/${info.owner}/${info.repo}/readme`);
      if (res.ok)
        return { passed: true, message: "README found in repository." };
      if (res.status === 404)
        return { passed: false, message: "No README found." };
      return { passed: null, message: `GitHub API returned ${res.status}.` };
    } catch (err) {
      return { passed: null, message: `GitHub check failed: ${err.message}` };
    }
  }

  if (info.provider === "gitlab") {
    // Try common README filenames
    const candidates = ["README.md", "README.rst", "README.txt", "README"];
    for (const name of candidates) {
      try {
        const res = await gitlabRawFile(info.encoded, name);
        if (res) return { passed: true, message: `README found (${name}).` };
      } catch {
        // continue
      }
    }
    return { passed: false, message: "No README found in repository root." };
  }

  return {
    passed: null,
    skipped: true,
    message: "Unsupported provider; manual check required.",
  };
}

// ---------------------------------------------------------------------------
// Check: the repository holds agent skills
// ---------------------------------------------------------------------------

/**
 * A skill listing is a repository holding one or more skills, so this looks
 * for every SKILL.md in it (or under the folder a tree URL links) — at the
 * root, in skills/<name>/, .claude/skills/<name>/, and so on. Passes when at
 * least one has the `name` and `description` agents need; SKILL.md files
 * without them are listed in the message for the moderator.
 *
 * The skills it finds (and the readme) are also written onto the draft via
 * `entityPatch`, so the moderator — and, once published, the listing page —
 * see them without waiting for the stats sync.
 */
async function checkSkillMdExists(gitRepository) {
  if (!gitRepository) {
    return { passed: false, message: "No repository URL submitted." };
  }

  let repo: Awaited<ReturnType<typeof getSkillRepo>>;
  try {
    repo = await getSkillRepo(String(gitRepository));
  } catch (err) {
    return { passed: null, message: `Skill lookup failed: ${err.message}` };
  }

  if (!repo) {
    const info = parseRepoInfo(gitRepository);
    if (!info || info.provider === "unknown") {
      return {
        passed: null,
        skipped: true,
        message: "Unsupported provider; manual check required.",
      };
    }
    return {
      passed: false,
      message: "Repository or branch not found (or not public).",
    };
  }

  const truncated = repo.truncated
    ? " The repository is too large to list completely; some skills may be missing."
    : "";
  const skipped = repo.invalid.length
    ? ` Skipped ${repo.invalid.length} unusable SKILL.md: ${repo.invalid
        .map((i) => `${i.path} (${i.error})`)
        .join("; ")}.`
    : "";

  if (repo.skills.length === 0) {
    return {
      passed: false,
      message: repo.invalid.length
        ? `No usable skills found.${skipped}${truncated}`
        : `No SKILL.md found in the ${
            /\/(tree|blob)\//.test(String(gitRepository))
              ? "linked folder"
              : "repository"
          }.${truncated}`,
    };
  }

  const names = repo.skills.map((s) => s.name).join(", ");
  return {
    passed: true,
    message: `Found ${repo.skills.length} skill${
      repo.skills.length === 1 ? "" : "s"
    }: ${names}.${skipped}${truncated}`,
    entityPatch: {
      skills: repo.skills,
      ...(repo.readme ? { readme: repo.readme } : {}),
    },
  };
}

// ---------------------------------------------------------------------------
// Check: live URL is reachable (showcases)
// ---------------------------------------------------------------------------

/**
 * Status-only probe of the submitted site. Delegates to the roadmap link
 * checker, which is hardened against SSRF (the URL is user input): private
 * and reserved addresses are refused at DNS-lookup time, every redirect hop
 * is re-checked, and only ports 80/443 are allowed.
 */
async function checkUrlReachable(liveUrl) {
  if (!liveUrl) return { passed: false, message: "No live URL submitted." };

  const result = await checkLink(String(liveUrl).trim());
  const detail = result.httpStatus
    ? `responded ${result.httpStatus}`
    : (result.error ?? "could not be checked");

  if (result.result === "ok") {
    return { passed: true, message: `Live URL ${detail}.` };
  }
  if (result.result === "broken") {
    return { passed: false, message: `Live URL is broken: ${detail}.` };
  }
  return {
    passed: null,
    message: `Live URL could not be verified (${detail}); check manually.`,
  };
}

// ---------------------------------------------------------------------------
// Fetch package.json (provider-aware)
// ---------------------------------------------------------------------------

async function fetchPackageJson(info) {
  if (info.provider === "github") {
    const branches = ["main", "master"];
    for (const branch of branches) {
      try {
        const res = await fetch(
          `https://raw.githubusercontent.com/${info.owner}/${info.repo}/${branch}/package.json`,
        );
        if (res.ok) return await res.json();
      } catch {
        // try next branch
      }
    }
    return null;
  }

  if (info.provider === "gitlab") {
    const res = await gitlabRawFile(info.encoded, "package.json");
    if (!res) return null;
    try {
      return await res.json();
    } catch {
      return null;
    }
  }

  return null;
}

// ---------------------------------------------------------------------------
// package_location URL → npm name (used for registry fallback lookups below).
// Returns null for non-npm URLs; caller falls back to repo-only checks.
// ---------------------------------------------------------------------------

function extractNpmNameFromLocation(packageLocation) {
  if (!packageLocation) return null;
  let href = packageLocation.toString().trim();
  if (!/^https?:\/\//i.test(href)) href = `https://${href}`;
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (url.hostname.replace(/^www\./i, "").toLowerCase() !== "npmjs.com") {
    return null;
  }
  const match = url.pathname.match(/^\/package\/(@[^/]+\/[^/]+|[^/]+)/);
  return match?.[1] ?? null;
}

// ---------------------------------------------------------------------------
// Check: MIT license
// ---------------------------------------------------------------------------

async function checkMitLicense(gitRepository, npmPackageName) {
  const info = parseRepoInfo(gitRepository);
  let pkg = null;

  if (info && info.provider !== "unknown") {
    pkg = await fetchPackageJson(info);
  }

  // Fallback: npm registry
  if (!pkg && npmPackageName) {
    try {
      const res = await fetch(
        `https://registry.npmjs.org/${encodeURIComponent(npmPackageName)}/latest`,
      );
      if (res.ok) pkg = await res.json();
    } catch {
      // ignore
    }
  }

  if (!pkg) {
    return {
      passed: null,
      message: "Could not retrieve package.json to verify license.",
    };
  }

  const license = (pkg.license || "").toLowerCase().trim();
  const isMit = license === "mit";
  return {
    passed: isMit,
    message: isMit
      ? "License is MIT."
      : `License is "${pkg.license || "not specified"}"; MIT is required.`,
    detail: { license: pkg.license },
  };
}

// ---------------------------------------------------------------------------
// Check: Strapi peer dependency
// ---------------------------------------------------------------------------

async function checkStrapiPeerDep(gitRepository, npmPackageName) {
  const info = parseRepoInfo(gitRepository);
  let pkg = null;

  if (info && info.provider !== "unknown") {
    pkg = await fetchPackageJson(info);
  }

  if (!pkg && npmPackageName) {
    try {
      const res = await fetch(
        `https://registry.npmjs.org/${encodeURIComponent(npmPackageName)}/latest`,
      );
      if (res.ok) pkg = await res.json();
    } catch {
      // ignore
    }
  }

  if (!pkg) {
    return {
      passed: null,
      message: "Could not retrieve package.json to verify peer dependencies.",
    };
  }

  const peerDeps = pkg.peerDependencies || {};
  const hasStrapi = "@strapi/strapi" in peerDeps || "strapi" in peerDeps;
  return {
    passed: hasStrapi,
    message: hasStrapi
      ? "Strapi is listed as a peer dependency."
      : "Strapi is not listed as a peer dependency.",
    detail: { peerDependencies: peerDeps },
  };
}

// ---------------------------------------------------------------------------
// Main entry point
// ---------------------------------------------------------------------------

type CheckFn = () => Promise<{
  passed: boolean | null;
  skipped?: boolean;
  message: string;
  detail?: unknown;
  /**
   * Fields the check derived for the submitted entry (e.g. the skills found
   * in a repo). Applied to the draft by `runChecksAsync`, not stored with
   * the results.
   */
  entityPatch?: Record<string, unknown>;
}>;

async function runAutomatedChecks({
  repository_url,
  package_location,
  live_url,
  enabledChecks,
}: {
  repository_url?: string;
  package_location?: string;
  /** Public URL of the submitted site (showcases). */
  live_url?: string;
  enabledChecks?: string[];
}) {
  const npmPackageName = extractNpmNameFromLocation(package_location);

  const ALL_CHECKS: Record<string, CheckFn> = {
    repo_public: () => checkRepoPublic(repository_url),
    readme_exists: () => checkReadmeExists(repository_url),
    mit_license: () => checkMitLicense(repository_url, npmPackageName),
    strapi_peer_dep: () => checkStrapiPeerDep(repository_url, npmPackageName),
    skill_md_exists: () => checkSkillMdExists(repository_url),
    url_reachable: () => checkUrlReachable(live_url),
    enterprise_competition: () =>
      Promise.resolve({
        passed: null as null,
        skipped: true,
        message: "Requires manual business review.",
      }),
  };

  const activeIds = enabledChecks
    ? enabledChecks.filter((id) => id in ALL_CHECKS)
    : Object.keys(ALL_CHECKS);

  const settled = await Promise.allSettled(
    activeIds.map((id) => ALL_CHECKS[id]()),
  );

  const resolve = (s: PromiseSettledResult<Awaited<ReturnType<CheckFn>>>) =>
    s.status === "fulfilled"
      ? s.value
      : {
          passed: null,
          message: (s.reason as Error)?.message || "Check error.",
        };

  const checks: Record<string, ReturnType<typeof resolve>> = {};
  activeIds.forEach((id, i) => {
    checks[id] = resolve(settled[i]);
  });

  const info = parseRepoInfo(repository_url);
  const provider = info?.provider ?? "unknown";

  return {
    runAt: new Date().toISOString(),
    provider,
    checks,
  };
}

export { runAutomatedChecks };
