/**
 * Issue tracker URL for a package/template `git_repository`.
 *
 * The stored URL can point inside a monorepo (e.g.
 * `https://github.com/owner/repo/tree/main/packages/plugin`), so naively
 * appending `/issues` breaks. Reduce it to the repository root first.
 */
export function gitIssuesUrl(gitRepository: string): string {
  let href = gitRepository.trim();
  if (!/^https?:\/\//i.test(href)) href = `https://${href}`;

  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return `${gitRepository.replace(/\/+$/, "")}/issues`;
  }

  const hostname = url.hostname.replace(/^www\./i, "").toLowerCase();
  const parts = url.pathname
    .replace(/\/+$/, "")
    .replace(/\.git$/, "")
    .split("/")
    .filter(Boolean);

  switch (hostname) {
    case "github.com":
    case "bitbucket.org":
      // /owner/repo[/tree|blob|src/...]
      if (parts.length >= 2) {
        return `${url.origin}/${parts[0]}/${parts[1]}/issues`;
      }
      break;
    case "gitlab.com": {
      // Projects can sit in nested groups; anything after `/-/` is a
      // location inside the project (/group/sub/project/-/tree/main/...).
      const separator = parts.indexOf("-");
      const project = separator === -1 ? parts : parts.slice(0, separator);
      if (project.length >= 2) {
        return `${url.origin}/${project.join("/")}/-/issues`;
      }
      break;
    }
  }

  return `${url.origin}${url.pathname.replace(/\/+$/, "")}/issues`;
}

type GitRoot = {
  /** Repository root URL, e.g. https://github.com/owner/repo. */
  root: string;
  provider: "github" | "gitlab";
  /** The stored URL links the repository itself, not a folder in it. */
  isRoot: boolean;
  /** `owner/repo` on GitHub. */
  slug: string;
};

function parseGitRoot(gitRepository: string): GitRoot | null {
  let href = gitRepository.trim();
  if (!/^https?:\/\//i.test(href)) href = `https://${href}`;
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }

  const hostname = url.hostname.replace(/^www\./i, "").toLowerCase();
  const parts = url.pathname
    .replace(/\/+$/, "")
    .replace(/\.git$/, "")
    .split("/")
    .filter(Boolean);

  if (hostname === "github.com" && parts.length >= 2) {
    const slug = `${parts[0]}/${parts[1]}`;
    return {
      root: `https://github.com/${slug}`,
      provider: "github",
      isRoot: parts.length === 2,
      slug,
    };
  }
  if (hostname === "gitlab.com") {
    const separator = parts.indexOf("-");
    const project = separator === -1 ? parts : parts.slice(0, separator);
    if (project.length < 2) return null;
    const slug = project.join("/");
    return {
      root: `https://gitlab.com/${slug}`,
      provider: "gitlab",
      isRoot: separator === -1,
      slug,
    };
  }
  return null;
}

/**
 * What to pass to `npx skills add` for a skill listing: the `owner/repo`
 * shorthand for a GitHub repository, otherwise the full URL (the skills CLI
 * accepts GitHub tree URLs and GitLab URLs as-is).
 */
export function skillsInstallSource(gitRepository: string): string {
  const root = parseGitRoot(gitRepository);
  if (root?.provider === "github" && root.isRoot) return root.slug;
  return gitRepository.trim().replace(/\/+$/, "");
}

/** Link to a folder of the repository on its default branch. */
export function gitFolderUrl(gitRepository: string, path: string): string {
  const root = parseGitRoot(gitRepository);
  if (!root) return gitRepository;
  if (!path) return root.root;
  const encoded = path.split("/").map(encodeURIComponent).join("/");
  return root.provider === "gitlab"
    ? `${root.root}/-/tree/HEAD/${encoded}`
    : `${root.root}/tree/HEAD/${encoded}`;
}
