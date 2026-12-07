import { getGitHubHeaders } from "./github";
import {
  findReadme,
  findSkillFiles,
  parseSkillFrontmatter,
  parseSkillLocation,
  stripFrontmatter,
} from "./skill-repo";

/** One skill found in a repository — stored as the skill's `skills` JSON. */
export type SkillEntry = {
  name: string;
  description: string;
  /** Path of the skill's folder in the repository ("" for the root). */
  path: string;
};

export type SkillRepo = {
  skills: SkillEntry[];
  /** SKILL.md files that agents can't use, with the reason. */
  invalid: { path: string; error: string }[];
  /**
   * What the listing page shows: the SKILL.md body when the repo holds one
   * skill, otherwise the README of the linked folder (or the repo root).
   */
  readme: string | null;
  /** True when the provider cut the file listing short. */
  truncated: boolean;
};

/** SKILL.md files read per repository — enough for any real collection. */
const MAX_SKILLS = 50;

type Source = {
  listFiles(): Promise<{ paths: string[]; truncated: boolean } | null>;
  readFile(path: string): Promise<string | null>;
};

function encodePath(path: string) {
  return path.split("/").map(encodeURIComponent).join("/");
}

function githubSource(owner: string, repo: string, ref: string | null): Source {
  const api = `https://api.github.com/repos/${owner}/${repo}`;
  let resolvedRef = ref;

  return {
    async listFiles() {
      if (!resolvedRef) {
        const res = await fetch(api, { headers: getGitHubHeaders() });
        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`GitHub returned ${res.status}`);
        resolvedRef = ((await res.json()) as { default_branch: string })
          .default_branch;
      }
      const res = await fetch(
        `${api}/git/trees/${encodeURIComponent(resolvedRef)}?recursive=1`,
        { headers: getGitHubHeaders() },
      );
      if (res.status === 404 || res.status === 422) return null;
      if (!res.ok) throw new Error(`GitHub returned ${res.status}`);
      const data = (await res.json()) as {
        tree: { path: string; type: string }[];
        truncated?: boolean;
      };
      return {
        paths: data.tree.filter((e) => e.type === "blob").map((e) => e.path),
        truncated: !!data.truncated,
      };
    },
    async readFile(path) {
      // raw.githubusercontent.com doesn't count against the API rate limit;
      // the repository has to be public anyway.
      const res = await fetch(
        `https://raw.githubusercontent.com/${owner}/${repo}/${encodeURIComponent(resolvedRef!)}/${encodePath(path)}`,
      );
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`GitHub returned ${res.status}`);
      return res.text();
    },
  };
}

function gitlabSource(project: string, ref: string | null): Source {
  const api = `https://gitlab.com/api/v4/projects/${encodeURIComponent(project)}`;
  const headers: Record<string, string> = {};
  if (process.env.GITLAB_TOKEN) {
    headers["PRIVATE-TOKEN"] = process.env.GITLAB_TOKEN;
  }
  let resolvedRef = ref;

  return {
    async listFiles() {
      if (!resolvedRef) {
        const res = await fetch(api, { headers });
        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`GitLab returned ${res.status}`);
        resolvedRef = ((await res.json()) as { default_branch: string })
          .default_branch;
      }
      const paths: string[] = [];
      // 20 pages × 100 entries; larger trees are reported as truncated.
      for (let page = 1; page <= 20; page++) {
        const res = await fetch(
          `${api}/repository/tree?recursive=true&per_page=100&page=${page}&ref=${encodeURIComponent(resolvedRef)}`,
          { headers },
        );
        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`GitLab returned ${res.status}`);
        const entries = (await res.json()) as { path: string; type: string }[];
        for (const e of entries) if (e.type === "blob") paths.push(e.path);
        if (!res.headers.get("x-next-page")) {
          return { paths, truncated: false };
        }
      }
      return { paths, truncated: true };
    },
    async readFile(path) {
      const res = await fetch(
        `${api}/repository/files/${encodeURIComponent(path)}/raw?ref=${encodeURIComponent(resolvedRef!)}`,
        { headers },
      );
      if (res.status === 404) return null;
      if (!res.ok) throw new Error(`GitLab returned ${res.status}`);
      return res.text();
    },
  };
}

/**
 * Finds every skill in a repository (or the folder a tree URL links) by
 * listing its files and reading each SKILL.md's frontmatter. Returns `null`
 * when the provider isn't supported or the repository/branch doesn't exist;
 * throws on other API errors.
 */
export async function getSkillRepo(
  gitRepository: string,
): Promise<SkillRepo | null> {
  const loc = parseSkillLocation(gitRepository);
  if (!loc || loc.provider === "unknown") return null;

  const source =
    loc.provider === "github"
      ? githubSource(loc.owner, loc.repo, loc.ref)
      : gitlabSource(loc.project, loc.ref);

  const listing = await source.listFiles();
  if (!listing) return null;

  const skillFiles = findSkillFiles(listing.paths, loc.dir);
  const contents = await Promise.all(
    skillFiles.slice(0, MAX_SKILLS).map((path) => source.readFile(path)),
  );

  const skills: (SkillEntry & { body: string })[] = [];
  const invalid: SkillRepo["invalid"] = [];
  skillFiles.slice(0, MAX_SKILLS).forEach((file, i) => {
    const content = contents[i];
    if (content == null) return;
    const path = file.replace(/\/?SKILL\.md$/, "");
    const frontmatter = parseSkillFrontmatter(content);
    if ("error" in frontmatter) {
      invalid.push({ path: file, error: frontmatter.error });
      return;
    }
    // Repos sometimes keep a copy per agent (skills/x and .claude/skills/x).
    // Agents and the skills CLI key skills by name, so the shallowest copy
    // (first in `skillFiles`) stands for all of them.
    if (skills.some((s) => s.name === frontmatter.name)) return;
    skills.push({
      name: frontmatter.name,
      description: frontmatter.description,
      path,
      body: stripFrontmatter(content),
    });
  });

  let readme: string | null = null;
  if (skills.length === 1) {
    readme = skills[0].body || null;
  } else {
    const readmePath =
      findReadme(listing.paths, loc.dir) ??
      (loc.dir ? findReadme(listing.paths) : null);
    if (readmePath)
      readme = (await source.readFile(readmePath))?.trim() || null;
  }

  return {
    skills: skills.map(({ body: _body, ...entry }) => entry),
    invalid,
    readme,
    truncated: listing.truncated || skillFiles.length > MAX_SKILLS,
  };
}
