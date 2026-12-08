/**
 * Pure helpers for reading agent skills out of a git repository — kept free
 * of imports so they're unit-testable with `node --test` (see
 * skill-repo.test.ts). The network side lives in get-skill-repo.ts.
 *
 * A skill listing is a repository, which can hold one skill or a collection:
 *   acme/skill            → SKILL.md at the root
 *   acme/skills           → skills/<name>/SKILL.md, skills/<group>/<name>/SKILL.md
 *   acme/demo-project     → .claude/skills/<name>/SKILL.md next to app code
 * Every SKILL.md in the repository (or under a linked folder) counts.
 */

export type SkillLocation =
  | {
      provider: "github";
      owner: string;
      repo: string;
      ref: string | null;
      dir: string;
    }
  | { provider: "gitlab"; project: string; ref: string | null; dir: string }
  | { provider: "unknown" };

function parseUrl(raw: string | undefined) {
  let href = (raw || "").trim();
  if (!href) return null;
  if (!/^https?:\/\//i.test(href)) href = `https://${href}`;
  try {
    return new URL(href);
  } catch {
    return null;
  }
}

function folderOf(rest: string[]) {
  return rest.join("/").replace(/\/?SKILL\.md$/i, "");
}

/**
 * The repository a skill listing points at, plus the folder to look in when
 * the URL links one (a tree/blob URL):
 *   github.com/<owner>/<repo>/tree/<ref>/<path…>
 *   gitlab.com/<project…>/-/tree/<ref>/<path…>
 * A plain repository URL means the default branch and the whole repo.
 */
export function parseSkillLocation(
  gitRepository: string | undefined,
): SkillLocation | null {
  const url = parseUrl(gitRepository);
  if (!url) return null;

  const hostname = url.hostname.replace(/^www\./i, "").toLowerCase();
  const parts = url.pathname
    .replace(/\.git$/, "")
    .split("/")
    .filter(Boolean);

  if (hostname === "github.com") {
    const [owner, repo, type, ref, ...rest] = parts;
    if (!owner || !repo) return null;
    const isTree = (type === "tree" || type === "blob") && !!ref;
    return {
      provider: "github",
      owner,
      repo,
      ref: isTree ? ref : null,
      dir: isTree ? folderOf(rest) : "",
    };
  }

  if (hostname === "gitlab.com" || hostname.endsWith(".gitlab.com")) {
    const sep = parts.indexOf("-");
    const projectParts = sep === -1 ? parts : parts.slice(0, sep);
    if (!projectParts.length) return null;
    const [type, ref, ...rest] = sep === -1 ? [] : parts.slice(sep + 1);
    const isTree = (type === "tree" || type === "blob") && !!ref;
    return {
      provider: "gitlab",
      project: projectParts.join("/"),
      ref: isTree ? ref : null,
      dir: isTree ? folderOf(rest) : "",
    };
  }

  return { provider: "unknown" };
}

/** Folders that hold copies of other people's code, never the repo's own skills. */
const IGNORED_SEGMENTS = new Set(["node_modules", ".git", "vendor"]);

/**
 * The SKILL.md files among a repository's file paths, limited to `dir` when
 * set, shallowest first and then alphabetical.
 */
export function findSkillFiles(paths: string[], dir = ""): string[] {
  const prefix = dir ? `${dir.replace(/\/+$/, "")}/` : "";
  return paths
    .filter((path) => {
      if (prefix && !path.startsWith(prefix)) return false;
      const segments = path.split("/");
      if (segments[segments.length - 1] !== "SKILL.md") return false;
      return !segments.some((s) => IGNORED_SEGMENTS.has(s));
    })
    .sort(
      (a, b) => a.split("/").length - b.split("/").length || a.localeCompare(b),
    );
}

/** The README directly inside `dir` (or the repo root), if the tree has one. */
export function findReadme(paths: string[], dir = ""): string | null {
  const prefix = dir ? `${dir.replace(/\/+$/, "")}/` : "";
  return (
    paths.find((path) => {
      if (!path.startsWith(prefix)) return false;
      const rest = path.slice(prefix.length);
      return !rest.includes("/") && /^readme(\.md|\.markdown)?$/i.test(rest);
    }) ?? null
  );
}

const FRONTMATTER_RE = /^﻿?---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

function unquote(value: string) {
  const v = value.trim();
  if (
    v.length >= 2 &&
    ((v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'")))
  ) {
    return v.slice(1, -1);
  }
  return v;
}

/**
 * Reads one top-level scalar from YAML frontmatter: plain or quoted values,
 * and `>`/`|` block scalars (folded to a single line either way — this is
 * for display, not for round-tripping). Not a YAML parser; just enough for
 * the `name`/`description` keys agent skills use.
 */
function readScalar(yaml: string, key: string): string | null {
  const lines = yaml.split(/\r?\n/);
  const start = lines.findIndex((line) =>
    new RegExp(`^${key}\\s*:`).test(line),
  );
  if (start === -1) return null;

  const inline = lines[start].replace(new RegExp(`^${key}\\s*:`), "").trim();
  if (inline && !/^[>|][-+]?$/.test(inline)) return unquote(inline) || null;

  // Block scalar (or a value continued on indented lines).
  const block: string[] = [];
  for (const line of lines.slice(start + 1)) {
    if (line.trim() && !/^\s/.test(line)) break;
    block.push(line.trim());
  }
  const value = block.join(" ").replace(/\s+/g, " ").trim();
  return value || null;
}

export type SkillFrontmatter =
  | { ok: true; name: string; description: string }
  | { ok: false; error: string };

/**
 * Agents decide when to load a skill from the `name` and `description` in
 * its frontmatter, so a SKILL.md without them won't work.
 */
export function parseSkillFrontmatter(content: string): SkillFrontmatter {
  const match = content.match(FRONTMATTER_RE);
  if (!match) return { ok: false, error: "no YAML frontmatter" };

  const name = readScalar(match[1], "name");
  const description = readScalar(match[1], "description");
  const missing = [!name && "name", !description && "description"].filter(
    Boolean,
  );
  if (missing.length) {
    return { ok: false, error: `frontmatter is missing ${missing.join(", ")}` };
  }
  return { ok: true, name: name!, description: description! };
}

/**
 * Drops the YAML frontmatter from a SKILL.md — it's metadata for agents, and
 * renders as stray text on the skill page.
 */
export function stripFrontmatter(markdown: string): string {
  return markdown.replace(FRONTMATTER_RE, "").trim();
}
